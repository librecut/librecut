export interface TextPreset {
	id: string;
	label: string;
	content: string;
	params: Record<string, string | number | boolean>;
	/** Position as a fraction of the canvas (0 = centre). */
	x?: number;
	y?: number;
	/** CSS for the small preview tile. */
	previewStyle: Record<string, string>;
}

const bg = (color: string, radius = 0) => ({
	"background.enabled": true,
	"background.color": color,
	"background.cornerRadius": radius,
});

export const TEXT_PRESETS: TextPreset[] = [
	{
		id: "title",
		label: "Big title",
		content: "Your title",
		params: { fontSize: 32, fontWeight: "bold", color: "#ffffff" },
		previewStyle: { fontWeight: "700", fontSize: "18px", color: "#fff" },
	},
	{
		id: "subtitle",
		label: "Subtitle",
		content: "Subtitle here",
		params: { fontSize: 16, color: "#e5e5e5", letterSpacing: 6 },
		previewStyle: { fontSize: "11px", color: "#e5e5e5", letterSpacing: "2px" },
	},
	{
		id: "caption-box",
		label: "Caption box",
		content: "Caption",
		params: { fontSize: 14, fontWeight: "bold", color: "#ffffff", ...bg("#000000", 12) },
		previewStyle: { fontSize: "11px", fontWeight: "700", color: "#fff", background: "#000", padding: "2px 8px", borderRadius: "6px" },
	},
	{
		id: "yellow",
		label: "Yellow highlight",
		content: "Highlight",
		params: { fontSize: 16, fontWeight: "bold", color: "#111111", ...bg("#ffd60a", 6) },
		previewStyle: { fontSize: "12px", fontWeight: "700", color: "#111", background: "#ffd60a", padding: "2px 8px", borderRadius: "4px" },
	},
	{
		id: "neon-pink",
		label: "Neon pink",
		content: "NEON",
		params: { fontSize: 26, fontWeight: "bold", color: "#ff4fd8", letterSpacing: 12 },
		previewStyle: { fontSize: "16px", fontWeight: "700", color: "#ff4fd8", letterSpacing: "3px", textShadow: "0 0 8px #ff4fd8" },
	},
	{
		id: "cyan",
		label: "Cyan pop",
		content: "POP",
		params: { fontSize: 26, fontWeight: "bold", color: "#22d3ee", letterSpacing: 6 },
		previewStyle: { fontSize: "16px", fontWeight: "700", color: "#22d3ee", textShadow: "0 0 8px #22d3ee" },
	},
	{
		id: "serif",
		label: "Elegant serif",
		content: "Elegant",
		params: { fontSize: 24, fontFamily: "Georgia", fontStyle: "italic", color: "#fff7e6" },
		previewStyle: { fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: "16px", color: "#fff7e6" },
	},
	{
		id: "mono",
		label: "Typewriter",
		content: "typed text_",
		params: { fontSize: 14, fontFamily: "Courier New", color: "#4ade80", ...bg("#0b1f0f", 0) },
		previewStyle: { fontFamily: "Courier New, monospace", fontSize: "11px", color: "#4ade80", background: "#0b1f0f", padding: "2px 6px" },
	},
	{
		id: "lower-third",
		label: "Lower third",
		content: "Name Surname",
		x: -0.25,
		y: 0.3,
		params: {
			fontSize: 5.5,
			fontWeight: "bold",
			color: "#ffffff",
			...bg("#2563eb", 4),
		},
		previewStyle: { fontSize: "11px", fontWeight: "700", color: "#fff", background: "#2563eb", padding: "2px 8px" },
	},
];
