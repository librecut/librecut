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

const { buildScene } = await import("../scene-builder");
const { VideoNode } = await import("../nodes/video-node");

function clip(id: string, startSeconds: number, seconds: number, params = {}) {
	return {
		id,
		name: id,
		type: "video",
		mediaId: "m",
		startTime: startSeconds * second,
		duration: seconds * second,
		trimStart: 0,
		trimEnd: 0,
		params,
	};
}

function build(elements: unknown[]) {
	const root = buildScene({
		canvasSize: { width: 1920, height: 1080 },
		tracks: {
			overlay: [],
			main: { id: "t", type: "video", hidden: false, elements },
			audio: [],
		},
		mediaAssets: [
			{
				id: "m",
				type: "video",
				file: new File([], "a.mp4"),
				url: "blob:x",
			},
		],
		duration: 20 * second,
		background: { type: "color", color: "#000000" },
	} as never);
	return root.children.filter((n) => n instanceof VideoNode) as InstanceType<typeof VideoNode>[];
}

describe("buildScene transitions", () => {
	test("pairs a transition with the next adjacent clip", () => {
		const [a, b] = build([
			clip("a", 0, 5, { "transition.type": "dissolve", "transition.duration": 1 }),
			clip("b", 5, 5),
		]);
		expect(a.params.transitionOut).toEqual({ type: "dissolve", duration: second });
		expect(a.params.transitionIn).toBeUndefined();
		expect(b.params.transitionIn).toEqual({ type: "dissolve", duration: second });
		expect(b.params.transitionOut).toBeUndefined();
	});

	test("clamps the window to the shorter clip", () => {
		const [a] = build([
			clip("a", 0, 5, { "transition.type": "dissolve", "transition.duration": 3 }),
			clip("b", 5, 1),
		]);
		expect(a.params.transitionOut?.duration).toBe(second);
	});

	test("ignores a transition when the next clip is not adjacent", () => {
		const [a, b] = build([
			clip("a", 0, 5, { "transition.type": "dissolve", "transition.duration": 1 }),
			clip("b", 8, 2),
		]);
		expect(a.params.transitionOut).toBeUndefined();
		expect(b.params.transitionIn).toBeUndefined();
	});

	test("type none and a last clip add no transition", () => {
		const nodes = build([
			clip("a", 0, 5, { "transition.type": "none" }),
			clip("b", 5, 5, { "transition.type": "slide-left" }),
		]);
		for (const node of nodes) {
			expect(node.params.transitionIn).toBeUndefined();
			expect(node.params.transitionOut).toBeUndefined();
		}
	});
});
