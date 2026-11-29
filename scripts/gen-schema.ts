import { writeFileSync } from "node:fs";
import { JSON_SCHEMA_PATH, jsonSchemaFileContent, THEME_JSON_SCHEMA_PATH, themeJsonSchemaFileContent } from "../src/schema/json-schema.js";

writeFileSync(JSON_SCHEMA_PATH, jsonSchemaFileContent());
writeFileSync(THEME_JSON_SCHEMA_PATH, themeJsonSchemaFileContent());
console.log(`wrote ${JSON_SCHEMA_PATH} and ${THEME_JSON_SCHEMA_PATH}`);
