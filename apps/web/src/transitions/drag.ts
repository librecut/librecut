export const TRANSITION_DRAG_MIME = "application/x-librecut-transition";
const BODY_FLAG = "transitionDrag";

export function beginTransitionDrag({
	event,
	type,
}: {
	event: React.DragEvent;
	type: string;
}): void {
	event.dataTransfer.setData(TRANSITION_DRAG_MIME, type);
	event.dataTransfer.setData("text/plain", type);
	event.dataTransfer.effectAllowed = "copy";
	document.body.dataset[BODY_FLAG] = "1";
}

export function endTransitionDrag(): void {
	delete document.body.dataset[BODY_FLAG];
}

export function readTransitionDrag({
	event,
}: {
	event: React.DragEvent;
}): string | null {
	const value = event.dataTransfer.getData(TRANSITION_DRAG_MIME);
	return value || null;
}

export function isTransitionDrag({
	event,
}: {
	event: React.DragEvent;
}): boolean {
	return event.dataTransfer.types.includes(TRANSITION_DRAG_MIME);
}
