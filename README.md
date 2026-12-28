<p align="center">
  <img src="docs/assets/logo.svg" width="96" alt="LibreCut logo" />
</p>

<h1 align="center">LibreCut</h1>

<p align="center">
  A free, open-source video editor that runs entirely in your browser.<br />
  No sign-up, no watermark, and your videos never leave your device.
</p>

<p align="center">
  <a href="https://civilkit.io/librecut/"><b>Open the editor</b></a> ·
  <a href="https://github.com/librecut/librecut/issues">Report a bug</a> ·
  <a href="https://github.com/librecut/librecut/issues">Request a feature</a>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" />
  <img alt="Runs in the browser" src="https://img.shields.io/badge/runs%20in-the%20browser-brightgreen.svg" />
  <img alt="Rust + WebAssembly" src="https://img.shields.io/badge/core-Rust%20%2B%20WASM-orange.svg" />
</p>

<p align="center">
  <a href="docs/assets/librecut-highlight.mp4">
    <img src="docs/assets/librecut-highlight.gif" width="640" alt="LibreCut highlight reel (click for the full-quality video)" />
  </a>

  <br /><sub>Music: "Flying Temple" by Tricks &amp; Traps, <a href="https://opengameart.org/content/free-rhythm-game-music-pack-1">CC0</a>.</sub>
</p>

## What you can do

- **Multi-track timeline**: video, images, audio, text and stickers, with split, trim, keyframes and snapping.
- **Transitions**: dissolve, slides, pushes, soft wipes, iris, blur dissolve, spin and cross zoom, with audio fades. Drag one onto a cut, or click to apply. Gap markers help you close small gaps.
- **Filters and colour**: 12 one-click looks (black and white, sepia, cinematic, vintage and more) plus sliders for brightness, contrast, saturation, hue, temperature, tint, fade, sharpen, vignette and grain.
- **Green screen**: chroma key with similarity, edge softness and spill removal.
- **Background removal**: cut a person out of a video or photo without a green screen, with edge softness and threshold sliders, so lower tracks show through. It runs a small segmentation model in your browser and is applied in preview and export. Best for one person fairly close to the camera; it is not perfect on hair, fast motion or busy backgrounds, and edges can shimmer slightly on video.
- **Effects**: pixelate, RGB split, glitch, wave, mirror, invert, posterize, sketch, zoom blur and blur, all GPU-rendered.
- **Text**: ready-made styles (big title, caption box, neon, typewriter, lower third) with full control over font, colour and background.
- **Animations**: fade, pop, slide, spin, shrink and slow-zoom presets that add editable keyframes.
- **Speed tools**: change speed, reverse a clip, freeze a single frame, or apply a speed ramp preset (slow-mo, hero time, flash, burst). Ramps split the clip into constant-speed segments (not a continuous curve) and ripple later clips on the same track.
- **Beat sync**: detect the beats of an audio clip (or a video's audio) and drop a marker on each one, then cut a clip at every 1st, 2nd or 4th beat in one undoable step. Detection is a simple client-side onset and tempo estimate: it works best on music with a clear, steady beat and does not follow tempo changes, so check the markers on busy or free-tempo tracks.
- **Audio**: volume, fade in and fade out per clip, with automatic crossfades at transitions.
- **Templates**: designed title and lower-third templates (Cinematic title, Modern lower third, Bold opener) and kinetic text templates (Kinetic stack, Swipe words, Impact title), plus colour-look templates. They play on insert and can be removed in one click. The animation presets now ease in and out rather than moving linearly.
- **Voiceover**: type text (or pull it from selected captions), pick a voice and add the speech to the timeline as an audio clip. Two engines run entirely in your browser: Phonon 31M (about 46 MB, English, fast on the CPU) and Kokoro 82M (about 90 MB, more voices, speed control). Models download once on first use and are cached. Speech is synthetic; label it as such where required.
- **Folder sync** (Chrome, Edge and other Chromium browsers): pick a folder and LibreCut mirrors every project and its media there automatically, so a cleared browser or a full quota no longer loses your work. Missing media is restored from the folder when you open a project, and "Restore projects from folder" brings back whole projects. Sync is one-way (browser to folder) and off by default.
- **Animated captions**: generate subtitles from speech in your browser, then pick a short-form style (Pop, Highlight, Neon, Clean box) with a few words per caption that pop in on screen. The Karaoke styles highlight each word as it is spoken, and Word pop shows one word at a time; both use Whisper word timestamps where the model supports them and otherwise estimate word timing within each phrase.
- **Vertical video**: a 9:16 canvas preset under Settings for TikTok, Reels and Shorts.
- **Installable**: add LibreCut to your desktop from the browser (PWA). A Tauri desktop app with auto-update is in the repo (`apps/tauri`) but not yet released; see `docs/desktop-packaging.md`.
- **Private by design**: editing and export happen locally in your browser using WebAssembly and your GPU.

## Why?

- **Privacy**: your videos stay on your device.
- **Free**: the basic features of popular editors are increasingly paywalled. Here they are not.
- **Simple**: an editor people can pick up in minutes.

LibreCut is a fork of [OpenCut](https://github.com/OpenCut-app/OpenCut) (MIT). It adds the transitions, colour grading, effects, text and animation presets above, a static-export build, and a Cloudflare deploy (see [`deploy/README.md`](deploy/README.md)).

## Project Structure

- `apps/web/`: Next.js web application
- `apps/desktop/`: Native desktop app built with GPUI (in progress)
- `rust/`: Platform-agnostic core: GPU compositor, effects, masks, and WASM bindings. We're actively migrating business logic here from TypeScript.
- `docs/`: Architecture and subsystem documentation

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/docs/installation)
- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/install/)

> **Note:** Docker is optional but recommended for running the local database and Redis. If you only want to work on frontend features, you can skip it.

### Setup

1. Fork and clone the repository

2. Copy the environment file:

   ```bash
   # Unix/Linux/Mac
   cp apps/web/.env.example apps/web/.env.local

   # Windows PowerShell
   Copy-Item apps/web/.env.example apps/web/.env.local
   ```

3. Start the database and Redis:

   ```bash
   docker compose up -d db redis serverless-redis-http
   ```

4. Install dependencies and start the dev server:

   ```bash
   bun install
   bun dev:web
   ```

The application will be available at [http://localhost:3000](http://localhost:3000).

The `.env.example` has sensible defaults that match the Docker Compose config — it should work out of the box.

### Desktop setup

Desktop is opt-in. If you're only working on the web app, skip this entirely.

If you want to get ready for `apps/desktop`, see [`apps/desktop/README.md`](apps/desktop/README.md). It's a two-step setup: Rust toolchain first, then desktop native dependencies.

### Local WASM development

Only needed if you're editing `rust/wasm` and want the web app to use your local build instead of the published package.

**Prerequisites** — install these once before anything else:

```bash
# Rust toolchain
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# build the WASM package
cargo install wasm-pack

# reruns the build on file changes, used by bun dev:wasm
cargo install cargo-watch
```

1. Build the package once from the repo root:

   ```bash
   bun run build:wasm
   ```

2. Register the generated package for linking:

   ```bash
   cd rust/wasm/pkg
   bun link
   ```

3. Link `apps/web` to the local package:

   ```bash
   cd apps/web
   bun link opencut-wasm
   ```

4. Rebuild on changes while you work:

   ```bash
   bun dev:wasm
   ```

To switch `apps/web` back to the published package, run:

```bash
cd apps/web
bun add opencut-wasm
```

### Self-Hosting with Docker

To run everything (including a production build of the app) in Docker:

```bash
docker compose up -d
```

The app will be available at [http://localhost:3100](http://localhost:3100).

## Contributing

We welcome contributions! While we're actively developing and refactoring certain areas, there are plenty of opportunities to contribute effectively.

**Good places to help:** new transitions, effects and text presets, timeline polish, performance, bug fixes, and testing exports on different browsers.

See our [Contributing Guide](.github/CONTRIBUTING.md) for detailed setup instructions, development guidelines, and complete focus area guidance.

**Quick start for contributors:**

- Fork the repo and clone locally
- Follow the setup instructions in CONTRIBUTING.md
- Working on `apps/desktop`? See [`apps/desktop/README.md`](apps/desktop/README.md) for setup
- Create a feature branch and submit a PR

## License

[MIT LICENSE](LICENSE)
