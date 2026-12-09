"use client";

import { useEffect, useRef, useCallback } from "react";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { DraggableItem } from "@/components/editor/panels/assets/draggable-item";
import { effectsRegistry, EFFECT_TARGET_ELEMENT_TYPES } from "@/effects";
import { effectPreviewService } from "@/services/renderer/effect-preview";
import { useEditor } from "@/editor/use-editor";
import { buildEffectElement } from "@/timeline/element-utils";
import type { EffectDefinition } from "@/effects/types";

const FILTER_PREFIX = "filter-";
const ADJUST_TYPE = "color-adjust";

export function EffectsView() {
	const all = effectsRegistry.getAll();
	const filters = all.filter((effect) => effect.type.startsWith(FILTER_PREFIX));
	const effects = all.filter(
		(effect) =>
			!effect.type.startsWith(FILTER_PREFIX) && effect.type !== ADJUST_TYPE,
	);

	return (
		<PanelView title="Effects">
			<div className="flex flex-col gap-5">
				<section className="flex flex-col gap-2">
					<h3 className="text-muted-foreground text-xs font-medium">Filters</h3>
					<EffectsGrid effects={filters} />
				</section>
				<section className="flex flex-col gap-2">
					<h3 className="text-muted-foreground text-xs font-medium">Effects</h3>
					<EffectsGrid effects={effects} />
				</section>
			</div>
		</PanelView>
	);
}

export function AdjustmentView() {
	const adjust = effectsRegistry
		.getAll()
		.filter((effect) => effect.type === ADJUST_TYPE);

	return (
		<PanelView title="Adjustment">
			<p className="text-muted-foreground mb-3 text-xs">
				Add Adjust to the timeline, then select it to change brightness,
				contrast, saturation, hue, temperature, tint, fade, sharpen, vignette
				and grain. It colours every clip beneath it.
			</p>
			<EffectsGrid effects={adjust} />
		</PanelView>
	);
}

function EffectsGrid({ effects }: { effects: EffectDefinition[] }) {
	return (
		<div
			className="grid gap-2"
			style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))" }}
		>
			{effects.map((effect) => (
				<EffectItem key={effect.type} effect={effect} />
			))}
		</div>
	);
}

function EffectPreviewCanvas({ effectType }: { effectType: string }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const render = () => {
			if (canvasRef.current) {
				effectPreviewService.renderPreview({
					effectType,
					params: {},
					targetCanvas: canvasRef.current,
				});
			}
		};

		render();
		return effectPreviewService.onPreviewImageReady({ callback: render });
	}, [effectType]);

	return <canvas ref={canvasRef} className="size-full" />;
}

function EffectItem({ effect }: { effect: EffectDefinition }) {
	const editor = useEditor();

	const handleAddToTimeline = useCallback(() => {
		const currentTime = editor.playback.getCurrentTime();
		const element = buildEffectElement({
			effectType: effect.type,
			startTime: currentTime,
		});

		editor.timeline.insertElement({
			placement: { mode: "auto", trackType: "effect" },
			element,
		});
	}, [editor, effect.type]);

	const preview = <EffectPreviewCanvas effectType={effect.type} />;

	return (
		<DraggableItem
			name={effect.name}
			preview={preview}
			dragData={{
				id: effect.type,
				name: effect.name,
				type: "effect",
				effectType: effect.type,
				targetElementTypes: EFFECT_TARGET_ELEMENT_TYPES,
			}}
			onAddToTimeline={handleAddToTimeline}
			aspectRatio={1}
			isRounded
			variant="card"
			containerClassName="w-full"
		/>
	);
}
