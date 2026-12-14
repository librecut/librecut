/** Concatenates PCM chunks, with `gapSeconds` of silence between them. */
export function joinAudioChunks({
	chunks,
	sampleRate,
	gapSeconds = 0,
}: {
	chunks: Float32Array[];
	sampleRate: number;
	gapSeconds?: number;
}): Float32Array {
	const gap = Math.round(gapSeconds * sampleRate);
	const gaps = Math.max(0, chunks.length - 1) * gap;
	const out = new Float32Array(
		chunks.reduce((total, chunk) => total + chunk.length, 0) + gaps,
	);
	let offset = 0;
	chunks.forEach((chunk, index) => {
		out.set(chunk, offset);
		offset += chunk.length;
		if (index < chunks.length - 1) offset += gap;
	});
	return out;
}

/** Encodes mono float32 PCM (-1..1) as a 16-bit PCM WAV file. */
export function encodeWav({
	samples,
	sampleRate,
}: {
	samples: Float32Array;
	sampleRate: number;
}): ArrayBuffer {
	const dataBytes = samples.length * 2;
	const buffer = new ArrayBuffer(44 + dataBytes);
	const view = new DataView(buffer);
	// eslint-disable-next-line opencut/prefer-object-params -- tiny local helper.
	const writeTag = (offset: number, tag: string) => {
		for (let i = 0; i < tag.length; i++) view.setUint8(offset + i, tag.charCodeAt(i));
	};
	writeTag(0, "RIFF");
	view.setUint32(4, 36 + dataBytes, true);
	writeTag(8, "WAVE");
	writeTag(12, "fmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	writeTag(36, "data");
	view.setUint32(40, dataBytes, true);
	for (let i = 0; i < samples.length; i++) {
		const clamped = Math.max(-1, Math.min(1, samples[i]));
		view.setInt16(44 + i * 2, Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff), true);
	}
	return buffer;
}
