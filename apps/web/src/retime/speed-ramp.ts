import { clampRetimeRate } from "@/retime/rate";

/**
 * Speed ramps are built as contiguous constant-rate segments (no time-varying
 * retime model). This file is the pure maths: preset -> segments covering the
 * clip's source span exactly, each with the timeline duration it needs.
 * All times are integer ticks.
 */

export interface SpeedRampPreset {
	id: string;
	label: string;
	/** Rate before the ramp, at the ramp's hold section, and after it (x clip rate). */
	leadRate: number;
	holdRate: number;
	tailRate: number;
	/** Fraction of the clip's source span spent at holdRate. */
	holdFraction: number;
	/** Fraction of the source span used by EACH transition. */
	rampFraction: number;
}

export const SPEED_RAMP_PRESETS: SpeedRampPreset[] = [
	{ id: "slow-mo", label: "Slow-mo moment", leadRate: 1, holdRate: 0.3, tailRate: 1, holdFraction: 0.2, rampFraction: 0.12 },
	{ id: "hero", label: "Hero time", leadRate: 1, holdRate: 0.15, tailRate: 1, holdFraction: 0.12, rampFraction: 0.16 },
	{ id: "flash", label: "Flash (fast to slow)", leadRate: 3, holdRate: 0.35, tailRate: 0.35, holdFraction: 0.3, rampFraction: 0.1 },
	{ id: "burst", label: "Speed burst", leadRate: 1, holdRate: 2.5, tailRate: 1, holdFraction: 0.25, rampFraction: 0.1 },
];

export interface SpeedRampSegment {
	/** Source offsets in ticks, relative to the start of the clip's visible source span. */
	sourceStart: number;
	sourceEnd: number;
	/** Absolute rate (preset rate x the clip's existing rate, clamped). */
	rate: number;
	/** Timeline duration in ticks (sourceEnd - sourceStart) / rate, rounded. */
	duration: number;
}

export const SMOOTH_RAMP_STEPS = 5;

/**
 * @param sourceSpan visible source ticks of the clip (integer)
 * @param center where the hold section is centred, 0..1 of the source span
 * @param steps intermediate rate steps per transition (0 = hard cuts)
 * @param clipRate the clip's existing constant rate; preset rates multiply it
 */
export function buildSpeedRampSegments({
	preset,
	sourceSpan,
	center = 0.5,
	steps = SMOOTH_RAMP_STEPS,
	clipRate = 1,
}: {
	preset: SpeedRampPreset;
	sourceSpan: number;
	center?: number;
	steps?: number;
	clipRate?: number;
}): SpeedRampSegment[] {
	const span = Math.max(0, Math.round(sourceSpan));
	if (span === 0) return [];
	const n = Math.max(0, Math.floor(steps));

	// Fit [lead ramp | hold | tail ramp] inside the clip.
	let ramp = preset.rampFraction;
	let hold = preset.holdFraction;
	const total = hold + 2 * ramp;
	if (total > 1) {
		ramp /= total;
		hold /= total;
	}
	const half = hold / 2 + ramp;
	const c = Math.min(Math.max(center, half), 1 - half);

	// Boundaries as fractions, each entry: [startFraction, endFraction, rate].
	const pieces: Array<[number, number, number]> = [];
	const rampStart = c - hold / 2 - ramp;
	const holdStart = c - hold / 2;
	const holdEnd = c + hold / 2;
	const rampEnd = c + hold / 2 + ramp;

	pieces.push([0, rampStart, preset.leadRate]);
	const addRamp = (from: number, to: number, a: number, b: number) => {
		if (n === 0) return;
		const width = (to - from) / n;
		for (let k = 1; k <= n; k++) {
			// Geometric interpolation: perceived speed changes evenly.
			const rate = a * (b / a) ** (k / (n + 1));
			pieces.push([from + (k - 1) * width, from + k * width, rate]);
		}
	};
	addRamp(rampStart, holdStart, preset.leadRate, preset.holdRate);
	if (n === 0) {
		// Hard cut: ramp regions simply belong to the neighbouring rates.
		pieces.length = 0;
		pieces.push([0, holdStart, preset.leadRate]);
		pieces.push([holdStart, holdEnd, preset.holdRate]);
		pieces.push([holdEnd, 1, preset.tailRate]);
	} else {
		pieces.push([holdStart, holdEnd, preset.holdRate]);
		addRamp(holdEnd, rampEnd, preset.holdRate, preset.tailRate);
		pieces.push([rampEnd, 1, preset.tailRate]);
	}

	// Snap boundaries once to ticks so neighbours share an exact edge.
	const segments: SpeedRampSegment[] = [];
	for (const [from, to, rate] of pieces) {
		const sourceStart = Math.round(from * span);
		const sourceEnd = to >= 1 ? span : Math.round(to * span);
		if (sourceEnd <= sourceStart) continue;
		const last = segments[segments.length - 1];
		if (last && last.rate === clampRetimeRate({ rate: rate * clipRate }) && last.sourceEnd === sourceStart) {
			last.sourceEnd = sourceEnd;
			continue;
		}
		segments.push({ sourceStart, sourceEnd, rate: clampRetimeRate({ rate: rate * clipRate }), duration: 0 });
	}
	if (segments.length > 0) {
		segments[0].sourceStart = 0;
		segments[segments.length - 1].sourceEnd = span;
	}
	for (const s of segments) {
		s.duration = Math.max(1, Math.round((s.sourceEnd - s.sourceStart) / s.rate));
	}
	return segments;
}
