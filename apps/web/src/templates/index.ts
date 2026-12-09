export type TemplateItem =
	| {
			kind: "text";
			name: string;
			content: string;
			params: Record<string, string | number | boolean>;
			/** Seconds after the template's start. */
			at?: number;
			duration: number;
			animations?: string[];
	  }
	| {
			kind: "effect";
			effectType: string;
			params?: Record<string, string | number | boolean>;
			at?: number;
			duration: number;
	  };

export interface Template {
	id: string;
	label: string;
	description: string;
	/** CSS background for the card. */
	swatch: string;
	items: TemplateItem[];
}

const box = (color: string, radius = 6) => ({
	"background.enabled": true,
	"background.color": color,
	"background.cornerRadius": radius,
});

export const TEMPLATES: Template[] = [
	{
		id: "title-card",
		label: "Title card",
		description: "Big title with a subtitle that slides up",
		swatch: "linear-gradient(135deg,#1e293b,#0f172a)",
		items: [
			{ kind: "text", name: "Title", content: "Your title", duration: 4, animations: ["pop-in", "fade-out"], params: { fontSize: 34, fontWeight: "bold", "transform.positionY": -20 } },
			{ kind: "text", name: "Subtitle", content: "A short subtitle goes here", at: 0.4, duration: 3.6, animations: ["slide-up-in", "fade-out"], params: { fontSize: 14, color: "#cbd5e1", letterSpacing: 2, "transform.positionY": 70 } },
		],
	},
	{
		id: "lower-third",
		label: "Lower third",
		description: "Name and role bar that slides in from the left",
		swatch: "linear-gradient(135deg,#1d4ed8,#0b1220)",
		items: [
			{ kind: "text", name: "Name", content: "Your Name", duration: 5, animations: ["slide-left-in", "slide-left-out"], params: { fontSize: 14, fontWeight: "bold", textAlign: "left", "transform.positionX": -300, "transform.positionY": 330, ...box("#2563eb", 4) } },
			{ kind: "text", name: "Role", content: "Role or location", at: 0.2, duration: 4.8, animations: ["slide-left-in", "slide-left-out"], params: { fontSize: 10, textAlign: "left", "transform.positionX": -300, "transform.positionY": 385, ...box("#111827", 4) } },
		],
	},
	{
		id: "subscribe",
		label: "Subscribe",
		description: "Bold call-out button that pops in",
		swatch: "linear-gradient(135deg,#dc2626,#7f1d1d)",
		items: [
			{ kind: "text", name: "Subscribe", content: "SUBSCRIBE", duration: 3, animations: ["pop-in", "fade-out"], params: { fontSize: 18, fontWeight: "bold", color: "#ffffff", "transform.positionY": 300, ...box("#dc2626", 10) } },
		],
	},
	{
		id: "cinematic",
		label: "Cinematic",
		description: "Film colour grade with a soft vignette",
		swatch: "linear-gradient(135deg,#0f766e,#78350f)",
		items: [
			{ kind: "effect", effectType: "filter-cinematic", duration: 8 },
			{ kind: "effect", effectType: "filter-vignette", duration: 8 },
		],
	},
	{
		id: "vlog",
		label: "Vlog look",
		description: "Warm, punchy and a little sharper",
		swatch: "linear-gradient(135deg,#f59e0b,#ea580c)",
		items: [
			{ kind: "effect", effectType: "filter-warm", duration: 8 },
			{ kind: "effect", effectType: "color-adjust", duration: 8, params: { contrast: 12, saturation: 15, sharpen: 25 } },
		],
	},
	{
		id: "retro-vhs",
		label: "Retro VHS",
		description: "Faded colours, colour fringing and film grain",
		swatch: "linear-gradient(135deg,#7c3aed,#be185d)",
		items: [
			{ kind: "effect", effectType: "filter-vintage", duration: 8 },
			{ kind: "effect", effectType: "rgb-split", duration: 8, params: { amount: 25 } },
			{ kind: "effect", effectType: "color-adjust", duration: 8, params: { grain: 45 } },
		],
	},
];
