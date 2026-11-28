import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadRaw } from "../src/compute/files.js";
import { renderPage } from "../src/render/site/page.js";
import { pageStyle } from "../src/render/site/page-style.js";
import { benchmarkSchema } from "../src/schema/benchmark.js";
import { ASTROLABE } from "../src/themes/astrolabe.js";
import { themeOf } from "../src/themes/shipped.js";
import type { Theme } from "../src/themes/theme.js";

const context = { generatorVersion: "0.2.0", buildDate: "2026-11-28" };
const path = "examples/json-cli-parse/benchmark.json";
const parsers = benchmarkSchema.parse(JSON.parse(readFileSync(path, "utf8")));

/** Astrolabe with a different type, corners and motion: what a brand might change. */
const BRAND: Theme = {
  ...ASTROLABE,
  name: "brand",
  text: {
    ...ASTROLABE.text,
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
});
