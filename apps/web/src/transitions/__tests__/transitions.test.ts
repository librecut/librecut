import { describe, expect, test } from "bun:test";
import {
	getExtendedRange,
	resolveTransitionModifier,
	type NodeTransition,
	type TransitionType,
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

describe("reveal transitions", () => {
	const canvas = { width: 1920, height: 1080 };
	const run = (type: TransitionType, time: number) =>
		resolveTransitionModifier({
			time,
			clipStart: 10,
			clipEnd: 20,
			transitionIn: { type, duration: 2 },
			canvas,
		});

	test("wipe edge starts beyond the named side and ends beyond the far side", () => {
		const start = run("wipe-left", 9.01)?.reveal;
		expect(start?.shape).toBe("split");
		expect(start!.rotation).toBe(0);
		// Gradient (line +/- feather/2) sits fully outside the clip at the start.
		expect(start!.centerX - start!.feather! / 2).toBeGreaterThanOrEqual(0.499);
		const end = run("wipe-left", 10.99)?.reveal;
		expect(end!.centerX + end!.feather! / 2).toBeLessThanOrEqual(-0.499);
		const fromLeft = run("wipe-right", 9.5)?.reveal;
		expect(fromLeft!.rotation).toBe(180);
		expect(run("wipe-up", 9.5)?.reveal?.rotation).toBe(90);
		expect(run("wipe-down", 9.5)?.reveal?.rotation).toBe(270);
		// Past the window the incoming clip is no longer modified.
		expect(run("wipe-left", 11.5)?.reveal).toBeUndefined();
	});

	test("iris is a circle growing from the centre", () => {
		const r = run("iris", 9.5)?.reveal;
		expect(r?.shape).toBe("ellipse");
		expect(r!.centerX).toBe(0);
		expect(r!.width).toBeGreaterThan(0);
		const later = run("iris", 10.5)?.reveal;
		expect(later!.width).toBeGreaterThan(r!.width);
	});
});

describe("blur dissolve", () => {
	const canvas = { width: 1920, height: 1080 };
	const at = (time: number, which: "in" | "out") =>
		resolveTransitionModifier({
			time,
			clipStart: which === "in" ? 10 : 0,
			clipEnd: which === "in" ? 20 : 10,
			transitionIn: which === "in" ? { type: "blur-dissolve", duration: 2 } : undefined,
			transitionOut: which === "out" ? { type: "blur-dissolve", duration: 2 } : undefined,
			canvas,
		});

	test("incoming starts blurred and sharpens by the end of the window", () => {
		expect(at(9, "in")?.blur).toBeCloseTo(0.03);
		expect(at(10, "in")?.blur ?? 0).toBeGreaterThan(0);
		expect(at(11, "in")?.blur ?? 0).toBeCloseTo(0);
	});

	test("outgoing stays opaque and blurs toward the end", () => {
		expect(at(9, "out")?.blur ?? 0).toBeCloseTo(0);
		expect(at(10, "out")?.opacity).toBe(1);
		expect(at(10.999, "out")?.blur).toBeCloseTo(0.03, 3);
	});
});

describe("spin and cross zoom", () => {
	const canvas = { width: 1920, height: 1080 };
	const run = (type: TransitionType, time: number) =>
		resolveTransitionModifier({
			time,
			clipStart: 10,
			clipEnd: 20,
			transitionIn: { type, duration: 2 },
			transitionOut: { type, duration: 2 },
			canvas,
		});

	test("spin rotates the incoming clip in from -90 degrees", () => {
		const start = run("spin", 9.001);
		expect(start!.rotate).toBeCloseTo(-90, 0);
		expect(run("spin", 10.999)!.rotate).toBeCloseTo(0, 0);
	});

	test("cross zoom scales and blurs the incoming clip toward normal", () => {
		const start = run("cross-zoom", 9.001);
		expect(start!.scale).toBeCloseTo(1.4, 1);
		expect(start!.blur).toBeCloseTo(0.03, 2);
		expect(run("cross-zoom", 10.999)!.scale).toBeCloseTo(1, 1);
	});
});
