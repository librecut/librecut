/**
 * Offline beat detection on mono PCM. Pure and deterministic.
 *
 * Pipeline: box-downsample to ~11 kHz -> log-magnitude spectral flux onset
 * envelope -> adaptive peak picking -> tempo by comb-weighted autocorrelation
 * (70-180 BPM) -> joint period/phase grid search against the envelope -> grid
 * beats snapped to nearby onsets. If no stable tempo is found, the raw onsets
 * are returned with bpm 0.
 *
 * Assumes a roughly constant tempo; it does not follow tempo changes.
 */

export interface BeatDetectionResult {
	/** Estimated tempo, or 0 when no stable tempo was found. */
	bpm: number;
	/** Beat times in seconds from the start of the input. */
	beats: number[];
}

const TARGET_RATE = 11025;
const FRAME = 512;
const HOP = 128;
const MIN_BPM = 70;
const MAX_BPM = 180;
const SILENCE_RMS = 1e-3;

function downsample({
	samples,
	factor,
}: {
	samples: Float32Array;
	factor: number;
}): Float32Array {
	if (factor <= 1) return samples;
	const out = new Float32Array(Math.floor(samples.length / factor));
	for (let i = 0; i < out.length; i++) {
		let sum = 0;
		const base = i * factor;
		for (let j = 0; j < factor; j++) sum += samples[base + j];
		out[i] = sum / factor;
	}
	return out;
}

function fftMagnitudes({
	frame,
	re,
	im,
	cos,
	sin,
	rev,
}: {
	frame: Float64Array;
	re: Float64Array;
	im: Float64Array;
	cos: Float64Array;
	sin: Float64Array;
	rev: Uint32Array;
}): void {
	const n = frame.length;
	for (let i = 0; i < n; i++) {
		re[rev[i]] = frame[i];
		im[rev[i]] = 0;
	}
	for (let size = 2; size <= n; size <<= 1) {
		const half = size >> 1;
		const step = n / size;
		for (let start = 0; start < n; start += size) {
			for (let k = 0; k < half; k++) {
				const c = cos[k * step];
				const s = sin[k * step];
				const a = start + k;
				const b = a + half;
				const tr = re[b] * c + im[b] * s;
				const ti = im[b] * c - re[b] * s;
				re[b] = re[a] - tr;
				im[b] = im[a] - ti;
				re[a] += tr;
				im[a] += ti;
			}
		}
	}
}

function computeOnsetEnvelope({
	samples,
}: {
	samples: Float32Array;
}): Float64Array {
	const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
	const flux = new Float64Array(frames);
	if (frames < 2) return flux;

	const window = new Float64Array(FRAME);
	const cos = new Float64Array(FRAME / 2);
	const sin = new Float64Array(FRAME / 2);
	const rev = new Uint32Array(FRAME);
	const bits = Math.log2(FRAME);
	for (let i = 0; i < FRAME; i++) {
		window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));
		let r = 0;
		for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
		rev[i] = r;
	}
	for (let k = 0; k < FRAME / 2; k++) {
		cos[k] = Math.cos((2 * Math.PI * k) / FRAME);
		sin[k] = Math.sin((2 * Math.PI * k) / FRAME);
	}

	const frame = new Float64Array(FRAME);
	const re = new Float64Array(FRAME);
	const im = new Float64Array(FRAME);
	const bins = FRAME / 2;
	// Favor low bins so kicks outweigh off-beat hats when both are present.
	const binWeight = new Float64Array(bins);
	for (let k = 1; k < bins; k++) binWeight[k] = 1 / Math.sqrt(k);
	let prev = new Float64Array(bins);
	let cur = new Float64Array(bins);

	for (let f = 0; f < frames; f++) {
		const offset = f * HOP;
		for (let i = 0; i < FRAME; i++) frame[i] = samples[offset + i] * window[i];
		fftMagnitudes({ frame, re, im, cos, sin, rev });
		let sum = 0;
		for (let k = 1; k < bins; k++) {
			const mag = (2 * Math.hypot(re[k], im[k])) / FRAME;
			cur[k] = Math.log1p(1000 * mag);
			const diff = cur[k] - prev[k];
			if (f > 0 && diff > 0) sum += diff * binWeight[k];
		}
		flux[f] = sum;
		[prev, cur] = [cur, prev];
	}
	return flux;
}

function movingAverage({
	values,
	radius,
}: {
	values: Float64Array;
	radius: number;
}): Float64Array {
	const out = new Float64Array(values.length);
	let sum = 0;
	let lo = 0;
	let hi = -1;
	for (let i = 0; i < values.length; i++) {
		const wantHi = Math.min(values.length - 1, i + radius);
		const wantLo = Math.max(0, i - radius);
		while (hi < wantHi) sum += values[++hi];
		while (lo < wantLo) sum -= values[lo++];
		out[i] = sum / (hi - lo + 1);
	}
	return out;
}

/** Envelope minus its local mean, half-wave rectified. */
function normalizeEnvelope({ flux }: { flux: Float64Array }): Float64Array {
	const mean = movingAverage({ values: flux, radius: 40 });
	const out = new Float64Array(flux.length);
	for (let i = 0; i < flux.length; i++) out[i] = Math.max(0, flux[i] - mean[i]);
	return out;
}

function pickPeaks({ env }: { env: Float64Array }): number[] {
	let max = 0;
	for (const v of env) if (v > max) max = v;
	if (max <= 0) return [];

	const sorted = Array.from(env).sort((a, b) => a - b);
	const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? max;
	const threshold = Math.max(0.25 * max, 0.5 * p95);
	const minGap = Math.round(0.1 / (HOP / TARGET_RATE));
	const peaks: number[] = [];
	for (let i = 1; i < env.length - 1; i++) {
		const v = env[i];
		if (v < threshold || v < env[i - 1] || v < env[i + 1]) continue;
		const last = peaks[peaks.length - 1];
		if (last !== undefined && i - last < minGap) {
			if (v > env[last]) peaks[peaks.length - 1] = i;
			continue;
		}
		peaks.push(i);
	}
	return peaks;
}

function estimatePeriodFrames({
	env,
	frameRate,
}: {
	env: Float64Array;
	frameRate: number;
}): number | null {
	const n = env.length;
	let mean = 0;
	for (const v of env) mean += v;
	mean /= n;
	const x = env.map((v) => v - mean);
	const maxLag = Math.min(n - 1, Math.ceil((frameRate * 60 * 4) / MIN_BPM));
	const acf = new Float64Array(maxLag + 1);
	for (let lag = 0; lag <= maxLag; lag++) {
		let s = 0;
		for (let i = lag; i < n; i++) s += x[i] * x[i - lag];
		acf[lag] = s / (n - lag);
	}
	if (acf[0] <= 0) return null;

	const at = (lag: number): number => {
		if (lag < 1 || lag > maxLag) return 0;
		const lo = Math.floor(lag);
		const frac = lag - lo;
		return acf[lo] * (1 - frac) + acf[Math.min(maxLag, lo + 1)] * frac;
	};

	const minLag = (frameRate * 60) / MAX_BPM;
	const longest = (frameRate * 60) / MIN_BPM;
	let bestLag = 0;
	let bestScore = 0;
	for (let lag = Math.floor(minLag); lag <= Math.ceil(longest); lag++) {
		if (lag < minLag || lag > longest) continue;
		// A true beat period also repeats at 2x and 4x; a half-period
		// candidate does not repeat at its own half, which disambiguates octaves.
		const score = at(lag) + 0.5 * at(2 * lag) + 0.25 * at(4 * lag);
		if (score > bestScore) {
			bestScore = score;
			bestLag = lag;
		}
	}
	if (bestLag === 0 || at(bestLag) / acf[0] < 0.05) return null;
	return bestLag;
}

function fitGrid({
	env,
	period,
}: {
	env: Float64Array;
	period: number;
}): { period: number; phase: number; score: number } {
	// Max-pool +-1 frame so a grid point need not hit the exact peak frame.
	const pooled = new Float64Array(env.length);
	for (let i = 0; i < env.length; i++) {
		pooled[i] = Math.max(env[i], env[i - 1] ?? 0, env[i + 1] ?? 0);
	}
	let best = { period, phase: 0, score: -1 };
	for (let d = -30; d <= 30; d++) {
		const p = period * (1 + d / 1000);
		const phases = Math.max(1, Math.round(p));
		for (let ph = 0; ph < phases; ph++) {
			let score = 0;
			for (let t = ph; t < env.length; t += p) score += pooled[Math.round(t)];
			if (score > best.score) best = { period: p, phase: ph, score };
		}
	}
	return best;
}

export function detectBeats({
	samples,
	sampleRate,
}: {
	samples: Float32Array;
	sampleRate: number;
}): BeatDetectionResult {
	const empty = { bpm: 0, beats: [] };
	if (samples.length === 0 || sampleRate <= 0) return empty;

	let energy = 0;
	for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
	if (Math.sqrt(energy / samples.length) < SILENCE_RMS * 0.1) return empty;

	const factor = Math.max(1, Math.round(sampleRate / TARGET_RATE));
	const rate = sampleRate / factor;
	const frameRate = rate / HOP;
	const frameTime = (i: number): number => (i * HOP + FRAME / 2) / rate;

	const env = normalizeEnvelope({
		flux: computeOnsetEnvelope({ samples: downsample({ samples, factor }) }),
	});
	const peaks = pickPeaks({ env });
	if (peaks.length === 0) return empty;

	const rawOnsets = peaks.map(frameTime);
	if (peaks.length < 4) return { bpm: 0, beats: rawOnsets };

	const coarse = estimatePeriodFrames({ env, frameRate });
	if (coarse === null) return { bpm: 0, beats: rawOnsets };

	const grid = fitGrid({ env, period: coarse });
	const tolerance = Math.max(2, Math.round(grid.period * 0.15));
	const supported: { t: number; hit: boolean }[] = [];
	let pi = 0;
	for (let t = grid.phase; t < env.length; t += grid.period) {
		while (pi < peaks.length && peaks[pi] < t - tolerance) pi++;
		let near = -1;
		for (let j = pi; j < peaks.length && peaks[j] <= t + tolerance; j++) {
			if (near === -1 || Math.abs(peaks[j] - t) < Math.abs(peaks[near] - t)) {
				near = j;
			}
		}
		supported.push({ t: near === -1 ? t : peaks[near], hit: near !== -1 });
	}
	const hits = supported.filter((s) => s.hit).length;
	if (hits < 4 || hits / supported.length < 0.4) {
		return { bpm: 0, beats: rawOnsets };
	}
	const first = supported.findIndex((s) => s.hit);
	const last = supported.length - 1 - [...supported].reverse().findIndex((s) => s.hit);
	const beats = supported.slice(first, last + 1).map((s) => frameTime(s.t));

	return { bpm: (60 * frameRate) / grid.period, beats };
}
