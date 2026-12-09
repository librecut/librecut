import { DraggableItem } from "@/components/editor/panels/assets/draggable-item";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import { DEFAULTS } from "@/timeline/defaults";
import { buildTextElement } from "@/timeline/element-utils";
import type { MediaTime } from "@/wasm";
import { TEXT_PRESETS } from "../presets";

export function TextView() {
	const editor = useEditor();

	const addText = ({
		currentTime,
		content,
		name,
		params,
	}: {
		currentTime: MediaTime;
		content: string;
		name: string;
		params: Record<string, string | number | boolean>;
	}) => {
		const activeScene = editor.scenes.getActiveScene();
		if (!activeScene) return;

		const element = buildTextElement({
			raw: {
				...DEFAULTS.text.element,
				name,
				params: { ...DEFAULTS.text.element.params, ...params, content },
			},
			startTime: currentTime,
		});

		editor.timeline.insertElement({
			element,
			placement: { mode: "auto" },
		});
	};

	return (
		<PanelView title="Text">
			<div className="grid grid-cols-2 gap-2">
				<DraggableItem
					name="Default text"
					preview={
						<div className="bg-accent flex size-full items-center justify-center rounded">
							<span className="text-xs select-none">Default text</span>
						</div>
					}
					dragData={{
						id: "temp-text-id",
						type: DEFAULTS.text.element.type,
						name: DEFAULTS.text.element.name,
						content: "Default text",
					}}
					aspectRatio={1}
					onAddToTimeline={({ currentTime }) =>
						addText({
							currentTime,
							content: "Default text",
							name: "Text",
							params: {},
						})
					}
					shouldShowLabel={false}
				/>
				{TEXT_PRESETS.map((preset) => (
					<DraggableItem
						key={preset.id}
						name={preset.label}
						preview={
							<div className="bg-accent flex size-full items-center justify-center rounded">
								<span className="select-none" style={preset.previewStyle}>
									{preset.content}
								</span>
							</div>
						}
						dragData={{
							id: `text-preset-${preset.id}`,
							type: "text",
							name: preset.label,
							content: preset.content,
							params: preset.params,
						}}
						aspectRatio={1}
						onAddToTimeline={({ currentTime }) =>
							addText({
								currentTime,
								content: preset.content,
								name: preset.label,
								params: preset.params,
							})
						}
						shouldShowLabel={false}
					/>
				))}
			</div>
		</PanelView>
	);
}
