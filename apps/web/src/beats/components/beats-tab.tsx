import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import {
	Section,
	SectionContent,
	SectionFields,
	SectionHeader,
	SectionTitle,
} from "@/components/section";
import { BatchCommand } from "@/commands/batch-command";
import { SplitElementsCommand } from "@/commands/timeline/element";
import { SetBeatMarkersCommand } from "@/commands/scene";
import { decodeAudioToFloat32 } from "@/media/audio";
import { detectBeats } from "@/beats/detect";
import {
	getCutTimes,
	isBeatMarker,
	sourceBeatsToTimelineTimes,
} from "@/beats/markers";
import { getFrameTime } from "@/timeline/bookmarks/index";
import type { AudioElement, ImageElement, VideoElement } from "@/timeline";
import { TICKS_PER_SECOND, type MediaTime } from "@/wasm";

const DECODE_SAMPLE_RATE = 22050;
const CUT_INTERVALS = [1, 2, 4] as const;

async function getSourceBlob({
	element,
	getAssetFile,
}: {
	element: AudioElement | VideoElement;
	getAssetFile: (mediaId: string) => File | undefined;
}): Promise<Blob | null> {
	if (element.type === "audio" && element.sourceType === "library") {
		const response = await fetch(element.sourceUrl);
		return response.ok ? response.blob() : null;
	}
	return getAssetFile(element.mediaId) ?? null;
}

export function BeatsTab({
	element,
	trackId,
}: {
	element: AudioElement | VideoElement | ImageElement;
	trackId: string;
}) {
	const editor = useEditor();
	const bookmarks = useEditor(
		(e) => e.scenes.getActiveSceneOrNull()?.bookmarks,
	);
	const [isDetecting, setIsDetecting] = useState(false);
	const [every, setEvery] = useState<(typeof CUT_INTERVALS)[number]>(1);

	const canDetect = element.type !== "image";
	const beatTimes = (bookmarks ?? [])
		.filter((bookmark) => isBeatMarker({ bookmark }))
		.map((bookmark) => bookmark.time as number);
	const cutTimes =
		element.type === "audio"
			? []
			: getCutTimes({
					beatTimes,
					every,
					startTime: element.startTime,
					duration: element.duration,
				});

	const detect = async () => {
		if (element.type === "image") return;
		if (element.retime?.reverse) {
			toast.error("Beat detection does not support reversed clips.");
			return;
		}
		setIsDetecting(true);
		try {
			const blob = await getSourceBlob({
				element,
				getAssetFile: (mediaId) =>
					editor.media.getAssets().find((asset) => asset.id === mediaId)?.file,
			});
			if (!blob) {
				toast.error("Could not load this clip's audio.");
				return;
			}
			const { samples, sampleRate } = await decodeAudioToFloat32({
				audioBlob: blob,
				sampleRate: DECODE_SAMPLE_RATE,
			});
			// Analyse only the part of the source that is visible on the timeline.
			const rate = element.retime?.rate ?? 1;
			const from = Math.max(
				0,
				Math.floor((element.trimStart / TICKS_PER_SECOND) * sampleRate),
			);
			const to = Math.min(
				samples.length,
				Math.ceil(
					((element.trimStart + element.duration * rate) / TICKS_PER_SECOND) *
						sampleRate,
				),
			);
			const result = detectBeats({
				samples: samples.subarray(from, to),
				sampleRate,
			});
			if (result.beats.length === 0) {
				toast.error("No beats found in this clip.");
				return;
			}
			const times = sourceBeatsToTimelineTimes({
				beats: result.beats.map((beat) => beat + from / sampleRate),
				ticksPerSecond: TICKS_PER_SECOND,
				startTime: element.startTime,
				duration: element.duration,
				trimStart: element.trimStart,
				retime: element.retime,
			});
			editor.command.execute({
				command: new SetBeatMarkersCommand({
					times,
					range: {
						start: element.startTime,
						end: element.startTime + element.duration,
					},
				}),
			});
			toast.success(
				result.bpm > 0
					? `Added ${times.length} beat markers at ${result.bpm.toFixed(1)} BPM`
					: `Added ${times.length} onset markers (tempo unclear)`,
			);
		} catch (error) {
			console.error("Beat detection failed", error);
			toast.error("Beat detection failed for this clip.");
		} finally {
			setIsDetecting(false);
		}
	};

	const clear = () => {
		editor.command.execute({ command: new SetBeatMarkersCommand({ times: [] }) });
	};

	const cut = () => {
		if (element.type === "audio") return;
		const fps = editor.project.getActive()?.settings.fps;
		if (!fps) return;
		const end = element.startTime + element.duration;
		const splitTimes = [
			...new Set(
				cutTimes.map((time) => getFrameTime({ time: time as MediaTime, fps })),
			),
		].filter((time) => time > element.startTime && time < end);
		if (splitTimes.length === 0) return;
		// Split latest-first: the original element id keeps the left piece, so
		// it stays a valid target for every earlier split.
		const commands = splitTimes
			.sort((a, b) => b - a)
			.map(
				(splitTime) =>
					new SplitElementsCommand({
						elements: [{ trackId, elementId: element.id }],
						splitTime,
					}),
			);
		editor.command.execute({ command: new BatchCommand(commands) });
		toast.success(`Cut into ${splitTimes.length + 1} clips`);
	};

	return (
		<Section collapsible sectionKey={`${element.id}:beats`}>
			<SectionHeader>
				<SectionTitle>Beat sync</SectionTitle>
			</SectionHeader>
			<SectionContent>
				<SectionFields>
					{canDetect && (
						<Button onClick={detect} disabled={isDetecting}>
							{isDetecting ? "Detecting..." : "Detect beats"}
						</Button>
					)}
					<Button
						variant="outline"
						onClick={clear}
						disabled={beatTimes.length === 0}
					>
						Clear beat markers ({beatTimes.length})
					</Button>
					{element.type !== "audio" && (
						<>
							<div className="flex gap-1">
								{CUT_INTERVALS.map((n) => (
									<Button
										key={n}
										size="sm"
										className="flex-1"
										variant={every === n ? "default" : "outline"}
										onClick={() => setEvery(n)}
									>
										{n === 1 ? "Every beat" : `Every ${n}`}
									</Button>
								))}
							</div>
							<Button
								variant="outline"
								onClick={cut}
								disabled={cutTimes.length === 0}
							>
								Cut to beats ({cutTimes.length})
							</Button>
						</>
					)}
				</SectionFields>
			</SectionContent>
		</Section>
	);
}
