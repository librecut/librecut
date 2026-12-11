import type {
	TranscriptionSegment,
	TranscriptionWord,
	CaptionChunk,
} from "@/transcription/types";
import {
	DEFAULT_WORDS_PER_CAPTION,
	MIN_CAPTION_DURATION_SECONDS,
} from "@/transcription/caption-defaults";

export function buildCaptionChunks({
	segments,
	wordsPerChunk = DEFAULT_WORDS_PER_CAPTION,
	minDuration = MIN_CAPTION_DURATION_SECONDS,
}: {
	segments: TranscriptionSegment[];
	wordsPerChunk?: number;
	minDuration?: number;
}): CaptionChunk[] {
	const captions: CaptionChunk[] = [];
	let globalEndTime = 0;

	for (const segment of segments) {
		const words = segment.text.trim().split(/\s+/);
		if (words.length === 0 || (words.length === 1 && words[0] === "")) continue;

		const segmentDuration = segment.end - segment.start;
		const wordsPerSecond = words.length / segmentDuration;

		const chunks: string[] = [];
		for (let i = 0; i < words.length; i += wordsPerChunk) {
			chunks.push(words.slice(i, i + wordsPerChunk).join(" "));
		}

		let chunkStartTime = segment.start;
		for (const chunk of chunks) {
			const chunkWords = chunk.split(/\s+/).length;
			const chunkDuration = Math.max(minDuration, chunkWords / wordsPerSecond);
			const adjustedStartTime = Math.max(chunkStartTime, globalEndTime);

			captions.push({
				text: chunk,
				startTime: adjustedStartTime,
				duration: chunkDuration,
			});

			globalEndTime = adjustedStartTime + chunkDuration;
			chunkStartTime += chunkDuration;
		}
	}

	return captions;
}

/** Estimated word timings when the model gave none: the segment is split by character count. */
function estimateWords(segment: TranscriptionSegment): TranscriptionWord[] {
	const texts = segment.text.trim().split(/\s+/).filter(Boolean);
	const totalWeight = texts.reduce((sum, text) => sum + text.length + 1, 0);
	const duration = Math.max(0, segment.end - segment.start);
	let cursor = segment.start;
	return texts.map((text) => {
		const span = (duration * (text.length + 1)) / totalWeight;
		const word = { text, start: cursor, end: cursor + span };
		cursor += span;
		return word;
	});
}

/** Chunks that follow real (or estimated) word timings, each carrying its words. */
export function buildWordCaptionChunks({
	segments,
	wordsPerChunk = DEFAULT_WORDS_PER_CAPTION,
	minDuration = MIN_CAPTION_DURATION_SECONDS,
}: {
	segments: TranscriptionSegment[];
	wordsPerChunk?: number;
	minDuration?: number;
}): CaptionChunk[] {
	const words = segments.flatMap((segment) =>
		segment.words && segment.words.length > 0
			? segment.words
			: estimateWords(segment),
	);

	const groups: TranscriptionWord[][] = [];
	for (let i = 0; i < words.length; i += wordsPerChunk) {
		groups.push(words.slice(i, i + wordsPerChunk));
	}

	return groups.map((group, index) => {
		const startTime = group[0].start;
		const next = groups[index + 1]?.[0];
		// Hold the last word briefly, but never run into the next caption.
		const wanted = Math.max(
			group[group.length - 1].end + 0.1 - startTime,
			minDuration,
		);
		const room = next ? next.start - startTime : Number.POSITIVE_INFINITY;
		const duration = Math.max(0.05, Math.min(wanted, room));
		return {
			text: group.map((word) => word.text).join(" "),
			startTime,
			duration,
			words: group,
		};
	});
}
