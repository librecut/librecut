import type { EffectDefinition } from "@/effects/types";

export const CHROMA_KEY_SHADER = "chroma-key";
export const STYLIZE_SHADER = "stylize";

function readNumber(
	params: Record<string, unknown>,
	key: string,
	fallback: number,
): number {
	const raw = params[key];
	const value = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
	return Number.isFinite(value) ? value : fallback;
}

/** "#rrggbb" (or "#rgb") to 0..1 channels; anything unreadable falls back to green. */
function hexToRgb(value: unknown): [number, number, number] {
	const text = typeof value === "string" ? value.trim() : "";
	const match = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text);
	if (!match) return [0, 1, 0];
	let hex = match[1];
	if (hex.length === 3) {
		hex = [...hex].map((char) => char + char).join("");
	}
	return [
		Number.parseInt(hex.slice(0, 2), 16) / 255,
		Number.parseInt(hex.slice(2, 4), 16) / 255,
		Number.parseInt(hex.slice(4, 6), 16) / 255,
	];
}

/** Green-screen style key: removes a colour and pulls its cast out of the edges. */
export const chromaKeyEffect: EffectDefinition = {
	type: "chroma-key",
	name: "Chroma key",
	keywords: ["green screen", "chroma", "key", "remove background", "greenscreen", "blue screen"],
	params: [
		{
			key: "color",
			label: "Key colour",
			type: "color",
			default: "#00ff00",
		},
		{
			key: "similarity",
			label: "Similarity",
			type: "number",
			default: 40,
			min: 0,
			max: 100,
			step: 1,
		},
		{
			key: "smoothness",
			label: "Edge softness",
			type: "number",
			default: 20,
			min: 0,
			max: 100,
			step: 1,
		},
		{
			key: "spill",
			label: "Spill removal",
			type: "number",
			default: 50,
			min: 0,
			max: 100,
			step: 1,
		},
	],
	renderer: {
		passes: [
			{
				shader: CHROMA_KEY_SHADER,
				uniforms: ({ effectParams }) => {
					const [r, g, b] = hexToRgb(effectParams.color);
					return {
						u_basic: [
							r,
							g,
							b,
							(readNumber(effectParams, "similarity", 40) / 100) * 0.45,
						],
						u_tone: [
							Math.max(
								(readNumber(effectParams, "smoothness", 20) / 100) * 0.3,
								0.002,
							),
							readNumber(effectParams, "spill", 50) / 100,
							0,
							0,
						],
					};
				},
			},
		],
	},
};

function stylizeEffect({
	type,
	name,
	keywords,
	mode,
	amount,
	label = "Amount",
	hasAmount = true,
}: {
	type: string;
	name: string;
	keywords: string[];
	mode: number;
	amount: number;
	label?: string;
	hasAmount?: boolean;
}): EffectDefinition {
	return {
		type,
		name,
		keywords,
		params: hasAmount
			? [
					{
						key: "amount",
						label,
						type: "number",
						default: amount,
						min: 0,
						max: 100,
						step: 1,
					},
				]
			: [],
		renderer: {
			passes: [
				{
					shader: STYLIZE_SHADER,
					uniforms: ({ effectParams }) => ({
						u_basic: [
							mode,
							hasAmount ? readNumber(effectParams, "amount", amount) / 100 : 1,
							7.3,
							0,
						],
					}),
				},
			],
		},
	};
}

export const stylizeEffects: EffectDefinition[] = [
	stylizeEffect({ type: "pixelate", name: "Pixelate", keywords: ["mosaic", "pixel", "8bit"], mode: 0, amount: 35, label: "Block size" }),
	stylizeEffect({ type: "rgb-split", name: "RGB split", keywords: ["chromatic", "aberration", "glitch", "split"], mode: 1, amount: 40 }),
	stylizeEffect({ type: "glitch", name: "Glitch", keywords: ["digital", "distort", "vhs", "error"], mode: 5, amount: 60 }),
	stylizeEffect({ type: "wave", name: "Wave", keywords: ["ripple", "wobble", "water"], mode: 6, amount: 60 }),
	stylizeEffect({ type: "mirror-horizontal", name: "Mirror left-right", keywords: ["mirror", "flip", "symmetry"], mode: 2, amount: 100, hasAmount: false }),
	stylizeEffect({ type: "mirror-vertical", name: "Mirror top-bottom", keywords: ["mirror", "flip", "symmetry"], mode: 3, amount: 100, hasAmount: false }),
	stylizeEffect({ type: "invert", name: "Invert", keywords: ["negative", "opposite"], mode: 4, amount: 100 }),
	stylizeEffect({ type: "posterize", name: "Posterize", keywords: ["poster", "bands", "flat"], mode: 7, amount: 55, label: "Strength" }),
	stylizeEffect({ type: "sketch", name: "Sketch", keywords: ["outline", "edges", "drawing", "line art"], mode: 8, amount: 100, label: "Strength" }),
	stylizeEffect({ type: "zoom-blur", name: "Zoom blur", keywords: ["radial", "speed", "burst"], mode: 9, amount: 60 }),
];
