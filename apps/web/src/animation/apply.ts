import type { EditorCore } from "@/core";
import { TICKS_PER_SECOND, mediaTimeFromSeconds } from "@/wasm";
import { generateUUID } from "@/utils/id";
import type { ScalarCurveKeyframePatch } from "./types";
import { getCurveHandlesForNormalizedCubicBezier } from "./curve-bridge";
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
	preset: Pick<AnimationPreset, "keys" | "ease">;
	refs: { trackId: string; elementId: string }[];
}): number {
	const canvas = editor.project.getActive()?.settings.canvasSize;
	const scaleX = canvas ? canvas.width / 1920 : 1;
	const scaleY = canvas ? canvas.height / 1080 : 1;
	const targets = editor.timeline
		.getElementsWithTracks({ elements: refs })
		.filter(({ element }) => element.type !== "audio" && element.type !== "effect");
	const curves: Parameters<EditorCore["timeline"]["upsertKeyframes"]>[0]["curves"] = [];
	const keyframes = targets.flatMap(({ track, element }) => {
		const durationSeconds = Number(element.duration) / TICKS_PER_SECOND;
		const written = preset.keys.map((key) => {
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
				keyframeId: generateUUID(),
			};
		});
		if (preset.ease) {
			curves.push(...buildEaseCurves({ written, ease: preset.ease }));
		}
		return written;
	});
	editor.timeline.upsertKeyframes({ keyframes, curves });
	return targets.length;
}

type WrittenKey = {
	trackId: string;
	elementId: string;
	propertyPath: Parameters<EditorCore["timeline"]["upsertKeyframes"]>[0]["keyframes"][number]["propertyPath"];
	time: number;
	value: unknown;
	keyframeId: string;
};

/** Bezier-eases each consecutive pair of keys the preset wrote on the same property. */
function buildEaseCurves({
	written,
	ease,
}: {
	written: WrittenKey[];
	ease: [number, number, number, number];
}) {
	const byPath = new Map<string, WrittenKey[]>();
	for (const key of written) {
		if (typeof key.value !== "number") continue;
		const list = byPath.get(key.propertyPath) ?? [];
		list.push(key);
		byPath.set(key.propertyPath, list);
	}
	const out: NonNullable<Parameters<EditorCore["timeline"]["upsertKeyframes"]>[0]["curves"]> = [];
	for (const keys of byPath.values()) {
		const sorted = [...keys].sort((a, b) => a.time - b.time);
		for (let i = 0; i < sorted.length - 1; i++) {
			const left = sorted[i];
			const right = sorted[i + 1];
			if (right.time === left.time) continue;
			const handles = getCurveHandlesForNormalizedCubicBezier({
				leftKey: { id: left.keyframeId, time: left.time, value: left.value as number } as never,
				rightKey: { id: right.keyframeId, time: right.time, value: right.value as number } as never,
				cubicBezier: ease,
			});
			if (!handles) continue;
			const base = { trackId: left.trackId, elementId: left.elementId, propertyPath: left.propertyPath, componentKey: "value" };
			const bezierLeft: ScalarCurveKeyframePatch = { segmentToNext: "bezier", rightHandle: handles.rightHandle };
			const bezierRight: ScalarCurveKeyframePatch = { leftHandle: handles.leftHandle };
			out.push({ ...base, keyframeId: left.keyframeId, patch: bezierLeft });
			out.push({ ...base, keyframeId: right.keyframeId, patch: bezierRight });
		}
	}
	return out;
}
