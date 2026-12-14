import type { VoiceOption, VoiceoverEngineId } from "./types";

export const PHONON_SAMPLE_RATE = 24000;

export type VoiceoverEngine = {
	id: VoiceoverEngineId;
	label: string;
	description: string;
	voices: VoiceOption[];
	defaultVoice: string;
	supportsSpeed: boolean;
};

/** Voice ids are reported by the Phonon runtime itself; this list is the fallback until it loads. */
export const PHONON_VOICES: VoiceOption[] = [
	{ id: "default", label: "Default" },
];

export const KOKORO_VOICES: VoiceOption[] = [
	{ id: "af_heart", label: "Heart (US, female)" },
	{ id: "af_bella", label: "Bella (US, female)" },
	{ id: "af_nicole", label: "Nicole (US, female)" },
	{ id: "af_sarah", label: "Sarah (US, female)" },
	{ id: "af_sky", label: "Sky (US, female)" },
	{ id: "am_adam", label: "Adam (US, male)" },
	{ id: "am_michael", label: "Michael (US, male)" },
	{ id: "bf_emma", label: "Emma (UK, female)" },
	{ id: "bf_isabella", label: "Isabella (UK, female)" },
	{ id: "bm_george", label: "George (UK, male)" },
	{ id: "bm_lewis", label: "Lewis (UK, male)" },
];

export const VOICEOVER_ENGINES: Record<VoiceoverEngineId, VoiceoverEngine> = {
	phonon: {
		id: "phonon",
		label: "Phonon 31M",
		description: "Fast, 46 MB model on the CPU, English.",
		voices: PHONON_VOICES,
		defaultVoice: "default",
		supportsSpeed: false,
	},
	kokoro: {
		id: "kokoro",
		label: "Kokoro 82M",
		description: "Natural voices, ~90 MB model downloaded once from Hugging Face.",
		voices: KOKORO_VOICES,
		defaultVoice: "af_heart",
		supportsSpeed: true,
	},
};

/** Seconds of silence put between synthesised text chunks. */
export const CHUNK_GAP_SECONDS = 0.12;
