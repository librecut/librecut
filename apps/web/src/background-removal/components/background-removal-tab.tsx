import { useState } from "react";
import { useEditor } from "@/editor/use-editor";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
	Section,
	SectionContent,
	SectionField,
	SectionFields,
	SectionHeader,
	SectionTitle,
} from "@/components/section";
import { loadSegmenter } from "@/background-removal/segmenter";
import {
	DEFAULT_BACKGROUND_REMOVAL,
	type BackgroundRemovalConfig,
} from "@/background-removal/mask-math";
import type { ImageElement, VideoElement } from "@/timeline";

export function BackgroundRemovalTab({
	element,
	trackId,
}: {
	element: VideoElement | ImageElement;
	trackId: string;
}) {
	const editor = useEditor();
	const config = element.backgroundRemoval ?? DEFAULT_BACKGROUND_REMOVAL;
	const [draft, setDraft] = useState<{
		softness?: number;
		threshold?: number;
	}>({});

	const commit = (patch: Partial<BackgroundRemovalConfig>) => {
		editor.timeline.updateElements({
			updates: [
				{
					trackId,
					elementId: element.id,
					patch: { backgroundRemoval: { ...config, ...patch } },
				},
			],
		});
		setDraft({});
	};

	const toggle = (enabled: boolean) => {
		// Start loading the model now so the toast and download happen on
		// toggle rather than mid-playback; failures are toasted by the loader.
		if (enabled) loadSegmenter().catch(() => {});
		commit({ enabled });
	};

	const softness = draft.softness ?? config.softness;
	const threshold = draft.threshold ?? config.threshold;

	return (
		<Section collapsible sectionKey={`${element.id}:background-removal`}>
			<SectionHeader>
				<SectionTitle>Remove background</SectionTitle>
			</SectionHeader>
			<SectionContent>
				<SectionFields>
					<div className="flex items-center justify-between">
						<span className="text-sm">Remove background</span>
						<Switch checked={config.enabled} onCheckedChange={toggle} />
					</div>
					<p className="text-muted-foreground text-xs">
						Cuts out the person so lower tracks show through. Works best with
						one person close to the camera; hair edges may be rough.
					</p>
					<SectionField label="Edge softness">
						<Slider
							disabled={!config.enabled}
							min={0}
							max={1}
							step={0.01}
							value={[softness]}
							onValueChange={([value]) =>
								setDraft((d) => ({ ...d, softness: value }))
							}
							onValueCommit={([value]) => commit({ softness: value })}
						/>
					</SectionField>
					<SectionField label="Threshold">
						<Slider
							disabled={!config.enabled}
							min={0.1}
							max={0.9}
							step={0.01}
							value={[threshold]}
							onValueChange={([value]) =>
								setDraft((d) => ({ ...d, threshold: value }))
							}
							onValueCommit={([value]) => commit({ threshold: value })}
						/>
					</SectionField>
				</SectionFields>
			</SectionContent>
		</Section>
	);
}
