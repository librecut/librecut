"use client";

import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { ANIMATION_PRESETS } from "@/animation/presets";
import { applyAnimationPreset } from "@/animation/apply";
import { DEFAULTS } from "@/timeline/defaults";
import {
	buildEffectElement,
	buildGraphicElement,
	buildTextElement,
} from "@/timeline/element-utils";
import { resolveTextPlacement } from "@/text/placement";
import { TICKS_PER_SECOND, mediaTime, mediaTimeFromSeconds } from "@/wasm";
import { TEMPLATES, type Template, type TemplateAnimation } from "../index";

const GROUPS: Template["group"][] = ["Designs", "Looks"];

export function TemplatesView() {
	const editor = useEditor();

	const insert = (template: Template) => {
		const start = Number(editor.playback.getCurrentTime());
		const canvas = editor.project.getActive()?.settings.canvasSize ?? {
			width: 1920,
			height: 1080,
		};
		// Shapes are squares that fill the canvas's shorter side at scale 1.
		const unit = Math.min(canvas.width, canvas.height);

		const animate = (animations: TemplateAnimation[] | undefined) => {
			const refs = editor.selection.getSelectedElements();
			for (const animation of animations ?? []) {
				const preset =
					typeof animation === "string"
						? ANIMATION_PRESETS.find((p) => p.id === animation)
						: animation;
				if (preset) applyAnimationPreset({ editor, preset, refs });
			}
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
							...resolveTextPlacement({
								params: item.params,
								x: item.x,
								y: item.y,
								canvas,
							}),
							content: item.content,
						},
					},
					startTime,
				});
				editor.timeline.insertElement({ element, placement: { mode: "auto" } });
				animate(item.animations);
			} else if (item.kind === "graphic") {
				const element = buildGraphicElement({
					definitionId: item.definitionId,
					name: item.name,
					startTime,
					params: {
						...item.params,
						"transform.positionX": (item.x ?? 0) * canvas.width,
						"transform.positionY": (item.y ?? 0) * canvas.height,
						"transform.scaleX": (item.w * canvas.width) / unit,
						"transform.scaleY": (item.h * canvas.height) / unit,
					},
				});
				element.duration = duration;
				editor.timeline.insertElement({
					element,
					placement: { mode: "auto", trackType: "graphic" },
				});
				animate(item.animations);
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
			<div className="flex flex-col gap-4">
				{GROUPS.map((group) => (
					<div key={group} className="flex flex-col gap-3">
						<div className="text-muted-foreground text-xs">{group}</div>
						{TEMPLATES.filter((t) => t.group === group).map((template) => (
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
					</div>
				))}
				<p className="text-muted-foreground text-xs">
					Click a template to add it at the playhead, then edit the text, timing
					and colours like any other clip. Drop the grade or effect templates over
					your footage.
				</p>
			</div>
		</PanelView>
	);
}
