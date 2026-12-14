/** Longest text, in characters, handed to a TTS model in one call. */
export const DEFAULT_MAX_CHUNK_CHARS = 280;

const SENTENCE_BREAK = /(?<=[.!?…]["')\]]*)\s+|\n+/;
const CLAUSE_BREAK = /(?<=[,;:—])\s+/;

/**
 * Splits `text` into pieces of at most `maxChars` characters for a TTS model.
 * Breaks fall on sentence ends first, then clauses, then words; short
 * sentences are merged so the model gets natural runs of speech.
 */
export function chunkText({
	text,
	maxChars = DEFAULT_MAX_CHUNK_CHARS,
}: {
	text: string;
	maxChars?: number;
}): string[] {
	const limit = Math.max(1, Math.floor(maxChars));
	const sentences = text
		.split(SENTENCE_BREAK)
		.map((sentence) => sentence.replace(/\s+/g, " ").trim())
		.filter((sentence) => sentence.length > 0);

	const pieces = sentences.flatMap((sentence) =>
		sentence.length <= limit ? [sentence] : splitLong({ sentence, limit }),
	);

	const chunks: string[] = [];
	let current = "";
	for (const piece of pieces) {
		if (current === "") {
			current = piece;
		} else if (current.length + 1 + piece.length <= limit) {
			current = `${current} ${piece}`;
		} else {
			chunks.push(current);
			current = piece;
		}
	}
	if (current !== "") chunks.push(current);
	return chunks;
}

function splitLong({
	sentence,
	limit,
}: {
	sentence: string;
	limit: number;
}): string[] {
	const clauses = sentence.split(CLAUSE_BREAK).filter((c) => c.length > 0);
	const out: string[] = [];
	let current = "";
	const flush = () => {
		if (current !== "") out.push(current);
		current = "";
	};
	for (const clause of clauses) {
		if (clause.length > limit) {
			flush();
			out.push(...splitWords({ text: clause, limit }));
		} else if (current === "") {
			current = clause;
		} else if (current.length + 1 + clause.length <= limit) {
			current = `${current} ${clause}`;
		} else {
			flush();
			current = clause;
		}
	}
	flush();
	return out;
}

function splitWords({ text, limit }: { text: string; limit: number }): string[] {
	const out: string[] = [];
	let current = "";
	for (let word of text.split(" ")) {
		while (word.length > limit) {
			if (current !== "") {
				out.push(current);
				current = "";
			}
			out.push(word.slice(0, limit));
			word = word.slice(limit);
		}
		if (current === "") current = word;
		else if (current.length + 1 + word.length <= limit) current += ` ${word}`;
		else {
			out.push(current);
			current = word;
		}
	}
	if (current !== "") out.push(current);
	return out;
}
