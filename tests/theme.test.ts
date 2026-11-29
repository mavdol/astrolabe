import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import type { Benchmark } from "../src/schema/benchmark.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadRaw } from "../src/compute/files.js";
import { buildOutputs } from "../src/render/build.js";
import { cardContentOf, renderCard } from "../src/render/card.js";
import { defaultFilterState } from "../src/render/chart/chart-data.js";
import { renderChart } from "../src/render/chart/render-chart.js";
import { nearestWeight } from "../src/render/svg-text.js";
import { renderPage } from "../src/render/site/page.js";
import { PAGE_CHART_ENLARGEMENT } from "../src/render/site/blocks.js";
import { pageStyle } from "../src/render/site/page-style.js";
import { benchmarkSchema } from "../src/schema/benchmark.js";
import { styleSchema } from "../src/schema/presentation.js";
import type { ChartBlock } from "../src/schema/presentation.js";
import { ASTROLABE } from "../src/themes/astrolabe.js";
import { glyphDataOf, readFont } from "../src/themes/glyph-data.js";
import { SHIPPED_THEMES, themeOf } from "../src/themes/shipped.js";
import { SMALLEST_SERIES } from "../src/schema/theme.js";
import { themeFromFile } from "../src/themes/theme-file.js";
import type { Theme } from "../src/themes/theme.js";
import { charactersMissingFrom, ruleIssuesOf } from "../src/validate/theme-checks.js";
import { validate } from "../src/validate/validate.js";
import { sfntOf, withEmbeddingPermissions } from "./fonts.js";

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
    for (const theme of Object.values(SHIPPED_THEMES))
      for (const colours of Object.values(theme.colours)) expect(colours.series.length, theme.name).toBeGreaterThanOrEqual(SMALLEST_SERIES);
  });
});

describe("a theme file", () => {
  const rawFiles = loadRaw(parsers.results, path);
  const withThemeFile = { ...parsers, style: { ...parsers.style, theme: "theme/brand.json" } };
  const check = (themeFile: unknown) => validate(withThemeFile, rawFiles, { content: themeFile, files: {} });
  const errorsOf = (themeFile: unknown) =>
    check(themeFile)
      .issues.filter((issue) => issue.severity === "error")
      .map((issue) => `${issue.rule} ${issue.path}`);

  it("is named by a path inside the benchmark's folder, ending in .json", () => {
    for (const theme of ["astrolabe", "paper", "brand.json", "theme/brand.json", "./theme/brand.json"])
      expect(styleSchema.safeParse({ theme }).success, theme).toBe(true);

    for (const theme of ["/home/brand.json", "../brand.json", "theme/../../brand.json", "C:/brand.json", "brand.css", "newsprint"])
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
    expect(theme.fonts).toEqual(ASTROLABE.fonts);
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

describe("a theme's fonts", () => {
  const rawFiles = loadRaw(parsers.results, path);
  const withThemeFile = { ...parsers, style: { ...parsers.style, theme: "theme/brand.json" } };
  const asset = (file: string) => readFileSync(`assets/fonts/${file}`);
  const monoFiles = { 400: asset("geist-mono-latin-400-normal.woff2"), 500: asset("geist-mono-latin-500-normal.woff2") };
  const brandMono = {
    family: "Brand Mono",
    files: { 400: "fonts/brand-400.woff2", 500: "fonts/brand-500.woff2" },
    licence: "fonts/OFL.txt",
  };
  const brandFiles = {
    "theme/fonts/brand-400.woff2": monoFiles[400],
    "theme/fonts/brand-500.woff2": monoFiles[500],
    "theme/fonts/OFL.txt": asset("OFL-Geist.txt"),
  };
  const check = (text: Record<string, unknown>, files: Record<string, Uint8Array> = brandFiles) =>
    validate(withThemeFile, rawFiles, { content: { name: "brand", fonts: { text } }, files });
  const errorsOf = (text: Record<string, unknown>, files?: Record<string, Uint8Array>) =>
    check(text, files)
      .issues.filter((issue) => issue.severity === "error")
      .map((issue) => `${issue.rule} ${issue.path}`);

  it("are read into the glyph data astrolabe ships for its own", () => {
    const bundled = (file: string) => {
      const {
        family: _family,
        copyright: _copyright,
        license: _license,
        source: _source,
        ...data
      } = JSON.parse(readFileSync(`src/render/fonts/${file}`, "utf8"));

      return data;
    };

    expect(glyphDataOf([400, 500, 600, 700].map((weight) => [weight, readFont(asset(`inter-latin-${weight}-normal.woff`))]))).toEqual(
      bundled("inter.json"),
    );
    expect(
      glyphDataOf([
        [400, readFont(monoFiles[400])],
        [500, readFont(monoFiles[500])],
      ]),
    ).toEqual(bundled("geist-mono.json"));
  });

  it("fill a missing weight as a browser does, so that a chart drawn as paths matches the page", () => {
    expect([300, 400, 500, 600, 800].map((wanted) => nearestWeight([400, 700], wanted))).toEqual([400, 400, 400, 700, 700]);
    expect([400, 600].map((wanted) => nearestWeight([400, 500], wanted))).toEqual([400, 500]);
    expect(nearestWeight([500], 400)).toBe(500);
  });

  it("draw the page, the charts and the card when they pass validate", () => {
    const report = check(brandMono);

    expect(report.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(report.theme?.fonts.text.family).toBe("Brand Mono");
    expect(report.theme?.fonts.mono).toBe(ASTROLABE.fonts.mono);

    const folder = mkdtempSync(join(tmpdir(), "astrolabe-theme-fonts-"));

    buildOutputs(parsers, ["svg", "site"], folder, context, { rawFiles, theme: report.theme });

    const css = readFileSync(join(folder, "site", "page.css"), "utf8");

    expect(readdirSync(join(folder, "site", "fonts")).sort()).toEqual(
      [
        "OFL-Geist.txt",
        "OFL.txt",
        "brand-400.woff2",
        "brand-500.woff2",
        "geist-mono-latin-400-normal.woff2",
        "geist-mono-latin-500-normal.woff2",
      ].sort(),
    );
    expect(readFileSync(join(folder, "site", "fonts", "brand-500.woff2")).equals(monoFiles[500])).toBe(true);
    expect(css).toContain(
      '@font-face { font-family: "Brand Mono"; font-style: normal; font-weight: 500; font-display: swap; src: url("fonts/brand-500.woff2") format("woff2"); }',
    );
    expect(css).toContain('font: 400 15px/1.55 "Brand Mono", system-ui, sans-serif;');
    expect(css).not.toContain("font-family: Inter");

    const card = readFileSync(join(folder, "exports", "readme-card-light.svg"), "utf8");
    const textGlyphs = [...card.matchAll(/<path id="g(\d+)-(\d+)" d="([^"]+)"\/>/g)];
    const geist = JSON.parse(readFileSync("src/render/fonts/geist-mono.json", "utf8"));

    expect(textGlyphs.length).toBeGreaterThan(10);

    for (const [, weight, codePoint, outline] of textGlyphs)
      expect(outline).toBe(geist.weights[nearestWeight([400, 500], Number(weight))].glyphs[String.fromCodePoint(Number(codePoint))].path);
  });

  it("are refused when a file is missing, leaves the benchmark's folder, or is no font", () => {
    expect(errorsOf(brandMono, { ...brandFiles, "theme/fonts/brand-500.woff2": undefined! })).toEqual([
      "schema theme/brand.json#fonts.text.files.500",
    ]);
    expect(errorsOf({ ...brandMono, files: { 400: "../../brand-400.woff2" } })).toEqual(["schema theme/brand.json#fonts.text.files.400"]);
    expect(errorsOf(brandMono, { ...brandFiles, "theme/fonts/brand-400.woff2": Buffer.from("not a font") })).toEqual([
      "V58 theme/brand.json#fonts.text.files.400",
    ]);
  });

  it("are refused when their licence forbids embedding them, or is missing or empty", () => {
    const sfnt = sfntOf(asset("inter-latin-400-normal.woff"));
    const restricted = { ...brandMono, files: { 400: "fonts/brand-400.ttf" } };

    expect(errorsOf(restricted, { ...brandFiles, "theme/fonts/brand-400.ttf": sfnt })).toEqual([]);
    expect(errorsOf(restricted, { ...brandFiles, "theme/fonts/brand-400.ttf": withEmbeddingPermissions(sfnt, 0x0002) })).toEqual([
      "V58 theme/brand.json#fonts.text.files.400",
    ]);
    expect(errorsOf(brandMono, { ...brandFiles, "theme/fonts/OFL.txt": Buffer.from("\n") })).toEqual([
      "V58 theme/brand.json#fonts.text.licence",
    ]);
    expect(errorsOf({ ...brandMono, licence: "fonts/LICENSE.txt" })).toEqual(["schema theme/brand.json#fonts.text.licence"]);
  });

  it("are refused when a font lacks a character the pages and images write", () => {
    const font = readFont(monoFiles[400]);
    const { "×": _times, ...glyphs } = font.glyphs.glyphs;

    expect(charactersMissingFrom(font)).toEqual([]);
    expect(charactersMissingFrom({ ...font, glyphs: { ...font.glyphs, glyphs } })).toEqual(["×"]);
  });

  it("are refused when two different files would take one name in the site's fonts folder", () => {
    expect(
      errorsOf(
        { ...brandMono, licence: "fonts/OFL-Geist.txt" },
        { ...brandFiles, "theme/fonts/OFL-Geist.txt": Buffer.from("Another licence") },
      ),
    ).toEqual(["schema theme/brand.json#fonts"]);
  });
});

describe("a theme's arrangement", () => {
  /** Every choice a theme makes about arrangement and marks, away from astrolabe's. */
  const ARRANGED: Theme = {
    ...ASTROLABE,
    name: "arranged",
    page: { ...ASTROLABE.page, chapterHead: "above", ruler: false, hero: "centre", spacing: 1.5 },
    marks: { markerRadius: 7, intervalStroke: 3, halo: { radius: 13, opacity: 0.2 } },
  };
  const examples = readdirSync("examples").filter((name) => !name.startsWith("."));
  const benchmarkOf = (example: string) => benchmarkSchema.parse(JSON.parse(readFileSync(`examples/${example}/benchmark.json`, "utf8")));
  const renderedWith = (benchmark: Benchmark, example: string, theme: Theme) =>
    renderPage(
      {
        benchmark,
        theme,
        context,
        rawFiles: loadRaw(benchmark.results, `examples/${example}/benchmark.json`),
        modes: ["dark"],
        evidencePaths: new Map(),
      },
      { description: "" },
    );
  const blockOrderOf = (html: string) =>
    [...html.matchAll(/<(?:section|article|div) class="block [^"]*" id="([^"]+)"/g)].map((match) => match[1]);

  it("shows every block of every example, in the file's order, whatever it chooses", () => {
    for (const example of examples) {
      const benchmark = benchmarkOf(example);
      const astrolabe = renderedWith(benchmark, example, ASTROLABE);
      const arranged = renderedWith(benchmark, example, ARRANGED);

      expect(blockOrderOf(arranged), example).toEqual(blockOrderOf(astrolabe));
      expect(blockOrderOf(astrolabe).length, example).toBeGreaterThan(4);
      expect((arranged.match(/role="img"/g) ?? []).length, example).toBe((astrolabe.match(/role="img"/g) ?? []).length);
    }
  });

  it("puts a chapter's heading above its body and gives the charts the frame's width", () => {
    const chartWidths = (html: string) =>
      [...html.matchAll(/<svg[^>]*viewBox="0 0 (\d+) [^>]*role="img"/g)].map((match) => Number(match[1]));
    const astrolabe = Math.max(...chartWidths(pageOf(ASTROLABE)));
    const above = Math.max(...chartWidths(pageOf(ARRANGED)));

    expect(pageStyle(ARRANGED, undefined)).toContain(".chapter, .trust-section { grid-template-columns: minmax(0, 1fr); }");
    expect(pageStyle(ASTROLABE, undefined)).not.toContain(
      ".chapter, .trust-section { grid-template-columns: minmax(0, 1fr); }\n.chapter-head",
    );
    expect(above - astrolabe).toBe(Math.round(ASTROLABE.page.chapterHeadWidth / PAGE_CHART_ENLARGEMENT));
  });

  it("leaves out the ruler, centres the question, and spaces the parts", () => {
    expect(pageOf(ASTROLABE)).toContain('<nav class="rail"');
    expect(pageOf(ARRANGED)).not.toContain('<nav class="rail"');
    expect(pageStyle(ARRANGED, undefined)).not.toContain(".rail { display: block; }");
    expect(pageStyle(ARRANGED, undefined)).toContain(".hero { text-align: center; }");
    expect(pageStyle(ASTROLABE, undefined)).toContain(".hero { padding: 72px 40px 80px; }");
    expect(pageStyle(ARRANGED, undefined)).toContain(".hero { padding: 108px 40px 120px; }");
    expect(pageStyle(ARRANGED, undefined)).toContain(".chapter-body { min-width: 0; padding: 84px 40px 60px; }");
  });

  it("draws markers, intervals and halos at its sizes, in the charts, the headlines and the card", () => {
    const suite = benchmarkOf("support-assistant-eval");
    const card = renderCard(suite, cardContentOf(suite), ARRANGED, "light", context).svg;
    const page = pageOf(ARRANGED);

    expect(page).toMatch(/<circle cx="[\d.]+" cy="[\d.]+" r="13" fill="#[0-9a-f]{6}" fill-opacity="0.2"\/>/);
    expect(page).toMatch(
      /<circle cx="[\d.]+" cy="[\d.]+" r="7" fill="#[0-9a-f]{6}" stroke=|width="13" height="13" fill="#[0-9a-f]{6}" stroke=/,
    );
    expect(page).toMatch(/stroke="#[0-9a-f]{6}" stroke-width="3" fill="none"/);
    expect(pageOf(ASTROLABE)).not.toMatch(/stroke="#[0-9a-f]{6}" stroke-width="3" fill="none"/);
    expect(card).toMatch(/r="13" fill="#[0-9a-f]{6}" fill-opacity="0.2"/);
    expect(card).toMatch(/r="7" fill="#[0-9a-f]{6}" stroke=/);
    expect(renderedWith(suite, "support-assistant-eval", ARRANGED)).toMatch(
      /<circle class="halo" [^>]*r="13"\/><circle class="dot" [^>]*r="7"\/>/,
    );
    expect(pageStyle(ARRANGED, undefined)).toContain(".micro .interval { stroke: currentColor; stroke-width: 3.5;");
  });

  it("is refused in a theme file when its spacing or marks leave what can be read", () => {
    const withThemeFile = { ...parsers, style: { ...parsers.style, theme: "theme/brand.json" } };
    const errorsOf = (content: unknown) =>
      validate(withThemeFile, loadRaw(parsers.results, path), { content, files: {} })
        .issues.filter((issue) => issue.severity === "error")
        .map((issue) => `${issue.rule} ${issue.path}`);

    expect(errorsOf({ name: "brand", page: { chapter_head: "above", ruler: false, hero: "centre", spacing: 1.5 } })).toEqual([]);
    expect(errorsOf({ name: "brand", page: { spacing: 3 } })).toEqual(["schema theme/brand.json#page.spacing"]);
    expect(errorsOf({ name: "brand", marks: { marker_radius: 2 } })).toEqual(["schema theme/brand.json#marks.marker_radius"]);
    expect(errorsOf({ name: "brand", marks: { marker_radius: 8, halo: { radius: 8 } } })).toEqual([
      "schema theme/brand.json#marks.halo.radius",
    ]);
  });
});

describe("the themes shipped with astrolabe", () => {
  it("keep every rule a theme file is checked against", () => {
    for (const [name, theme] of Object.entries(SHIPPED_THEMES)) {
      expect(theme.name).toBe(name);
      expect(ruleIssuesOf(theme, name)).toEqual([]);
    }
  });

  it("paper: a light page unless the file asks for another mode, warm paper, no ruler, labels as written on the page and the card, named in the footer", () => {
    const paper = themeOf({ theme: "paper" });
    const page = pageOf(paper);
    const css = pageStyle(paper, { theme: "paper" });

    expect(css).toContain(`:root { color-scheme: light; --background: ${paper.colours.light.background};`);
    expect(pageStyle(paper, { theme: "paper", mode: "dark" })).toContain(
      `:root { color-scheme: dark; --background: ${paper.colours.dark.background};`,
    );
    expect(page).toContain('<meta name="color-scheme" content="light">');
    expect(page).not.toContain('<nav class="rail"');
    expect(css).not.toContain("text-transform: uppercase");
    expect(page).toContain("<span>theme paper</span>");

    const card = renderCard(parsers, cardContentOf(parsers), paper, "light", context);
    const astrolabeCard = renderCard(parsers, cardContentOf(parsers), ASTROLABE, "light", context);

    expect(card.textLines).toContain("better");
    expect(astrolabeCard.textLines).toContain("BETTER");
    expect(astrolabeCard.textLines.join(" ")).toContain("WALL TIME");
    expect(card.textLines.join(" ")).not.toContain("WALL TIME");
    expect(pageOf(ASTROLABE)).not.toContain("<span>theme ");
  });
});
