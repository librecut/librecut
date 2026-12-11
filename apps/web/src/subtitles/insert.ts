import type { EditorCore } from "@/core";
import {
	AddTrackCommand,
	BatchCommand,
	InsertElementCommand,
} from "@/commands";
import {
	buildKaraokeElements,
	buildSubtitleTextElement,
} from "./build-subtitle-text-element";
import type { SubtitleCue, SubtitleStyleOverrides } from "./types";

export function insertCaptionChunksAsTextTrack({
	editor,
	captions,
}: {
	editor: EditorCore;
	captions: SubtitleCue[];
}): string | null {
	if (captions.length === 0) {
		return null;
	}

	const addTrackCommand = new AddTrackCommand({ type: "text", index: 0 });
	const trackId = addTrackCommand.getTrackId();
	const canvasSize = editor.project.getActive().settings.canvasSize;
	const insertCommands = captions.map(
		(caption, index) =>
			new InsertElementCommand({
				placement: { mode: "explicit", trackId },
				element: buildSubtitleTextElement({
					index,
					caption,
					canvasSize,
				}),
			}),
	);
	editor.command.execute({
		command: new BatchCommand([addTrackCommand, ...insertCommands]),
	});

	return trackId;
}

/**
 * Inserts word-by-word highlighted captions: the caption lines on one track and
 * the per-word highlight overlays on a track above it, so both stay editable.
 * Cues without word timings are inserted as plain lines.
 */
export function insertKaraokeCaptions({
	editor,
	captions,
	highlightStyle,
}: {
	editor: EditorCore;
	captions: SubtitleCue[];
	highlightStyle: SubtitleStyleOverrides;
}): { lineTrackId: string; highlightTrackId: string } | null {
	if (captions.length === 0) return null;

	const canvasSize = editor.project.getActive().settings.canvasSize;
	const lineTrack = new AddTrackCommand({ type: "text", index: 0 });
	const highlightTrack = new AddTrackCommand({ type: "text", index: 0 });
	const lineTrackId = lineTrack.getTrackId();
	const highlightTrackId = highlightTrack.getTrackId();

	const insert = ({
		trackId,
		element,
	}: {
		trackId: string;
		element: ReturnType<typeof buildSubtitleTextElement>;
	}) =>
		new InsertElementCommand({
			placement: { mode: "explicit", trackId },
			element,
		});

	const inserts = captions.flatMap((caption, index) => {
		if (!caption.words || caption.words.length === 0) {
			return [
				insert({
					trackId: lineTrackId,
					element: buildSubtitleTextElement({ index, caption, canvasSize }),
				}),
			];
		}
		const { line, words } = buildKaraokeElements({
			index,
			caption: { ...caption, words: caption.words },
			highlightStyle,
			canvasSize,
		});
		return [
			insert({ trackId: lineTrackId, element: line }),
			...words.map((element) =>
				insert({ trackId: highlightTrackId, element }),
			),
		];
	});

	editor.command.execute({
		command: new BatchCommand([lineTrack, highlightTrack, ...inserts]),
	});
	return { lineTrackId, highlightTrackId };
}
