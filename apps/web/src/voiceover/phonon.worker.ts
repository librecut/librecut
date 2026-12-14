/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- the vendored runtime ships no types; its shapes are declared above and checked by use. */
/* eslint-disable opencut/prefer-object-params -- postMessage-style helper. */
import type { VoiceOption, WorkerRequest, WorkerResponse } from "./types";

// Phonon 31M (phonon-wasm runtime, single-threaded build) in a module worker.
// The runtime glue, loader and model parts are static files under /phonon/ (see
// public/phonon/README.md and scripts/fetch-phonon.mjs).

const BASE_PATH = process.env.NEXT_PUBLIC_LIBRECUT_BASE_PATH ?? "";
const PHONON_URL = `${self.location.origin}${BASE_PATH}/phonon/`;
const MODEL_URL = process.env.NEXT_PUBLIC_PHONON_MODEL_URL ?? `${PHONON_URL}model/`;
const TEMPERATURE = 0.3;
const SEED = 4242424242424242;

type Loader = {
	startRuntime: (args: {
		distUrl: URL;
		glueName: string;
		threads: number;
		requested?: string;
		onWarning?: (message: string) => void;
	}) => Promise<{ glue: Glue }>;
	loadParts: (args: {
		runtime: Runtime;
		manifest: { parts: { bytes: number }[] };
		baseUrl: string;
		cacheName: string;
		onProgress?: (p: { done: number; total: number }) => void;
	}) => Promise<unknown>;
	fetchOk: (url: URL | string) => Promise<Response>;
	describe: (error: unknown, glue?: Glue) => string;
};

type Runtime = {
	start: (request: string) => void;
	step: () => string;
	take_audio: () => Float32Array;
	cancel: () => void;
};

type Glue = {
	Runtime: new (manifest: string) => Runtime;
	sample_rate: () => number;
	voices: () => string;
	last_panic?: () => string | undefined;
};

let runtime: Runtime | null = null;
let glue: Glue | null = null;
let sampleRate = 24000;
let loader: Loader | null = null;
let cancelled = false;

const post = (message: WorkerResponse, transfer: Transferable[] = []) =>
	self.postMessage(message, { transfer });

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const message = event.data;
	if (message.type === "init") await init();
	else if (message.type === "cancel") cancelled = true;
	else if (message.type === "generate") await generate(message);
};

async function init() {
	try {
		if (runtime) {
			post({ type: "ready", voices: readVoices() });
			return;
		}
		loader = (await import(
			/* webpackIgnore: true */ `${PHONON_URL}host/loader.js`
		)) as Loader;
		const modelUrl = MODEL_URL.endsWith("/") ? MODEL_URL : `${MODEL_URL}/`;
		const manifestText = await (
			await loader.fetchOk(new URL("manifest.json", modelUrl))
		).text();
		const started = await loader.startRuntime({
			distUrl: new URL(`${PHONON_URL}`),
			glueName: "phonon_runtime",
			threads: 1,
		});
		glue = started.glue;
		const rt = new glue.Runtime(manifestText);
		sampleRate = glue.sample_rate();
		await loader.loadParts({
			runtime: rt,
			manifest: JSON.parse(manifestText),
			baseUrl: modelUrl,
			cacheName: "librecut-phonon-parts",
			onProgress: ({ done, total }) =>
				post({
					type: "init-progress",
					progress: Math.floor((done / total) * 100),
				}),
		});
		runtime = rt;
		post({ type: "ready", voices: readVoices() });
	} catch (error) {
		post({ type: "init-error", error: describeError(error) });
	}
}

function readVoices(): VoiceOption[] {
	const parsed = JSON.parse(glue!.voices()) as { id: string; label: string }[];
	return parsed.map((voice) => ({ id: voice.id, label: voice.label }));
}

function describeError(error: unknown): string {
	return loader ? loader.describe(error, glue ?? undefined) : String(error);
}

async function generate({
	id,
	chunks,
	voice,
}: Extract<WorkerRequest, { type: "generate" }>) {
	if (!runtime) {
		post({ type: "error", id, error: "Model not loaded" });
		return;
	}
	cancelled = false;
	try {
		for (const [index, text] of chunks.entries()) {
			if (cancelled) return;
			const samples = await synthesizeChunk({ text, voice });
			if (cancelled) return;
			post(
				{ type: "chunk", id, index, total: chunks.length, samples, sampleRate },
				[samples.buffer],
			);
		}
		post({ type: "done", id });
	} catch (error) {
		post({ type: "error", id, error: describeError(error) });
	}
}

async function synthesizeChunk({
	text,
	voice,
}: {
	text: string;
	voice: string;
}): Promise<Float32Array> {
	const rt = runtime!;
	rt.start(
		JSON.stringify({ text, voice, temperature: TEMPERATURE, seed: SEED }),
	);
	const parts: Float32Array[] = [];
	let length = 0;
	for (;;) {
		if (cancelled) {
			rt.cancel();
			break;
		}
		const progress = JSON.parse(rt.step()) as { done: boolean };
		const samples = rt.take_audio();
		if (samples.length) {
			const copy = samples.slice();
			parts.push(copy);
			length += copy.length;
		}
		if (progress.done) break;
		// Let a cancel message through between 80 ms frames.
		await new Promise<void>((resolve) => setTimeout(resolve, 0));
	}
	const out = new Float32Array(length);
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}
