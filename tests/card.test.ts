import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildOutputs } from "../src/render/build.js";
import { cardContentOf, MAX_HEADLINES, renderCard } from "../src/render/card.js";
import { exportPlanOf, pictureHtml } from "../src/render/exports.js";
import { pngOf } from "../src/render/png.js";
import { SvgTextRenderer } from "../src/render/svg-text.js";
import { benchmarkSchema, type Benchmark } from "../src/schema/benchmark.js";
import { ASTROLABE } from "../src/themes/astrolabe.js";
import { seriesStylesOf } from "../src/themes/theme.js";
import { versionsBenchmarkOf, withTasksAsPrimary } from "./helpers.js";
import { decodePng, shareOfDifferentPixels } from "./png.js";

const loadBenchmark = (id: string): Benchmark => benchmarkSchema.parse(JSON.parse(readFileSync(`examples/${id}/benchmark.json`, "utf8")));
const context = { generatorVersion: "0.1.0", buildDate: "2026-11-15" };

describe("the README card", () => {
  const speech = loadBenchmark("speech-to-text");
  const readmeHeadlines = ["headline-clean", "headline-time", "headline-medium"];
  const card = renderCard(speech, cardContentOf(speech, readmeHeadlines), ASTROLABE, "light", context);

  it("is a standalone image: no text element, no script, no external resource", () => {
    expect(card.svg).not.toMatch(/<text|<script|<foreignObject|<image|@import|url\(/);

    for (const reference of card.svg.matchAll(/href="([^"]*)"/g)) expect(reference[1]).toMatch(/^#g/);
  });

  it("can be read alone: the question, effects, verdicts, intervals, how to read and the provenance", () => {
    expect(card.textLines).toEqual([
      "speech-to-text v1.1.0 · WHISPER LARGE-V3-TURBO AGAINST WHISPER SMALL AND WHISPER MEDIUM",
      "Which Whisper model should we run with whisper.cpp for",
      "podcast transcripts?",
      "WORD ERROR RATE, CLEAN",
      "AUDIO",
      "AGAINST WHISPER SMALL",
      "\u22122.1 points",
      "LIKELY BETTER",
      "\u22122  0  +2",
      "Interval \u22123.5 to \u22121.0 points",
      "Mean, n = 12 each",
      "From \u22122.9 to \u22121.3 points",
      "across sources",
      "Successful attempts only",
      "TIME PER MINUTE OF AUDIO",
      "AGAINST WHISPER SMALL",
      "+97%",
      "WORSE",
      "Whisper large-v3-turbo  6.3 s",
      "Whisper small  3.2 s",
      "Interval +24 to +136%",
      "Median, n = 24 each",
      "From +90 to +103% across",
      "conditions",
      "Successful attempts only",
      "WORD ERROR RATE, CLEAN",
      "AUDIO",
      "AGAINST WHISPER MEDIUM",
      "\u22120.2 points",
      "EQUIVALENT",
      "\u22122  0  +2",
      "Interval \u22120.9 to +0.7 points",
      "Mean, n = 12 each",
      "From \u22120.4 to \u22120.1 points",
      "across sources",
      "Successful attempts only",
      "Effects against the candidate each cell names, with 99.67% intervals.",
      "Lower is better.",
      "Shaded band: too small to matter.",
      "12 more results in the full report: 1 better, 3 likely better, 6 unclear, 2 worse.",
      "Measured on Apple MacBook \u00b7 macOS 26.6.2 \u00b7 Bare metal",
      expect.stringMatching(/^github\.com\/mavdol\/astrolabe · results [0-9a-f]{12} · 2026-11-15 · Built with Astrolabe$/),
    ]);
  });

  it("carries a text alternative for screen readers and for the README image", () => {
    expect(card.svg).toContain('role="img"');
    expect(card.svg).toContain(`<title id="title">${card.altText}</title>`);
    expect(card.altText).toMatch(
      /^Whisper large-v3-turbo against Whisper small, word error rate, Clean audio \(lower is better\) \u22122\.1 points, likely better;/,
    );
  });

  it("draws each verdict as the site does: its word after a dot, in a hairline frame of the verdict's colour", () => {
    expect(card.svg).toContain(`rx="6" fill="none" stroke="${ASTROLABE.colours.light.good}" stroke-opacity="0.4"`);
    expect(card.svg, "a verdict that is neither better nor worse stays grey").toContain(
      `rx="6" fill="none" stroke="${ASTROLABE.colours.light.ruleStrong}"`,
    );
    expect(card.svg, "no filled badge").not.toMatch(/height="2[0-9]" rx="\d" fill="#/);
  });

  it("draws a change in percent as the two values it compares, from zero, each in its candidate's colour, a long name above its bar", () => {
    const series = seriesStylesOf(
      speech.results.candidates.map((candidate) => candidate.id),
      speech.style,
      ASTROLABE.colours.light,
    );
    const bars = [...card.svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="12" rx="2" fill="(#[0-9a-f]+)"\/>/g)];

    expect(bars.map((bar) => bar[4])).toEqual([series.get("turbo")!.colour, series.get("small")!.colour]);
    expect(new Set(bars.map((bar) => bar[1])).size, "both bars start at the same zero").toBe(1);
    expect(Number(bars[1][3]), "the smaller model's shorter time is the shorter bar").toBeLessThan(Number(bars[0][3]));
    expect(card.textLines, "never cut").toContain("Whisper large-v3-turbo  6.3 s");
  });

  it("names the pair once when every headline shares it, else what each cell compares", () => {
    const parsers = loadBenchmark("json-cli-parse");
    const shared = renderCard(parsers, cardContentOf(parsers, ["headline-time", "headline-memory"]), ASTROLABE, "light", context);

    expect(shared.textLines[0]).toBe("json-cli-parse v1.0.0 · FASTJSON AGAINST STDJSON");
    expect(shared.textLines).not.toContain("AGAINST STDJSON");
    expect(card.textLines.filter((line) => line.startsWith("AGAINST "))).toEqual([
      "AGAINST WHISPER SMALL",
      "AGAINST WHISPER SMALL",
      "AGAINST WHISPER MEDIUM",
    ]);
  });

  it("draws a difference as a dot, its interval as a capped line and the smallest difference that matters as a band", () => {
    const suite = loadBenchmark("support-assistant-eval");
    const svg = renderCard(suite, cardContentOf(suite), ASTROLABE, "light", context).svg;

    expect(svg.match(/<circle [^>]*r="5"/g)).toHaveLength(3);
    expect(
      svg.match(new RegExp(`<rect x="[\\d.]+" y="[\\d.]+" width="[\\d.]+" height="28" fill="${ASTROLABE.colours.light.band}"/>`, "g")),
    ).toHaveLength(3);
    expect(svg.match(/stroke-width="2.5" stroke-linecap="round"/g)).toHaveLength(3);
  });

  it("changes only its colours between light and dark", () => {
    const dark = renderCard(speech, cardContentOf(speech, readmeHeadlines), ASTROLABE, "dark", context);

    expect(dark.textLines).toEqual(card.textLines);
    expect(dark.svg).not.toBe(card.svg);
    expect(dark.svg).toContain(`fill="${ASTROLABE.colours.dark.background}"`);
  });

  it("draws no text below 12 px", () => {
    expect(Math.min(...Object.values(ASTROLABE.text.card).map((style) => style.size))).toBeGreaterThanOrEqual(12);
  });

  it("is the same bytes for the same results and date", () => {
    expect(renderCard(speech, cardContentOf(speech, readmeHeadlines), ASTROLABE, "light", context).svg).toBe(card.svg);
  });
});

describe("what a card shows", () => {
  it("shows at most three primary comparisons by default and says how many it leaves out", () => {
    const usability = loadBenchmark("notes-apps-onboarding");
    const content = cardContentOf(usability);
    const lines = renderCard(usability, content, ASTROLABE, "light", context).textLines;

    expect(content.headlines).toHaveLength(MAX_HEADLINES);
    expect(content.omitted).toHaveLength(1);
    expect(lines.join(" ")).toContain("1 more result in the full report: 1 worse.");
    expect(lines.join(" ")).toContain("Median, n = 62 (Notes B), 58 (Notes A)");
  });

  it("never shows a group alone: the best and worst of the groups below it come with it", () => {
    const suite = loadBenchmark("support-assistant-eval");
    const lines = renderCard(suite, cardContentOf(suite), ASTROLABE, "light", context).textLines;

    expect(lines.join(" ")).toContain("From −1.5 to +14 points across categories");
  });

  it("uses the headline blocks an export names, with their titles filled from the results", () => {
    const parsers = loadBenchmark("json-cli-parse");
    const content = cardContentOf(parsers, ["headline-time", "headline-memory"]);
    const lines = renderCard(parsers, content, ASTROLABE, "light", context).textLines;

    expect(content.headlines.map((headline) => headline.comparison.id)).toEqual(["wall_time__fastjson", "peak_rss__fastjson"]);
    expect(lines).toContain("WALL TIME");
    expect(() => cardContentOf(parsers, ["chart-runs"])).toThrow(/headline or summary blocks/);
  });

  it("says how many primary comparisons a card leaves out, also when the export picks its headlines", () => {
    const geocoding = loadBenchmark("geocoding-apis");
    const content = cardContentOf(geocoding, ["headline-p50", "headline-match"]);
    const lines = renderCard(geocoding, content, ASTROLABE, "light", context).textLines;

    expect(content.omitted).toHaveLength(2);
    expect(lines, "counted by verdict, so leaving a loss out hides nothing").toContain(
      "2 more results in the full report: 1 likely worse, 1 worse.",
    );
  });
});

describe("reading a card at a glance", () => {
  const parsers = loadBenchmark("json-cli-parse");
  const parsersCard = renderCard(parsers, cardContentOf(parsers, ["headline-time", "headline-memory"]), ASTROLABE, "light", context);
  const suite = loadBenchmark("support-assistant-eval");
  const suiteCard = renderCard(suite, cardContentOf(suite), ASTROLABE, "light", context);

  it("names the benchmark and its version first, as the site does, then what it compares", () => {
    expect(suiteCard.textLines[0]).toBe("support-assistant-eval v1.2.0 · MODEL A AGAINST MODEL B");
    expect(suiteCard.svg).not.toMatch(/ rx="1[0-9]"/);
  });

  it("never cuts the axis, even when the interval lies far beyond the band", () => {
    const baselines = suiteCard.svg.match(new RegExp(`H[\\d.]+" stroke="${ASTROLABE.colours.light.ruleStrong}"`, "g"));

    expect(baselines, "one unbroken baseline per strip").toHaveLength(3);
    expect(suiteCard.textLines.filter((line) => line === "\u22123  0  +3")).toHaveLength(3);
  });

  it("draws each strip in the effect's own sign, as the charts do", () => {
    const bands = [...suiteCard.svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="28" fill="#[0-9a-f]+"\/>/g)];
    const dots = [...suiteCard.svg.matchAll(/<circle cx="([\d.]+)" cy="[\d.]+" r="5"/g)].map((match) => Number(match[1]));
    const zeroOf = (band: RegExpMatchArray) => Number(band[1]) + Number(band[2]) / 2;

    expect(dots[0], "+6.4 points sits right of zero").toBeGreaterThan(zeroOf(bands[0]));
    expect(dots[1], "\u22121.5 points sits left of zero").toBeLessThan(zeroOf(bands[1]));
  });

  it("keeps every figure and verdict inside its cell, even with four headlines and a declared value", () => {
    const geocoding = loadBenchmark("geocoding-apis");
    const primary = geocoding.results.comparisons!.filter((comparison) => comparison.role === "primary");
    const card = renderCard(
      geocoding,
      { headlines: primary.map((comparison) => ({ comparison })), omitted: [] },
      ASTROLABE,
      "light",
      context,
    );
    const svg = card.svg;
    const chips = [...svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="25" rx="6"/g)].map((match) => [
      Number(match[1]),
      Number(match[1]) + Number(match[2]),
    ]);

    expect(primary).toHaveLength(4);
    expect(card.textLines).toContain("WORSE (DECLARED)");
    expect(chips).toHaveLength(4);
    const unitsPerEm = JSON.parse(readFileSync("src/render/fonts/inter.json", "utf8")).units_per_em;
    const unitScale = String(Math.round((ASTROLABE.text.card.effectUnit.size / unitsPerEm) * 1e6) / 1e6).replace(".", "\\.");
    const unitStarts = [...svg.matchAll(new RegExp(`translate\\(([\\d.]+) [\\d.]+\\) scale\\(${unitScale} `, "g"))].map((match) =>
      Number(match[1]),
    );
    const pointsEnd = unitStarts[2] + new SvgTextRenderer(ASTROLABE).measure("points", ASTROLABE.text.card.effectUnit);

    expect(unitStarts, "one unit per figure").toHaveLength(4);
    expect(pointsEnd, "the unit after +1.2 ends inside the third cell").toBeLessThanOrEqual(600);
    chips.forEach(([start, end], index) => {
      expect(start, `chip ${index + 1} starts inside its cell`).toBeGreaterThanOrEqual(index * 200);
      expect(end, `chip ${index + 1} ends inside its cell`).toBeLessThanOrEqual((index + 1) * 200);
    });
  });

  it("leaves out a block title that only restates the metric and the effect", () => {
    expect(parsersCard.textLines).not.toContain("fastjson: \u221250% wall time");
  });

  it("leaves out a block title that only says the verdict again in its own words", () => {
    const parsers = structuredClone(loadBenchmark("json-cli-parse"));
    const headline = (parsers.blocks as { id: string; title?: string }[]).find((block) => block.id === "headline-memory")!;

    headline.title = "{candidate:fastjson} likely uses less memory: {effect:peak_rss__fastjson}";
    const restating = renderCard(parsers, cardContentOf(parsers, ["headline-memory"]), ASTROLABE, "light", context).textLines.join(" ");

    headline.title = "{candidate:fastjson} stays under the CI runner's limit";
    const adding = renderCard(parsers, cardContentOf(parsers, ["headline-memory"]), ASTROLABE, "light", context).textLines.join(" ");

    expect(restating).not.toContain("uses less memory");
    expect(adding).toContain("under the CI runner's limit");
  });

  it("counts a pattern in summary cells: a legend, a diverging bar per candidate, the range, then what a bar holds", () => {
    const suite = withTasksAsPrimary(loadBenchmark("support-assistant-eval"));

    suite.blocks = [{ id: "summary-accuracy", type: "summary", metric: "accuracy" }, ...suite.blocks!];
    const content = cardContentOf(suite, ["summary-accuracy"]);
    const card = renderCard(suite, content, ASTROLABE, "light", context);

    expect(content.charts!.map((chart) => chart.summaries.map((summary) => summary.comparisons.length))).toEqual([[3]]);
    expect(content.omitted.map((comparison) => comparison.metric)).toEqual(["cost_per_item"]);
    expect(card.textLines).toContain("Worse  About the same  Better  Unclear");
    expect(card.textLines).toContain("Model A  1 better  0 about the same  0 worse  2 unclear");
    expect(card.textLines.join(" ")).toContain(
      "Each bar: the 3 tasks, by their result against Model B; better to the right of the line, worse to the left.",
    );
    expect(card.svg, "the line between worse and better").toMatch(/<line x1="[\d.]+" y1="[\d.]+" x2="[\d.]+"/);
    expect(card.altText).toBe("Model A compared with Model B, accuracy on 3 tasks: better on 1, unclear on 2.");
  });

  it("writes the key of its summaries once when they differ only by how many parts they count", () => {
    const suite = withTasksAsPrimary(loadBenchmark("support-assistant-eval"));
    const twoTasks = new Set(["math_word", "policy_qa"]);

    suite.results.comparisons = suite.results.comparisons!.map((comparison) =>
      comparison.metric === "cost_per_item"
        ? { ...comparison, role: twoTasks.has(comparison.node ?? "") ? "primary" : "exploratory" }
        : comparison,
    );
    suite.blocks = [
      { id: "summary-accuracy", type: "summary", metric: "accuracy", chart: "stacked-bar" },
      { id: "summary-cost", type: "summary", metric: "cost_per_item", chart: "stacked-bar" },
      ...suite.blocks!,
    ];
    const footer = renderCard(
      suite,
      cardContentOf(suite, ["summary-accuracy", "summary-cost"]),
      ASTROLABE,
      "light",
      context,
    ).textLines.join(" ");

    expect(footer).toContain("Each bar: the tasks, by their result against Model B.");
    expect(footer).not.toMatch(/Each bar: the \d tasks/);
  });

  it("draws the summary a card names as its block asks: stacked from the left, or grouped by result", () => {
    const suite = withTasksAsPrimary(loadBenchmark("support-assistant-eval"));

    suite.blocks = [{ id: "summary-accuracy", type: "summary", metric: "accuracy", chart: "grouped-bar" }, ...suite.blocks!];
    const grouped = renderCard(suite, cardContentOf(suite, ["summary-accuracy"]), ASTROLABE, "light", context);

    expect(grouped.textLines).toEqual(
      expect.arrayContaining(["Better", "Model A  1", "About the same", "Model A  0", "Unclear", "Model A  2"]),
    );
    expect(grouped.textLines.join(" ")).toContain("Each bar: how many of the 3 tasks had that result against Model B.");

    suite.blocks[0] = { id: "summary-accuracy", type: "summary", metric: "accuracy", chart: "stacked-bar" };
    const stacked = renderCard(suite, cardContentOf(suite, ["summary-accuracy"]), ASTROLABE, "light", context);

    expect(stacked.textLines).toContain("Better  About the same  Worse  Unclear");
    expect(stacked.svg).not.toMatch(/<line x1/);
  });

  it("draws summary cells by default when the comparisons are too many for headlines and share one level", () => {
    expect(cardContentOf(withTasksAsPrimary(loadBenchmark("support-assistant-eval"))).charts?.length).toBe(1);
    expect(
      cardContentOf(loadBenchmark("support-assistant-eval")).charts,
      "a total and its parts are never counted together",
    ).toBeUndefined();
  });

  it("names the candidates as peers when its summary says who is best", () => {
    const versions = versionsBenchmarkOf(4);
    const lines = renderCard(versions, cardContentOf(versions), ASTROLABE, "light", context).textLines;

    expect(lines[0]).toContain("3 CANDIDATES");
    expect(lines).toContain("next  3 best  0 tied for best  1 behind");
    expect(lines.join(" ")).toContain("each measured on all 3 candidates, by where this one placed. Verdicts from 99.58% intervals.");
    expect(lines.join(" ")).not.toMatch(/lower is better/i);
  });

  it("shows either headline or summary cells, never both", () => {
    const suite = withTasksAsPrimary(loadBenchmark("support-assistant-eval"));

    suite.blocks = [{ id: "summary-accuracy", type: "summary", metric: "accuracy" }, ...suite.blocks!];
    const headline = suite.blocks.find((block) => block.type === "headline")!;

    expect(() => cardContentOf(suite, ["summary-accuracy", headline.id])).toThrow(/either headline blocks or summary blocks/);
  });

  it("keeps a block title that adds information", () => {
    const usability = loadBenchmark("notes-apps-onboarding");
    const content = cardContentOf(usability, ["headline-sus", "headline-features"]);
    const lines = renderCard(usability, content, ASTROLABE, "light", context).textLines;

    expect(lines.join(" ")).toContain("Notes B lacks offline editing");
    expect(lines).not.toContain("SUS score: inconclusive (+2 points)");
  });

  it("names the metric alone when it is measured on the whole benchmark", () => {
    const suite = loadBenchmark("support-assistant-eval");
    const lines = renderCard(suite, cardContentOf(suite), ASTROLABE, "light", context).textLines;

    expect(lines).toContain("ACCURACY");
    expect(lines.join(" ")).toContain("ACCURACY, CODING");
    expect(lines.join(" ").toUpperCase()).not.toContain("SUPPORT ASSISTANT EVAL");
  });

  it("says the direction once when every cell shares it, and in each cell when they differ", () => {
    const suite = loadBenchmark("support-assistant-eval");
    const sharedLines = renderCard(suite, cardContentOf(suite), ASTROLABE, "light", context).textLines;

    expect(sharedLines).toContain("Higher is better.");
    expect(sharedLines.join(" ")).not.toContain("HIGHER IS BETTER");

    const geocoding = loadBenchmark("geocoding-apis");
    const mixedLines = renderCard(geocoding, cardContentOf(geocoding), ASTROLABE, "light", context).textLines;

    expect(mixedLines.filter((line) => line.endsWith("LOWER IS BETTER"))).toHaveLength(2);
    expect(mixedLines.filter((line) => line.endsWith("HIGHER IS BETTER"))).toHaveLength(1);
    expect(mixedLines.join(" ")).not.toMatch(/(Lower|Higher) is better\./);
  });

  it("names the machine where its numbers were measured in a few words, only for measurements on your own machines", () => {
    const parsers = loadBenchmark("json-cli-parse");
    const card = renderCard(parsers, cardContentOf(parsers), ASTROLABE, "light", context);

    expect(card.textLines).toContain("Measured on 8-core x86-64 laptop · Linux 6.8 · Bare metal");
    expect(card.svg).toContain("Measured on 8-core x86-64 laptop · Linux 6.8 · Bare metal.");

    for (const id of ["geocoding-apis", "support-assistant-eval", "notes-apps-onboarding"]) {
      const benchmark = loadBenchmark(id);

      expect(renderCard(benchmark, cardContentOf(benchmark), ASTROLABE, "light", context).textLines.join(" "), id).not.toContain(
        "Measured on",
      );
    }
  });

  it("puts the warning about failures in ink with an icon", () => {
    const usability = structuredClone(loadBenchmark("notes-apps-onboarding"));

    usability.results.comparisons!.find((comparison) => comparison.id === "time__tasks__notes_b")!.failure_warning = true;

    const card = renderCard(usability, cardContentOf(usability), ASTROLABE, "light", context);

    expect(card.textLines.join(" ")).toContain("The candidates did not fail equally often");
    expect(card.svg).toContain(`stroke="${ASTROLABE.colours.light.ink}" stroke-width="1.4" stroke-linejoin="round"`);
  });
});

describe("exports", () => {
  const files = { svg: { light: "a-light.svg", dark: "a-dark.svg" }, png: "a-light.png" };

  it("shows the SVG that matches the reader's setting, and the PNG where SVG files are not shown", () => {
    expect(pictureHtml("alt", files)).toBe(
      [
        "<picture>",
        '  <source media="(prefers-color-scheme: light)" srcset="a-light.svg">',
        '  <source media="(prefers-color-scheme: dark)" srcset="a-dark.svg">',
        '  <img alt="alt" src="a-light.png">',
        "</picture>",
      ].join("\n"),
    );
    expect(pictureHtml("alt", { svg: { dark: "a-dark.svg" }, png: "a-dark.png" })).toContain('<source srcset="a-dark.svg">');
  });

  it("links the README card to the full results", () => {
    const html = pictureHtml("alt", files, "benchmarks/x/dist/benchmark.md");

    expect(html.startsWith('<a href="benchmarks/x/dist/benchmark.md">\n<picture>')).toBe(true);
    expect(html.endsWith("</picture>\n</a>")).toBe(true);
  });

  it("renders the PNG at twice the card's size, with the same picture", () => {
    const speech = loadBenchmark("speech-to-text");
    const svg = renderCard(
      speech,
      cardContentOf(speech, ["headline-clean", "headline-time", "headline-medium"]),
      ASTROLABE,
      "light",
      context,
    ).svg;
    const png = decodePng(pngOf(svg));
    const svgWidth = Number(/width="(\d+)"/.exec(svg)![1]);
    const svgHeight = Number(/height="(\d+)"/.exec(svg)![1]);

    expect([png.width, png.height]).toEqual([2 * svgWidth, 2 * svgHeight]);
    expect(png.pixels[3], "square corners, as on the site: the frame reaches the corner").toBe(255);
    expect(shareOfDifferentPixels(png, decodePng(pngOf(svg)))).toBe(0);
  });

  it("writes a default README card in both modes when the file declares no export", () => {
    expect(exportPlanOf({ ...loadBenchmark("speech-to-text"), exports: undefined })).toEqual({
      cards: [{ id: "readme-card", modes: ["light", "dark"] }],
      images: [],
      skipped: [],
    });
  });

  it("writes only the exports a file declares, without a default card", () => {
    const plan = exportPlanOf(loadBenchmark("geocoding-apis"));

    expect(plan.cards).toEqual([]);
    expect(plan.skipped).toEqual([]);
    expect(plan.images.map((image) => [image.id, image.size, image.format, image.modes])).toEqual([["social", "wide", "png", ["light"]]]);
  });
});

describe("reference outputs", () => {
  const builtExamples = readdirSync("examples").filter((folder) => {
    try {
      return readdirSync(`examples/${folder}/dist`).length > 0;
    } catch {
      return false;
    }
  });

  it.each(builtExamples)("%s: the committed dist folder is exactly what build writes", (id) => {
    const committedMarkdown = readFileSync(`examples/${id}/dist/benchmark.md`, "utf8");
    const buildDate = /· (\d{4}-\d{2}-\d{2}) ·/.exec(committedMarkdown)![1];
    const generatorVersion = /astrolabe-bench (\S+)<\/sub>/.exec(committedMarkdown)![1];
    const outputFolder = mkdtempSync(join(tmpdir(), "astrolabe-build-"));
    const built = buildOutputs(loadBenchmark(id), ["md", "svg"], outputFolder, { buildDate, generatorVersion });

    for (const file of built.files) {
      const builtFile = readFileSync(join(outputFolder, file.path));
      const committedFile = readFileSync(`examples/${id}/dist/${file.path}`);

      if (file.path.endsWith(".png"))
        expect(shareOfDifferentPixels(decodePng(builtFile), decodePng(committedFile)), file.path).toBeLessThan(0.01);
      else expect(builtFile.toString("utf8"), file.path).toBe(committedFile.toString("utf8"));
    }

    const committedExports = (() => {
      try {
        return readdirSync(`examples/${id}/dist/exports`).map((name) => `exports/${name}`);
      } catch {
        return [];
      }
    })();

    expect(built.files.map((file) => file.path).sort()).toEqual(["benchmark.md", ...committedExports].sort());
  });
});
