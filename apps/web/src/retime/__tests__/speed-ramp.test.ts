import { describe, expect, test } from "bun:test";
import { SPEED_RAMP_PRESETS, buildSpeedRampSegments } from "@/retime/speed-ramp";

const SPAN = 480_000;

describe("buildSpeedRampSegments", () => {
	for (const preset of SPEED_RAMP_PRESETS) {
		for (const steps of [0, 5]) {
			for (const center of [0, 0.3, 0.5, 1]) {
				test(`${preset.id} steps=${steps} center=${center}`, () => {
					const segs = buildSpeedRampSegments({ preset, sourceSpan: SPAN, center, steps });
					expect(segs[0].sourceStart).toBe(0);
					expect(segs[segs.length - 1].sourceEnd).toBe(SPAN);
					let covered = 0;
					for (let i = 0; i < segs.length; i++) {
						const s = segs[i];
						expect(s.sourceEnd).toBeGreaterThan(s.sourceStart);
						expect(s.duration).toBe(Math.round((s.sourceEnd - s.sourceStart) / s.rate));
						if (i > 0) expect(s.sourceStart).toBe(segs[i - 1].sourceEnd);
						covered += s.sourceEnd - s.sourceStart;
					}
					expect(covered).toBe(SPAN);
				});
			}
		}
	}

	test("slow-mo is slower overall than the clip, burst is faster", () => {
		const dur = (id: string) =>
			buildSpeedRampSegments({ preset: SPEED_RAMP_PRESETS.find((p) => p.id === id)!, sourceSpan: SPAN })
				.reduce((a, s) => a + s.duration, 0);
		expect(dur("slow-mo")).toBeGreaterThan(SPAN);
		expect(dur("burst")).toBeLessThan(SPAN);
	});

	test("smooth ramp has at most 13 segments, hard cut 3", () => {
		const p = SPEED_RAMP_PRESETS[0];
		expect(buildSpeedRampSegments({ preset: p, sourceSpan: SPAN }).length).toBe(13);
		expect(buildSpeedRampSegments({ preset: p, sourceSpan: SPAN, steps: 0 }).length).toBe(3);
	});

	test("existing clip rate multiplies and rates stay clamped", () => {
		const segs = buildSpeedRampSegments({ preset: SPEED_RAMP_PRESETS[2], sourceSpan: SPAN, clipRate: 4 });
		expect(Math.max(...segs.map((s) => s.rate))).toBeLessThanOrEqual(5);
	});
});
