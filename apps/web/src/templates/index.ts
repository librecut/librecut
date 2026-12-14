import type { PresetKey } from "@/animation/presets";

type Params = Record<string, string | number | boolean>;
/** A preset id from the Animations tab, or custom keys (offsets authored for a 1920x1080 canvas). */
export type TemplateAnimation = string | { keys: PresetKey[]; ease?: [number, number, number, number] };

interface Placed {
	/** Position as a fraction of the canvas: x of its width, y of its height (0 = centre). */
	x?: number;
	y?: number;
	/** Seconds after the template's start. */
	at?: number;
	duration: number;
	animations?: TemplateAnimation[];
}

export type TemplateItem =
	| (Placed & {
			kind: "text";
			name: string;
			content: string;
			params: Params;
	  })
	| (Placed & {
			kind: "graphic";
			name: string;
			definitionId: "rectangle" | "ellipse";
			params: Params;
			/** Size as a fraction of the canvas width / height. */
			w: number;
			h: number;
	  })
	| (Placed & {
			kind: "effect";
			effectType: string;
			params?: Params;
	  });

export interface Template {
	id: string;
	label: string;
	description: string;
	group: "Designs" | "Looks";
	/** CSS background for the card. */
	swatch: string;
	items: TemplateItem[];
}

const box = (color: string, radius = 6) => ({
	"background.enabled": true,
	"background.color": color,
	"background.cornerRadius": radius,
});

const k = (
	path: PresetKey["path"],
	at: number,
	mode: PresetKey["mode"],
	value: number,
	fromEnd = false,
): PresetKey => ({ path, at, mode, value, fromEnd });

const fadeIn = (end = 0.6): TemplateAnimation => ({
	keys: [k("opacity", 0, "set", 0), k("opacity", end, "mul", 1)],
});
const fadeOut = (len = 0.5): TemplateAnimation => ({
	keys: [k("opacity", len, "mul", 1, true), k("opacity", 0, "set", 0, true)],
});
const slideX = (from: number, len = 0.6): TemplateAnimation => ({
	keys: [k("transform.positionX", 0, "add", from), k("transform.positionX", len, "add", 0)],
});
const slideOutX = (to: number, len = 0.5): TemplateAnimation => ({
	keys: [k("transform.positionX", len, "add", 0, true), k("transform.positionX", 0, "add", to, true)],
});
const slideY = (from: number, len = 0.6): TemplateAnimation => ({
	keys: [k("transform.positionY", 0, "add", from), k("transform.positionY", len, "add", 0)],
});
const slideOutY = (to: number, len = 0.5): TemplateAnimation => ({
	keys: [k("transform.positionY", len, "add", 0, true), k("transform.positionY", 0, "add", to, true)],
});
const growX = (len = 0.8): TemplateAnimation => ({
	keys: [k("transform.scaleX", 0, "mul", 0), k("transform.scaleX", len, "mul", 1)],
});
const slowZoom = (to = 1.08): TemplateAnimation => ({
	keys: [
		k("transform.scaleX", 0, "mul", 1),
		k("transform.scaleY", 0, "mul", 1),
		k("transform.scaleX", 0, "mul", to, true),
		k("transform.scaleY", 0, "mul", to, true),
	],
});

const OUT: [number, number, number, number] = [0, 0, 0.2, 1];
/** Word slams in: starts oversized and transparent, lands with an ease-out. */
const slam = (from = 1.9, len = 0.22): TemplateAnimation => ({
	ease: OUT,
	keys: [
		k("transform.scaleX", 0, "mul", from),
		k("transform.scaleY", 0, "mul", from),
		k("transform.scaleX", len, "mul", 1),
		k("transform.scaleY", len, "mul", 1),
		k("opacity", 0, "set", 0),
		k("opacity", len * 0.6, "mul", 1),
	],
});
const swipeX = (from: number, len = 0.35): TemplateAnimation => ({
	ease: OUT,
	keys: [k("transform.positionX", 0, "add", from), k("transform.positionX", len, "add", 0), k("opacity", 0, "set", 0), k("opacity", len * 0.5, "mul", 1)],
});

const GOLD = "#d9b46b";
const CYAN = "#22d3ee";
const PINK = "#ff2d95";

export const TEMPLATES: Template[] = [
	{
		id: "cinematic-title",
		label: "Cinematic title",
		description: "Letterbox bars, film grade, serif title with a slow zoom",
		group: "Designs",
		swatch: `linear-gradient(180deg,#000 0 14%,#2a3a3a 14% 86%,#000 86%)`,
		items: [
			{ kind: "effect", effectType: "filter-cinematic", duration: 6 },
			{ kind: "graphic", name: "Letterbox top", definitionId: "rectangle", w: 1.04, h: 0.13, y: -0.435, duration: 6, params: { fill: "#000000" }, animations: [slideY(-140, 0.7), slideOutY(-140, 0.6)] },
			{ kind: "graphic", name: "Letterbox bottom", definitionId: "rectangle", w: 1.04, h: 0.13, y: 0.435, duration: 6, params: { fill: "#000000" }, animations: [slideY(140, 0.7), slideOutY(140, 0.6)] },
			{ kind: "text", name: "Kicker", content: "A LIBRECUT FILM", y: -0.12, at: 0.9, duration: 5.1, params: { fontSize: 2.6, letterSpacing: 22, color: GOLD, fontFamily: "Georgia" }, animations: [fadeIn(1), fadeOut(0.5)] },
			{ kind: "text", name: "Title", content: "THE LONG ROAD", y: -0.01, at: 0.5, duration: 5.5, params: { fontSize: 9, letterSpacing: 28, color: "#f5efe6", fontFamily: "Georgia" }, animations: [fadeIn(1.4), slowZoom(1.08), fadeOut(0.6)] },
			{ kind: "graphic", name: "Rule", definitionId: "rectangle", w: 0.16, h: 0.004, y: 0.1, at: 1.3, duration: 4.7, params: { fill: GOLD }, animations: [growX(0.9), fadeOut(0.5)] },
			{ kind: "text", name: "Subtitle", content: "Chapter One", y: 0.17, at: 1.8, duration: 4.2, params: { fontSize: 3.4, fontStyle: "italic", color: "#cfc6b4", fontFamily: "Georgia", letterSpacing: 6 }, animations: [fadeIn(1), fadeOut(0.5)] },
		],
	},
	{
		id: "modern-lower-third",
		label: "Modern lower third",
		description: "Dark panel with a cyan accent that slides in with name and role",
		group: "Designs",
		swatch: `linear-gradient(135deg,#0b1220,#1e293b)`,
		items: [
			{ kind: "graphic", name: "Panel", definitionId: "rectangle", w: 0.36, h: 0.13, x: -0.26, y: 0.335, duration: 5, params: { fill: "#0b1220e8" }, animations: [slideX(-420, 0.6), fadeIn(0.4), slideOutX(-420, 0.5)] },
			{ kind: "graphic", name: "Accent", definitionId: "rectangle", w: 0.007, h: 0.13, x: -0.437, y: 0.335, duration: 5, params: { fill: CYAN }, animations: [slideX(-420, 0.6), slideOutX(-420, 0.5)] },
			{ kind: "text", name: "Name", content: "Your Name", x: -0.415, y: 0.308, at: 0.25, duration: 4.75, params: { fontSize: 4.6, fontWeight: "bold", color: "#ffffff", textAlign: "left" }, animations: [slideX(-90, 0.6), fadeIn(0.5), fadeOut(0.4)] },
			{ kind: "text", name: "Role", content: "ROLE  ·  LOCATION", x: -0.415, y: 0.368, at: 0.4, duration: 4.6, params: { fontSize: 2.3, letterSpacing: 9, color: CYAN, textAlign: "left" }, animations: [slideX(-90, 0.6), fadeIn(0.5), fadeOut(0.4)] },
		],
	},
	{
		id: "bold-opener",
		label: "Bold opener",
		description: "Flash, glitch and RGB split on a heavy title with an episode tag",
		group: "Designs",
		swatch: `linear-gradient(135deg,#111,#3b0a2a 60%,${PINK})`,
		items: [
			{ kind: "graphic", name: "Flash", definitionId: "rectangle", w: 1.1, h: 1.1, duration: 0.4, params: { fill: "#ffffff" }, animations: [{ keys: [k("opacity", 0, "set", 0.95), k("opacity", 0.35, "set", 0)] }] },
			{ kind: "graphic", name: "Underline", definitionId: "rectangle", w: 0.42, h: 0.014, y: 0.1, at: 0.4, duration: 3.6, params: { fill: PINK }, animations: [growX(0.5), fadeOut(0.4)] },
			{ kind: "text", name: "Title", content: "NEW EPISODE", y: -0.04, at: 0.1, duration: 3.9, params: { fontSize: 14, fontWeight: "bold", letterSpacing: 12, color: "#ffffff" }, animations: ["pop-in", fadeOut(0.4)] },
			{ kind: "text", name: "Tag", content: "EPISODE 01", y: 0.22, at: 0.6, duration: 3.4, params: { fontSize: 3.8, fontWeight: "bold", letterSpacing: 9, color: "#ffffff", ...box(PINK, 4) }, animations: ["slide-up-in", fadeOut(0.4)] },
			{ kind: "effect", effectType: "glitch", params: { amount: 75 }, duration: 0.6 },
			{ kind: "effect", effectType: "rgb-split", params: { amount: 16 }, duration: 4 },
		],
	},
	{
		id: "kinetic-stack",
		label: "Kinetic stack",
		description: "Three heavy words slam in one after another",
		group: "Designs",
		swatch: "linear-gradient(135deg,#0a0a0a,#27272a)",
		items: [
			{ kind: "text", name: "Word 1", content: "MAKE", y: -0.2, at: 0, duration: 3.6, params: { fontSize: 15, fontWeight: "bold", letterSpacing: 6, color: "#ffffff" }, animations: [slam(), fadeOut(0.4)] },
			{ kind: "text", name: "Word 2", content: "IT", y: -0.01, at: 0.35, duration: 3.25, params: { fontSize: 15, fontWeight: "bold", letterSpacing: 6, color: "#ffffff" }, animations: [slam(), fadeOut(0.4)] },
			{ kind: "text", name: "Word 3", content: "MOVE", y: 0.2, at: 0.7, duration: 2.9, params: { fontSize: 15, fontWeight: "bold", letterSpacing: 6, color: "#ff9f1c" }, animations: [slam(2.4, 0.26), "shake", fadeOut(0.4)] },
		],
	},
	{
		id: "swipe-words",
		label: "Swipe words",
		description: "Boxed words swipe in from alternating sides",
		group: "Designs",
		swatch: `linear-gradient(135deg,${CYAN},#6366f1)`,
		items: [
			{ kind: "text", name: "Swipe 1", content: "SWIPE", x: -0.08, y: -0.16, at: 0, duration: 3.4, params: { fontSize: 11, fontWeight: "bold", letterSpacing: 4, color: "#0b1220", ...box("#ffffff", 8) }, animations: [swipeX(-900), fadeOut(0.4)] },
			{ kind: "text", name: "Swipe 2", content: "IN", x: 0.12, y: 0.02, at: 0.3, duration: 3.1, params: { fontSize: 11, fontWeight: "bold", letterSpacing: 4, color: "#0b1220", ...box(CYAN, 8) }, animations: [swipeX(900), fadeOut(0.4)] },
			{ kind: "text", name: "Swipe 3", content: "STYLE", x: -0.06, y: 0.2, at: 0.6, duration: 2.8, params: { fontSize: 11, fontWeight: "bold", letterSpacing: 4, color: "#ffffff", ...box("#6366f1", 8) }, animations: [swipeX(-900), fadeOut(0.4)] },
		],
	},
	{
		id: "impact-title",
		label: "Impact title",
		description: "One huge word with a flash, a hit and a shake",
		group: "Designs",
		swatch: `linear-gradient(135deg,#7f1d1d,#ef4444)`,
		items: [
			{ kind: "graphic", name: "Flash", definitionId: "rectangle", w: 1.1, h: 1.1, at: 0.15, duration: 0.3, params: { fill: "#ffffff" }, animations: [{ keys: [k("opacity", 0, "set", 0.9), k("opacity", 0.25, "set", 0)] }] },
			{ kind: "text", name: "Impact", content: "IMPACT", y: -0.02, at: 0.15, duration: 3.3, params: { fontSize: 20, fontWeight: "bold", letterSpacing: 8, color: "#ffffff" }, animations: [slam(2.6, 0.18), "shake", fadeOut(0.4)] },
			{ kind: "effect", effectType: "rgb-split", params: { amount: 14 }, at: 0.15, duration: 0.8 },
		],
	},
	{
		id: "cinematic-grade",
		label: "Cinematic grade",
		description: "Film colour grade",
		group: "Looks",
		swatch: "linear-gradient(135deg,#0f766e,#78350f)",
		items: [
			{ kind: "effect", effectType: "filter-cinematic", duration: 8 },
			{ kind: "effect", effectType: "filter-vignette", duration: 8 },
		],
	},
	{
		id: "vlog",
		label: "Vlog look",
		description: "Warm, punchy and a little sharper",
		group: "Looks",
		swatch: "linear-gradient(135deg,#f59e0b,#ea580c)",
		items: [
			{ kind: "effect", effectType: "filter-warm", duration: 8 },
			{ kind: "effect", effectType: "color-adjust", duration: 8, params: { contrast: 12, saturation: 15, sharpen: 25 } },
		],
	},
	{
		id: "retro-vhs",
		label: "Retro VHS",
		description: "Faded colours, colour fringing and film grain",
		group: "Looks",
		swatch: "linear-gradient(135deg,#7c3aed,#be185d)",
		items: [
			{ kind: "effect", effectType: "filter-vintage", duration: 8 },
			{ kind: "effect", effectType: "rgb-split", duration: 8, params: { amount: 25 } },
			{ kind: "effect", effectType: "color-adjust", duration: 8, params: { grain: 45 } },
		],
	},
];
