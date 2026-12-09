/**
 * Clip-to-clip transitions.
 *
 * A transition is stored on the *outgoing* clip (params `transition.type` and
 * `transition.duration`, in seconds) and covers the cut between it and the
 * next clip on the same track. The window is centred on the cut:
 *
 *   [cut - d/2, cut + d/2]
 *
 * During the window both clips are drawn, the incoming one above the outgoing
 * one. The outgoing clip is extended past its end and the incoming clip is
 * extended before its start (extra frames come from the media past the trim
 * points, clamped at the media bounds). Each side gets a modifier (opacity,
 * offset, scale) driven by eased progress through the window.
 *
 * The functions here are pure and unit-agnostic: time, duration and canvas
 * size just need to share a unit within one call.
 */

export type TransitionType =
	| "none"
	| "dissolve"
	| "fade-black"
	| "slide-left"
	| "slide-right"
	| "slide-up"
	| "slide-down"
	| "push-left"
	| "push-right"
	| "zoom-in"
	| "zoom-out"
	| "wipe-left"
	| "wipe-right"
	| "wipe-up"
	| "wipe-down"
	| "iris"
	| "blur-dissolve"
	| "spin"
	| "cross-zoom";

export const TRANSITION_OPTIONS: Array<{
	value: TransitionType;
	label: string;
}> = [
	{ value: "none", label: "None" },
	{ value: "dissolve", label: "Dissolve" },
	{ value: "fade-black", label: "Fade through background" },
	{ value: "slide-left", label: "Slide in from right" },
	{ value: "slide-right", label: "Slide in from left" },
	{ value: "slide-up", label: "Slide in from bottom" },
	{ value: "slide-down", label: "Slide in from top" },
	{ value: "push-left", label: "Push left" },
	{ value: "push-right", label: "Push right" },
	{ value: "zoom-in", label: "Zoom in" },
	{ value: "zoom-out", label: "Zoom out" },
	{ value: "wipe-left", label: "Wipe from right" },
	{ value: "wipe-right", label: "Wipe from left" },
	{ value: "wipe-up", label: "Wipe from bottom" },
	{ value: "wipe-down", label: "Wipe from top" },
	{ value: "iris", label: "Iris" },
	{ value: "blur-dissolve", label: "Blur dissolve" },
	{ value: "spin", label: "Spin" },
	{ value: "cross-zoom", label: "Cross zoom" },
];

export const DEFAULT_TRANSITION_DURATION_SECONDS = 0.5;
export const MAX_TRANSITION_DURATION_SECONDS = 3;

/** A transition as a render node sees it; `duration` is the full window. */
export interface NodeTransition {
	type: TransitionType;
	duration: number;
}

export interface TransitionModifier {
	opacity: number;
	/** Offset from the clip's own position, in canvas pixels. */
	dx: number;
	dy: number;
	/** Multiplier on the clip's own scale. */
	scale: number;
	/** Degrees added to the clip's own rotation. */
	rotate: number;
	/**
	 * Shows only this region of the clip (a reveal mask). Coordinates are
	 * fractions of the clip's own box: centre offsets from its middle, sizes
	 * relative to its width/height.
	 */
	reveal?: RevealRegion;
	/** Gaussian blur strength as a fraction of the canvas height (0 = none). */
	blur?: number;
}

/** Soft edge of the iris, as a fraction of the clip height. */
export const IRIS_FEATHER = 0.06;

/** Peak blur of a blur dissolve, as a fraction of the canvas height. */
export const BLUR_DISSOLVE_PEAK = 0.03;

export interface RevealRegion {
	shape: "rectangle" | "ellipse" | "split";
	centerX: number;
	centerY: number;
	width: number;
	height: number;
	/** Split only: the angle of the shown side's normal, in degrees. */
	rotation?: number;
	/** Soft-edge width: for a split, a fraction of the clip along the normal; for an ellipse, a fraction of the clip height. */
	feather?: number;
}

export const IDENTITY_MODIFIER: TransitionModifier = {
	opacity: 1,
	dx: 0,
	dy: 0,
	scale: 1,
	rotate: 0,
};

interface CanvasSize {
	width: number;
	height: number;
}

interface TransitionDefinition {
	incoming: (args: { p: number; e: number } & CanvasSize) => Partial<TransitionModifier>;
	outgoing: (args: { p: number; e: number } & CanvasSize) => Partial<TransitionModifier>;
}

const none: TransitionDefinition = {
	incoming: () => ({}),
	outgoing: () => ({}),
};

function slideIn({
	axis,
	sign,
}: {
	axis: "x" | "y";
	sign: 1 | -1;
}): TransitionDefinition {
	return {
		incoming: ({ e, width, height }) => {
			const distance = (1 - e) * sign * (axis === "x" ? width : height);
			return axis === "x" ? { dx: distance } : { dy: distance };
		},
		outgoing: () => ({}),
	};
}

function push({ sign }: { sign: 1 | -1 }): TransitionDefinition {
	return {
		incoming: ({ e, width }) => ({ dx: (1 - e) * sign * width }),
		outgoing: ({ e, width }) => ({ dx: -e * sign * width }),
	};
}

/** Width of a wipe's soft edge, as a fraction of the clip along the wipe direction. */
export const WIPE_FEATHER = 0.12;

/**
 * Incoming clip revealed by a soft edge that sweeps across it. The edge is a
 * split line whose gradient is `WIPE_FEATHER` wide; it travels past both sides of
 * the clip so the clip starts fully hidden and ends fully shown.
 */
function wipe({ axis, sign }: { axis: "x" | "y"; sign: 1 | -1 }): TransitionDefinition {
	const rotation = axis === "x" ? (sign === 1 ? 0 : 180) : sign === 1 ? 90 : 270;
	return {
		incoming: ({ e }) => {
			const line = sign * (0.5 + WIPE_FEATHER / 2 - e * (1 + WIPE_FEATHER));
			return {
				reveal: {
					shape: "split",
					centerX: axis === "x" ? line : 0,
					centerY: axis === "y" ? line : 0,
					width: 1,
					height: 1,
					rotation,
					feather: WIPE_FEATHER,
				},
			};
		},
		outgoing: () => ({}),
	};
}

const definitions: Record<TransitionType, TransitionDefinition> = {
	none,
	dissolve: {
		incoming: ({ p }) => ({ opacity: p }),
		outgoing: () => ({}),
	},
	"fade-black": {
		incoming: ({ p }) => ({ opacity: Math.max(0, (p - 0.5) * 2) }),
		outgoing: ({ p }) => ({ opacity: Math.max(0, 1 - p * 2) }),
	},
	"slide-left": slideIn({ axis: "x", sign: 1 }),
	"slide-right": slideIn({ axis: "x", sign: -1 }),
	"slide-up": slideIn({ axis: "y", sign: 1 }),
	"slide-down": slideIn({ axis: "y", sign: -1 }),
	"push-left": push({ sign: 1 }),
	"push-right": push({ sign: -1 }),
	"zoom-in": {
		incoming: ({ p }) => ({ opacity: p }),
		outgoing: ({ e }) => ({ scale: 1 + 0.5 * e }),
	},
	"wipe-left": wipe({ axis: "x", sign: 1 }),
	"wipe-right": wipe({ axis: "x", sign: -1 }),
	"wipe-up": wipe({ axis: "y", sign: 1 }),
	"wipe-down": wipe({ axis: "y", sign: -1 }),
	iris: {
		incoming: ({ e, width, height }) => {
			// Sizes are fractions of the clip box, so scale by each axis to get a
			// true circle; the full diameter (2x half-diagonal) clears the corners.
			// The feather spills about one feather-width either side of the edge, so
			// start below zero and end past the corners to hide both halos.
			const pad = 2 * IRIS_FEATHER * height;
			const diameter = Math.max(0, (Math.hypot(width, height) + 2 * pad) * e - pad);
			return {
				reveal: {
					shape: "ellipse",
					centerX: 0,
					centerY: 0,
					width: diameter / width,
					height: diameter / height,
					feather: IRIS_FEATHER,
				},
			};
		},
		outgoing: () => ({}),
	},
	"blur-dissolve": {
		incoming: ({ p, e }) => ({ opacity: p, blur: BLUR_DISSOLVE_PEAK * (1 - e) }),
		outgoing: ({ e }) => ({ blur: BLUR_DISSOLVE_PEAK * e }),
	},
	spin: {
		incoming: ({ p, e }) => ({ opacity: p, rotate: -90 * (1 - e), scale: 0.5 + 0.5 * e }),
		outgoing: ({ e }) => ({ rotate: 90 * e, scale: 1 - 0.5 * e }),
	},
	"cross-zoom": {
		incoming: ({ p, e }) => ({
			opacity: p,
			scale: 1.4 - 0.4 * e,
			blur: BLUR_DISSOLVE_PEAK * (1 - e),
		}),
		outgoing: ({ e }) => ({ scale: 1 + 0.4 * e, blur: BLUR_DISSOLVE_PEAK * e }),
	},
	"zoom-out": {
		incoming: ({ p, e }) => ({ opacity: p, scale: 1.5 - 0.5 * e }),
		outgoing: () => ({}),
	},
};

export function isTransitionType(value: unknown): value is TransitionType {
	return typeof value === "string" && value in definitions;
}

function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value));
}

function smoothstep(p: number): number {
	return p * p * (3 - 2 * p);
}

/** How far the window reaches either side of the cut. */
export function getTransitionHalfWindow({
	transition,
}: {
	transition: NodeTransition | undefined;
}): number {
	if (!transition || transition.type === "none" || transition.duration <= 0) {
		return 0;
	}
	return transition.duration / 2;
}

function modifierFor({
	transition,
	side,
	cut,
	time,
	canvas,
}: {
	transition: NodeTransition | undefined;
	side: "incoming" | "outgoing";
	cut: number;
	time: number;
	canvas: CanvasSize;
}): TransitionModifier {
	const half = getTransitionHalfWindow({ transition });
	if (!transition || half === 0) return IDENTITY_MODIFIER;

	const start = cut - half;
	const p = clamp01((time - start) / transition.duration);
	return resolveModifier({ transition, side, p, canvas });
}

function resolveModifier({
	transition,
	side,
	p,
	canvas,
}: {
	transition: NodeTransition;
	side: "incoming" | "outgoing";
	p: number;
	canvas: CanvasSize;
}): TransitionModifier {
	const definition = definitions[transition.type] ?? none;
	const e = smoothstep(p);
	const partial = definition[side]({ p, e, ...canvas });
	return { ...IDENTITY_MODIFIER, ...partial };
}

/**
 * The combined modifier for one clip at `time`.
 *
 * `clipStart` / `clipEnd` are the clip's own bounds. `transitionIn` is the
 * transition at its start (the previous clip's), `transitionOut` the one at
 * its end (its own). Returns null when `time` is outside the clip's extended
 * range.
 */
export function resolveTransitionModifier({
	time,
	clipStart,
	clipEnd,
	transitionIn,
	transitionOut,
	canvas,
}: {
	time: number;
	clipStart: number;
	clipEnd: number;
	transitionIn?: NodeTransition;
	transitionOut?: NodeTransition;
	canvas: CanvasSize;
}): TransitionModifier | null {
	const range = getExtendedRange({
		clipStart,
		clipEnd,
		transitionIn,
		transitionOut,
	});
	if (time < range.start || time >= range.end) return null;

	let modifier = IDENTITY_MODIFIER;
	const inHalf = getTransitionHalfWindow({ transition: transitionIn });
	if (inHalf > 0 && time < clipStart + inHalf) {
		modifier = combine(
			modifier,
			modifierFor({
				transition: transitionIn,
				side: "incoming",
				cut: clipStart,
				time,
				canvas,
			}),
		);
	}
	const outHalf = getTransitionHalfWindow({ transition: transitionOut });
	if (outHalf > 0 && time >= clipEnd - outHalf) {
		modifier = combine(
			modifier,
			modifierFor({
				transition: transitionOut,
				side: "outgoing",
				cut: clipEnd,
				time,
				canvas,
			}),
		);
	}
	return modifier;
}

function combine(
	a: TransitionModifier,
	b: TransitionModifier,
): TransitionModifier {
	return {
		opacity: a.opacity * b.opacity,
		dx: a.dx + b.dx,
		dy: a.dy + b.dy,
		scale: a.scale * b.scale,
		rotate: a.rotate + b.rotate,
		reveal: a.reveal ?? b.reveal,
		blur: Math.max(a.blur ?? 0, b.blur ?? 0) || undefined,
	};
}

/** The time range a clip is drawn over once transitions extend it. */
export function getExtendedRange({
	clipStart,
	clipEnd,
	transitionIn,
	transitionOut,
}: {
	clipStart: number;
	clipEnd: number;
	transitionIn?: NodeTransition;
	transitionOut?: NodeTransition;
}): { start: number; end: number } {
	return {
		start: clipStart - getTransitionHalfWindow({ transition: transitionIn }),
		end: clipEnd + getTransitionHalfWindow({ transition: transitionOut }),
	};
}

/**
 * Both clips' modifiers at progress `p` (0-1) of a transition, for drawing a
 * small preview on a canvas of the given size.
 */
export function previewTransition({
	type,
	p,
	canvas,
}: {
	type: TransitionType;
	p: number;
	canvas: CanvasSize;
}): { incoming: TransitionModifier; outgoing: TransitionModifier } {
	const transition: NodeTransition = { type, duration: 1 };
	return {
		incoming: resolveModifier({ transition, side: "incoming", p, canvas }),
		outgoing: resolveModifier({ transition, side: "outgoing", p, canvas }),
	};
}
