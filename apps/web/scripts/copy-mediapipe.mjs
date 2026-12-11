// Copies the MediaPipe wasm runtime (Apache-2.0) from node_modules into
// public/mediapipe/wasm so background removal works offline / in the desktop
// app. The copies are git-ignored; run automatically before dev and build.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const pkgDir = join(import.meta.dirname, "..", "node_modules", "@mediapipe", "tasks-vision");
const target = join(import.meta.dirname, "..", "public", "mediapipe", "wasm");
mkdirSync(target, { recursive: true });
for (const name of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
	const from = join(pkgDir, "wasm", name);
	if (!existsSync(from)) throw new Error(`Missing ${from}`);
	cpSync(from, join(target, name));
}
