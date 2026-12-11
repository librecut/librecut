# Desktop packaging: Electron vs Tauri

LibreCut is a static web app (Next.js export) with a Rust/WASM compositor on
wgpu's WebGL backend, WebCodecs export (MediaRecorder fallback) and in-browser
Whisper. Two ways to ship it as an installable app were considered. Electron
is implemented in `apps/electron`; Tauri was deliberately not built.

## Status

- PWA: `apps/web/public/manifest.webmanifest` and `sw.js` (installable from
  Chrome/Edge/Safari; updates on next load, HTML is network-first).
- Electron: `apps/electron` loads the static build through a `librecut://`
  protocol and uses `electron-updater` against GitHub Releases.
  `.github/workflows/release.yml` is an untested draft.

## Comparison

| | Electron | Tauri |
|---|---|---|
| Web engine | Bundled Chromium, same on every OS | System webview: WKWebView (mac), WebView2 (Windows), WebKitGTK (Linux) |
| WebCodecs / WebGL / OPFS | Identical to desktop Chrome | Depends on the OS webview. WebKitGTK is the weak spot: WebCodecs support there is poor or missing (uncertain, version dependent), so export would fall back to MediaRecorder |
| Install size | ~100 MB+ | A few MB plus the app |
| Updates | `electron-updater` (GitHub Releases) | Built-in updater plugin, own signing key for update payloads |
| Native/sidecar | Node in the main process, can spawn ffmpeg | Rust backend, sidecar binaries supported |

The main reason to prefer Electron here is predictable codec and WebGL
behaviour, mainly on Linux.

## Memory: the wasm32 cap applies to both

The compositor is wasm32, so its heap is capped at roughly 2-4 GB (exact limit
depends on the engine; uncertain). A webview or Chromium shell does not change
that. Large media should therefore not live in the wasm heap: stream it with
WebCodecs and `Blob` slices (mediabunny's `BlobSource` already reads lazily),
upload frames to the GPU as `VideoFrame`/canvas sources, and keep whole-file
buffers out of JS. See the large-file notes in the project report for places
where whole files are still read into memory. A native file API or an ffmpeg
sidecar (in either shell) could offload decoding and export of very large
files.

## Signing costs

- macOS: an Apple Developer account (about $99/yr) is needed for Developer ID
  signing and notarization. macOS auto-update effectively requires a signed
  app (Squirrel.Mac); unsigned apps also hit Gatekeeper.
- Windows: unsigned installers work, with a SmartScreen warning. Updates work
  unsigned. A code-signing certificate (cost varies, recurring) removes the
  warning over time; reputation rules change (uncertain).
- Linux: AppImage auto-update works unsigned. `.deb` packages do not
  self-update via electron-updater.

## Open decisions

App name, bundle id (`org.librecut.editor` is a placeholder in
`apps/electron/electron-builder.yml`), and whether to pay for Apple signing.
