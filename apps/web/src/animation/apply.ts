import type { EditorCore } from "@/core";
import { TICKS_PER_SECOND, mediaTimeFromSeconds } from "@/wasm";
import type { AnimationPreset } from "./presets";

const NEUTRAL: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
};

/** Adds an animation preset's keyframes to elements. Returns how many elements were animated. */
export function applyAnimationPreset({
	editor,
	preset,
	refs,
}: {
	editor: EditorCore;
	preset: Pick<AnimationPreset, "keys">;
	refs: { trackId: string; elementId: string }[];
}): number {
	const canvas = editor.project.getActive()?.settings.canvasSize;
	const scaleX = canvas ? canvas.width / 1920 : 1;
	const scaleY = canvas ? canvas.height / 1080 : 1;
	const targets = editor.timeline
		.getElementsWithTracks({ elements: refs })
		.filter(({ element }) => element.type !== "audio" && element.type !== "effect");
	const keyframes = targets.flatMap(({ track, element }) => {
		const durationSeconds = Number(element.duration) / TICKS_PER_SECOND;
		return preset.keys.map((key) => {
			const raw = (element.params as Record<string, unknown>)[key.path];
			const base = typeof raw === "number" ? raw : NEUTRAL[key.path];
			// Slide distances are authored for a 1920x1080 canvas.
			const offsetScale =
				key.path === "transform.positionX"
					? scaleX
					: key.path === "transform.positionY"
						? scaleY
						: 1;
			const value =
				key.mode === "set"
					? key.value
					: key.mode === "add"
						? base + key.value * offsetScale
						: base * key.value;
			const seconds = key.fromEnd ? durationSeconds - key.at : key.at;
			return {
				trackId: track.id,
				elementId: element.id,
				propertyPath: key.path,
				time: mediaTimeFromSeconds({ seconds: Math.max(0, seconds) }),
				value,
				interpolation: "linear" as const,
			};
		});
	});
	editor.timeline.upsertKeyframes({ keyframes });
	return targets.length;
}
