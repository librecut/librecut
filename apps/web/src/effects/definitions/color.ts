import type { EffectDefinition } from "@/effects/types";

export const COLOR_GRADE_SHADER = "color-grade";

/** The look controls, each in -1..1 (0..1 for the finishing ones). */
export interface ColorLook {
	brightness: number;
	contrast: number;
	saturation: number;
	/** Degrees. */
	hue: number;
	temperature: number;
	tint: number;
	fade: number;
	sharpen: number;
	vignette: number;
	grain: number;
}

const NEUTRAL: ColorLook = {
	brightness: 0,
	contrast: 0,
	saturation: 0,
	hue: 0,
	temperature: 0,
	tint: 0,
	fade: 0,
	sharpen: 0,
	vignette: 0,
	grain: 0,
};

function look(partial: Partial<ColorLook>): ColorLook {
	return { ...NEUTRAL, ...partial };
}

function number(params: Record<string, unknown>, key: string, fallback: number) {
	const raw = params[key];
	const value = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
	return Number.isFinite(value) ? value : fallback;
}

function colorUniforms(value: ColorLook) {
	return {
		u_basic: [value.brightness, value.contrast, value.saturation, value.hue],
		u_tone: [value.temperature, value.tint, value.fade, value.sharpen],
		u_finish: [value.vignette, value.grain, 0, 0],
	};
}

function colorEffect({
	type,
	name,
	keywords,
	params,
	toLook,
}: {
	type: string;
	name: string;
	keywords: string[];
	params: EffectDefinition["params"];
	toLook: (values: Record<string, unknown>) => ColorLook;
}): EffectDefinition {
	return {
		type,
		name,
		keywords,
		params,
		renderer: {
			passes: [
				{
					shader: COLOR_GRADE_SHADER,
					uniforms: ({ effectParams }) => colorUniforms(toLook(effectParams)),
				},
			],
		},
	};
}

function slider({
	key,
	label,
	min = -100,
	max = 100,
	value = 0,
}: {
	key: string;
	label: string;
	min?: number;
	max?: number;
	value?: number;
}) {
	return {
		key,
		label,
		type: "number" as const,
		default: value,
		min,
		max,
		step: 1,
	};
}

/** Every control at once, like CapCut's Adjust panel. */
export const colorAdjustEffect = colorEffect({
	type: "color-adjust",
	name: "Adjust",
	keywords: ["adjust", "color", "brightness", "contrast", "saturation", "hue", "temperature", "exposure"],
	params: [
		slider({ key: "brightness", label: "Brightness" }),
		slider({ key: "contrast", label: "Contrast" }),
		slider({ key: "saturation", label: "Saturation" }),
		slider({ key: "hue", label: "Hue", min: -180, max: 180 }),
		slider({ key: "temperature", label: "Temperature" }),
		slider({ key: "tint", label: "Tint" }),
		slider({ key: "fade", label: "Fade", min: 0 }),
		slider({ key: "sharpen", label: "Sharpen", min: 0 }),
		slider({ key: "vignette", label: "Vignette", min: 0 }),
		slider({ key: "grain", label: "Grain", min: 0 }),
	],
	toLook: (p) =>
		look({
			brightness: number(p, "brightness", 0) / 250,
			contrast: number(p, "contrast", 0) / 100,
			saturation: number(p, "saturation", 0) / 100,
			hue: number(p, "hue", 0),
			temperature: number(p, "temperature", 0) / 100,
			tint: number(p, "tint", 0) / 100,
			fade: number(p, "fade", 0) / 100,
			sharpen: number(p, "sharpen", 0) / 100,
			vignette: number(p, "vignette", 0) / 100,
			grain: number(p, "grain", 0) / 100,
		}),
});

/** A named look at full strength; the Intensity slider fades it from neutral. */
function filterEffect({
	type,
	name,
	keywords,
	preset,
}: {
	type: string;
	name: string;
	keywords: string[];
	preset: ColorLook;
}): EffectDefinition {
	return colorEffect({
		type,
		name,
		keywords: ["filter", ...keywords],
		params: [slider({ key: "intensity", label: "Intensity", min: 0, value: 100 })],
		toLook: (p) => {
			const amount = number(p, "intensity", 100) / 100;
			return look({
				brightness: preset.brightness * amount,
				contrast: preset.contrast * amount,
				saturation: preset.saturation * amount,
				hue: preset.hue * amount,
				temperature: preset.temperature * amount,
				tint: preset.tint * amount,
				fade: preset.fade * amount,
				sharpen: preset.sharpen * amount,
				vignette: preset.vignette * amount,
				grain: preset.grain * amount,
			});
		},
	});
}

export const filterEffects: EffectDefinition[] = [
	filterEffect({
		type: "filter-bw",
		name: "Black & white",
		keywords: ["bw", "mono", "grey", "gray"],
		preset: look({ saturation: -1, contrast: 0.12 }),
	}),
	filterEffect({
		type: "filter-noir",
		name: "Noir",
		keywords: ["noir", "dark", "mono"],
		preset: look({ saturation: -1, contrast: 0.4, brightness: -0.04, vignette: 0.5 }),
	}),
	filterEffect({
		type: "filter-sepia",
		name: "Sepia",
		keywords: ["sepia", "old", "brown"],
		preset: look({ saturation: -0.7, temperature: 1, tint: 0.2, fade: 0.15 }),
	}),
	filterEffect({
		type: "filter-vintage",
		name: "Vintage",
		keywords: ["retro", "old", "film"],
		preset: look({ saturation: -0.25, temperature: 0.45, fade: 0.5, contrast: -0.05, vignette: 0.4 }),
	}),
	filterEffect({
		type: "filter-vivid",
		name: "Vivid",
		keywords: ["vibrant", "pop", "saturated"],
		preset: look({ saturation: 0.45, contrast: 0.18, sharpen: 0.15 }),
	}),
	filterEffect({
		type: "filter-warm",
		name: "Warm",
		keywords: ["sunny", "golden", "orange"],
		preset: look({ temperature: 0.65, saturation: 0.12, brightness: 0.02 }),
	}),
	filterEffect({
		type: "filter-cool",
		name: "Cool",
		keywords: ["cold", "blue", "ice"],
		preset: look({ temperature: -0.65, saturation: 0.05 }),
	}),
	filterEffect({
		type: "filter-cinematic",
		name: "Cinematic",
		keywords: ["movie", "film", "teal"],
		preset: look({ contrast: 0.22, saturation: -0.1, temperature: -0.2, tint: 0.1, vignette: 0.35 }),
	}),
	filterEffect({
		type: "filter-dramatic",
		name: "Dramatic",
		keywords: ["moody", "contrast"],
		preset: look({ contrast: 0.45, saturation: -0.2, brightness: -0.05, vignette: 0.5, sharpen: 0.2 }),
	}),
	filterEffect({
		type: "filter-fade",
		name: "Faded",
		keywords: ["matte", "soft", "washed"],
		preset: look({ fade: 0.75, contrast: -0.1, saturation: -0.1 }),
	}),
	filterEffect({
		type: "filter-bright",
		name: "Bright pop",
		keywords: ["light", "happy", "airy"],
		preset: look({ brightness: 0.12, saturation: 0.25, contrast: 0.05 }),
	}),
	filterEffect({
		type: "filter-vignette",
		name: "Vignette",
		keywords: ["edges", "dark corners"],
		preset: look({ vignette: 0.65 }),
	}),
];
