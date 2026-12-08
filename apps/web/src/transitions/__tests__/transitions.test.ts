import { describe, expect, test } from "bun:test";
import {
	getExtendedRange,
	resolveTransitionModifier,
	type NodeTransition,
} from "..";

const canvas = { width: 1000, height: 500 };
const dissolve: NodeTransition = { type: "dissolve", duration: 100 };

describe("getExtendedRange", () => {
	test("extends by half the window on each transitioned side", () => {
		expect(
			getExtendedRange({
				clipStart: 1000,
				clipEnd: 2000,
				transitionIn: dissolve,
				transitionOut: { type: "slide-left", duration: 40 },
			}),
		).toEqual({ start: 950, end: 2020 });
	});

	test("none and zero-length transitions do not extend", () => {
		expect(
			getExtendedRange({
				clipStart: 0,
				clipEnd: 10,
				transitionIn: { type: "none", duration: 50 },
				transitionOut: { type: "dissolve", duration: 0 },
			}),
		).toEqual({ start: 0, end: 10 });
	});
});

describe("resolveTransitionModifier", () => {
	test("returns null outside the extended range", () => {
		const args = { clipStart: 1000, clipEnd: 2000, transitionIn: dissolve, canvas };
		expect(resolveTransitionModifier({ ...args, time: 949 })).toBeNull();
		expect(resolveTransitionModifier({ ...args, time: 950 })).not.toBeNull();
	});

	test("dissolve fades the incoming clip across the cut", () => {
		const args = { clipStart: 1000, clipEnd: 5000, transitionIn: dissolve, canvas };
		expect(resolveTransitionModifier({ ...args, time: 950 })?.opacity).toBe(0);
		expect(resolveTransitionModifier({ ...args, time: 1000 })?.opacity).toBeCloseTo(0.5);
		expect(resolveTransitionModifier({ ...args, time: 1050 })?.opacity).toBe(1);
		expect(resolveTransitionModifier({ ...args, time: 3000 })?.opacity).toBe(1);
	});

	test("dissolve leaves the outgoing clip opaque through the window", () => {
		const args = { clipStart: 0, clipEnd: 1000, transitionOut: dissolve, canvas };
		expect(resolveTransitionModifier({ ...args, time: 1020 })?.opacity).toBe(1);
		expect(resolveTransitionModifier({ ...args, time: 1050 })).toBeNull();
	});

	test("slide-left brings the incoming clip in from the right edge", () => {
		const t: NodeTransition = { type: "slide-left", duration: 100 };
		const args = { clipStart: 1000, clipEnd: 5000, transitionIn: t, canvas };
		expect(resolveTransitionModifier({ ...args, time: 950 })?.dx).toBe(1000);
		expect(resolveTransitionModifier({ ...args, time: 1000 })?.dx).toBeCloseTo(500);
		expect(resolveTransitionModifier({ ...args, time: 1050 })?.dx).toBe(0);
	});

	test("push moves both clips together", () => {
		const t: NodeTransition = { type: "push-left", duration: 100 };
		const incoming = resolveTransitionModifier({
			time: 1000,
			clipStart: 1000,
			clipEnd: 5000,
			transitionIn: t,
			canvas,
		});
		const outgoing = resolveTransitionModifier({
			time: 1000,
			clipStart: 0,
			clipEnd: 1000,
			transitionOut: t,
			canvas,
		});
		expect(incoming?.dx).toBeCloseTo(500);
		expect(outgoing?.dx).toBeCloseTo(-500);
	});

	test("fade-black dips both clips to the background at the midpoint", () => {
		const t: NodeTransition = { type: "fade-black", duration: 100 };
		const out = resolveTransitionModifier({
			time: 1000, clipStart: 0, clipEnd: 1000, transitionOut: t, canvas,
		});
		const inc = resolveTransitionModifier({
			time: 1000, clipStart: 1000, clipEnd: 2000, transitionIn: t, canvas,
		});
		expect(out?.opacity).toBe(0);
		expect(inc?.opacity).toBe(0);
	});
});
