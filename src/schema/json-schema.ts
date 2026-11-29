import { z } from "zod";
import { benchmarkSchema, SCHEMA_VERSION } from "./benchmark.js";
import { themeFileSchema } from "./theme.js";

/**
 * The generated files, in the skill folder that agents read without the rest of the repository.
 * The npm package ships them, so each package version holds the schemas of the format version it implements.
 */
export const JSON_SCHEMA_PATH = "plugin/skills/astrolabe-benchmark/benchmark.schema.json";
export const THEME_JSON_SCHEMA_PATH = "plugin/skills/astrolabe-benchmark/theme.schema.json";

export function jsonSchema(): Record<string, unknown> {
  const { $schema: jsonSchemaDraft, ...definition } = z.toJSONSchema(benchmarkSchema, { unrepresentable: "any" });

  return { $schema: jsonSchemaDraft, title: `benchmark.json, format ${SCHEMA_VERSION}`, ...definition };
}

/** The schema file, byte for byte: generated from the Zod definition, never edited by hand. */
export function jsonSchemaFileContent(): string {
  return `${JSON.stringify(jsonSchema(), null, 2)}\n`;
}

/** The schema of a theme file, which style.theme can name beside benchmark.json. */
export function themeJsonSchemaFileContent(): string {
  const { $schema: jsonSchemaDraft, ...definition } = z.toJSONSchema(themeFileSchema, { unrepresentable: "any" });

  return `${JSON.stringify({ $schema: jsonSchemaDraft, title: `astrolabe theme, format ${SCHEMA_VERSION}`, ...definition }, null, 2)}\n`;
}
