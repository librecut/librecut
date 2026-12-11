/** Per-element background removal settings. */
export interface BackgroundRemovalConfig {
	enabled: boolean;
	/** 0 = hard edge, 1 = very soft edge. */
	softness: number;
	/** Person-confidence (0..1) at which a pixel becomes half transparent. */
	threshold: number;
}

export const DEFAULT_BACKGROUND_REMOVAL: BackgroundRemovalConfig = {
	enabled: false,
	softness: 0.25,
	threshold: 0.5,
};

const MIN_HALF_WIDTH = 0.02;
const MAX_HALF_WIDTH = 0.47;

function smoothstep({
	edge0,
	edge1,
	value,
}: {
	edge0: number;
	edge1: number;
	value: number;
}): number {
	const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
	return t * t * (3 - 2 * t);
}

/**
 * Turns person-confidence (0..255) into the alpha channel of an RGBA buffer
 * (colour channels are left at 0; the mask is only used as an alpha source).
 * Softness widens the ramp around the threshold, which is what feathers the
 * edge once the low-resolution mask is upscaled.
 */
export function confidenceToAlpha({
	confidence,
	out,
	threshold,
	softness,
}: {
	confidence: Uint8Array;
	out: Uint8ClampedArray;
	threshold: number;
	softness: number;
}): void {
	const half =
		MIN_HALF_WIDTH + Math.min(1, Math.max(0, softness)) * (MAX_HALF_WIDTH - MIN_HALF_WIDTH);
	const edge0 = threshold - half;
	const edge1 = threshold + half;
	for (let i = 0; i < confidence.length; i++) {
		out[i * 4 + 3] =
			smoothstep({ edge0, edge1, value: confidence[i] / 255 }) * 255;
	}
}

/**
 * Temporal smoothing against the previous frame's mask, to reduce flicker.
 * Returns a new array: `previousWeight` 0 keeps the current mask unchanged.
 */
export function blendConfidence({
	current,
	previous,
	previousWeight,
}: {
	current: Uint8Array;
	previous: Uint8Array;
	previousWeight: number;
}): Uint8Array {
	const out = new Uint8Array(current.length);
	for (let i = 0; i < current.length; i++) {
		out[i] = Math.round(
			current[i] * (1 - previousWeight) + previous[i] * previousWeight,
		);
	}
	return out;
}
