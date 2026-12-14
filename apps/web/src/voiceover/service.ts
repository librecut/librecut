import { chunkText } from "./chunk-text";
import { CHUNK_GAP_SECONDS } from "./engines";
import type {
	VoiceOption,
	VoiceoverEngineId,
	WorkerRequest,
	WorkerResponse,
} from "./types";
import { joinAudioChunks } from "./wav";

export class VoiceoverCancelledError extends Error {
	constructor() {
		super("Voiceover cancelled");
	}
}

export type SynthesizedSpeech = { samples: Float32Array; sampleRate: number };

type EngineState = {
	worker: Worker;
	ready: Promise<VoiceOption[] | undefined> | null;
	onProgress: ((progress: number) => void) | null;
};

export function getUnsupportedReason({
	engine,
}: {
	engine: VoiceoverEngineId;
}): string | null {
	if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
		return "This browser can't run the voiceover models (Web Workers and WebAssembly are required).";
	}
	if (engine === "phonon" && !supportsWasmSimd()) {
		return "Phonon needs WebAssembly SIMD, which this browser doesn't support. Try Kokoro or a current Chrome, Edge, Firefox or Safari.";
	}
	return null;
}

// Smallest module using a v128 instruction.
const SIMD_PROBE = new Uint8Array([
	0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
	0, 65, 0, 253, 15, 253, 98, 11,
]);

function supportsWasmSimd(): boolean {
	try {
		return WebAssembly.validate(SIMD_PROBE);
	} catch {
		return false;
	}
}

function createWorker({ engine }: { engine: VoiceoverEngineId }): Worker {
	return engine === "phonon"
		? new Worker(new URL("./phonon.worker.ts", import.meta.url), {
				type: "module",
			})
		: new Worker(new URL("./kokoro.worker.ts", import.meta.url), {
				type: "module",
			});
}

class VoiceoverService {
	private engines = new Map<VoiceoverEngineId, EngineState>();
	private nextId = 1;
	private activeJob: { engine: VoiceoverEngineId; reject: (e: Error) => void } | null = null;

	private state({ engine }: { engine: VoiceoverEngineId }): EngineState {
		let state = this.engines.get(engine);
		if (!state) {
			state = { worker: createWorker({ engine }), ready: null, onProgress: null };
			this.engines.set(engine, state);
		}
		return state;
	}

	/** Loads the engine's model (cached after the first time). Resolves with extra voices, if any. */
	loadEngine({
		engine,
		onProgress,
	}: {
		engine: VoiceoverEngineId;
		onProgress?: (progress: number) => void;
	}): Promise<VoiceOption[] | undefined> {
		const reason = getUnsupportedReason({ engine });
		if (reason) return Promise.reject(new Error(reason));
		const state = this.state({ engine });
		state.onProgress = onProgress ?? null;
		if (state.ready) return state.ready;
		const ready = new Promise<VoiceOption[] | undefined>((resolve, reject) => {
			state.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
				const message = event.data;
				if (message.type === "init-progress") state.onProgress?.(message.progress);
				else if (message.type === "ready") resolve(message.voices);
				else if (message.type === "init-error") reject(new Error(message.error));
			};
			state.worker.onerror = (event) =>
				reject(new Error(event.message || "The voiceover worker failed"));
			state.worker.postMessage({ type: "init" } satisfies WorkerRequest);
		});
		state.ready = ready;
		// Allow a retry after a failed load.
		ready.catch(() => {
			state.worker.terminate();
			this.engines.delete(engine);
		});
		return ready;
	}

	async synthesize({
		engine,
		text,
		voice,
		speed,
		onProgress,
	}: {
		engine: VoiceoverEngineId;
		text: string;
		voice: string;
		speed: number;
		onProgress?: (fraction: number) => void;
	}): Promise<SynthesizedSpeech> {
		const chunks = chunkText({ text });
		if (chunks.length === 0) throw new Error("Enter some text to speak");
		await this.loadEngine({ engine });
		const state = this.state({ engine });
		const id = this.nextId++;
		return new Promise<SynthesizedSpeech>((resolve, reject) => {
			this.activeJob = { engine, reject };
			const parts: Float32Array[] = [];
			let sampleRate = 24000;
			state.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
				const message = event.data;
				if (!("id" in message) || message.id !== id) return;
				if (message.type === "chunk") {
					parts.push(message.samples);
					sampleRate = message.sampleRate;
					onProgress?.((message.index + 1) / message.total);
				} else if (message.type === "done") {
					this.activeJob = null;
					resolve({
						samples: joinAudioChunks({
							chunks: parts,
							sampleRate,
							gapSeconds: CHUNK_GAP_SECONDS,
						}),
						sampleRate,
					});
				} else if (message.type === "error") {
					this.activeJob = null;
					reject(new Error(message.error));
				}
			};
			state.worker.postMessage({
				type: "generate",
				id,
				chunks,
				voice,
				speed,
			} satisfies WorkerRequest);
		});
	}

	cancel(): void {
		const job = this.activeJob;
		if (!job) return;
		this.activeJob = null;
		this.engines
			.get(job.engine)
			?.worker.postMessage({ type: "cancel" } satisfies WorkerRequest);
		job.reject(new VoiceoverCancelledError());
	}
}

export const voiceoverService = new VoiceoverService();
