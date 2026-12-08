/**
 * Audio side of a transition: the outgoing clip fades out over the half-window
 * before the cut and the incoming clip fades in over the half-window after it,
 * with equal-power curves, so the sound never jumps at the cut.
 * Units are seconds throughout.
 */

export interface AudioFades {
	/** Fade-in length at the clip start (0 = none). */
	inSeconds: number;
	/** Fade-out length at the clip end (0 = none). */
	outSeconds: number;
}

export const NO_AUDIO_FADES: AudioFades = { inSeconds: 0, outSeconds: 0 };

export function hasAudioFades(fades: AudioFades | undefined): fades is AudioFades {
	return !!fades && (fades.inSeconds > 0 || fades.outSeconds > 0);
}

/** Gain multiplier (0..1) at `localTime` seconds into a clip lasting `duration`. */
export function resolveAudioFadeGain({
	localTime,
	duration,
	fades,
}: {
	localTime: number;
	duration: number;
	fades: AudioFades | undefined;
}): number {
	if (!fades) return 1;
	let gain = 1;
	if (fades.inSeconds > 0 && localTime < fades.inSeconds) {
		const p = Math.max(0, localTime) / fades.inSeconds;
		gain *= Math.sin((p * Math.PI) / 2);
	}
	if (fades.outSeconds > 0 && localTime > duration - fades.outSeconds) {
		const p = Math.max(0, duration - localTime) / fades.outSeconds;
		gain *= Math.sin((p * Math.PI) / 2);
	}
	return gain;
}

/** Local times where the fade curve changes; sampled finely, elsewhere gain is 1. */
export function getAudioFadeSampleTimes({
	duration,
	fades,
	stepSeconds = 0.02,
}: {
	duration: number;
	fades: AudioFades;
	stepSeconds?: number;
}): number[] {
	const times: number[] = [];
	const push = (from: number, to: number) => {
		for (let t = from; t < to; t += stepSeconds) times.push(t);
		times.push(to);
	};
	if (fades.inSeconds > 0) push(0, Math.min(fades.inSeconds, duration));
	if (fades.outSeconds > 0) {
		push(Math.max(0, duration - fades.outSeconds), duration);
	}
	return times;
}
