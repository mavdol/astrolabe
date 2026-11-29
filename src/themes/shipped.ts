import { isThemeFilePath, type Style } from "../schema/presentation.js";
import { ASTROLABE } from "./astrolabe.js";
import { PAPER } from "./paper.js";
import type { Theme } from "./theme.js";

export const SHIPPED_THEMES: Record<string, Theme> = { astrolabe: ASTROLABE, paper: PAPER };

/**
 * The shipped theme the file names in style.theme, astrolabe when it names none. A theme file is read
 * with the benchmark and passed to the build: this refuses to guess it.
 */
export function themeOf(style: Style | undefined): Theme {
  if (isThemeFilePath(style?.theme))
    throw new Error(`the theme file ${style.theme} must be read and checked before the build: run astrolabe validate`);

  return SHIPPED_THEMES[style?.theme ?? ASTROLABE.name];
}
