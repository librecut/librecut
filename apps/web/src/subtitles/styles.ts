import type { PresetKey } from "@/animation/presets";
import type { SubtitleStyleOverrides } from "./types";

export interface CaptionAnimation {
	keys: PresetKey[];
}

export interface CaptionStyle {
	id: string;
	label: string;
	description: string;
	/** Words shown at a time, unless the user changes it. */
	wordsPerCaption: number;
	/** Shortest time a caption stays on screen. */
	minDuration: number;
	style?: SubtitleStyleOverrides;
	animation?: CaptionAnimation;
	/** Time captions from per-word timestamps instead of splitting segments evenly. */
	wordTimed?: boolean;
	/**
	 * Highlight the spoken word by layering a second text element over it.
	 * `style` overrides the base line's style for that word only.
	 */
	karaoke?: {
		style: SubtitleStyleOverrides;
		animation?: CaptionAnimation;
	};
}

const key = (
	path: PresetKey["path"],
	at: number,
	mode: PresetKey["mode"],
	value: number,
): PresetKey => ({ path, at, mode, value });

/** Scale up with a small overshoot, like short-form video captions. */
const POP: CaptionAnimation = {
	keys: [
		key("opacity", 0, "set", 0),
		key("opacity", 0.08, "mul", 1),
		key("transform.scaleX", 0, "mul", 0.6),
		key("transform.scaleY", 0, "mul", 0.6),
		key("transform.scaleX", 0.12, "mul", 1.1),
		key("transform.scaleY", 0.12, "mul", 1.1),
		key("transform.scaleX", 0.22, "mul", 1),
		key("transform.scaleY", 0.22, "mul", 1),
	],
};

const FADE: CaptionAnimation = {
	keys: [key("opacity", 0, "set", 0), key("opacity", 0.18, "mul", 1)],
};

/** Quick punch on the highlighted word. */
const WORD_PUNCH: CaptionAnimation = {
	keys: [
		key("transform.scaleX", 0, "mul", 1),
		key("transform.scaleY", 0, "mul", 1),
		key("transform.scaleX", 0.07, "mul", 1.15),
		key("transform.scaleY", 0.07, "mul", 1.15),
		key("transform.scaleX", 0.16, "mul", 1.08),
		key("transform.scaleY", 0.16, "mul", 1.08),
	],
};

const LOWER = { verticalAlign: "bottom", marginVerticalRatio: 0.22 } as const;

export const CAPTION_STYLES: CaptionStyle[] = [
	{
		id: "classic",
		label: "Classic",
		description: "Plain white subtitles at the bottom",
		wordsPerCaption: 3,
		minDuration: 0.8,
	},
	{
		id: "pop",
		label: "Pop",
		description: "Big bold words that pop in, TikTok style",
		wordsPerCaption: 2,
		minDuration: 0.3,
		style: { fontSize: 8, fontWeight: "bold", color: "#ffffff", placement: LOWER },
		animation: POP,
	},
	{
		id: "highlight",
		label: "Highlight",
		description: "Black text on a yellow marker box",
		wordsPerCaption: 2,
		minDuration: 0.3,
		style: {
			fontSize: 7,
			fontWeight: "bold",
			color: "#111111",
			background: { enabled: true, color: "#ffd60a", cornerRadius: 10 },
			placement: LOWER,
		},
		animation: POP,
	},
	{
		id: "neon",
		label: "Neon",
		description: "Glowing cyan words",
		wordsPerCaption: 2,
		minDuration: 0.3,
		style: { fontSize: 8, fontWeight: "bold", color: "#22d3ee", placement: LOWER },
		animation: POP,
	},
	{
		id: "box",
		label: "Clean box",
		description: "White text on a soft dark box",
		wordsPerCaption: 4,
		minDuration: 0.6,
		style: {
			fontSize: 6,
			fontWeight: "bold",
			color: "#ffffff",
			background: { enabled: true, color: "#000000b3", cornerRadius: 8 },
			placement: LOWER,
		},
		animation: FADE,
	},
	{
		id: "karaoke",
		label: "Karaoke",
		description: "Short lines, the spoken word lights up yellow",
		wordsPerCaption: 4,
		minDuration: 0.4,
		wordTimed: true,
		style: { fontSize: 7, fontWeight: "bold", color: "#ffffff", placement: LOWER },
		animation: FADE,
		karaoke: { style: { color: "#ffd60a" }, animation: WORD_PUNCH },
	},
	{
		id: "karaoke-box",
		label: "Karaoke box",
		description: "Short lines, the spoken word gets a yellow marker box",
		wordsPerCaption: 4,
		minDuration: 0.4,
		wordTimed: true,
		style: { fontSize: 7, fontWeight: "bold", color: "#ffffff", placement: LOWER },
		animation: FADE,
		karaoke: {
			style: {
				color: "#111111",
				background: { enabled: true, color: "#ffd60a", cornerRadius: 30 },
			},
			animation: WORD_PUNCH,
		},
	},
	{
		id: "word-pop",
		label: "Word pop",
		description: "One big word at a time, timed to speech",
		wordsPerCaption: 1,
		minDuration: 0.2,
		wordTimed: true,
		style: { fontSize: 11, fontWeight: "bold", color: "#ffffff", placement: LOWER },
		animation: POP,
	},
];

export function getCaptionStyle({ id }: { id: string }): CaptionStyle {
	return CAPTION_STYLES.find((style) => style.id === id) ?? CAPTION_STYLES[0];
}
