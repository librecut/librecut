/* eslint-disable opencut/prefer-object-params -- postMessage-style helper. */
/* eslint-disable @typescript-eslint/no-unsafe-type-assertion -- voice ids come from the UI's fixed list. */
import { KokoroTTS } from "kokoro-js";
import type { WorkerRequest, WorkerResponse } from "./types";

// Kokoro-82M (q8, WASM) via kokoro-js / transformers.js, downloaded from the
// Hugging Face hub on first use and cached by the browser.

type KokoroVoice = NonNullable<Parameters<KokoroTTS["generate"]>[1]>["voice"];

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";

let tts: KokoroTTS | null = null;
let cancelled = false;
let lastReportedProgress = -1;
const fileBytes = new Map<string, { loaded: number; total: number }>();

const post = (message: WorkerResponse, transfer: Transferable[] = []) =>
	self.postMessage(message, { transfer });

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const message = event.data;
	if (message.type === "init") await init();
	else if (message.type === "cancel") cancelled = true;
	else if (message.type === "generate") await generate(message);
};

async function init() {
	if (tts) {
		post({ type: "ready" });
		return;
	}
	lastReportedProgress = -1;
	fileBytes.clear();
	try {
		tts = await KokoroTTS.from_pretrained(MODEL_ID, {
			dtype: "q8",
			device: "wasm",
			progress_callback: (info: {
				status?: string;
				file?: string;
				loaded?: number;
				total?: number;
			}) => {
				const file = info.file;
				if (!file) return;
				if (info.status === "progress" && (info.total ?? 0) > 0) {
					fileBytes.set(file, { loaded: info.loaded ?? 0, total: info.total ?? 0 });
				} else if (info.status === "done") {
					const existing = fileBytes.get(file);
					if (existing) fileBytes.set(file, { loaded: existing.total, total: existing.total });
				}
				let loaded = 0;
				let total = 0;
				for (const entry of fileBytes.values()) {
					loaded += entry.loaded;
					total += entry.total;
				}
				if (total === 0) return;
				const progress = Math.floor((loaded / total) * 100);
				if (progress !== lastReportedProgress) {
					lastReportedProgress = progress;
					post({ type: "init-progress", progress });
				}
			},
		});
		post({ type: "ready" });
	} catch (error) {
		post({
			type: "init-error",
			error: error instanceof Error ? error.message : "Failed to load model",
		});
	}
}

async function generate({
	id,
	chunks,
	voice,
	speed,
}: Extract<WorkerRequest, { type: "generate" }>) {
	if (!tts) {
		post({ type: "error", id, error: "Model not loaded" });
		return;
	}
	cancelled = false;
	try {
		for (const [index, text] of chunks.entries()) {
			if (cancelled) return;
			const audio = await tts.generate(text, {
				voice: voice as KokoroVoice,
				speed,
			});
			if (cancelled) return;
			const samples = audio.audio.slice();
			post(
				{
					type: "chunk",
					id,
					index,
					total: chunks.length,
					samples,
					sampleRate: audio.sampling_rate,
				},
				[samples.buffer],
			);
		}
		post({ type: "done", id });
	} catch (error) {
		post({
			type: "error",
			id,
			error: error instanceof Error ? error.message : "Speech generation failed",
		});
	}
}
