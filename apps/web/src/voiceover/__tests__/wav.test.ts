import { describe, expect, test } from "bun:test";
import { encodeWav, joinAudioChunks } from "../wav";

describe("encodeWav", () => {
	test("writes a mono 16-bit PCM header at the given sample rate", () => {
		const wav = encodeWav({ samples: new Float32Array(240), sampleRate: 24000 });
		const view = new DataView(wav);
		const tag = (o: number) => String.fromCharCode(...new Uint8Array(wav, o, 4));
		expect(tag(0)).toBe("RIFF");
		expect(tag(8)).toBe("WAVE");
		expect(tag(36)).toBe("data");
		expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
		expect(view.getUint16(22, true)).toBe(1);
		expect(view.getUint32(24, true)).toBe(24000);
		expect(view.getUint32(28, true)).toBe(48000);
		expect(view.getUint16(34, true)).toBe(16);
		expect(view.getUint32(40, true)).toBe(480);
		expect(wav.byteLength).toBe(44 + 480);
	});

	test("converts and clamps samples", () => {
		const wav = encodeWav({
			samples: new Float32Array([0, 1, -1, 2, -2, 0.5]),
			sampleRate: 24000,
		});
		const view = new DataView(wav);
		const at = (i: number) => view.getInt16(44 + i * 2, true);
		expect([at(0), at(1), at(2), at(3), at(4)]).toEqual([0, 32767, -32768, 32767, -32768]);
		expect(at(5)).toBe(16384);
	});
});

describe("joinAudioChunks", () => {
	test("inserts silence between chunks only", () => {
		const out = joinAudioChunks({
			chunks: [new Float32Array([1, 1]), new Float32Array([2]), new Float32Array([3])],
			sampleRate: 10,
			gapSeconds: 0.2,
		});
		expect(Array.from(out)).toEqual([1, 1, 0, 0, 2, 0, 0, 3]);
	});

	test("handles no chunks", () => {
		expect(joinAudioChunks({ chunks: [], sampleRate: 24000, gapSeconds: 1 }).length).toBe(0);
	});
});
