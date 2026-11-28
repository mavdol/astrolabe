import type { Style } from "../schema/presentation.js";
import { ASTROLABE } from "./astrolabe.js";
import type { Theme } from "./theme.js";

const SHIPPED_THEMES: Record<string, Theme> = { astrolabe: ASTROLABE };

/** The theme the file names in style.theme, astrolabe when it names none. */
export const themeOf = (style: Style | undefined): Theme => SHIPPED_THEMES[style?.theme ?? ASTROLABE.name];
