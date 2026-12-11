#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

use tauri::{
    http::{header, Request, Response, StatusCode},
    Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

// The static web export assumes it is served under this base path.
const BASE: &str = "/librecut";

// Windows (WebView2) and Android expose custom schemes as http://<scheme>.localhost.
#[cfg(windows)]
const START_URL: &str = "http://librecut.localhost/librecut/projects/";
#[cfg(not(windows))]
const START_URL: &str = "librecut://localhost/librecut/projects/";

fn web_root(app: &tauri::AppHandle) -> PathBuf {
    if cfg!(debug_assertions) {
        // Dev: the local static build in apps/web/out.
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../web/out")
    } else {
        app.path().resource_dir().expect("resource dir").join("web")
    }
}

/// Maps a request path to a file, mirroring deploy/worker.js: every project
/// URL is served from the single pre-rendered editor shell.
fn resolve(root: &Path, raw_path: &str) -> Option<PathBuf> {
    let decoded = percent_encoding::percent_decode_str(raw_path).decode_utf8().ok()?;
    let rel = decoded.strip_prefix(BASE)?;
    if !(rel.is_empty() || rel.starts_with('/')) {
        return None;
    }
    let mut rel = rel.to_string();
    if let Some(rest) = rel.strip_prefix("/editor/") {
        let (id, tail) = rest.split_once('/').map_or((rest, ""), |(a, b)| (a, b));
        if !id.is_empty() && id != "_" {
            rel = format!("/editor/_/{tail}");
        }
    }
    let mut full = root.to_path_buf();
    for part in rel.split('/').filter(|p| !p.is_empty()) {
        if part == ".." || part.contains('\\') {
            return None;
        }
        full.push(part);
    }
    [full.clone(), full.join("index.html"), PathBuf::from(format!("{}.html", full.display()))]
        .into_iter()
        .find(|p| p.is_file())
}

fn respond(root: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let (file, status_404) = match resolve(root, request.uri().path()) {
        Some(f) => (f, false),
        None => (root.join("404.html"), true),
    };
    let Ok(mut f) = File::open(&file) else {
        return Response::builder().status(StatusCode::NOT_FOUND).body(Vec::new()).unwrap();
    };
    let len = f.metadata().map(|m| m.len()).unwrap_or(0);
    let mime = mime_guess::from_path(&file).first_or_octet_stream().to_string();
    let builder = Response::builder()
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes");

    // Single byte range ("bytes=a-b", "bytes=a-", "bytes=-n") so media can seek.
    let range = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("bytes="))
        .and_then(|v| {
            let (a, b) = v.split_once('-')?;
            if a.is_empty() {
                let n: u64 = b.parse().ok()?;
                Some((len.saturating_sub(n), len.saturating_sub(1)))
            } else {
                let start: u64 = a.parse().ok()?;
                let end = b.parse().unwrap_or(len.saturating_sub(1)).min(len.saturating_sub(1));
                Some((start, end))
            }
        });

    if let Some((start, end)) = range {
        if start > end || start >= len {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{len}"))
                .body(Vec::new())
                .unwrap();
        }
        let mut buf = vec![0u8; (end - start + 1) as usize];
        if f.seek(SeekFrom::Start(start)).and_then(|_| f.read_exact(&mut buf)).is_err() {
            return Response::builder().status(StatusCode::INTERNAL_SERVER_ERROR).body(Vec::new()).unwrap();
        }
        return builder
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{len}"))
            .body(buf)
            .unwrap();
    }

    let mut buf = Vec::with_capacity(len as usize);
    let _ = f.read_to_end(&mut buf);
    builder
        .status(if status_404 { StatusCode::NOT_FOUND } else { StatusCode::OK })
        .body(buf)
        .unwrap()
}

fn is_internal(url: &tauri::Url) -> bool {
    url.scheme() == "librecut" || url.host_str() == Some("librecut.localhost")
        || url.host_str() == Some("localhost") && url.scheme() == "tauri"
}

async fn check_for_update(app: tauri::AppHandle) -> tauri_plugin_updater::Result<()> {
    let Some(update) = app.updater()?.check().await? else {
        return Ok(());
    };
    let install = app
        .dialog()
        .message(format!("LibreCut {} is available. Install it and restart now?", update.version))
        .title("Update available")
        .buttons(MessageDialogButtons::OkCancelCustom("Install and restart".into(), "Later".into()))
        .blocking_show();
    if install {
        update.download_and_install(|_, _| {}, || {}).await?;
        app.restart();
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .register_uri_scheme_protocol("librecut", |ctx, request| {
            respond(&web_root(ctx.app_handle()), &request)
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let nav_handle = handle.clone();
            WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(START_URL.parse().unwrap()),
            )
            .title("LibreCut")
            .inner_size(1440.0, 900.0)
            // Links to other sites open in the system browser.
            .on_navigation(move |url| {
                if is_internal(url) {
                    true
                } else {
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let _ = nav_handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                }
            })
            .build()?;

            if !cfg!(debug_assertions) {
                tauri::async_runtime::spawn(async move {
                    let _ = check_for_update(handle).await;
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running LibreCut");
}
