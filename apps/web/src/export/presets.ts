import type { FrameRate } from "opencut-wasm";
import type { ExportFormat, ExportQuality } from "./index";

/**
 * One-click export presets for common platforms. A preset sets the container,
 * quality and frame rate; the picture size always follows the project's canvas
 * (use a canvas preset to match `aspectRatio`).
 */
export interface ExportPreset {
	id: string;
	label: string;
	description: string;
	format: ExportFormat;
	quality: ExportQuality;
	fps: FrameRate;
	/** Width / height the platform expects, for warning on a mismatch. */
	aspectRatio: number;
}

const fps30: FrameRate = { numerator: 30, denominator: 1 };

export const EXPORT_PRESETS: readonly ExportPreset[] = [
	{
		id: "youtube",
		label: "YouTube",
		description: "16:9, 30 fps, MP4",
		format: "mp4",
		quality: "high",
		fps: fps30,
		aspectRatio: 16 / 9,
	},
	{
		id: "youtube-shorts",
		label: "YouTube Shorts",
		description: "9:16, 30 fps, MP4",
		format: "mp4",
		quality: "high",
		fps: fps30,
		aspectRatio: 9 / 16,
	},
	{
		id: "tiktok",
		label: "TikTok",
		description: "9:16, 30 fps, MP4",
		format: "mp4",
		quality: "high",
		fps: fps30,
		aspectRatio: 9 / 16,
	},
	{
		id: "instagram-reels",
		label: "Instagram Reels",
		description: "9:16, 30 fps, MP4",
		format: "mp4",
		quality: "high",
		fps: fps30,
		aspectRatio: 9 / 16,
	},
	{
		id: "instagram-post",
		label: "Instagram post",
		description: "4:5, 30 fps, MP4",
		format: "mp4",
		quality: "high",
		fps: fps30,
		aspectRatio: 4 / 5,
	},
	{
		id: "twitter",
		label: "X / Twitter",
		description: "16:9, 30 fps, MP4, smaller file",
		format: "mp4",
		quality: "medium",
		fps: fps30,
		aspectRatio: 16 / 9,
	},
];

export function getExportPresetById({
	id,
}: {
	id: string;
}): ExportPreset | undefined {
	return EXPORT_PRESETS.find((preset) => preset.id === id);
}

/** The preset a new export dialog should start on for a given project type. */
export function getDefaultExportPresetId({
	projectType,
}: {
	projectType: string | undefined;
}): string | undefined {
	return projectType === "shorts" ? "youtube-shorts" : undefined;
}

/** True when the canvas shape is far enough from the preset's to be cropped. */
export function isAspectRatioMismatch({
	preset,
	canvas,
}: {
	preset: ExportPreset;
	canvas: { width: number; height: number };
}): boolean {
	if (canvas.width <= 0 || canvas.height <= 0) return false;
	const ratio = canvas.width / canvas.height;
	return Math.abs(ratio - preset.aspectRatio) / preset.aspectRatio > 0.02;
}
