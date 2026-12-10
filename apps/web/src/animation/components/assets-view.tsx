"use client";

import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { applyAnimationPreset } from "../apply";
import { ANIMATION_PRESETS, type AnimationPreset } from "../presets";

const GROUPS: AnimationPreset["group"][] = ["In", "Out", "Loop", "Punch"];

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
		applyAnimationPreset({ editor, preset, refs: selected });
		toast.success(`${preset.label} applied`);
	};

	return (
		<PanelView title="Animations">
			<div className="flex flex-col gap-4">
				{GROUPS.map((group) => (
					<div key={group}>
						<div className="text-muted-foreground mb-2 text-xs">
							{group === "Loop" ? "Continuous" : group === "Punch" ? "Punch-ins (at clip start)" : group}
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
