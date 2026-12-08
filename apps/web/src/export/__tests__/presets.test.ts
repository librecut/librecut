import { describe, expect, test } from "bun:test";
import {
	EXPORT_PRESETS,
	getDefaultExportPresetId,
	getExportPresetById,
	isAspectRatioMismatch,
} from "../presets";

describe("export presets", () => {
	test("ids are unique and resolvable", () => {
		const ids = EXPORT_PRESETS.map((preset) => preset.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			expect(getExportPresetById({ id })?.id).toBe(id);
		}
		expect(getExportPresetById({ id: "nope" })).toBeUndefined();
	});

	test("shorts projects default to the YouTube Shorts preset", () => {
		expect(getDefaultExportPresetId({ projectType: "shorts" })).toBe(
			"youtube-shorts",
		);
		expect(getDefaultExportPresetId({ projectType: "standard" })).toBeUndefined();
		expect(getDefaultExportPresetId({ projectType: undefined })).toBeUndefined();
	});

	test("flags a canvas whose shape does not match the preset", () => {
		const tiktok = getExportPresetById({ id: "tiktok" });
		if (!tiktok) throw new Error("missing preset");
		expect(
			isAspectRatioMismatch({ preset: tiktok, canvas: { width: 1920, height: 1080 } }),
		).toBe(true);
		expect(
			isAspectRatioMismatch({ preset: tiktok, canvas: { width: 1080, height: 1920 } }),
		).toBe(false);
	});
});
