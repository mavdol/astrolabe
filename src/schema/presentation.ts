import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, "an id uses letters, digits, '_', '-' or '.', and no spaces");
const text = z.string().min(1);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "a colour is written as six hexadecimal digits, such as #2f6fed");

export const CHART_TYPES = [
  "bar",
  "grouped-bar",
  "dot-interval",
  "effect",
  "scatter",
  "distribution",
  "line",
  "shaded-table",
  "stacked-bar",
  "comparison-rows",
  "results",
] as const;
/**
 * How a summary draws its counts: bars diverging from a line, better on one side and worse on the other, so that both
 * start from it; bars stacked from the left; or bars grouped by result, to compare one result across candidates.
 */
export const SUMMARY_CHARTS = ["diverging-bar", "stacked-bar", "grouped-bar"] as const;
export const TRUST_BLOCK_TYPES = ["methodology", "environment", "limitations", "provenance"] as const;
export const EXPORT_SIZES = ["banner", "wide", "square"] as const;
export const VERDICT_WORDS = ["better", "worse", "equivalent", "inconclusive", "likely better", "likely worse"] as const;

/** A theme file's path from benchmark.json: inside the benchmark's folder, so that the folder travels whole. */
const THEME_FILE_PATH = /^(?![/~])(?![A-Za-z]:)(?!(?:.*\/)?\.\.(?:\/|$))[^\\]+\.json$/;

export const SHIPPED_THEME_NAMES = ["astrolabe", "paper"] as const;

/** Whether style.theme names a theme file rather than a theme shipped with astrolabe. */
export const isThemeFilePath = (theme: string | undefined): theme is string => theme !== undefined && THEME_FILE_PATH.test(theme);

export const styleSchema = z.strictObject({
  theme: z
    .union([
      z.enum(SHIPPED_THEME_NAMES),
      z
        .string()
        .regex(
          THEME_FILE_PATH,
          "a theme is astrolabe or paper, or the path of a .json theme file inside the benchmark's folder, such as theme/brand.json",
        ),
    ])
    .optional(),
  mode: z.enum(["auto", "light", "dark"]).optional(),
  accent: colour.optional(),
  series: z.record(id, colour).optional(),
  highlight: id.optional(),
  attribution: z.boolean().optional(),
});

export const filterSchema = z.strictObject({
  id,
  label: text,
  level: text,
  options: z.union([z.literal("from_structure"), z.array(id).min(1)]),
  default: text,
  allow_all: z.boolean().optional(),
});

const scale = z
  .strictObject({
    type: z.enum(["linear", "log"]).optional(),
    zero: z.boolean().optional(),
    shared_with: z.array(id).optional(),
    reason: text.optional(),
  })
  .refine((declared) => declared.reason !== undefined || (declared.zero !== false && declared.type !== "log"), {
    message: "a scale that does not start at zero, or a log scale, needs its reason",
    path: ["reason"],
  });

const blockText = {
  title: text.optional(),
  description: text.optional(),
  asserts: z.record(text, z.enum(VERDICT_WORDS)).optional(),
  filters: z.array(id).optional(),
};

const headlineBlock = z.strictObject({ id, type: z.literal("headline"), comparison: text, ...blockText, title: text });
/**
 * The answer when it is a pattern: the primary comparisons of each candidate on one metric, counted by verdict.
 * Every candidate compared with the baseline unless `candidates` names some, the one with most better results first
 * unless `sort` is "declared". Its words are generated.
 */
const summaryBlock = z.strictObject({
  id,
  type: z.literal("summary"),
  metric: id,
  candidates: z.array(id).min(1).optional(),
  chart: z.enum(SUMMARY_CHARTS).optional(),
  sort: z.enum(["value", "declared"]).optional(),
  /** What a bar counts: its verdicts against the baseline (the default), or where it stands among the candidates on each part. */
  count: z.enum(["verdicts", "best"]).optional(),
});

const chartBlock = z.strictObject({
  id,
  type: z.literal("chart"),
  chart: z.enum(CHART_TYPES),
  ...blockText,
  title: text,
  metric: id.optional(),
  x: id.optional(),
  y: id.optional(),
  node: id.optional(),
  breakdown: text.optional(),
  series: z.literal("candidate").optional(),
  uncertainty: z.literal("ci").optional(),
  scale: scale.optional(),
  /** "effect" also orders the parts of an effect chart with a breakdown, largest gain first. */
  sort: z.enum(["value", "declared", "effect"]).optional(),
  annotations: z.array(z.strictObject({ candidate: id.optional(), node: id.optional(), text })).optional(),
  comparisons: z.array(text).min(1).optional(),
  effect_format: z.enum(["percent", "times"]).optional(),
  /** On an effect chart, the candidate the changes are against: the baseline by default. */
  vs: id.optional(),
});

const tableBlock = z.strictObject({
  id,
  type: z.literal("table"),
  ...blockText,
  metrics: z.array(id).min(1),
  node: id.optional(),
  rows: text.optional(),
  columns: z.literal("candidate").optional(),
  /** What each cell holds: the values (the default), or each candidate's change against the baseline with its verdict. */
  cells: z.enum(["values", "effects"]).optional(),
  /** On a table of effects, the candidate the changes are against: the baseline by default. */
  vs: id.optional(),
  show: z.array(z.enum(["n", "ci", "failures", "evidence"])).min(1),
});

const textBlock = z.strictObject({ id, type: z.literal("text"), title: text.optional(), description: text });
const trustBlock = z.strictObject({ id, type: z.enum(TRUST_BLOCK_TYPES) });

export const blockSchema = z.discriminatedUnion("type", [headlineBlock, summaryBlock, chartBlock, tableBlock, textBlock, trustBlock]);

export const exportSchema = z.strictObject({
  id,
  blocks: z.array(id).min(1),
  format: z.enum(["svg", "png"]),
  size: z.enum(EXPORT_SIZES),
  mode: z.enum(["light", "dark", "both"]).optional(),
  filter_state: z.record(id, text).optional(),
});

export type Style = z.infer<typeof styleSchema>;
export type Filter = z.infer<typeof filterSchema>;
export type Block = z.infer<typeof blockSchema>;
export type ChartBlock = z.infer<typeof chartBlock>;
export type SummaryBlock = z.infer<typeof summaryBlock>;
export type HeadlineBlock = z.infer<typeof headlineBlock>;
export type TableBlock = z.infer<typeof tableBlock>;
export type Export = z.infer<typeof exportSchema>;
export type ChartType = (typeof CHART_TYPES)[number];
export type ExportSize = (typeof EXPORT_SIZES)[number];

/** The blocks that state the answer: side by side at the top of the page, three at most. */
export const isAnswerBlock = (block: { type: string }) => block.type === "headline" || block.type === "summary";
