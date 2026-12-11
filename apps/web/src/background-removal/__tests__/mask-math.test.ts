import { describe, expect, test } from "bun:test";
import { blendConfidence, confidenceToAlpha } from "@/background-removal/mask-math";

function alphaOf({
	values,
	threshold,
	softness,
}: {
	values: number[];
	threshold: number;
	softness: number;
}) {
	const out = new Uint8ClampedArray(values.length * 4);
	confidenceToAlpha({
		confidence: Uint8Array.from(values),
		out,
		threshold,
		softness,
	});
	return values.map((_, i) => out[i * 4 + 3]);
}

describe("confidenceToAlpha", () => {
	test("hard edge separates background from person", () => {
		const [bg, mid, fg] = alphaOf({ values: [0, 128, 255], threshold: 0.5, softness: 0 });
		expect(bg).toBe(0);
		expect(fg).toBe(255);
		expect(mid).toBeGreaterThan(100);
		expect(mid).toBeLessThan(160);
	});

	test("softness widens the ramp", () => {
		const hard = alphaOf({ values: [100], threshold: 0.5, softness: 0 })[0];
		const soft = alphaOf({ values: [100], threshold: 0.5, softness: 1 })[0];
		expect(hard).toBe(0);
		expect(soft).toBeGreaterThan(20);
	});

	test("higher threshold removes more", () => {
		const low = alphaOf({ values: [150], threshold: 0.3, softness: 0.2 })[0];
		const high = alphaOf({ values: [150], threshold: 0.8, softness: 0.2 })[0];
		expect(low).toBeGreaterThan(high);
	});

	test("leaves colour channels untouched", () => {
		const out = new Uint8ClampedArray(4);
		confidenceToAlpha({ confidence: Uint8Array.from([255]), out, threshold: 0.5, softness: 0.2 });
		expect(Array.from(out.slice(0, 3))).toEqual([0, 0, 0]);
	});
});

describe("blendConfidence", () => {
	test("weights previous frame", () => {
		const out = blendConfidence({
			current: Uint8Array.from([200, 0]),
			previous: Uint8Array.from([0, 100]),
			previousWeight: 0.25,
		});
		expect(Array.from(out)).toEqual([150, 25]);
	});

	test("zero weight is identity", () => {
		const out = blendConfidence({
			current: Uint8Array.from([10, 20]),
			previous: Uint8Array.from([99, 99]),
			previousWeight: 0,
		});
		expect(Array.from(out)).toEqual([10, 20]);
	});
});
