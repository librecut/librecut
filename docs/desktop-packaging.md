# Desktop packaging

LibreCut is a static web app (Next.js export) with a Rust/WASM compositor on
wgpu's WebGL backend, WebCodecs export (MediaRecorder fallback) and in-browser
Whisper.

**Chosen shell: Tauri 2** (`apps/tauri`). Electron was prototyped and rejected
for its memory and disk footprint (it bundles and runs its own Chromium).

## Status

- PWA: `apps/web/public/manifest.webmanifest` and `sw.js` (installable from
  Chrome/Edge/Safari; the HTML shell is network-first so updates apply on the
  next load).
- Tauri: `apps/tauri` serves the static build (bundled as a resource) through a
  `librecut://` custom protocol that mirrors `deploy/worker.js` (`/librecut`
  base path, `editor/<id>` -> `editor/_`) and supports range requests. Links to
  other sites open in the system browser. Updates use `tauri-plugin-updater`
  against GitHub Releases (`latest.json`).
- `.github/workflows/release.yml`: draft `tauri-action` build for macOS
  (universal), Windows and Linux on `v*` tags. Untested in CI.

## Webview risk (the main trade-off)

Tauri uses the OS webview: WKWebView (macOS), WebView2 (Windows, Chromium),
WebKitGTK (Linux). The editor needs WebGL2, WebCodecs (export), OPFS, and
MediaRecorder (fallback export).

- macOS WKWebView: tested, everything above is available and an MP4 export
  completes via WebCodecs (see the report).
- Windows WebView2: Chromium-based, expected to match Chrome. Not tested.
- Linux WebKitGTK: WebCodecs and OPFS support is weak or missing in many
  versions (uncertain), so export would fall back to MediaRecorder (WebM only).
  Not tested. If it proves unusable, ship Linux as the PWA or via Electron only.

A quick capability check (WebGL2, `VideoEncoder`/`VideoDecoder`, OPFS
`createWritable`, `MediaRecorder.isTypeSupported`, import + export of a short
clip) should be run on each OS before release.

## Memory: the wasm32 cap applies regardless of shell

The compositor is wasm32, so its heap is capped at roughly 2-4 GB (exact limit
depends on the engine; uncertain). The shell does not change that. In the
current code, whole media files do not enter the wasm heap: files are stored in
OPFS and read lazily (`BlobSource`), and frames reach the compositor as
VideoFrame/canvas texture sources. Whole-file JS memory use remains in:

- waveform generation (`File.arrayBuffer()` + `decodeAudioData`) in
  `services/waveform-cache/service.ts` and `media/audio.ts`;
- audio fallback decoding in `services/audio-cache/fallback-audio-buffer-sink.ts`;
- fully decoded, resampled per-clip audio in `core/managers/audio-manager.ts`
  and timeline audio in `media/mediabunny.ts`;
- export output held in a `BufferTarget` (`services/renderer/scene-exporter.ts`)
  before being written out.

Very long projects are therefore limited by JS memory (decoded audio and the
export buffer). A native file API or an ffmpeg sidecar (Tauri supports
sidecars) could offload this; streaming export to a file target would help most.

## Signing and updates

- Updater signing (all platforms): Tauri updates must be signed with a
  minisign keypair. Generate it once, keep the private key out of the repo:

  ```
  cd apps/tauri && bunx tauri signer generate -w ~/.tauri/librecut.key
  ```

  Put the **public** key in `plugins.updater.pubkey` in
  `apps/tauri/src-tauri/tauri.conf.json` (currently a placeholder), and add the
  private key and its password as repository secrets
  `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Losing
  the key means existing installs cannot be updated.
- macOS: Developer ID signing and notarization need an Apple Developer account
  (about $99/yr). Auto-update of an unsigned app is unreliable (uncertain);
  unsigned apps hit Gatekeeper.
- Windows: unsigned installers work with a SmartScreen warning; updates work
  unsigned. A code-signing certificate is optional (cost varies).
- Linux: AppImage updates work unsigned (apart from the updater key). `.deb`
  packages are not self-updating.

## Open decisions

App name, bundle identifier (set to `au.com.mageengineering.librecut`; it must match the App ID registered in the Apple Developer account), whether to
pay for Apple signing, and whether to ship Linux via Tauri given the WebKitGTK
risk.
