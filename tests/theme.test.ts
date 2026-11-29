import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadRaw } from "../src/compute/files.js";
import { buildOutputs } from "../src/render/build.js";
import { cardContentOf, renderCard } from "../src/render/card.js";
import { defaultFilterState } from "../src/render/chart/chart-data.js";
import { renderChart } from "../src/render/chart/render-chart.js";
import { renderPage } from "../src/render/site/page.js";
import { pageStyle } from "../src/render/site/page-style.js";
import { benchmarkSchema } from "../src/schema/benchmark.js";
import { styleSchema } from "../src/schema/presentation.js";
import type { ChartBlock } from "../src/schema/presentation.js";
import { ASTROLABE } from "../src/themes/astrolabe.js";
import { themeOf } from "../src/themes/shipped.js";
import { SMALLEST_SERIES } from "../src/schema/theme.js";
import { themeFromFile } from "../src/themes/theme-file.js";
import type { Theme } from "../src/themes/theme.js";
import { validate } from "../src/validate/validate.js";

const context = { generatorVersion: "0.2.0", buildDate: "2026-11-28" };
const path = "examples/json-cli-parse/benchmark.json";
const parsers = benchmarkSchema.parse(JSON.parse(readFileSync(path, "utf8")));

/** Astrolabe with different backgrounds, type, corners and motion: what a brand might change. */
const BRAND: Theme = {
  ...ASTROLABE,
  name: "brand",
  colours: {
    light: { ...ASTROLABE.colours.light, background: "#fbf7ef" },
    dark: { ...ASTROLABE.colours.dark, background: "#14110d" },
  },
  text: {
    ...ASTROLABE.text,
    plot: {
      ...ASTROLABE.text.plot,
      tick: { ...ASTROLABE.text.plot.tick, size: 12 },
      note: { ...ASTROLABE.text.plot.note, size: 12 },
    },
    card: { ...ASTROLABE.text.card, title: { ...ASTROLABE.text.card.title, size: 26 } },
    page: {
      ...ASTROLABE.text.page,
      sizes: { ...ASTROLABE.text.page.sizes, small: 13, body: 17 },
      lineHeight: 1.6,
      weights: { regular: 400, medium: 700, strong: 700 },
      labels: { capitals: false, tracking: { label: 0, column: 0, tag: 0, rail: 0 } },
      title: { smallest: 40, largest: 40, lineHeight: 1.1, tracking: -0.02 },
    },
  },
  page: { ...ASTROLABE.page, width: ASTROLABE.page.width - 80, radius: { mark: 0, control: 0 } },
  motion: { ...ASTROLABE.motion, enabled: false, arrival: 600 },
};

const chart = parsers.blocks!.find((block) => block.type === "chart") as ChartBlock;
const chartOf = (theme: Theme, plotOnly = false) =>
  renderChart(
    parsers,
    chart,
    { width: 640, theme, mode: "light", filterState: defaultFilterState(parsers), standalone: true, plotOnly },
    context,
  ).svg;
/** The scale of glyphs drawn at this size in the text face, as the card writes it. */
const glyphScaleOf = (size: number) => `scale(${Math.round((size / ASTROLABE.fonts.text.glyphs.units_per_em) * 1e6) / 1e6} `;

const pageOf = (theme: Theme) =>
  renderPage(
    { benchmark: parsers, theme, context, rawFiles: loadRaw(parsers.results, path), modes: ["dark"], evidencePaths: new Map() },
    { description: "" },
  );

describe("a theme", () => {
  it("is astrolabe unless the file names another", () => {
    expect(themeOf(undefined)).toBe(ASTROLABE);
    expect(themeOf({ theme: "astrolabe" })).toBe(ASTROLABE);
  });

  it("sets the page's sizes, weights, labels and corners", () => {
    const astrolabe = pageStyle(ASTROLABE, undefined);
    const brand = pageStyle(BRAND, undefined);

    expect(astrolabe).toContain("font: 400 15px/1.55 Inter, system-ui, sans-serif;");
    expect(brand).toContain("font: 400 17px/1.6 Inter, system-ui, sans-serif;");
    expect(astrolabe).toContain('.details { font-family: "Geist Mono", ui-monospace, monospace; font-size: 12px;');
    expect(brand).toContain('.details { font-family: "Geist Mono", ui-monospace, monospace; font-size: 13px;');
    expect(brand).toContain("h1, h2, h3 { font-weight: 700;");
    expect(astrolabe).toContain("text-transform: uppercase");
    expect(brand).not.toContain("text-transform: uppercase");
    expect(astrolabe).toContain("font-size: clamp(34px, 4.4vw, 54px); line-height: 1.06; letter-spacing: -0.038em;");
    expect(brand).toContain("font-size: 40px; line-height: 1.1; letter-spacing: -0.02em;");
    expect(brand).not.toMatch(/radius: [^;]*[1-9](?:\.\d+)?px/);
    expect(brand).toContain("border-radius: 50%");
  });

  it("without motion keeps every part still and leaves out the script that starts it", () => {
    const still = "*, *::before, *::after { animation: none !important; transition: none !important; }";

    expect(pageStyle(BRAND, undefined).split("\n").at(-1)).toBe(still);
    expect(pageStyle(ASTROLABE, undefined)).not.toContain(`\n${still}`);
    expect(pageOf(ASTROLABE)).toContain('document.documentElement.classList.add("motion")');
    expect(pageOf(BRAND)).not.toContain('classList.add("motion")');
  });

  it("draws the charts to the width of its frame", () => {
    const chartWidths = (html: string) =>
      new Set([...html.matchAll(/<svg[^>]*role="img"[^>]*viewBox="0 0 (\d+) /g)].map((match) => Number(match[1])));
    const astrolabe = chartWidths(pageOf(ASTROLABE));
    const brand = chartWidths(pageOf(BRAND));

    expect(Math.max(...brand)).toBe(Math.max(...astrolabe) - 80);
  });

  it("colours the charts and sets the text inside them", () => {
    expect(chartOf(ASTROLABE)).toContain(`fill="${ASTROLABE.colours.light.background}"`);
    expect(chartOf(BRAND)).toContain(`fill="${BRAND.colours.light.background}"`);
    expect(chartOf(BRAND)).not.toContain(ASTROLABE.colours.light.background);
    expect(chartOf(ASTROLABE, true)).toContain('font-size="11"');
    expect(chartOf(BRAND, true)).not.toContain('font-size="11"');
    expect(chartOf(BRAND, true)).toContain('font-size="12"');
  });

  it("colours the README card and sets its text", () => {
    const astrolabe = renderCard(parsers, cardContentOf(parsers), ASTROLABE, "light", context).svg;
    const brand = renderCard(parsers, cardContentOf(parsers), BRAND, "light", context).svg;

    expect(brand).toContain(`fill="${BRAND.colours.light.background}"`);
    expect(brand).not.toContain(ASTROLABE.colours.light.background);
    expect(astrolabe).toContain(glyphScaleOf(24));
    expect(brand).not.toContain(glyphScaleOf(24));
    expect(brand).toContain(glyphScaleOf(26));
  });

  it("draws every output of a build it is given", () => {
    const folder = mkdtempSync(join(tmpdir(), "astrolabe-theme-"));

    buildOutputs(parsers, ["svg", "site"], folder, context, { rawFiles: loadRaw(parsers.results, path), theme: BRAND });

    expect(readFileSync(join(folder, "exports", "readme-card-light.svg"), "utf8")).toContain(`fill="${BRAND.colours.light.background}"`);
    expect(readFileSync(join(folder, "site", "page.css"), "utf8")).toContain(`--background: ${BRAND.colours.dark.background};`);
  });

  it("gives candidates at least as many colours in each mode as grouped bars may hold", () => {
    for (const colours of Object.values(ASTROLABE.colours)) expect(colours.series.length).toBeGreaterThanOrEqual(SMALLEST_SERIES);
  });
});

describe("a theme file", () => {
  const rawFiles = loadRaw(parsers.results, path);
  const withThemeFile = { ...parsers, style: { ...parsers.style, theme: "theme/brand.json" } };
  const check = (themeFile: unknown) => validate(withThemeFile, rawFiles, themeFile);
  const errorsOf = (themeFile: unknown) =>
    check(themeFile)
      .issues.filter((issue) => issue.severity === "error")
      .map((issue) => `${issue.rule} ${issue.path}`);

  it("is named by a path inside the benchmark's folder, ending in .json", () => {
    for (const theme of ["astrolabe", "brand.json", "theme/brand.json", "./theme/brand.json"])
      expect(styleSchema.safeParse({ theme }).success, theme).toBe(true);

    for (const theme of ["/home/brand.json", "../brand.json", "theme/../../brand.json", "C:/brand.json", "brand.css", "paper"])
      expect(styleSchema.safeParse({ theme }).success, theme).toBe(false);
  });

  it("gives only what it changes: every other field is astrolabe's, and a list it gives replaces astrolabe's whole", () => {
    const series = ["#1f4e9c", "#53565c", "#7a7d82", "#929599", "#6e7278"];
    const theme = themeFromFile({
      name: "brand",
      colours: { light: { background: "#fbf7ef", rule_strong: "#d8d0c0", series } },
      text: { page: { figure_unit: { size: 20 } } },
      page: { chapter_head_width: 320 },
    });

    expect(theme.name).toBe("brand");
    expect(theme.colours.light).toEqual({ ...ASTROLABE.colours.light, background: "#fbf7ef", ruleStrong: "#d8d0c0", series });
    expect(theme.colours.dark).toEqual(ASTROLABE.colours.dark);
    expect(theme.text.page.figureUnit).toEqual({ ...ASTROLABE.text.page.figureUnit, size: 20 });
    expect(theme.page).toEqual({ ...ASTROLABE.page, chapterHeadWidth: 320 });
    expect(theme.fonts).toBe(ASTROLABE.fonts);
  });

  it("passes validate when it keeps the rules, and is the theme the build draws with", () => {
    const report = check({ name: "brand", colours: { light: { ink: "#000000" } }, text: { page: { line_height: 1.6 } } });

    expect(report.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(report.theme?.name).toBe("brand");
    expect(report.theme?.colours.light.ink).toBe("#000000");
    expect(report.theme?.text.page.lineHeight).toBe(1.6);
    expect(validate(parsers, rawFiles).theme).toBe(ASTROLABE);
  });

  it("is refused when it is missing, misspells a field, or takes a shipped theme's name", () => {
    expect(errorsOf(undefined)).toEqual(["schema style.theme"]);
    expect(errorsOf({ name: "brand", colours: { light: { backgrund: "#fbf7ef" } } })).toEqual(["schema theme/brand.json#colours.light"]);
    expect(errorsOf({ name: "astrolabe" })).toEqual(["schema theme/brand.json#name"]);
    expect(check(undefined).theme).toBeUndefined();
  });

  it("is refused when its text or marks lose their contrast, in either mode", () => {
    expect(errorsOf({ name: "brand", colours: { dark: { secondary: "#3a3d42" } } })).toEqual([
      "V19 theme/brand.json#colours.dark.secondary",
    ]);
    expect(errorsOf({ name: "brand", colours: { light: { series: ["#16798b", "#53565c", "#7a7d82", "#e6e6e6"] } } })).toEqual([
      "V19 theme/brand.json#colours.light.series[3]",
    ]);
  });

  it("is refused when better and worse share a colour, or a candidate takes one of theirs", () => {
    const { good } = ASTROLABE.colours.light;

    expect(errorsOf({ name: "brand", colours: { light: { bad: good } } })).toEqual(["V22 theme/brand.json#colours.light.bad"]);
    expect(errorsOf({ name: "brand", colours: { light: { series: [good, "#53565c", "#7a7d82", "#929599"] } } })).toEqual([
      "V22 theme/brand.json#colours.light.series[0]",
    ]);
  });

  it("is refused when text in a chart or the card would be read under 12 px, or the page's under 10 px", () => {
    expect(
      errorsOf({ name: "brand", text: { plot: { tick: { size: 10 } }, card: { chip: { size: 11 } }, page: { sizes: { micro: 9 } } } }),
    ).toEqual([
      "V49 theme/brand.json#text.plot.tick.size",
      "V49 theme/brand.json#text.card.chip.size",
      "V49 theme/brand.json#text.page.sizes.micro",
    ]);
  });

  it("is refused when its frame leaves the charts narrower than their phone version", () => {
    expect(errorsOf({ name: "brand", page: { width: 760 } })).toEqual(["V53 theme/brand.json#page.width"]);
  });
});
