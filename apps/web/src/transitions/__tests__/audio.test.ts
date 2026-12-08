import { describe, expect, test } from "bun:test";
import {
	getAudioFadeSampleTimes,
	hasAudioFades,
	resolveAudioFadeGain,
} from "../audio";

const fades = { inSeconds: 0.25, outSeconds: 0.5 };

describe("resolveAudioFadeGain", () => {
	test("is silent at the cut and full outside the fade regions", () => {
		const at = (localTime: number) =>
			resolveAudioFadeGain({ localTime, duration: 10, fades });
		expect(at(0)).toBeCloseTo(0);
		expect(at(10)).toBeCloseTo(0);
		expect(at(5)).toBe(1);
		expect(at(0.25)).toBeCloseTo(1);
		expect(at(9.5)).toBeCloseTo(1);
	});

	test("rises and falls monotonically through the fades", () => {
		const at = (localTime: number) =>
			resolveAudioFadeGain({ localTime, duration: 10, fades });
		expect(at(0.1)).toBeLessThan(at(0.2));
		expect(at(9.6)).toBeGreaterThan(at(9.9));
	});

	test("equal power: in and out halves of a crossfade sum to constant power", () => {
		const half = { inSeconds: 1, outSeconds: 0 };
		const out = { inSeconds: 0, outSeconds: 1 };
		for (const t of [0.1, 0.5, 0.9]) {
			const i = resolveAudioFadeGain({ localTime: t, duration: 5, fades: half });
			const o = resolveAudioFadeGain({
				localTime: 5 - (1 - t),
				duration: 5,
				fades: out,
			});
			expect(i * i + o * o).toBeCloseTo(1);
		}
	});

	test("no fades means unity gain", () => {
		expect(resolveAudioFadeGain({ localTime: 0, duration: 1, fades: undefined })).toBe(1);
		expect(hasAudioFades({ inSeconds: 0, outSeconds: 0 })).toBe(false);
		expect(hasAudioFades(fades)).toBe(true);
	});
});

describe("getAudioFadeSampleTimes", () => {
	test("covers both fade regions up to their ends", () => {
		const times = getAudioFadeSampleTimes({ duration: 10, fades });
		expect(times[0]).toBe(0);
		expect(times).toContain(0.25);
		expect(times).toContain(10);
		expect(Math.min(...times.filter((t) => t > 1))).toBeCloseTo(9.5);
	});
});
