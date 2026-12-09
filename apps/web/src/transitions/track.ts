import type { TimelineTrack } from "@/timeline";
import { TICKS_PER_SECOND } from "@/wasm";
import {
	DEFAULT_TRANSITION_DURATION_SECONDS,
	isTransitionType,
	type NodeTransition,
} from "@/transitions";

/** Gap between clips still treated as a cut: 50 ms. */
const TRANSITION_ADJACENCY_TOLERANCE = Math.round(TICKS_PER_SECOND / 20);

type TrackElement = TimelineTrack["elements"][number];

function readTransitionSetting({
	element,
}: {
	element: TrackElement;
}): NodeTransition | undefined {
	if (element.type !== "video" && element.type !== "image") return undefined;
	const type = element.params["transition.type"];
	if (!isTransitionType(type) || type === "none") return undefined;
	const seconds = element.params["transition.duration"];
	return {
		type,
		duration:
			(typeof seconds === "number" && seconds > 0
				? seconds
				: DEFAULT_TRANSITION_DURATION_SECONDS) * TICKS_PER_SECOND,
	};
}

/**
 * The transition at each clip's end, keyed by element id, once checked against
 * the next clip: it must be a visible video or image that starts where this one
 * ends, and the window can't be longer than either clip. `elements` must be
 * sorted by start time.
 */
export function resolveTrackTransitions({
	elements,
}: {
	elements: TrackElement[];
}): Map<string, NodeTransition> {
	const transitions = new Map<string, NodeTransition>();
	for (let i = 0; i < elements.length - 1; i++) {
		const current = elements[i];
		const next = elements[i + 1];
		const setting = readTransitionSetting({ element: current });
		if (!setting) continue;
		if (next.type !== "video" && next.type !== "image") continue;
		const gap = next.startTime - (current.startTime + current.duration);
		if (Math.abs(gap) > TRANSITION_ADJACENCY_TOLERANCE) continue;
		transitions.set(current.id, {
			type: setting.type,
			duration: Math.min(setting.duration, current.duration, next.duration),
		});
	}
	return transitions;
}

/**
 * Every cut where a transition can go: a video or image followed directly by
 * another video or image on the same track. `elements` must be sorted by start.
 */
export function findTransitionJoins({
	elements,
}: {
	elements: TrackElement[];
}): Array<{ from: TrackElement; to: TrackElement }> {
	const joins: Array<{ from: TrackElement; to: TrackElement }> = [];
	for (let i = 0; i < elements.length - 1; i++) {
		const from = elements[i];
		const to = elements[i + 1];
		if (from.type !== "video" && from.type !== "image") continue;
		if (to.type !== "video" && to.type !== "image") continue;
		const gap = to.startTime - (from.startTime + from.duration);
		if (Math.abs(gap) > TRANSITION_ADJACENCY_TOLERANCE) continue;
		joins.push({ from, to });
	}
	return joins;
}

/**
 * Cuts that almost touch: a video or image followed by another on the same
 * track after a short gap (more than the adjacency tolerance, at most
 * `maxSeconds`). `gap` is in ticks. `elements` must be sorted by start.
 */
export function findCloseableGaps({
	elements,
	maxSeconds = 2,
}: {
	elements: TrackElement[];
	maxSeconds?: number;
}): Array<{ from: TrackElement; to: TrackElement; gap: number }> {
	const gaps: Array<{ from: TrackElement; to: TrackElement; gap: number }> = [];
	for (let i = 0; i < elements.length - 1; i++) {
		const from = elements[i];
		const to = elements[i + 1];
		if (from.type !== "video" && from.type !== "image") continue;
		if (to.type !== "video" && to.type !== "image") continue;
		const gap = to.startTime - (from.startTime + from.duration);
		if (gap <= TRANSITION_ADJACENCY_TOLERANCE) continue;
		if (gap > maxSeconds * TICKS_PER_SECOND) continue;
		gaps.push({ from, to, gap });
	}
	return gaps;
}
