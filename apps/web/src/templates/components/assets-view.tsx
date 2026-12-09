"use client";

import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { ANIMATION_PRESETS } from "@/animation/presets";
import { applyAnimationPreset } from "@/animation/apply";
import { DEFAULTS } from "@/timeline/defaults";
import { buildEffectElement, buildTextElement } from "@/timeline/element-utils";
import { TICKS_PER_SECOND, mediaTime, mediaTimeFromSeconds } from "@/wasm";
import { TEMPLATES, type Template } from "../index";

export function TemplatesView() {
	const editor = useEditor();

	const insert = (template: Template) => {
		const start = Number(editor.playback.getCurrentTime());
		const canvas = editor.project.getActive()?.settings.canvasSize ?? {
			width: 1920,
			height: 1080,
		};
		for (const item of template.items) {
			const startTime = mediaTime({
				ticks: Math.round(start + (item.at ?? 0) * TICKS_PER_SECOND),
			});
			const duration = mediaTimeFromSeconds({ seconds: item.duration });
			if (item.kind === "text") {
				const element = buildTextElement({
					raw: {
						...DEFAULTS.text.element,
						name: item.name,
						duration,
						params: {
							...DEFAULTS.text.element.params,
							...item.params,
							"transform.positionX": (item.x ?? 0) * canvas.width,
							"transform.positionY": (item.y ?? 0) * canvas.height,
							content: item.content,
						},
					},
					startTime,
				});
				editor.timeline.insertElement({ element, placement: { mode: "auto" } });
				const refs = editor.selection.getSelectedElements();
				for (const id of item.animations ?? []) {
					const preset = ANIMATION_PRESETS.find((p) => p.id === id);
					if (preset) applyAnimationPreset({ editor, preset, refs });
				}
			} else {
				const element = buildEffectElement({
					effectType: item.effectType,
					startTime,
					duration,
				});
				element.params = { ...element.params, ...(item.params ?? {}) };
				editor.timeline.insertElement({
					element,
					placement: { mode: "auto", trackType: "effect" },
				});
			}
		}
		toast.success(`${template.label} added at the playhead`);
	};

	return (
		<PanelView title="Templates">
			<div className="flex flex-col gap-3">
				{TEMPLATES.map((template) => (
					<button
						key={template.id}
						type="button"
						onClick={() => insert(template)}
						className="hover:ring-ring overflow-hidden rounded-md text-left ring-1 ring-transparent"
					>
						<div
							className="flex h-20 items-end p-3"
							style={{ background: template.swatch }}
						>
							<span className="text-sm font-semibold text-white">
								{template.label}
							</span>
						</div>
						<div className="bg-accent text-muted-foreground px-3 py-2 text-xs">
							{template.description}
						</div>
					</button>
				))}
				<p className="text-muted-foreground text-xs">
					Click a template to add it at the playhead, then edit the text, timing
					and colours like any other clip.
				</p>
			</div>
		</PanelView>
	);
}
