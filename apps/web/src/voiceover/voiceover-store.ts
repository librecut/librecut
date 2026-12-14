import { create } from "zustand";
import { VOICEOVER_ENGINES } from "./engines";
import type { VoiceOption, VoiceoverEngineId } from "./types";

type VoiceoverState = {
	text: string;
	engine: VoiceoverEngineId;
	voices: Partial<Record<VoiceoverEngineId, string>>;
	/** Voice lists reported by an engine once it has loaded (Phonon). */
	loadedVoices: Partial<Record<VoiceoverEngineId, VoiceOption[]>>;
	speed: number;
	setText: (text: string) => void;
	setEngine: (engine: VoiceoverEngineId) => void;
	setVoice: (args: { engine: VoiceoverEngineId; voice: string }) => void;
	setLoadedVoices: (args: {
		engine: VoiceoverEngineId;
		voices: VoiceOption[];
	}) => void;
	setSpeed: (speed: number) => void;
};

/** Keeps the panel's inputs when the sidebar tab is switched away and back. */
export const useVoiceoverStore = create<VoiceoverState>((set) => ({
	text: "",
	engine: "kokoro",
	voices: {},
	loadedVoices: {},
	speed: 1,
	setText: (text) => set({ text }),
	setEngine: (engine) => set({ engine }),
	setVoice: ({ engine, voice }) =>
		set((state) => ({ voices: { ...state.voices, [engine]: voice } })),
	setLoadedVoices: ({ engine, voices }) =>
		set((state) => ({
			loadedVoices: { ...state.loadedVoices, [engine]: voices },
		})),
	setSpeed: (speed) => set({ speed }),
}));

export function getEngineVoices({
	engine,
	loadedVoices,
}: {
	engine: VoiceoverEngineId;
	loadedVoices: Partial<Record<VoiceoverEngineId, VoiceOption[]>>;
}): VoiceOption[] {
	return loadedVoices[engine] ?? VOICEOVER_ENGINES[engine].voices;
}
