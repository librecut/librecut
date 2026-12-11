import type { Bookmark, RetimeConfig } from "@/timeline";
import { getClipTimeAtSourceTime } from "@/retime/resolve";

/**
 * Beat markers are ordinary scene bookmarks with this colour and no note, so
 * they stay editable like any bookmark but can be found and cleared as a set.
 */
export const BEAT_MARKER_COLOR = "#ff9f1c";

export function isBeatMarker({ bookmark }: { bookmark: Bookmark }): boolean {
	return bookmark.color === BEAT_MARKER_COLOR;
}

/**
 * Maps beat times in source seconds to timeline times for a clip, accounting
 * for its start, trim and constant-rate retime. Beats outside the visible
 * clip range are dropped.
 */
export function sourceBeatsToTimelineTimes({
	beats,
	ticksPerSecond,
	startTime,
	duration,
	trimStart,
	retime,
}: {
	beats: number[];
	/** Passed in so this module stays free of the wasm import (testable). */
	ticksPerSecond: number;
	startTime: number;
	duration: number;
	trimStart: number;
	retime?: RetimeConfig;
}): number[] {
	const times: number[] = [];
	for (const beat of beats) {
		const sourceOffset = beat * ticksPerSecond - trimStart;
		if (sourceOffset < 0) continue;
		const clipTime = getClipTimeAtSourceTime({
			sourceTime: sourceOffset,
			retime,
		});
		if (clipTime >= duration) break;
		// Media time is integer ticks.
		times.push(Math.round(startTime + clipTime));
	}
	return times;
}

/**
 * Times at which to cut a clip: every `every`-th beat (counting from the
 * first beat in the scene), strictly inside the clip range.
 */
export function getCutTimes({
	beatTimes,
	every,
	startTime,
	duration,
}: {
	beatTimes: number[];
	every: number;
	startTime: number;
	duration: number;
}): number[] {
	const end = startTime + duration;
	return beatTimes.filter(
		(time, index) => index % every === 0 && time > startTime && time < end,
	);
}
