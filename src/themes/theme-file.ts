import type { ThemeFile } from "../schema/theme.js";
import { ASTROLABE } from "./astrolabe.js";
import type { Theme } from "./theme.js";

const camelCase = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** The file's fields under the names the generator uses: rule_strong becomes ruleStrong. */
function camelCased(value: unknown): unknown {
  if (Array.isArray(value)) return value;

  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(Object.entries(value).map(([key, field]) => [camelCase(key), camelCased(field)]));
}

/** The base with every field the theme gives laid over it; a list given, such as the series, replaces the base's whole. */
function laidOver(base: unknown, given: unknown): unknown {
  if (given === undefined) return base;

  if (Array.isArray(given) || given === null || typeof given !== "object" || typeof base !== "object" || base === null) return given;

  const merged: Record<string, unknown> = { ...(base as Record<string, unknown>) };

  for (const [key, field] of Object.entries(given)) merged[key] = laidOver(merged[key], field);

  return merged;
}

/** The theme a file describes: astrolabe, with the file's fields in place of its own. Fonts stay astrolabe's. */
export function themeFromFile(file: ThemeFile): Theme {
  const { $schema: _schema, ...fields } = file;

  return laidOver(ASTROLABE, camelCased(fields)) as Theme;
}
