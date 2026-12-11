import { Command, type CommandResult } from "@/commands/base-command";
import { EditorCore } from "@/core";
import type { Bookmark, TScene } from "@/timeline";
import { updateSceneInArray } from "@/timeline/scenes";
import { getFrameTime } from "@/timeline/bookmarks/index";
import { BEAT_MARKER_COLOR, isBeatMarker } from "@/beats/markers";
import type { MediaTime } from "@/wasm";

/**
 * Replaces beat markers in the active scene. Existing beat markers inside
 * `range` (all of them if omitted) are removed, then `times` are added.
 * Passing no times just clears. User bookmarks are never touched; a beat that
 * lands on an existing user bookmark is skipped.
 */
export class SetBeatMarkersCommand extends Command {
	private savedScenes: TScene[] | null = null;

	constructor(
		private readonly params: {
			times: number[];
			range?: { start: number; end: number };
		},
	) {
		super();
	}

	execute(): CommandResult | undefined {
		const editor = EditorCore.getInstance();
		const activeScene = editor.scenes.getActiveScene();
		const activeProject = editor.project.getActive();
		if (!activeScene || !activeProject) return;

		const scenes = editor.scenes.getScenes();
		this.savedScenes = [...scenes];

		const { times, range } = this.params;
		const kept = activeScene.bookmarks.filter(
			(bookmark) =>
				!isBeatMarker({ bookmark }) ||
				(range !== undefined &&
					(bookmark.time < range.start || bookmark.time >= range.end)),
		);
		const taken = new Set(kept.map((bookmark) => bookmark.time));
		const added: Bookmark[] = [];
		for (const time of times) {
			const frameTime = getFrameTime({
				time: time as MediaTime,
				fps: activeProject.settings.fps,
			});
			if (taken.has(frameTime)) continue;
			taken.add(frameTime);
			added.push({ time: frameTime, color: BEAT_MARKER_COLOR });
		}

		const bookmarks = [...kept, ...added].sort((a, b) => a.time - b.time);
		editor.scenes.setScenes({
			scenes: updateSceneInArray({
				scenes,
				sceneId: activeScene.id,
				updates: { bookmarks },
			}),
		});
	}

	undo(): void {
		if (this.savedScenes) {
			EditorCore.getInstance().scenes.setScenes({ scenes: this.savedScenes });
		}
	}
}
