export type AnimationTrackPath =
	| "opacity"
	| "transform.positionX"
	| "transform.positionY"
	| "transform.scaleX"
	| "transform.scaleY"
	| "transform.rotate";

/** `at` seconds from the clip start, or from its end when `fromEnd`. `mode`: "set" replaces the base value, "add" offsets it, "mul" scales it. */
export interface PresetKey {
	path: AnimationTrackPath;
	at: number;
	fromEnd?: boolean;
	mode: "set" | "add" | "mul";
	value: number;
}

export interface AnimationPreset {
	id: string;
	label: string;
	group: "In" | "Out" | "Loop" | "Punch";
	keys: PresetKey[];
}

const IN = 0.5;
const both = (mode: PresetKey["mode"], value: number, at: number, fromEnd = false): PresetKey[] => [
	{ path: "transform.scaleX", at, fromEnd, mode, value },
	{ path: "transform.scaleY", at, fromEnd, mode, value },
];

export const ANIMATION_PRESETS: AnimationPreset[] = [
	{ id: "fade-in", label: "Fade in", group: "In", keys: [
		{ path: "opacity", at: 0, mode: "set", value: 0 },
		{ path: "opacity", at: IN, mode: "mul", value: 1 },
	] },
	{ id: "pop-in", label: "Pop in", group: "In", keys: [
		...both("mul", 0.5, 0), ...both("mul", 1.08, 0.3), ...both("mul", 1, 0.45),
		{ path: "opacity", at: 0, mode: "set", value: 0 },
		{ path: "opacity", at: 0.2, mode: "mul", value: 1 },
	] },
	{ id: "slide-up-in", label: "Slide up", group: "In", keys: [
		{ path: "transform.positionY", at: 0, mode: "add", value: 220 },
		{ path: "transform.positionY", at: IN, mode: "add", value: 0 },
		{ path: "opacity", at: 0, mode: "set", value: 0 },
		{ path: "opacity", at: IN, mode: "mul", value: 1 },
	] },
	{ id: "slide-left-in", label: "Slide from left", group: "In", keys: [
		{ path: "transform.positionX", at: 0, mode: "add", value: -420 },
		{ path: "transform.positionX", at: IN, mode: "add", value: 0 },
	] },
	{ id: "slide-right-in", label: "Slide from right", group: "In", keys: [
		{ path: "transform.positionX", at: 0, mode: "add", value: 420 },
		{ path: "transform.positionX", at: IN, mode: "add", value: 0 },
	] },
	{ id: "spin-in", label: "Spin in", group: "In", keys: [
		{ path: "transform.rotate", at: 0, mode: "add", value: -180 },
		{ path: "transform.rotate", at: 0.6, mode: "add", value: 0 },
		...both("mul", 0.2, 0), ...both("mul", 1, 0.6),
	] },
	{ id: "fade-out", label: "Fade out", group: "Out", keys: [
		{ path: "opacity", at: IN, fromEnd: true, mode: "mul", value: 1 },
		{ path: "opacity", at: 0, fromEnd: true, mode: "set", value: 0 },
	] },
	{ id: "pop-out", label: "Shrink out", group: "Out", keys: [
		...both("mul", 1, IN, true), ...both("mul", 0.4, 0, true),
		{ path: "opacity", at: IN, fromEnd: true, mode: "mul", value: 1 },
		{ path: "opacity", at: 0, fromEnd: true, mode: "set", value: 0 },
	] },
	{ id: "slide-down-out", label: "Slide down", group: "Out", keys: [
		{ path: "transform.positionY", at: IN, fromEnd: true, mode: "add", value: 0 },
		{ path: "transform.positionY", at: 0, fromEnd: true, mode: "add", value: -220 },
		{ path: "opacity", at: IN, fromEnd: true, mode: "mul", value: 1 },
		{ path: "opacity", at: 0, fromEnd: true, mode: "set", value: 0 },
	] },
	{ id: "slide-left-out", label: "Slide to left", group: "Out", keys: [
		{ path: "transform.positionX", at: IN, fromEnd: true, mode: "add", value: 0 },
		{ path: "transform.positionX", at: 0, fromEnd: true, mode: "add", value: -420 },
	] },
	{ id: "slow-zoom-in", label: "Slow zoom in", group: "Loop", keys: [
		...both("mul", 1, 0), ...both("mul", 1.2, 0, true),
	] },
	{ id: "slow-zoom-out", label: "Slow zoom out", group: "Loop", keys: [
		...both("mul", 1.2, 0), ...both("mul", 1, 0, true),
	] },
	{ id: "pulse", label: "Pulse", group: "Loop", keys: [
		...both("mul", 1, 0), ...both("mul", 1.1, 0.5), ...both("mul", 1, 1),
	] },
	{ id: "wiggle", label: "Wiggle", group: "Loop", keys: [
		{ path: "transform.rotate", at: 0, mode: "add", value: -4 },
		{ path: "transform.rotate", at: 0.25, mode: "add", value: 4 },
		{ path: "transform.rotate", at: 0.5, mode: "add", value: -4 },
	] },
	{ id: "punch-in", label: "Punch in", group: "Punch", keys: [
		...both("mul", 1, 0), ...both("mul", 1.3, 0.12),
	] },
	{ id: "punch-out", label: "Punch out", group: "Punch", keys: [
		...both("mul", 1.3, 0), ...both("mul", 1, 0.12),
	] },
	{ id: "beat-hit", label: "Beat hit", group: "Punch", keys: [
		...both("mul", 1, 0), ...both("mul", 1.18, 0.08), ...both("mul", 1, 0.3),
	] },
	{ id: "shake", label: "Shake", group: "Punch", keys: [
		{ path: "transform.positionX", at: 0, mode: "add", value: 0 },
		{ path: "transform.positionX", at: 0.05, mode: "add", value: -18 },
		{ path: "transform.positionX", at: 0.1, mode: "add", value: 16 },
		{ path: "transform.positionX", at: 0.15, mode: "add", value: -12 },
		{ path: "transform.positionX", at: 0.2, mode: "add", value: 8 },
		{ path: "transform.positionX", at: 0.25, mode: "add", value: 0 },
	] },
];
