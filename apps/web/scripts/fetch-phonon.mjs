// Downloads the Phonon 31M model bundle (Apache-2.0, gradium/phonon-31m-en, packaged by
// fusor-rs/phonon-wasm) into public/phonon/model so the Voiceover tab works without a third
// party at run time. The bundle's single 46 MB tensor part is verified (BLAKE3) and re-split
// at tensor boundaries into parts under Cloudflare's 25 MiB static-asset limit. The result is
// git-ignored; run automatically before dev and build.
//
//   PHONON_MODEL_SOURCE=<url>  override the bundle location (default: the phonon-wasm site)
//   PHONON_SKIP_FETCH=1        skip (the tab then reports the model as unavailable)
//
// A failure only warns: the rest of the editor builds fine without it.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { blake3 } from "@noble/hashes/blake3";
import { bytesToHex } from "@noble/hashes/utils";

const SOURCE = (process.env.PHONON_MODEL_SOURCE ?? "https://phonon-wasm.fusor.build/model/").replace(/\/?$/, "/");
const OUT = join(import.meta.dirname, "..", "public", "phonon", "model");
const MAX_PART_BYTES = 20 * 1024 * 1024;
const ALIGN = 16;
const STAMP = "split-v1";

/** Splits `manifest` (one big tensor part + blobs) into parts of at most `maxBytes`. */
export function planSplit({ manifest, maxBytes = MAX_PART_BYTES }) {
	const tensorPartIndexes = [...new Set(Object.values(manifest.tensors).map((t) => t.part))];
	if (tensorPartIndexes.length !== 1) throw new Error("expected one tensor part");
	const source = tensorPartIndexes[0];
	const total = manifest.parts[source].bytes;
	const entries = Object.entries(manifest.tensors)
		.map(([name, tensor]) => ({ name, offset: tensor.offset }))
		.sort((a, b) => a.offset - b.offset);
	// Candidate cut points are tensor starts (aligned, so tensor alignment is preserved).
	const starts = [...new Set(entries.map((e) => e.offset))].filter((o) => o % ALIGN === 0);
	const cuts = [0];
	let last = 0;
	for (let i = 0; i < starts.length; i++) {
		const next = starts[i + 1] ?? total;
		if (next - last > maxBytes && starts[i] > last) {
			cuts.push(starts[i]);
			last = starts[i];
		}
	}
	if (total - last > maxBytes) throw new Error("a tensor is larger than the part limit");
	cuts.push(total);
	return { source, ranges: cuts.slice(0, -1).map((start, i) => ({ start, end: cuts[i + 1] })) };
}

async function download(url) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
	return new Uint8Array(await response.arrayBuffer());
}

async function main() {
	if (process.env.PHONON_SKIP_FETCH === "1") return console.log("[phonon] skipped (PHONON_SKIP_FETCH=1)");
	const stampFile = join(OUT, ".stamp");
	const stamp = `${STAMP} ${SOURCE}`;
	if (existsSync(join(OUT, "manifest.json")) && existsSync(stampFile) && readFileSync(stampFile, "utf8") === stamp) {
		return console.log("[phonon] model bundle already present");
	}
	console.log(`[phonon] fetching model bundle from ${SOURCE}`);
	const manifest = JSON.parse(new TextDecoder().decode(await download(`${SOURCE}manifest.json`)));
	const { source, ranges } = planSplit({ manifest });
	const sourcePart = manifest.parts[source];
	const bytes = await download(new URL(sourcePart.file, SOURCE).href);
	if (bytes.length !== sourcePart.bytes) throw new Error("tensor part has the wrong size");
	if (bytesToHex(blake3(bytes)) !== sourcePart.blake3) throw new Error("tensor part failed its BLAKE3 check");

	mkdirSync(join(OUT, "parts"), { recursive: true });
	for (const name of readdirSync(join(OUT, "parts"))) unlinkSync(join(OUT, "parts", name));

	const newParts = ranges.map(({ start, end }) => {
		const slice = bytes.subarray(start, end);
		const hash = bytesToHex(blake3(slice));
		const file = `parts/${hash}.bin`;
		writeFileSync(join(OUT, file), slice);
		return { file, bytes: slice.length, blake3: hash };
	});
	// Other parts (the tokenizer) follow the tensor parts and keep their names.
	const otherParts = [];
	for (const [index, part] of manifest.parts.entries()) {
		if (index === source) continue;
		writeFileSync(join(OUT, part.file), await download(new URL(part.file, SOURCE).href));
		otherParts.push({ ...part });
	}
	for (const tensor of Object.values(manifest.tensors)) {
		const i = ranges.findIndex(({ start, end }) => tensor.offset >= start && tensor.offset < end);
		tensor.part = i;
		tensor.offset -= ranges[i].start;
	}
	manifest.parts = [...newParts, ...otherParts];
	writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest));
	writeFileSync(stampFile, stamp);
	console.log(`[phonon] wrote ${newParts.length} tensor parts (${ranges.map((r) => ((r.end - r.start) / 1048576).toFixed(1)).join(", ")} MiB)`);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
	main().catch((error) => console.warn(`[phonon] model bundle not fetched: ${error.message}`));
}
