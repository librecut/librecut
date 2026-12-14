export type VoiceoverEngineId = "phonon" | "kokoro";

export type VoiceOption = { id: string; label: string };

export type WorkerRequest =
	| { type: "init" }
	| {
			type: "generate";
			id: number;
			chunks: string[];
			voice: string;
			speed: number;
	  }
	| { type: "cancel" };

export type WorkerResponse =
	| { type: "init-progress"; progress: number; detail?: string }
	| { type: "ready"; voices?: VoiceOption[] }
	| { type: "init-error"; error: string }
	| {
			type: "chunk";
			id: number;
			index: number;
			total: number;
			samples: Float32Array;
			sampleRate: number;
	  }
	| { type: "done"; id: number }
	| { type: "error"; id: number; error: string };
