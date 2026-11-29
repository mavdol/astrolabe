import { z } from "zod";

/** The fewest colours for candidates a theme gives each mode, so that grouped bars hold as many in every theme. */
export const SMALLEST_SERIES = 4;

const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "a colour is written as six hexadecimal digits, such as #2f6fed");
const pixels = z.number().positive();
const weight = z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700)]);

const colours = z
  .strictObject({
    background: colour,
    ink: colour,
    secondary: colour,
    quiet: colour,
    rule: colour,
    rule_strong: colour,
    band: colour,
    surface: colour,
    ink_on_fill: colour,
    good: colour,
    bad: colour,
    series: z.array(colour).min(SMALLEST_SERIES, `give candidates at least ${SMALLEST_SERIES} colours`),
  })
  .partial();

const textStyle = z
  .strictObject({ weight, size: pixels, tabular: z.boolean(), tracking: z.number(), mono: z.boolean(), line_height: pixels })
  .partial();

const textStyles = <Key extends string>(keys: readonly [Key, ...Key[]]) =>
  z.strictObject(Object.fromEntries(keys.map((key) => [key, textStyle.optional()])) as Record<Key, z.ZodOptional<typeof textStyle>>);

const display = z.strictObject({ smallest: pixels, largest: pixels, fluid: pixels, line_height: pixels, tracking: z.number() }).partial();

const pageType = z
  .strictObject({
    sizes: z
      .strictObject({ micro: pixels, caption: pixels, small: pixels, compact: pixels, ui: pixels, body: pixels, lead: pixels })
      .partial(),
    line_height: pixels,
    weights: z.strictObject({ regular: weight, medium: weight, strong: weight }).partial(),
    labels: z
      .strictObject({
        capitals: z.boolean(),
        tracking: z.strictObject({ label: z.number(), column: z.number(), tag: z.number(), rail: z.number() }).partial(),
      })
      .partial(),
    title: display,
    figure: display,
    figure_unit: z.strictObject({ size: pixels, tracking: z.number() }).partial(),
    heading: display,
    step_figure: display,
  })
  .partial();

/**
 * A theme file: how a benchmark's page, charts and card look. Every field falls back to the astrolabe
 * theme, so a theme gives only what it changes. It never changes what the page shows or in which order.
 */
export const themeFileSchema = z.strictObject({
  $schema: z.string().optional(),
  /** Named on the page's provenance line. */
  name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, "a theme name uses letters, digits, '_', '-' or '.', and no spaces"),
  colours: z.strictObject({ light: colours, dark: colours }).partial().optional(),
  text: z
    .strictObject({
      plot: textStyles(["heading", "label", "value", "note", "tick", "caption"]),
      chart_image: textStyles(["title", "tight_title", "subtitle", "foot"]),
      card: textStyles([
        "eyebrow",
        "title",
        "label",
        "effect",
        "effect_unit",
        "heading",
        "chip",
        "name",
        "detail",
        "warning",
        "scale",
        "counts",
      ]),
      page: pageType,
    })
    .partial()
    .optional(),
  page: z
    .strictObject({
      width: pixels,
      chapter_head_width: pixels,
      gutter: z.number().nonnegative(),
      rail_width: pixels,
      rail_from: pixels,
      single_column_below: pixels,
      narrow_below: pixels,
      radius: z.strictObject({ mark: z.number().nonnegative(), control: z.number().nonnegative() }).partial(),
    })
    .partial()
    .optional(),
  motion: z
    .strictObject({ enabled: z.boolean(), ease_out: z.string().min(1), arrival: z.number().nonnegative() })
    .partial()
    .optional(),
});

export type ThemeFile = z.infer<typeof themeFileSchema>;
