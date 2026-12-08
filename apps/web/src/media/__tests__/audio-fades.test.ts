import { describe, expect, mock, test } from "bun:test";

// The real "opencut-wasm" is a bundler-style .wasm import that bun can't run.
const second = 120_000;
mock.module("opencut-wasm", () => ({
	TICKS_PER_SECOND: () => second,
	lastFrameTime: () => 0,
	parseTimecode: () => null,
	roundToFrame: (args: { time: number }) => args.time,
	snappedSeekTime: (args: { time: number }) => args.time,
	mediaTimeFromSeconds: ({ seconds }: { seconds: number }) =>
		Math.round(seconds * second),
	mediaTimeToSeconds: ({ time }: { time: number }) => time / second,
}));

const { resolveAudioFadesByElement } = await import("../audio");

function clip(id: string, start: number, seconds: number, params = {}) {
	return {
		id,
		name: id,
		type: "video",
		mediaId: "m",
		startTime: start * second,
		duration: seconds * second,
		trimStart: 0,
		trimEnd: 0,
		params,
	};
}

const tracksOf = (elements: unknown[]) =>
	({
		overlay: [],
		main: { id: "t", type: "video", hidden: false, elements },
		audio: [],
	}) as never;

describe("resolveAudioFadesByElement", () => {
	test("fades the outgoing clip out and the incoming clip in by half the window", () => {
		const fades = resolveAudioFadesByElement({
			tracks: tracksOf([
				clip("a", 0, 5, { "transition.type": "dissolve", "transition.duration": 1 }),
				clip("b", 5, 5),
			]),
		});
		expect(fades.get("a")).toEqual({ inSeconds: 0, outSeconds: 0.5 });
		expect(fades.get("b")).toEqual({ inSeconds: 0.5, outSeconds: 0 });
	});

	test("does nothing without a transition or across a gap", () => {
		expect(
			resolveAudioFadesByElement({
				tracks: tracksOf([clip("a", 0, 5), clip("b", 5, 5)]),
			}).size,
		).toBe(0);
		expect(
			resolveAudioFadesByElement({
				tracks: tracksOf([
					clip("a", 0, 5, { "transition.type": "iris" }),
					clip("b", 8, 5),
				]),
			}).size,
		).toBe(0);
	});
});
