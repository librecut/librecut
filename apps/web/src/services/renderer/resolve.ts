import { mediaTimeToSeconds, roundMediaTime, TICKS_PER_SECOND } from "@/wasm";
import { getElementLocalTime } from "@/animation";
import { resolveEffectParamsAtTime } from "@/animation/effect-param-channel";
import {
	buildGaussianBlurPasses,
	intensityToSigma,
} from "@/effects/definitions/blur";
import { effectsRegistry, resolveEffectPasses } from "@/effects";
import type { Effect, EffectPass } from "@/effects/types";
import { getSourceOffsetAtClipTime } from "@/retime";
import {
	getExtendedRange,
	resolveTransitionModifier,
	type RevealRegion,
	type TransitionModifier,
} from "@/transitions";
import type { Mask } from "@/masks/types";
import {
	DEFAULT_GRAPHIC_SOURCE_SIZE,
	resolveGraphicElementParamsAtTime,
} from "@/graphics";
import {
	buildTextBackgroundFromElement,
	getTextMeasurementContext,
	measureTextElement,
} from "@/text/measure-element";
import { resolveColorAtTime, resolveOpacityAtTime } from "@/animation/values";
import { resolveTransformAtTime } from "@/rendering/animation-values";
import { videoCache } from "@/services/video-cache/service";
import type { CanvasRenderer } from "./canvas-renderer";
import type { AnyBaseNode } from "./nodes/base-node";
import {
	BlurBackgroundNode,
	type BackdropSource,
	type ResolvedBlurBackgroundNodeState,
} from "./nodes/blur-background-node";
import {
	EffectLayerNode,
	type ResolvedEffectLayerNodeState,
} from "./nodes/effect-layer-node";
import {
	GraphicNode,
	type ResolvedGraphicNodeState,
} from "./nodes/graphic-node";
import type { BackgroundRemovalConfig } from "@/background-removal/mask-math";
import { removeBackground } from "@/background-removal/apply";
import { ImageNode, loadImageSource } from "./nodes/image-node";
import { StickerNode, loadStickerSource } from "./nodes/sticker-node";
import { TextNode, type ResolvedTextNodeState } from "./nodes/text-node";
import { VideoNode } from "./nodes/video-node";
import type {
	ResolvedVisualNodeState,
	ResolvedVisualSourceNodeState,
	VisualNodeParams,
} from "./nodes/visual-node";

type ResolveContext = {
	renderer: CanvasRenderer;
	time: number;
};

export async function resolveRenderTree({
	node,
	renderer,
	time,
}: {
	node: AnyBaseNode;
	renderer: CanvasRenderer;
	time: number;
}): Promise<void> {
	await resolveNode({
		node,
		context: {
			renderer,
			time,
		},
	});
}

async function resolveNode({
	node,
	context,
}: {
	node: AnyBaseNode;
	context: ResolveContext;
}): Promise<void> {
	if (node instanceof VideoNode) {
		node.resolved = await resolveVideoNode({ node, context });
	} else if (node instanceof ImageNode) {
		node.resolved = await resolveImageNode({ node, context });
	} else if (node instanceof StickerNode) {
		node.resolved = await resolveStickerNode({ node, context });
	} else if (node instanceof GraphicNode) {
		node.resolved = resolveGraphicNode({ node, context });
	} else if (node instanceof TextNode) {
		node.resolved = resolveTextNode({ node, context });
	} else if (node instanceof BlurBackgroundNode) {
		node.resolved = await resolveBlurBackgroundNode({ node, context });
	} else if (node instanceof EffectLayerNode) {
		node.resolved = resolveEffectLayerNode({ node, context });
	}

	await Promise.all(
		node.children.map((child) => resolveNode({ node: child, context })),
	);
}

function resolveEffectPassGroups({
	effects,
	animations,
	localTime,
	width,
	height,
}: {
	effects: Effect[] | undefined;
	animations: VisualNodeParams["animations"];
	localTime: number;
	width: number;
	height: number;
}): EffectPass[][] {
	return (effects ?? [])
		.filter((effect) => effect.enabled)
		.map((effect) => {
			const resolvedParams = resolveEffectParamsAtTime({
				effectId: effect.id,
				params: effect.params,
				animations,
				localTime,
			});
			const definition = effectsRegistry.get(effect.type);
			return resolveEffectPasses({
				definition,
				effectParams: resolvedParams,
				width,
				height,
			});
		});
}

/**
 * Whether the node is drawn at this time, and how transitions modify it. A clip
 * with a transition is drawn slightly outside its own range (see `@/transitions`).
 */
function resolveNodeTransition({
	params,
	context,
}: {
	params: VisualNodeParams;
	context: ResolveContext;
}): TransitionModifier | null {
	return resolveTransitionModifier({
		time: context.time,
		clipStart: params.timeOffset,
		clipEnd: params.timeOffset + params.duration,
		transitionIn: params.transitionIn,
		transitionOut: params.transitionOut,
		canvas: { width: context.renderer.width, height: context.renderer.height },
	});
}

function buildRevealMask({
	region,
	width,
	height,
}: {
	region: RevealRegion;
	width: number;
	height: number;
}): Mask {
	const base = {
		inverted: false,
		strokeColor: "#000000",
		strokeWidth: 0,
		strokeAlign: "center" as const,
	};
	if (region.shape === "split") {
		const rotation = region.rotation ?? 0;
		const alongX = Math.abs(Math.cos((rotation * Math.PI) / 180)) > 0.5;
		return {
			id: "transition-reveal",
			type: "split",
			params: {
				...base,
				feather: (region.feather ?? 0) * (alongX ? width : height),
				centerX: region.centerX,
				centerY: region.centerY,
				rotation,
			},
		};
	}
	return {
		id: "transition-reveal",
		type: region.shape,
		params: {
			...base,
			feather: (region.feather ?? 0) * height,
			centerX: region.centerX,
			centerY: region.centerY,
			width: region.width,
			height: region.height,
			rotation: 0,
			scale: 1,
		},
	};
}

function resolveVisualState({
	params,
	context,
	sourceWidth,
	sourceHeight,
}: {
	params: VisualNodeParams;
	context: ResolveContext;
	sourceWidth: number;
	sourceHeight: number;
}): ResolvedVisualNodeState | null {
	const transition = resolveNodeTransition({ params, context });
	if (!transition) {
		return null;
	}

	const localTime = getElementLocalTime({
		timelineTime: context.time,
		elementStartTime: params.timeOffset,
		elementDuration: params.duration,
	});
	const animatedTransform = resolveTransformAtTime({
		baseTransform: params.transform,
		animations: params.animations,
		localTime,
	});
	const transform = {
		...animatedTransform,
		scaleX: animatedTransform.scaleX * transition.scale,
		scaleY: animatedTransform.scaleY * transition.scale,
		rotate: animatedTransform.rotate + transition.rotate,
		position: {
			x: animatedTransform.position.x + transition.dx,
			y: animatedTransform.position.y + transition.dy,
		},
	};
	const opacity =
		resolveOpacityAtTime({
			baseOpacity: params.opacity,
			animations: params.animations,
			localTime,
		}) * transition.opacity;
	const containScale = Math.min(
		context.renderer.width / sourceWidth,
		context.renderer.height / sourceHeight,
	);
	const effectWidth = Math.round(
		Math.abs(sourceWidth * containScale * transform.scaleX),
	);
	const effectHeight = Math.round(
		Math.abs(sourceHeight * containScale * transform.scaleY),
	);

	return {
		localTime,
		transform,
		opacity,
		reveal: transition.reveal
			? buildRevealMask({
					region: transition.reveal,
					width: effectWidth,
					height: effectHeight,
				})
			: undefined,
		effectPasses: [
			...resolveEffectPassGroups({
				effects: params.effects,
				animations: params.animations,
				localTime,
				width: effectWidth,
				height: effectHeight,
			}),
			...(transition.blur
				? [
						buildGaussianBlurPasses({
							sigmaX: transition.blur * context.renderer.height,
							sigmaY: transition.blur * context.renderer.height,
						}),
					]
				: []),
		],
	};
}

/** Leaves the source untouched unless enabled; falls back to it if the model fails. */
async function applyBackgroundRemoval({
	config,
	key,
	time,
	source,
	width,
	height,
}: {
	config: BackgroundRemovalConfig | undefined;
	key: string;
	time: number;
	source: CanvasImageSource;
	width: number;
	height: number;
}): Promise<CanvasImageSource> {
	if (!config?.enabled) return source;
	try {
		return await removeBackground({ key, time, source, width, height, config });
	} catch (error) {
		console.error("Background removal failed", error);
		return source;
	}
}

async function resolveVideoNode({
	node,
	context,
}: {
	node: VideoNode;
	context: ResolveContext;
}): Promise<ResolvedVisualSourceNodeState | null> {
	const range = getExtendedRange({
		clipStart: node.params.timeOffset,
		clipEnd: node.params.timeOffset + node.params.duration,
		transitionIn: node.params.transitionIn,
		transitionOut: node.params.transitionOut,
	});
	if (context.time < range.start || context.time >= range.end) {
		return null;
	}

	// Inside a transition window the clip is drawn a little before its start or
	// after its end, so the source time can leave the media: hold the edge frame.
	const clipTime = context.time - node.params.timeOffset;
	const unclampedSourceTicks =
		node.params.trimStart +
		getSourceOffsetAtClipTime({
			clipTime,
			clipDuration: node.params.duration,
			retime: node.params.retime,
		});
	const lastFrameTicks =
		node.params.sourceDuration !== undefined
			? Math.max(0, node.params.sourceDuration - TICKS_PER_SECOND / 30)
			: Number.POSITIVE_INFINITY;
	const sourceTimeTicks = Math.min(
		Math.max(0, unclampedSourceTicks),
		lastFrameTicks,
	);
	const frame = await videoCache.getFrameAt({
		mediaId: node.params.mediaId,
		file: node.params.file,
		time: mediaTimeToSeconds({ time: roundMediaTime({ time: sourceTimeTicks }) }),
	});
	if (!frame) {
		return null;
	}

	const visualState = resolveVisualState({
		params: node.params,
		context,
		sourceWidth: frame.canvas.width,
		sourceHeight: frame.canvas.height,
	});
	if (!visualState) {
		return null;
	}

	const source = await applyBackgroundRemoval({
		config: node.params.backgroundRemoval,
		key: node.params.mediaId,
		time: frame.timestamp,
		source: frame.canvas,
		width: frame.canvas.width,
		height: frame.canvas.height,
	});

	return {
		...visualState,
		source,
		sourceWidth: frame.canvas.width,
		sourceHeight: frame.canvas.height,
	};
}

async function resolveImageNode({
	node,
	context,
}: {
	node: ImageNode;
	context: ResolveContext;
}): Promise<ResolvedVisualSourceNodeState | null> {
	const source = await loadImageSource({
		url: node.params.url,
		maxSourceSize: node.params.maxSourceSize,
	});
	const visualState = resolveVisualState({
		params: node.params,
		context,
		sourceWidth: source.width,
		sourceHeight: source.height,
	});
	if (!visualState) {
		return null;
	}

	const maskedSource = await applyBackgroundRemoval({
		config: node.params.backgroundRemoval,
		key: node.params.url,
		time: 0,
		source: source.source,
		width: source.width,
		height: source.height,
	});

	return {
		...visualState,
		source: maskedSource,
		sourceWidth: source.width,
		sourceHeight: source.height,
	};
}

async function resolveStickerNode({
	node,
	context,
}: {
	node: StickerNode;
	context: ResolveContext;
}): Promise<ResolvedVisualSourceNodeState | null> {
	const source = await loadStickerSource({ stickerId: node.params.stickerId });
	const sourceWidth = node.params.intrinsicWidth ?? source.width;
	const sourceHeight = node.params.intrinsicHeight ?? source.height;
	const visualState = resolveVisualState({
		params: node.params,
		context,
		sourceWidth,
		sourceHeight,
	});
	if (!visualState) {
		return null;
	}

	return {
		...visualState,
		source: source.source,
		sourceWidth,
		sourceHeight,
	};
}

function resolveGraphicNode({
	node,
	context,
}: {
	node: GraphicNode;
	context: ResolveContext;
}): ResolvedGraphicNodeState | null {
	const visualState = resolveVisualState({
		params: node.params,
		context,
		sourceWidth: DEFAULT_GRAPHIC_SOURCE_SIZE,
		sourceHeight: DEFAULT_GRAPHIC_SOURCE_SIZE,
	});
	if (!visualState) {
		return null;
	}

	return {
		...visualState,
		resolvedParams: resolveGraphicElementParamsAtTime({
			element: node.params,
			localTime: visualState.localTime,
		}),
	};
}

function resolveTextNode({
	node,
	context,
}: {
	node: TextNode;
	context: ResolveContext;
}): ResolvedTextNodeState | null {
	if (
		context.time < node.params.startTime ||
		context.time >= node.params.startTime + node.params.duration
	) {
		return null;
	}

	const localTime = getElementLocalTime({
		timelineTime: context.time,
		elementStartTime: node.params.startTime,
		elementDuration: node.params.duration,
	});
	const background = buildTextBackgroundFromElement({ element: node.params });

	return {
		transform: resolveTransformAtTime({
			baseTransform: node.params.transform,
			animations: node.params.animations,
			localTime,
		}),
		opacity: resolveOpacityAtTime({
			baseOpacity: node.params.opacity,
			animations: node.params.animations,
			localTime,
		}),
		textColor: resolveColorAtTime({
			baseColor:
				typeof node.params.params.color === "string"
					? node.params.params.color
					: "#ffffff",
			animations: node.params.animations,
			propertyPath: "color",
			localTime,
		}),
		backgroundColor: resolveColorAtTime({
			baseColor: background.color,
			animations: node.params.animations,
			propertyPath: "background.color",
			localTime,
		}),
		effectPasses: resolveEffectPassGroups({
			effects: node.params.effects,
			animations: node.params.animations,
			localTime,
			width: context.renderer.width,
			height: context.renderer.height,
		}),
		measuredText: measureTextElement({
			element: node.params,
			canvasHeight: node.params.canvasHeight,
			localTime,
			ctx: getTextMeasurementContext(),
		}),
	};
}

async function resolveBlurBackgroundNode({
	node,
	context,
}: {
	node: BlurBackgroundNode;
	context: ResolveContext;
}): Promise<ResolvedBlurBackgroundNodeState | null> {
	const clipTime = context.time - node.params.timeOffset;
	if (clipTime < 0 || clipTime >= node.params.duration) {
		return null;
	}

	const backdropSource = await resolveBackdropSource({ node, clipTime });
	if (!backdropSource) {
		return null;
	}

	return {
		backdropSource,
		passes: buildGaussianBlurPasses({
			sigmaX: intensityToSigma({
				intensity: node.params.blurIntensity,
				resolution: context.renderer.width,
				reference: 1920,
			}),
			sigmaY: intensityToSigma({
				intensity: node.params.blurIntensity,
				resolution: context.renderer.height,
				reference: 1080,
			}),
		}),
	};
}

async function resolveBackdropSource({
	node,
	clipTime,
}: {
	node: BlurBackgroundNode;
	clipTime: number;
}): Promise<BackdropSource | null> {
	if (node.params.mediaType === "video") {
		const sourceTimeTicks =
			node.params.trimStart +
			getSourceOffsetAtClipTime({
				clipTime,
				clipDuration: node.params.duration,
				retime: node.params.retime,
			});
		const frame = await videoCache.getFrameAt({
			mediaId: node.params.mediaId,
			file: node.params.file,
			time: mediaTimeToSeconds({ time: roundMediaTime({ time: sourceTimeTicks }) }),
		});
		if (!frame) {
			return null;
		}

		return {
			source: frame.canvas,
			width: frame.canvas.width,
			height: frame.canvas.height,
		};
	}

	const source = await loadImageSource({ url: node.params.url });
	return {
		source: source.source,
		width: source.width,
		height: source.height,
	};
}

function resolveEffectLayerNode({
	node,
	context,
}: {
	node: EffectLayerNode;
	context: ResolveContext;
}): ResolvedEffectLayerNodeState | null {
	const time = context.time;
	if (
		time < node.params.timeOffset - 1e-6 ||
		time >= node.params.timeOffset + node.params.duration + 1e-6
	) {
		return null;
	}

	const definition = effectsRegistry.get(node.params.effectType);
	const passes = resolveEffectPasses({
		definition,
		effectParams: node.params.effectParams,
		width: context.renderer.width,
		height: context.renderer.height,
	});
	if (passes.length === 0) {
		return null;
	}

	return {
		passes,
	};
}
