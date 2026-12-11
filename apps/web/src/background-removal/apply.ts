import {
	blendConfidence,
	confidenceToAlpha,
	type BackgroundRemovalConfig,
} from "./mask-math";
import { SEGMENTER_SIZE, segmentPerson } from "./segmenter";

// Raw model output is 64 KB per frame, so a long history is cheap. Changing
// softness/threshold only redoes the (fast) alpha + composite step.
const MAX_CACHED_MASKS = 240;
const MAX_CACHED_OUTPUTS = 4;
/** Frames closer than this (seconds) are treated as consecutive for smoothing. */
const SMOOTHING_WINDOW_SECONDS = 0.25;
const PREVIOUS_FRAME_WEIGHT = 0.4;

interface MaskEntry {
	time: number;
	confidence: Uint8Array;
}

const maskCache = new Map<string, MaskEntry>();
const lastMaskByKey = new Map<string, MaskEntry>();
const outputCache = new Map<string, OffscreenCanvas>();

let scratch: OffscreenCanvas | null = null;
let maskCanvas: OffscreenCanvas | null = null;

function getScratch(): OffscreenCanvas {
	scratch ??= new OffscreenCanvas(SEGMENTER_SIZE, SEGMENTER_SIZE);
	return scratch;
}

function getMaskCanvas(): OffscreenCanvas {
	maskCanvas ??= new OffscreenCanvas(SEGMENTER_SIZE, SEGMENTER_SIZE);
	return maskCanvas;
}

async function getConfidence({
	key,
	time,
	source,
}: {
	key: string;
	time: number;
	source: CanvasImageSource;
}): Promise<Uint8Array> {
	const cacheKey = `${key}@${time}`;
	const cached = maskCache.get(cacheKey);
	if (cached) {
		maskCache.delete(cacheKey);
		maskCache.set(cacheKey, cached);
		return cached.confidence;
	}

	const input = getScratch();
	const inputContext = input.getContext("2d", { willReadFrequently: true });
	if (!inputContext) throw new Error("Failed to get 2d context");
	inputContext.drawImage(source, 0, 0, SEGMENTER_SIZE, SEGMENTER_SIZE);
	let confidence = await segmentPerson({ image: input });

	const previous = lastMaskByKey.get(key);
	if (previous && Math.abs(previous.time - time) <= SMOOTHING_WINDOW_SECONDS) {
		confidence = blendConfidence({
			current: confidence,
			previous: previous.confidence,
			previousWeight: PREVIOUS_FRAME_WEIGHT,
		});
	}

	const entry = { time, confidence };
	maskCache.set(cacheKey, entry);
	lastMaskByKey.set(key, entry);
	if (maskCache.size > MAX_CACHED_MASKS) {
		const oldest = maskCache.keys().next().value;
		if (oldest !== undefined) maskCache.delete(oldest);
	}
	return confidence;
}

/**
 * Returns a copy of `source` with the background made transparent. `key`
 * identifies the media and `time` the source frame, so scrubbing, replay and
 * export reuse masks. The same canvas is returned for an unchanged request so
 * the compositor can skip re-uploading the texture.
 */
export async function removeBackground({
	key,
	time,
	source,
	width,
	height,
	config,
}: {
	key: string;
	time: number;
	source: CanvasImageSource;
	width: number;
	height: number;
	config: BackgroundRemovalConfig;
}): Promise<OffscreenCanvas> {
	const outputKey = `${key}@${time}:${width}x${height}:${config.softness}:${config.threshold}`;
	const cachedOutput = outputCache.get(outputKey);
	if (cachedOutput) return cachedOutput;

	const confidence = await getConfidence({ key, time, source });

	const maskContext = getMaskCanvas().getContext("2d", {
		willReadFrequently: true,
	});
	if (!maskContext) throw new Error("Failed to get 2d context");
	const maskImage = maskContext.createImageData(SEGMENTER_SIZE, SEGMENTER_SIZE);
	confidenceToAlpha({
		confidence,
		out: maskImage.data,
		threshold: config.threshold,
		softness: config.softness,
	});
	maskContext.putImageData(maskImage, 0, 0);

	const output = new OffscreenCanvas(width, height);
	const context = output.getContext("2d");
	if (!context) throw new Error("Failed to get 2d context");
	context.drawImage(source, 0, 0, width, height);
	// Keep the frame only where the (bilinearly upscaled) mask is opaque.
	context.globalCompositeOperation = "destination-in";
	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = "high";
	context.drawImage(getMaskCanvas(), 0, 0, width, height);

	outputCache.set(outputKey, output);
	if (outputCache.size > MAX_CACHED_OUTPUTS) {
		const oldest = outputCache.keys().next().value;
		if (oldest !== undefined) outputCache.delete(oldest);
	}
	return output;
}
