"use client";

import { useMemo } from "react";
import { ArrowLeftRightIcon } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEditor } from "@/editor/use-editor";
import type { TimelineTrack } from "@/timeline";
import { timelineTimeToPixels } from "@/timeline/pixel-utils";
import { isTransitionType, TRANSITION_OPTIONS } from "@/transitions";
import { findTransitionJoins } from "@/transitions/track";
import { cn } from "@/utils/ui";
import { TIMELINE_LAYERS } from "./layers";

const MARKER_SIZE_PX = 20;

/** A button on each cut between two clips that picks the transition between them. */
export function TransitionMarkers({
	track,
	zoomLevel,
}: {
	track: TimelineTrack;
	zoomLevel: number;
}) {
	const editor = useEditor();
	const joins = useMemo(() => {
		const elements = track.elements
			.filter((element) => !("hidden" in element && element.hidden))
			.slice()
			.sort((a, b) =>
				a.startTime !== b.startTime
					? a.startTime - b.startTime
					: a.id.localeCompare(b.id),
			);
		return findTransitionJoins({ elements });
	}, [track.elements]);

	if (joins.length === 0) return null;

	return (
		<>
			{joins.map(({ from, to }) => {
				const current = from.type === "video" || from.type === "image"
					? from.params["transition.type"]
					: undefined;
				const value = isTransitionType(current) ? current : "none";
				const left =
					timelineTimeToPixels({ time: to.startTime, zoomLevel }) -
					MARKER_SIZE_PX / 2;

				const setTransition = (next: string) => {
					if (from.type !== "video" && from.type !== "image") return;
					editor.timeline.updateElements({
						updates: [
							{
								trackId: track.id,
								elementId: from.id,
								patch: {
									params: { ...from.params, "transition.type": next },
								} as never,
							},
						],
					});
				};

				return (
					<DropdownMenu key={from.id}>
						<DropdownMenuTrigger asChild>
							<button
								type="button"
								aria-label="Choose transition"
								title="Transition"
								onMouseDown={(event) => event.stopPropagation()}
								onClick={(event) => event.stopPropagation()}
								className={cn(
									"absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-colors",
									value === "none"
										? "bg-background/80 text-muted-foreground hover:bg-accent hover:text-foreground border-border opacity-70 hover:opacity-100"
										: "bg-primary text-primary-foreground border-primary",
								)}
								style={{
									left,
									width: MARKER_SIZE_PX,
									height: MARKER_SIZE_PX,
									zIndex: TIMELINE_LAYERS.dragLine - 1,
								}}
							>
								<ArrowLeftRightIcon className="size-3" />
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="center" className="max-h-72 overflow-y-auto">
							<DropdownMenuRadioGroup value={value} onValueChange={setTransition}>
								{TRANSITION_OPTIONS.map((option) => (
									<DropdownMenuRadioItem key={option.value} value={option.value}>
										{option.label}
									</DropdownMenuRadioItem>
								))}
							</DropdownMenuRadioGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				);
			})}
		</>
	);
}
