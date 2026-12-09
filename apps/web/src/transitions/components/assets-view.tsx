"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { useEditor } from "@/editor/use-editor";
import {
	isTransitionType,
	previewTransition,
	TRANSITION_OPTIONS,
	type RevealRegion,
	type TransitionModifier,
	type TransitionType,
} from "@/transitions";
import { beginTransitionDrag, endTransitionDrag } from "@/transitions/drag";
import { findTransitionJoins } from "@/transitions/track";
import { cn } from "@/utils/ui";

const PREVIEW = { width: 160, height: 90 };
const LOOP_MS = 1400;

function revealMask(reveal: RevealRegion | undefined): string | undefined {
	if (!reveal) return undefined;
	if (reveal.shape === "split") {
		const rotation = reveal.rotation ?? 0;
		const alongX = Math.abs(Math.cos((rotation * Math.PI) / 180)) > 0.5;
		const offset = alongX ? reveal.centerX : reveal.centerY;
		const feather = (reveal.feather ?? 0) * 100;
		const line = 50 + offset * 100;
		return `linear-gradient(${90 + rotation}deg, transparent ${line - feather / 2}%, #000 ${line + feather / 2}%)`;
	}
	const rx = reveal.width * 50;
	const ry = reveal.height * 50;
	return `radial-gradient(ellipse ${rx}% ${ry}% at 50% 50%, #000 85%, transparent 100%)`;
}

function layerStyle({
	modifier,
	gradient,
}: {
	modifier: TransitionModifier;
	gradient: string;
}): React.CSSProperties {
	const mask = revealMask(modifier.reveal);
	return {
		background: gradient,
		opacity: modifier.opacity,
		transform: `translate(${(modifier.dx / PREVIEW.width) * 100}%, ${(modifier.dy / PREVIEW.height) * 100}%) rotate(${modifier.rotate}deg) scale(${modifier.scale})`,
		filter: modifier.blur ? `blur(${modifier.blur * 60}px)` : undefined,
		WebkitMaskImage: mask,
		maskImage: mask,
	};
}

function TransitionPreview({
	type,
	playing,
}: {
	type: TransitionType;
	playing: boolean;
}) {
	const [p, setP] = useState(0.5);
	const frame = useRef(0);

	useEffect(() => {
		if (!playing) {
			setP(0.5);
			return;
		}
		const start = performance.now();
		const tick = (now: number) => {
			setP(((now - start) % LOOP_MS) / LOOP_MS);
			frame.current = requestAnimationFrame(tick);
		};
		frame.current = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame.current);
	}, [playing]);

	const { incoming, outgoing } = previewTransition({
		type,
		p,
		canvas: PREVIEW,
	});

	return (
		<div className="relative size-full overflow-hidden bg-black">
			<div
				className="absolute inset-0 flex items-center justify-center text-lg font-bold text-white"
				style={layerStyle({
					modifier: outgoing,
					gradient: "linear-gradient(135deg,#e11d1d,#ffa500)",
				})}
			>
				A
			</div>
			<div
				className="absolute inset-0 flex items-center justify-center text-lg font-bold text-white"
				style={layerStyle({
					modifier: incoming,
					gradient: "linear-gradient(135deg,#0a62c9,#0cc4ff)",
				})}
			>
				B
			</div>
		</div>
	);
}

function TransitionCard({
	type,
	label,
	onApply,
}: {
	type: TransitionType;
	label: string;
	onApply: () => void;
}) {
	const [hovered, setHovered] = useState(false);
	return (
		<button
			type="button"
			draggable
			onDragStart={(event) => beginTransitionDrag({ event, type })}
			onDragEnd={endTransitionDrag}
			onClick={onApply}
			onMouseEnter={() => setHovered(true)}
			onMouseLeave={() => setHovered(false)}
			title="Click to add at the nearest cut, or drag onto a cut"
			className={cn(
				"group flex cursor-grab flex-col gap-1.5 text-left active:cursor-grabbing",
			)}
		>
			<div className="aspect-video overflow-hidden rounded-md border">
				<TransitionPreview type={type} playing={hovered} />
			</div>
			<span className="text-muted-foreground group-hover:text-foreground overflow-hidden text-ellipsis whitespace-nowrap text-xs">
				{label}
			</span>
		</button>
	);
}

export function TransitionsView() {
	const editor = useEditor();

	const applyNearPlayhead = (type: TransitionType) => {
		const scene = editor.scenes.getActiveSceneOrNull();
		if (!scene) return;
		const playhead = editor.playback.getCurrentTime();
		const tracks = [
			...scene.tracks.overlay,
			scene.tracks.main,
			...scene.tracks.audio,
		];
		let best: {
			trackId: string;
			from: (typeof tracks)[number]["elements"][number];
			distance: number;
		} | null = null;
		for (const track of tracks) {
			const elements = track.elements
				.filter((element) => !("hidden" in element && element.hidden))
				.slice()
				.sort((a, b) => a.startTime - b.startTime);
			for (const { from, to } of findTransitionJoins({ elements })) {
				const distance = Math.abs(to.startTime - playhead);
				if (!best || distance < best.distance) {
					best = { trackId: track.id, from, distance };
				}
			}
		}
		if (!best) {
			toast.error(
				"No cut to add it to. Place two clips next to each other on a track first.",
			);
			return;
		}
		editor.timeline.updateElements({
			updates: [
				{
					trackId: best.trackId,
					elementId: best.from.id,
					patch: {
						params: { ...best.from.params, "transition.type": type },
					} as never,
				},
			],
		});
		toast.success("Transition added at the cut nearest the playhead");
	};

	return (
		<PanelView title="Transitions">
			<p className="text-muted-foreground mb-3 text-xs">
				Drag onto the cut between two clips, or click to add at the cut
				nearest the playhead.
			</p>
			<div
				className="grid gap-3"
				style={{ gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))" }}
			>
				{TRANSITION_OPTIONS.filter(
					(option) => option.value !== "none" && isTransitionType(option.value),
				).map((option) => (
					<TransitionCard
						key={option.value}
						type={option.value}
						label={option.label}
						onApply={() => applyNearPlayhead(option.value)}
					/>
				))}
			</div>
		</PanelView>
	);
}
