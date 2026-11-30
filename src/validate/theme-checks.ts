import { NARROW_WIDTH, PAGE_CHART_ENLARGEMENT } from "../render/site/blocks.js";
import { chapterFigureWidthOf } from "../render/site/page-style.js";
import type { Issue } from "../rules/registry.js";
import { isThemeFilePath, SHIPPED_THEME_NAMES, type Style } from "../schema/presentation.js";
import { posix } from "node:path";
import { themeFileSchema, type ThemeFile, type ThemeFontFile } from "../schema/theme.js";
import { glyphDataOf, readFont, type ReadFont } from "../themes/glyph-data.js";
import { themeOf } from "../themes/shipped.js";
import { pathBesideTheme, themeFromFile } from "../themes/theme-file.js";
import {
  contrastRatio,
  MARK_CONTRAST,
  TEXT_CONTRAST,
  type Colours,
  type FontFile,
  type Mode,
  type Theme,
  type ThemeFont,
} from "../themes/theme.js";

/** The smallest text a chart, an image or the card may hold, as read (V49). */
const SMALLEST_CHART_TEXT = 12;
/** The smallest text on the page: the ruler's labels in astrolabe. */
const SMALLEST_PAGE_TEXT = 10;

/** The characters the generator writes in every page and image: a face must draw them all (V58). */
const CHARACTERS_WRITTEN = [
  ...Array.from({ length: 0x7e - 0x20 + 1 }, (_, index) => String.fromCharCode(0x20 + index)),
  "−",
  "×",
  "·",
  "…",
];
const FALLBACK_OF = { text: "system-ui, sans-serif", mono: "ui-monospace, monospace" } as const;
const FORMAT_OF: Record<string, FontFile["format"]> = { woff2: "woff2", woff: "woff", ttf: "truetype", otf: "opentype" };

/** A theme file as the command line reads it: its content, and every file it names, by path from the benchmark's folder. */
export interface ThemeInput {
  content: unknown;
  files: Record<string, Uint8Array>;
}

/** A ratio as read, never rounded up to the floor it misses. */
const ratioText = (ratio: number) => `${(Math.floor(ratio * 10) / 10).toFixed(1)}:1`;
const snakeCase = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const fieldPath = (segments: PropertyKey[]) =>
  segments
    .map((segment) => (typeof segment === "number" ? `[${segment}]` : `.${snakeCase(String(segment))}`))
    .join("")
    .slice(1);

/** Pairs of colours a reader must tell apart: text and what it sits on. */
const TEXT_PAIRS: [keyof Colours, keyof Colours][] = [
  ["ink", "background"],
  ["secondary", "background"],
  ["good", "background"],
  ["bad", "background"],
  ["ink", "surface"],
  ["inkOnFill", "good"],
  ["inkOnFill", "bad"],
];

/** What a theme breaks of the rules every page keeps; the themes shipped with astrolabe keep them all. */
export function ruleIssuesOf(theme: Theme, file: string): Issue[] {
  const issues: Issue[] = [];
  const error = (rule: string, path: string, message: string) => issues.push({ severity: "error", rule, path: `${file}#${path}`, message });

  for (const mode of ["light", "dark"] as Mode[]) {
    const colours = theme.colours[mode];
    const at = (key: keyof Colours) => `colours.${mode}.${snakeCase(key)}`;

    for (const [front, back] of TEXT_PAIRS) {
      const ratio = contrastRatio(colours[front] as string, colours[back] as string);

      if (ratio < TEXT_CONTRAST)
        error(
          "V19",
          at(front),
          `${snakeCase(front)} on ${snakeCase(back)} has a contrast of ${ratioText(ratio)} in ${mode} mode; text needs ${TEXT_CONTRAST}:1`,
        );
    }

    for (const [index, colour] of [colours.quiet, ...colours.series].entries()) {
      const ratio = contrastRatio(colour, colours.background);
      const path = index === 0 ? at("quiet") : `${at("series")}[${index - 1}]`;

      if (ratio < MARK_CONTRAST)
        error(
          "V19",
          path,
          `${colour} on the background has a contrast of ${ratioText(ratio)} in ${mode} mode; marks need ${MARK_CONTRAST}:1`,
        );
    }

    if (colours.good.toLowerCase() === colours.bad.toLowerCase())
      error("V22", at("bad"), `better and worse share ${colours.good} in ${mode} mode: give them two colours`);

    colours.series.forEach((colour, index) => {
      if ([colours.good, colours.bad].some((verdict) => verdict.toLowerCase() === colour.toLowerCase()))
        error("V22", `${at("series")}[${index}]`, `${colour} is kept for a verdict in ${mode} mode: a candidate never takes it`);
    });
  }

  const tooSmall = (group: "plot" | "chartImage" | "card", shownAt: number) => {
    for (const [name, style] of Object.entries(theme.text[group]))
      if (style.size * shownAt < SMALLEST_CHART_TEXT - 1e-9)
        error(
          "V49",
          `text.${snakeCase(group)}.${snakeCase(name)}.size`,
          `${style.size} px is read at ${Math.round(style.size * shownAt * 10) / 10} px; text in charts, images and the card needs ${SMALLEST_CHART_TEXT} px`,
        );
  };

  tooSmall("plot", PAGE_CHART_ENLARGEMENT);
  tooSmall("chartImage", 1);
  tooSmall("card", 1);

  for (const [name, size] of Object.entries(theme.text.page.sizes))
    if (size < SMALLEST_PAGE_TEXT)
      error("V49", `text.page.sizes.${name}`, `${size} px is too small to read on the page; its smallest text is ${SMALLEST_PAGE_TEXT} px`);

  for (const name of ["title", "figure", "heading", "stepFigure"] as const) {
    const display = theme.text.page[name];

    if (display.smallest > display.largest)
      error(
        "schema",
        `text.page.${snakeCase(name)}.smallest`,
        `the smallest size, ${display.smallest} px, is above the largest, ${display.largest} px`,
      );
  }

  const { page } = theme;
  const chartWidth = Math.round(chapterFigureWidthOf(theme) / PAGE_CHART_ENLARGEMENT);

  if (chartWidth < NARROW_WIDTH)
    error(
      "V53",
      "page.width",
      `a chapter leaves its chart ${chartWidth} px, narrower than the phone version (${NARROW_WIDTH} px): widen the page or narrow the heading's column`,
    );

  if (theme.marks.halo.radius > 0 && theme.marks.halo.radius <= theme.marks.markerRadius)
    error(
      "schema",
      "marks.halo.radius",
      `a halo of ${theme.marks.halo.radius} px hides behind a marker of ${theme.marks.markerRadius} px: make it larger, or 0 for none`,
    );

  if (page.narrowBelow >= page.singleColumnBelow)
    error(
      "V53",
      "page.narrow_below",
      "charts switch to their narrow version only once the page is a single column: keep narrow_below under single_column_below",
    );

  return issues;
}

/** The characters the pages and images write that a font has no glyph for. */
export const charactersMissingFrom = (font: ReadFont) => CHARACTERS_WRITTEN.filter((character) => !(character in font.glyphs.glyphs));

/** The faces a theme brings, read from their files; each file that cannot be used is an issue. */
function fontsOf(
  declared: ThemeFile["fonts"],
  themePath: string,
  files: Record<string, Uint8Array>,
  issues: Issue[],
): Partial<Theme["fonts"]> {
  const fonts: Partial<Theme["fonts"]> = {};
  const error = (rule: string, path: string, message: string) =>
    issues.push({ severity: "error", rule, path: `${themePath}#${path}`, message });
  const fileAt = (path: string, declaredPath: string): { at: string; bytes: Uint8Array } | undefined => {
    const at = pathBesideTheme(themePath, declaredPath);

    if (at === undefined) error("schema", path, `"${declaredPath}" leaves the benchmark's folder: keep the theme's files inside it`);
    else if (files[at] === undefined) error("schema", path, `the file "${at}" was not found`);
    else return { at, bytes: files[at] };

    return undefined;
  };

  for (const role of ["text", "mono"] as const) {
    const face: ThemeFontFile | undefined = declared?.[role];

    if (!face) continue;

    const read: { file: FontFile; font: ReadFont }[] = [];

    for (const [weightText, declaredPath] of Object.entries(face.files)) {
      const path = `fonts.${role}.files.${weightText}`;
      const found = fileAt(path, declaredPath!);

      if (!found) continue;

      let font: ReadFont;

      try {
        font = readFont(found.bytes);
      } catch (failure) {
        error("V58", path, `"${found.at}" cannot be read as a font: ${(failure as Error).message}`);
        continue;
      }

      if (font.embeddingRefused) error("V58", path, `"${found.at}" cannot be used: ${font.embeddingRefused}`);

      const missing = charactersMissingFrom(font);

      if (missing.length > 0)
        error(
          "V58",
          path,
          `"${found.at}" has no glyph for ${missing.map((character) => `"${character}"`).join(", ")}, which the pages and images write`,
        );

      read.push({
        file: {
          weight: Number(weightText) as FontFile["weight"],
          file: posix.basename(found.at),
          format: FORMAT_OF[posix.extname(found.at).slice(1).toLowerCase()],
          contents: () => found.bytes,
        },
        font,
      });
    }

    const licence = fileAt(`fonts.${role}.licence`, face.licence);

    if (licence && new TextDecoder().decode(licence.bytes).trim() === "")
      error("V58", `fonts.${role}.licence`, `"${licence.at}" is empty: ship the font's licence with it`);

    if (read.length !== Object.keys(face.files).length || !licence) continue;

    const themeFont: ThemeFont = {
      family: face.family,
      fallback: face.fallback ?? FALLBACK_OF[role],
      files: read.map(({ file }) => file).sort((first, second) => first.weight - second.weight),
      licence: { file: posix.basename(licence.at), contents: () => licence.bytes },
      ...(face.features ? { features: face.features } : {}),
      glyphs: glyphDataOf(read.map(({ file, font }) => [file.weight, font])),
    };

    fonts[role] = themeFont;
  }

  return fonts;
}

/** Two files the site would copy under one name into its fonts folder. */
function sameNameIssues(theme: Theme, themePath: string): Issue[] {
  const assets = [...theme.fonts.text.files, ...theme.fonts.mono.files, theme.fonts.text.licence, theme.fonts.mono.licence];
  const byName = new Map<string, Uint8Array>();
  const issues: Issue[] = [];

  for (const asset of assets) {
    const contents = asset.contents();
    const earlier = byName.get(asset.file);

    if (earlier && Buffer.compare(Buffer.from(earlier), Buffer.from(contents)) !== 0)
      issues.push({
        severity: "error",
        rule: "schema",
        path: `${themePath}#fonts`,
        message: `two different files are named "${asset.file}": the site copies them into one folder, so give them names of their own`,
      });

    byName.set(asset.file, contents);
  }

  return issues;
}

/**
 * The theme the file names, and what is wrong with it. A shipped theme is taken as it is; a theme file
 * must pass its schema and the rules that hold for every page: fonts that may be embedded and draw every
 * character written, contrast, the colours kept for verdicts, the smallest text, and a frame wide enough for the charts.
 */
export function checkTheme(style: Style | undefined, input: ThemeInput | undefined): { theme?: Theme; issues: Issue[] } {
  if (!isThemeFilePath(style?.theme)) return { theme: themeOf(style), issues: [] };

  const file = style.theme;

  if (input?.content === undefined)
    return { issues: [{ severity: "error", rule: "schema", path: "style.theme", message: `the theme file "${file}" was not found` }] };

  const parsed = themeFileSchema.safeParse(input.content);

  if (!parsed.success)
    return {
      issues: parsed.error.issues.map((zodIssue) => ({
        severity: "error",
        rule: "schema",
        path: `${file}#${fieldPath(zodIssue.path) || "(file)"}`,
        message: zodIssue.message,
      })),
    };

  const fontIssues: Issue[] = [];
  const theme = themeFromFile(parsed.data, fontsOf(parsed.data.fonts, file, input.files, fontIssues));
  const takesShippedName = (SHIPPED_THEME_NAMES as readonly string[]).includes(theme.name);
  const issues: Issue[] = [
    ...(takesShippedName
      ? [
          {
            severity: "error" as const,
            rule: "schema",
            path: `${file}#name`,
            message: `"${theme.name}" is the name of a theme shipped with astrolabe: give the file a name of its own`,
          },
        ]
      : []),
    ...fontIssues,
    ...sameNameIssues(theme, file),
    ...ruleIssuesOf(theme, file),
  ];

  return { theme: issues.length === 0 ? theme : undefined, issues };
}
