import { describe, expect, test } from "bun:test";
import { getCutTimes, sourceBeatsToTimelineTimes } from "@/beats/markers";
const TICKS_PER_SECOND = 120000;
const sec = (s: number) => s * TICKS_PER_SECOND;
const asTime = sec;

describe("sourceBeatsToTimelineTimes", () => {
	const beats = [0.5, 1, 1.5, 2, 2.5, 3];

	test("offsets by clip start", () => {
		const out = sourceBeatsToTimelineTimes({
			beats,
			ticksPerSecond: TICKS_PER_SECOND,
			startTime: asTime(10),
			duration: asTime(100),
			trimStart: asTime(0),
		});
		expect(out[0]).toBe(sec(10.5));
		expect(out.length).toBe(6);
	});

	test("drops beats before the trim and after the clip end", () => {
		const out = sourceBeatsToTimelineTimes({
			beats,
			ticksPerSecond: TICKS_PER_SECOND,
			startTime: asTime(0),
			duration: asTime(1.5),
			trimStart: asTime(1),
		});
		// source 1 -> clip 0, 1.5 -> 0.5, 2 -> 1.0; 2.5 is past the end.
		expect(out).toEqual([sec(0), sec(0.5), sec(1)]);
	});

	test("scales by retime rate", () => {
		const out = sourceBeatsToTimelineTimes({
			beats,
			ticksPerSecond: TICKS_PER_SECOND,
			startTime: asTime(0),
			duration: asTime(100),
			trimStart: asTime(0),
			retime: { rate: 2 },
		});
		expect(out[0]).toBeCloseTo(sec(0.25), 0);
		expect(out[1]).toBeCloseTo(sec(0.5), 0);
	});
});

describe("getCutTimes", () => {
	const beatTimes = [0, 1, 2, 3, 4, 5, 6, 7].map(sec);

	test("every beat inside the range, excluding the edges", () => {
		expect(
			getCutTimes({ beatTimes, every: 1, startTime: sec(2), duration: sec(3) }),
		).toEqual([sec(3), sec(4)]);
	});

	test("every 2nd and 4th beat counts from the first beat", () => {
		const args = { beatTimes, startTime: sec(0.5), duration: sec(7) };
		expect(getCutTimes({ ...args, every: 2 })).toEqual([sec(2), sec(4), sec(6)]);
		expect(getCutTimes({ ...args, every: 4 })).toEqual([sec(4)]);
	});
});
