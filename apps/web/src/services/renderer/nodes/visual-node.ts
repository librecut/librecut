import { BaseNode } from "./base-node";
import type { BackgroundRemovalConfig } from "@/background-removal/mask-math";
import type { Effect, EffectPass } from "@/effects/types";
import type { Mask } from "@/masks/types";
import type { BlendMode, Transform } from "@/rendering";
import type { NodeTransition } from "@/transitions";
import type { RetimeConfig, VisualElement } from "@/timeline";

export interface VisualNodeParams {
	duration: number;
	timeOffset: number;
	trimStart: number;
	trimEnd: number;
	retime?: RetimeConfig;
	transform: Transform;
	animations?: VisualElement["animations"];
	opacity: number;
	blendMode?: BlendMode;
	effects?: Effect[];
	masks?: Mask[];
	/** Video/image only: cut the person out of the frame. */
	backgroundRemoval?: BackgroundRemovalConfig;
	/** Transition at this clip's start (the previous clip's). */
	transitionIn?: NodeTransition;
	/** Transition at this clip's end (this clip's own). */
	transitionOut?: NodeTransition;
	/** Source media length, to hold the last frame when a tail is extended. */
	sourceDuration?: number;
}

export interface ResolvedVisualNodeState {
	localTime: number;
	transform: Transform;
	opacity: number;
	effectPasses: EffectPass[][];
	/** Transition reveal (wipe/iris); takes the place of the clip's own mask. */
	reveal?: Mask;
}

export interface ResolvedVisualSourceNodeState extends ResolvedVisualNodeState {
	source: CanvasImageSource;
	sourceWidth: number;
	sourceHeight: number;
}

export abstract class VisualNode<
	Params extends VisualNodeParams = VisualNodeParams,
	Resolved extends ResolvedVisualNodeState = ResolvedVisualNodeState,
> extends BaseNode<Params, Resolved> {}
