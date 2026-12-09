type Params = Record<string, string | number | boolean>;

/**
 * Resolves a text element's params for a canvas. `x`/`y` are fractions of the
 * canvas (0 = centre). Letter spacing is authored for a 1080p canvas and
 * scaled, and centred text is nudged by half a letter space: the layout adds
 * spacing after the last glyph too, which would otherwise pull it left.
 * With left or right alignment the position is that edge of the text.
 */
export function resolveTextPlacement({
	params,
	x = 0,
	y = 0,
	canvas,
}: {
	params: Params;
	x?: number;
	y?: number;
	canvas: { width: number; height: number };
}): Params {
	const spacing = Number(params.letterSpacing ?? 0) * (canvas.height / 1080);
	const align = String(params.textAlign ?? "center");
	let positionX = x * canvas.width;
	if (align === "center") positionX += spacing / 2;
	if (align === "right") positionX += spacing;
	return {
		...params,
		letterSpacing: spacing,
		"transform.positionX": positionX,
		"transform.positionY": y * canvas.height,
	};
}
