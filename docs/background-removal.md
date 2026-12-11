# Background removal

Per-element "Remove background" option for video and image clips (properties
panel, "Remove background" tab). A switch plus two sliders: edge softness and
threshold. The person is kept and everything else becomes transparent, so
lower tracks show through.

## Model and licence

- Model: MediaPipe Selfie Segmenter (float16, 256x256 input), about 250 KB.
  Source: the public `mediapipe-models` bucket
  (`image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`).
- Runtime: `@mediapipe/tasks-vision` 1.3.x (wasm, about 15 MB, loaded on first use).
- Licence: Apache-2.0 for both (permits commercial use and redistribution).
- Self-hosted, no network needed at run time: the model is committed at
  `apps/web/public/mediapipe/selfie_segmenter.tflite`; the wasm runtime is
  copied from `node_modules` to `apps/web/public/mediapipe/wasm/` by
  `apps/web/scripts/copy-mediapipe.mjs` (run by `predev`, `prebuild` and
  `prebuild:static`; the copy is git-ignored). Works offline and in a webview.

## How it works

1. The frame is drawn to a 256x256 canvas and segmented on the CPU (wasm).
2. The person-confidence mask is cached per source frame (and lightly blended
   with the previous frame within 0.25 s to reduce flicker).
3. Confidence is mapped to alpha with a smoothstep around the threshold
   (softness widens the ramp), then bilinearly upscaled and multiplied into
   the frame's alpha on an offscreen canvas.
4. That canvas replaces the source handed to the compositor, in
   `services/renderer/resolve.ts`. Preview and export share this path, and
   export awaits each frame's mask. Elements without the option are untouched.

Code: `apps/web/src/background-removal/`. Pure mask maths is unit tested.

## Limits

Trained for people near the camera (selfie framing). Small or distant people,
several people, hair and fine edges, and motion blur are weak spots. Low
resolution mask means soft edges. If the model fails to load, a toast is shown
and the clip renders unmodified.
