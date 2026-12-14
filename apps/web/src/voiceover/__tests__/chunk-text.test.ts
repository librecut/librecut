import { describe, expect, test } from "bun:test";
import { chunkText } from "../chunk-text";

describe("chunkText", () => {
	test("returns nothing for blank text", () => {
		expect(chunkText({ text: "  \n " })).toEqual([]);
	});

	test("keeps short text in one chunk", () => {
		expect(chunkText({ text: "Hello there. How are you?" })).toEqual([
			"Hello there. How are you?",
		]);
	});

	test("splits on sentence ends once the limit is reached", () => {
		const chunks = chunkText({
			text: "First sentence here. Second sentence here. Third one.",
			maxChars: 30,
		});
		expect(chunks).toEqual([
			"First sentence here.",
			"Second sentence here.",
			"Third one.",
		]);
	});

	test("splits an over-long sentence on clauses, then words", () => {
		const text = "alpha beta, gamma delta, epsilon zeta eta theta iota kappa";
		const chunks = chunkText({ text, maxChars: 24 });
		expect(chunks.every((c) => c.length <= 24)).toBe(true);
		expect(chunks.join(" ")).toBe(text);
	});

	test("hard-splits a word longer than the limit", () => {
		const chunks = chunkText({ text: "a".repeat(25), maxChars: 10 });
		expect(chunks).toEqual(["a".repeat(10), "a".repeat(10), "a".repeat(5)]);
	});

	test("never loses words on long input", () => {
		const text = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ") + ".";
		const chunks = chunkText({ text, maxChars: 100 });
		expect(chunks.every((c) => c.length <= 100)).toBe(true);
		expect(chunks.join(" ")).toBe(text);
	});
});
