import { effectsRegistry } from "../registry";
import { blurEffectDefinition } from "./blur";
import { colorAdjustEffect, filterEffects } from "./color";
import { chromaKeyEffect, stylizeEffects } from "./stylize";

const defaultEffects = [
	blurEffectDefinition,
	chromaKeyEffect,
	...stylizeEffects,
	colorAdjustEffect,
	...filterEffects,
];

export function registerDefaultEffects(): void {
	for (const definition of defaultEffects) {
		if (effectsRegistry.has(definition.type)) {
			continue;
		}
		effectsRegistry.register({
			key: definition.type,
			definition,
		});
	}
}
