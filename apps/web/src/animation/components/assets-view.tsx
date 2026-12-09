"use client";

import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { TICKS_PER_SECOND, mediaTimeFromSeconds } from "@/wasm";
import { ANIMATION_PRESETS, type AnimationPreset } from "../presets";

const GROUPS: AnimationPreset["group"][] = ["In", "Out", "Loop"];
const NEUTRAL: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
};

export function AnimationView() {
	const editor = useEditor();
	const selected = useEditor((e) => e.selection.getSelectedElements());

	const apply = (preset: AnimationPreset) => {
		const targets = editor.timeline
			.getElementsWithTracks({ elements: selected })
			.filter(({ element }) => element.type !== "audio" && element.type !== "effect");
		if (targets.length === 0) {
			toast.error("Select a clip, text or sticker on the timeline first");
			return;
		}
		const keyframes = targets.flatMap(({ track, element }) => {
			const durationSeconds = Number(element.duration) / TICKS_PER_SECOND;
			return preset.keys.map((key) => {
				const raw = (element.params as Record<string, unknown>)[key.path];
				const base = typeof raw === "number" ? raw : NEUTRAL[key.path];
				const value =
					key.mode === "set" ? key.value : key.mode === "add" ? base + key.value : base * key.value;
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
		toast.success(`${preset.label} applied`);
	};

	return (
		<PanelView title="Animations">
			<div className="flex flex-col gap-4">
				{GROUPS.map((group) => (
					<div key={group}>
						<div className="text-muted-foreground mb-2 text-xs">
							{group === "Loop" ? "Continuous" : group}
						</div>
						<div className="grid grid-cols-2 gap-2">
							{ANIMATION_PRESETS.filter((p) => p.group === group).map((preset) => (
								<button
									key={preset.id}
									type="button"
									onClick={() => apply(preset)}
									className="bg-accent hover:bg-accent/70 rounded px-2 py-3 text-xs"
								>
									{preset.label}
								</button>
							))}
						</div>
					</div>
				))}
				<p className="text-muted-foreground text-xs">
					Select a clip or text on the timeline, then click a preset. Edit the result
					with the keyframes in its properties.
				</p>
			</div>
		</PanelView>
	);
}
