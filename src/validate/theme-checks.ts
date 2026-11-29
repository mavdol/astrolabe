import { NARROW_WIDTH, PAGE_CHART_ENLARGEMENT } from "../render/site/blocks.js";
import { chapterFigureWidthOf } from "../render/site/page-style.js";
import type { Issue } from "../rules/registry.js";
import { isThemeFilePath, SHIPPED_THEME_NAMES, type Style } from "../schema/presentation.js";
import { themeFileSchema } from "../schema/theme.js";
import { themeOf } from "../themes/shipped.js";
import { themeFromFile } from "../themes/theme-file.js";
import { contrastRatio, MARK_CONTRAST, TEXT_CONTRAST, type Colours, type Mode, type Theme } from "../themes/theme.js";

/** The smallest text a chart, an image or the card may hold, as read (V49). */
const SMALLEST_CHART_TEXT = 12;
/** The smallest text on the page: the ruler's labels in astrolabe. */
const SMALLEST_PAGE_TEXT = 10;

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

function ruleIssuesOf(theme: Theme, file: string): Issue[] {
  const issues: Issue[] = [];
  const error = (rule: string, path: string, message: string) => issues.push({ severity: "error", rule, path: `${file}#${path}`, message });

  if ((SHIPPED_THEME_NAMES as readonly string[]).includes(theme.name))
    error("schema", "name", `"${theme.name}" is the name of a theme shipped with astrolabe: give the file a name of its own`);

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

  if (page.narrowBelow >= page.singleColumnBelow)
    error(
      "V53",
      "page.narrow_below",
      "charts switch to their narrow version only once the page is a single column: keep narrow_below under single_column_below",
    );

  return issues;
}

/**
 * The theme the file names, and what is wrong with it. A shipped theme is taken as it is; a theme file
 * must pass its schema and the rules that hold for every page: contrast, the colours kept for verdicts,
 * the smallest text, and a frame wide enough for the charts.
 */
export function checkTheme(style: Style | undefined, themeFile: unknown): { theme?: Theme; issues: Issue[] } {
  if (!isThemeFilePath(style?.theme)) return { theme: themeOf(style), issues: [] };

  const file = style.theme;

  if (themeFile === undefined)
    return { issues: [{ severity: "error", rule: "schema", path: "style.theme", message: `the theme file "${file}" was not found` }] };

  const parsed = themeFileSchema.safeParse(themeFile);

  if (!parsed.success)
    return {
      issues: parsed.error.issues.map((zodIssue) => ({
        severity: "error",
        rule: "schema",
        path: `${file}#${fieldPath(zodIssue.path) || "(file)"}`,
        message: zodIssue.message,
      })),
    };

  const theme = themeFromFile(parsed.data);
  const issues = ruleIssuesOf(theme, file);

  return { theme: issues.length === 0 ? theme : undefined, issues };
}
