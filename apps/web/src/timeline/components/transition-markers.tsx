"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRightIcon } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuSeparator,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEditor } from "@/editor/use-editor";
import type { TimelineTrack } from "@/timeline";
import { timelineTimeToPixels } from "@/timeline/pixel-utils";
import {
	DEFAULT_TRANSITION_DURATION_SECONDS,
	isTransitionType,
	TRANSITION_OPTIONS,
} from "@/transitions";
import {
	isTransitionDrag,
	readTransitionDrag,
} from "@/transitions/drag";
import { findCloseableGaps, findTransitionJoins } from "@/transitions/track";
import { TICKS_PER_SECOND } from "@/wasm";
import { cn } from "@/utils/ui";
import { TIMELINE_LAYERS } from "./layers";

const MARKER_SIZE_PX = 20;
const DURATION_CHOICES_SECONDS = [0.25, 0.5, 1, 1.5, 2];

/** A button on each cut between two clips that picks the transition between them. */
export function TransitionMarkers({
	track,
	zoomLevel,
}: {
	track: TimelineTrack;
	zoomLevel: number;
}) {
	const editor = useEditor();
	const sorted = useMemo(
		() =>
			track.elements
				.filter((element) => !("hidden" in element && element.hidden))
				.slice()
				.sort((a, b) =>
					a.startTime !== b.startTime
						? a.startTime - b.startTime
						: a.id.localeCompare(b.id),
				),
		[track.elements],
	);
	const joins = useMemo(() => findTransitionJoins({ elements: sorted }), [sorted]);
	const gaps = useMemo(() => findCloseableGaps({ elements: sorted }), [sorted]);

	const [dropTarget, setDropTarget] = useState<string | null>(null);

	if (joins.length === 0 && gaps.length === 0) return null;


	const dropTransition = ({
		event,
		from,
	}: {
		event: React.DragEvent;
		from: (typeof joins)[number]["from"];
	}) => {
		event.preventDefault();
		event.stopPropagation();
		setDropTarget(null);
		const type = readTransitionDrag({ event });
		if (!type || !isTransitionType(type)) return;
		if (from.type !== "video" && from.type !== "image") return;
		editor.timeline.updateElements({
			updates: [
				{
					trackId: track.id,
					elementId: from.id,
					patch: {
						params: { ...from.params, "transition.type": type },
					} as never,
				},
			],
		});
	};

	const closeGap = (toId: string, gap: number) => {
		const later = sorted.filter(
			(element) =>
				element.startTime >=
				(sorted.find((candidate) => candidate.id === toId)?.startTime ?? 0),
		);
		editor.timeline.updateElements({
			updates: later.map((element) => ({
				trackId: track.id,
				elementId: element.id,
				patch: { startTime: element.startTime - gap } as never,
			})),
		});
	};

	return (
		<>
			{joins.map(({ from, to }) => (
				<div
					key={`drop-${from.id}`}
					onDragOver={(event) => {
						if (!isTransitionDrag({ event })) return;
						event.preventDefault();
						event.stopPropagation();
						setDropTarget(from.id);
					}}
					onDragLeave={() => setDropTarget(null)}
					onDrop={(event) => dropTransition({ event, from })}
					className={cn(
						"pointer-events-none absolute top-0 h-full -translate-x-1/2 rounded-md border-2 border-transparent [body[data-transition-drag]_&]:pointer-events-auto [body[data-transition-drag]_&]:border-primary/50 [body[data-transition-drag]_&]:bg-primary/10",
						dropTarget === from.id &&
							"[body[data-transition-drag]_&]:bg-primary/40",
					)}
					style={{
						left: timelineTimeToPixels({ time: to.startTime, zoomLevel }),
						width: 56,
						zIndex: TIMELINE_LAYERS.dragLine - 2,
					}}
				/>
			))}
			{gaps.map(({ from, to, gap }) => (
				<DropdownMenu key={`gap-${from.id}`}>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							aria-label="Gap between clips"
							title="Gap between clips"
							onMouseDown={(event) => event.stopPropagation()}
							onClick={(event) => event.stopPropagation()}
							className="bg-background/80 text-muted-foreground hover:bg-accent hover:text-foreground border-border absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full border border-dashed opacity-70 shadow-sm transition-colors hover:opacity-100"
							style={{
								left:
									timelineTimeToPixels({
										time: (from.startTime + from.duration + to.startTime) / 2,
										zoomLevel,
									}) -
									MARKER_SIZE_PX / 2,
								width: MARKER_SIZE_PX,
								height: MARKER_SIZE_PX,
								zIndex: TIMELINE_LAYERS.dragLine - 1,
							}}
						>
							<ArrowLeftRightIcon className="size-3" />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="center">
						<DropdownMenuItem onSelect={() => closeGap(to.id, gap)}>
							Close {(gap / TICKS_PER_SECOND).toFixed(2)} s gap to add a transition
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			))}
			{joins.map(({ from, to }) => {
				const current = from.type === "video" || from.type === "image"
					? from.params["transition.type"]
					: undefined;
				const value = isTransitionType(current) ? current : "none";
				const storedDuration =
					from.type === "video" || from.type === "image"
						? from.params["transition.duration"]
						: undefined;
				const duration =
					typeof storedDuration === "number" && storedDuration > 0
						? storedDuration
						: DEFAULT_TRANSITION_DURATION_SECONDS;
				const left =
					timelineTimeToPixels({ time: to.startTime, zoomLevel }) -
					MARKER_SIZE_PX / 2;

				const setParam = (key: string, next: string | number) => {
					if (from.type !== "video" && from.type !== "image") return;
					editor.timeline.updateElements({
						updates: [
							{
								trackId: track.id,
								elementId: from.id,
								patch: { params: { ...from.params, [key]: next } } as never,
							},
						],
					});
				};
				const applyToAllCuts = () => {
					const updates = joins.flatMap(({ from: other }) =>
						other.type === "video" || other.type === "image"
							? [
									{
										trackId: track.id,
										elementId: other.id,
										patch: {
											params: {
												...other.params,
												"transition.type": value,
												"transition.duration": duration,
											},
										} as never,
									},
								]
							: [],
					);
					editor.timeline.updateElements({ updates });
				};
				const setTransition = (next: string) =>
					setParam("transition.type", next);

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
							{value !== "none" && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuLabel>Duration</DropdownMenuLabel>
									<DropdownMenuRadioGroup
										value={String(duration)}
										onValueChange={(next) =>
											setParam("transition.duration", Number(next))
										}
									>
										{(DURATION_CHOICES_SECONDS.includes(duration)
											? DURATION_CHOICES_SECONDS
											: [...DURATION_CHOICES_SECONDS, duration].sort((a, b) => a - b)
										).map((seconds) => (
											<DropdownMenuRadioItem key={seconds} value={String(seconds)}>
												{seconds} s
											</DropdownMenuRadioItem>
										))}
									</DropdownMenuRadioGroup>
									{joins.length > 1 && (
										<>
											<DropdownMenuSeparator />
											<DropdownMenuItem onSelect={applyToAllCuts}>
												Apply to all cuts on this track
											</DropdownMenuItem>
										</>
									)}
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				);
			})}
		</>
	);
}
