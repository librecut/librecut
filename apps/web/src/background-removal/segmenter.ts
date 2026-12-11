import { toast } from "sonner";
import type { ImageSegmenter } from "@mediapipe/tasks-vision";

// Self-hosted (see docs/background-removal.md): the wasm runtime is copied to
// public/mediapipe/wasm by scripts/copy-mediapipe.mjs, the model is committed.
const WASM_BASE_URL = "/mediapipe/wasm";
const MODEL_URL = "/mediapipe/selfie_segmenter.tflite";

/** The model's native input size; the mask comes back at the same size. */
export const SEGMENTER_SIZE = 256;

let segmenterPromise: Promise<ImageSegmenter> | null = null;

async function createSegmenter(): Promise<ImageSegmenter> {
	const { FilesetResolver, ImageSegmenter } = await import(
		"@mediapipe/tasks-vision"
	);
	const fileset = await FilesetResolver.forVisionTasks(WASM_BASE_URL);
	return ImageSegmenter.createFromOptions(fileset, {
		baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
		runningMode: "IMAGE",
		outputConfidenceMasks: true,
		outputCategoryMask: false,
	});
}

/** Loads the model once; shows a toast on first load and on failure. */
export function loadSegmenter(): Promise<ImageSegmenter> {
	if (segmenterPromise) return segmenterPromise;
	const toastId = toast.loading("Loading background removal model...");
	segmenterPromise = createSegmenter().then(
		(segmenter) => {
			toast.success("Background removal ready", { id: toastId });
			return segmenter;
		},
		(error) => {
			console.error("Background removal model failed to load", error);
			toast.error(
				"Could not load the background removal model. Check your connection and try again.",
				{ id: toastId },
			);
			// Allow a retry the next time the feature is switched on.
			segmenterPromise = null;
			throw error;
		},
	);
	return segmenterPromise;
}

/**
 * Runs the model on a SEGMENTER_SIZE square image and returns person
 * confidence quantised to 0..255 (SEGMENTER_SIZE * SEGMENTER_SIZE values).
 */
export async function segmentPerson({
	image,
}: {
	image: OffscreenCanvas;
}): Promise<Uint8Array> {
	const segmenter = await loadSegmenter();
	const result = segmenter.segment(image);
	try {
		const mask = result.confidenceMasks?.[0];
		if (!mask) throw new Error("Segmenter returned no mask");
		const floats = mask.getAsFloat32Array();
		const out = new Uint8Array(floats.length);
		for (let i = 0; i < floats.length; i++) {
			out[i] = Math.min(255, Math.max(0, Math.round(floats[i] * 255)));
		}
		return out;
	} finally {
		result.close();
	}
}
