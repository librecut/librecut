import { EditorCore } from "@/core";
import { Command, type CommandResult } from "@/commands/base-command";
import type { SceneTracks, TimelineElement, VideoElement } from "@/timeline";
import { buildConstantRetime, type SpeedRampSegment } from "@/retime";
import { roundMediaTime } from "@/wasm";
import { generateUUID } from "@/utils/id";

/** Source audio is muted on segments slower than this (time-stretch artefacts). */
export const SPEED_RAMP_MIN_AUDIO_RATE = 0.5;

/**
 * Replaces one video clip with contiguous constant-rate segments and ripples
 * later elements on the same track by the duration change. One command =
 * one undo step.
 */
export class SpeedRampCommand extends Command {
	private savedState: SceneTracks | null = null;

	constructor(
		private readonly params: {
			trackId: string;
			elementId: string;
			segments: SpeedRampSegment[];
		},
	) {
		super();
	}

	execute(): CommandResult | undefined {
		const editor = EditorCore.getInstance();
		this.savedState = editor.scenes.getActiveScene().tracks;
		const { trackId, elementId, segments } = this.params;
		if (segments.length === 0) return;

		const rampTrack = (track: { id: string; elements: TimelineElement[] }) => {
			if (track.id !== trackId) return track.elements;
			const original = track.elements.find((e) => e.id === elementId);
			if (!original || original.type !== "video") return track.elements;
			const video: VideoElement = original;

			const originalEnd = video.startTime + video.duration;
			const result: TimelineElement[] = [];
			let cursor = video.startTime as number;
			const segmentEls = segments.map((segment, index): VideoElement => {
				const startTime = roundMediaTime({ time: cursor });
				const duration = roundMediaTime({ time: segment.duration });
				cursor += segment.duration;
				const totalSource = segments[segments.length - 1].sourceEnd;
				const audioOn = video.isSourceAudioEnabled !== false;
				return {
					...video,
					id: index === 0 ? video.id : generateUUID(),
					name: index === 0 ? video.name : `${video.name} (ramp ${index + 1})`,
					startTime,
					duration,
					trimStart: roundMediaTime({ time: video.trimStart + segment.sourceStart }),
					trimEnd: roundMediaTime({
						time: video.trimEnd + (totalSource - segment.sourceEnd),
					}),
					retime: buildConstantRetime({
						rate: segment.rate,
						maintainPitch: segment.rate >= SPEED_RAMP_MIN_AUDIO_RATE,
					}),
					isSourceAudioEnabled:
						audioOn && segment.rate >= SPEED_RAMP_MIN_AUDIO_RATE ? true : false,
				};
			});
			const delta = cursor - originalEnd;
			for (const element of track.elements) {
				if (element.id === elementId) {
					result.push(...segmentEls);
				} else if (element.startTime >= originalEnd) {
					result.push({
						...element,
						startTime: roundMediaTime({ time: element.startTime + delta }),
					});
				} else {
					result.push(element);
				}
			}
			return result;
		};

		const apply = <T extends { id: string; elements: TimelineElement[] }>(
			track: T,
		): T => ({ ...track, elements: rampTrack(track) }) as T;

		editor.timeline.updateTracks({
			overlay: this.savedState.overlay.map(apply),
			main: apply(this.savedState.main),
			audio: this.savedState.audio.map(apply),
		});
		return undefined;
	}

	undo(): void {
		if (this.savedState) {
			EditorCore.getInstance().timeline.updateTracks(this.savedState);
		}
	}
}
