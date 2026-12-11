import { describe, expect, test } from "bun:test";
import { detectBeats } from "@/beats/detect";

const SAMPLE_RATE = 44100;

/** Deterministic pseudo-random noise (LCG) in [-1, 1]. */
function makeNoise({ length, seed = 1 }: { length: number; seed?: number }) {
	const out = new Float32Array(length);
	let state = seed;
	for (let i = 0; i < length; i++) {
		state = (state * 1664525 + 1013904223) >>> 0;
		out[i] = (state / 0xffffffff) * 2 - 1;
	}
	return out;
}

function makeClickTrack({
	bpm,
	seconds,
	offset,
	noiseAmplitude,
}: {
	bpm: number;
	seconds: number;
	offset: number;
	noiseAmplitude: number;
}) {
	const samples = new Float32Array(Math.floor(seconds * SAMPLE_RATE));
	if (noiseAmplitude > 0) {
		const noise = makeNoise({ length: samples.length });
		for (let i = 0; i < samples.length; i++) {
			samples[i] = noise[i] * noiseAmplitude;
		}
	}
	const truth: number[] = [];
	const clickLength = Math.floor(0.012 * SAMPLE_RATE);
	for (let t = offset; t < seconds - 0.05; t += 60 / bpm) {
		truth.push(t);
		const start = Math.floor(t * SAMPLE_RATE);
		for (let i = 0; i < clickLength && start + i < samples.length; i++) {
			const env = Math.exp((-6 * i) / clickLength);
			samples[start + i] += 0.8 * env * Math.sin((2 * Math.PI * 1500 * i) / SAMPLE_RATE);
		}
	}
	return { samples, truth };
}

function assertMatches({
	bpm,
	noiseAmplitude,
}: {
	bpm: number;
	noiseAmplitude: number;
}) {
	const { samples, truth } = makeClickTrack({
		bpm,
		seconds: 20,
		offset: 0.31,
		noiseAmplitude,
	});
	const result = detectBeats({ samples, sampleRate: SAMPLE_RATE });
	expect(Math.abs(result.bpm - bpm)).toBeLessThan(2);
	for (const t of truth) {
		const nearest = Math.min(...result.beats.map((b) => Math.abs(b - t)));
		expect(nearest).toBeLessThan(0.04);
	}
	// No spurious extra beats beyond the truth.
	expect(result.beats.length).toBeLessThanOrEqual(truth.length + 1);
}

describe("detectBeats", () => {
	for (const bpm of [100, 120, 140]) {
		test(`clean click track at ${bpm} BPM`, () => {
			assertMatches({ bpm, noiseAmplitude: 0 });
		});
		test(`click track at ${bpm} BPM with noise floor`, () => {
			assertMatches({ bpm, noiseAmplitude: 0.02 });
		});
	}

	test("is deterministic", () => {
		const { samples } = makeClickTrack({
			bpm: 120,
			seconds: 10,
			offset: 0.1,
			noiseAmplitude: 0.02,
		});
		const a = detectBeats({ samples, sampleRate: SAMPLE_RATE });
		const b = detectBeats({ samples, sampleRate: SAMPLE_RATE });
		expect(a).toEqual(b);
	});

	test("silence returns no beats", () => {
		const result = detectBeats({
			samples: new Float32Array(SAMPLE_RATE * 5),
			sampleRate: SAMPLE_RATE,
		});
		expect(result).toEqual({ bpm: 0, beats: [] });
	});

	test("empty input returns no beats", () => {
		expect(detectBeats({ samples: new Float32Array(0), sampleRate: 44100 })).toEqual({
			bpm: 0,
			beats: [],
		});
	});

	test("kick drum with off-beat hats and a sustained tone at 128 BPM", () => {
		const seconds = 20;
		const bpm = 128;
		const samples = new Float32Array(seconds * SAMPLE_RATE);
		const noise = makeNoise({ length: samples.length, seed: 7 });
		for (let i = 0; i < samples.length; i++) {
			samples[i] = 0.1 * Math.sin((2 * Math.PI * 220 * i) / SAMPLE_RATE);
		}
		const period = 60 / bpm;
		const truth: number[] = [];
		for (let k = 0; k * period < seconds - 0.5; k++) {
			const t = 0.2 + k * period;
			truth.push(t);
			const kick = Math.floor(t * SAMPLE_RATE);
			for (let i = 0; i < 0.15 * SAMPLE_RATE; i++) {
				const env = Math.exp(-i / (0.04 * SAMPLE_RATE));
				samples[kick + i] += 0.8 * env * Math.sin((2 * Math.PI * 60 * i) / SAMPLE_RATE);
			}
			const hat = Math.floor((t + period / 2) * SAMPLE_RATE);
			for (let i = 0; i < 0.03 * SAMPLE_RATE && hat + i < samples.length; i++) {
				samples[hat + i] += 0.15 * Math.exp(-i / (0.008 * SAMPLE_RATE)) * noise[hat + i];
			}
		}
		const result = detectBeats({ samples, sampleRate: SAMPLE_RATE });
		expect(Math.abs(result.bpm - bpm)).toBeLessThan(2);
		for (const t of truth) {
			const nearest = Math.min(...result.beats.map((b) => Math.abs(b - t)));
			expect(nearest).toBeLessThan(0.05);
		}
	});
});
