import type { Style } from "../../schema/presentation.js";
import {
  cssFamilyOf,
  fontStackOf,
  seriesStylesOf,
  type Colours,
  type DisplayStyle,
  type FontAsset,
  type Mode,
  type PageType,
  type Theme,
  type ThemeFont,
} from "../../themes/theme.js";

/** Every file the site copies into its fonts folder, once each: the faces, then their licences. */
export const fontAssetsOf = ({ fonts }: Theme): FontAsset[] => [
  ...new Map(
    [...fonts.text.files, ...fonts.mono.files, fonts.text.licence, fonts.mono.licence].map((asset) => [asset.file, asset]),
  ).values(),
];

const fontFacesOf = (font: ThemeFont) =>
  font.files.map(
    ({ weight, file, format }) =>
      `@font-face { font-family: ${cssFamilyOf(font)}; font-style: normal; font-weight: ${weight}; font-display: swap; src: url("fonts/${file}") format("${format}"); }`,
  );

const coloursOf = (colours: Colours) =>
  [
    `--background: ${colours.background};`,
    `--ink: ${colours.ink};`,
    `--secondary: ${colours.secondary};`,
    `--quiet: ${colours.quiet};`,
    `--rule: ${colours.rule};`,
    `--rule-strong: ${colours.ruleStrong};`,
    `--band: ${colours.band};`,
    `--surface: ${colours.surface};`,
    `--good: ${colours.good};`,
    `--bad: ${colours.bad};`,
  ].join(" ");

/**
 * The page's stylesheet, from the same theme as the charts: one place for every colour, face and size.
 * The file sets the mode: dark by default, light, or auto to follow the reader's system.
 */
export function pageStyle(theme: Theme, style: Style | undefined, candidateIds: string[] = []): string {
  const mode = style?.mode ?? theme.mode;
  const colours = theme.colours;
  /** Each candidate's colour, the same as on its charts, for the marks the page draws itself: table bars, keys. */
  const seriesOf = (colourMode: Mode) =>
    [...seriesStylesOf(candidateIds, style, colours[colourMode]).entries()]
      .map(([candidate, series]) => `[data-candidate="${candidate}"] { --series: ${series.colour}; }`)
      .join(" ");
  const fontFaces = [...fontFacesOf(theme.fonts.text), ...fontFacesOf(theme.fonts.mono)];
  const palette =
    mode === "auto"
      ? [
          `:root { color-scheme: light dark; ${coloursOf(colours.light)} }`,
          seriesOf("light"),
          `@media (prefers-color-scheme: dark) { :root { ${coloursOf(colours.dark)} } ${seriesOf("dark")} }`,
          '[data-mode="dark"] { display: none; }',
          '@media (prefers-color-scheme: dark) { [data-mode="light"] { display: none; } [data-mode="dark"] { display: block; } }',
        ]
      : [`:root { color-scheme: ${mode}; ${coloursOf(colours[mode])} }`, seriesOf(mode)];

  return [...fontFaces, ...palette.filter(Boolean), pageRulesOf(theme), ...(theme.motion.enabled ? [] : [STILL])].join("\n");
}

/** The width a chapter's figure is drawn at: the frame, less the heading's column when it sits beside, the gutters and the hairlines. */
export const chapterFigureWidthOf = ({ page }: Theme) =>
  page.width - (page.chapterHead === "beside" ? page.chapterHeadWidth : 0) - 2 * page.gutter - 2;

const CENTRED_HERO =
  ".hero { text-align: center; } .hero-label { justify-content: center; } .hero h1, .hero .lede { margin-left: auto; margin-right: auto; }\n";

/**
 * Each chapter in one column, its heading above its body at a measure that reads, and close to it, with no
 * rule between them: the rule separates chapters, not a heading from its chart.
 */
const headingAboveOf = (space: (pixels: number) => string) =>
  [
    ".chapter, .trust-section { grid-template-columns: minmax(0, 1fr); }",
    ".chapter-head { border-right: 0; padding-bottom: 0; }",
    `.chapter-body { padding-top: ${space(32)}; }`,
    ".chapter-head h2, .chapter-head .reading-below { max-width: 760px; }",
    "",
  ].join("\n");

const ARRIVING = ".hero > :not(h1), .stat, .chapter-head > *, .chapter-body, .trust-body > .block";
/** A theme without motion: nothing moves, as with the reader's reduced motion. */
const STILL = "*, *::before, *::after { animation: none !important; transition: none !important; }";

const sizeOf = (display: DisplayStyle) =>
  display.fluid && display.smallest !== display.largest
    ? `clamp(${display.smallest}px, ${display.fluid}vw, ${display.largest}px)`
    : `${display.smallest}px`;

const displayOf = (display: DisplayStyle) =>
  `font-size: ${sizeOf(display)}; line-height: ${display.lineHeight}; letter-spacing: ${display.tracking}em;`;

function pageRulesOf(theme: Theme): string {
  const { fonts, page, motion } = theme;
  const type = theme.text.page;
  const { sizes, weights } = type;
  const radius = page.radius;
  const space = (pixels: number) => `${Math.round(pixels * page.spacing)}px`;
  const mono = fontStackOf(fonts.mono);
  const capitalsOf = (role: keyof PageType["labels"]["tracking"]) =>
    `letter-spacing: ${type.labels.tracking[role]}em;${type.labels.capitals ? " text-transform: uppercase;" : ""}`;

  return `
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; scroll-padding-top: 24px; }
body { margin: 0; overflow-x: clip; background: var(--background); color: var(--ink); font: ${weights.regular} ${sizes.body}px/${type.lineHeight} ${fontStackOf(fonts.text)};${fonts.text.features ? ` font-feature-settings: ${fonts.text.features};` : ""} -webkit-font-smoothing: antialiased; }
a { color: inherit; text-decoration-thickness: 1px; text-underline-offset: 3px; }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
p { margin: 0 0 12px; }
ul { margin: 0; padding: 0; list-style: none; }
code { font-family: ${mono}; font-size: ${sizes.small}px; overflow-wrap: anywhere; }
h1, h2, h3 { font-weight: ${weights.medium}; margin: 0; }
p, li { text-wrap: pretty; }
.dim { color: var(--secondary); }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.good { color: var(--good); }
.bad { color: var(--bad); }

.label, .mono-label { font-family: ${mono}; font-size: ${sizes.small}px; line-height: 16px; font-weight: ${weights.regular}; ${capitalsOf("label")} color: var(--secondary); }
.mono-label { margin: 0; }
.mono-label .dim { color: var(--quiet); }
.tick-mark { position: relative; display: inline-block; vertical-align: middle; width: 18px; height: 1px; margin: 0 10px 2px 0; background: var(--quiet); }
.tick-mark::after { content: ""; position: absolute; right: -2px; top: -2px; width: 5px; height: 5px; border-radius: 50%; background: var(--secondary); }

.layout { max-width: ${page.width}px; margin: 0 auto; }
.sheet { min-width: 0; border-left: 1px solid var(--rule); border-right: 1px solid var(--rule); }
main > section + section { border-top: 1px solid var(--rule); }

.rail { display: none; }
.rail-inner { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; justify-content: center; gap: 7px; padding-left: 20px; }
.rail-ticks i { display: block; width: 14px; height: 1px; background: var(--rule-strong); transition: width 300ms ${motion.easeOut}, background-color 300ms; }
.rail-group { position: relative; display: block; width: 24px; color: var(--secondary); text-decoration: none; }
.rail-group::before { content: ""; position: absolute; inset: -4px -8px; }
.rail-group:focus-visible { outline-offset: 5px; }
.rail-ticks { display: grid; gap: 7px; }
.rail-label { position: absolute; top: 50%; left: 36px; width: max-content; max-width: ${page.railWidth - 20 - 36 - 16}px; font-family: ${mono}; font-size: ${sizes.micro}px; line-height: 14px; ${capitalsOf("rail")} text-wrap: balance; opacity: 0; transform: translate(-4px, -50%); transition: opacity 300ms, transform 400ms ${motion.easeOut}; pointer-events: none; }
.rail-label .dim { color: var(--quiet); }
.rail-group:is(:hover, :focus-visible) .rail-ticks i, .rail-group.is-here .rail-ticks i { width: 18px; background: var(--secondary); }
.rail-group.is-here .rail-ticks i:nth-child(2) { width: 24px; background: var(--ink); }
.rail-group:is(:hover, :focus-visible, .is-here) .rail-label { opacity: 1; transform: translate(0, -50%); }
${
  page.ruler
    ? `@media (min-width: ${page.railFrom}px) {
  .layout { display: grid; grid-template-columns: ${page.railWidth}px minmax(0, ${page.width}px); max-width: ${page.width + page.railWidth + 48}px; padding: 0 24px; }
  .rail { display: block; }
}
`
    : ""
}
.hero { padding: ${space(72)} ${page.gutter}px ${space(80)}; }
/* Groups separated by a dot drawn in the gap; a group that starts a line leaves its dot outside, clipped. */
.hero-label { display: flex; flex-wrap: wrap; gap: 4px 22px; overflow: hidden; }
.hero-label > span { position: relative; white-space: nowrap; }
.hero-label > span + span::before { content: ""; position: absolute; top: 50%; left: -12px; width: 2px; height: 2px; margin-top: -1px; border-radius: 50%; background: var(--quiet); }
.hero .benchmark-name, .hero .benchmark-version { letter-spacing: 0; text-transform: none; }
.hero .benchmark-name { color: var(--ink); }
.hero .benchmark-version { color: var(--quiet); }
.hero h1 { max-width: 18.5em; margin: 28px 0 0; ${displayOf(type.title)} text-wrap: balance; }
.hero .lede { max-width: 680px; margin: 28px 0 0; font-size: ${sizes.lead}px; line-height: ${type.lineHeight}; color: var(--secondary); }
${page.hero === "centre" ? CENTRED_HERO : ""}
.stats { display: grid; grid-template-columns: repeat(var(--columns, 1), minmax(0, 1fr)); }
.stat { min-width: 0; padding: ${space(32)} ${page.gutter}px ${space(36)}; }
.stat + .stat { border-left: 1px solid var(--rule); }
.figure-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; margin: 28px 0 18px; }
.figure { margin: 0; font-size: ${sizeOf(type.figure)}; line-height: ${type.figure.lineHeight}; font-weight: ${weights.medium}; letter-spacing: ${type.figure.tracking}em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.figure small { margin-left: 10px; font-size: ${type.figureUnit.size}px; letter-spacing: ${type.figureUnit.tracking}em; font-weight: ${weights.regular}; color: var(--secondary); }
.figure small.percent { margin-left: 3px; }
.stat h2 { margin: 18px 0 8px; font-size: ${sizes.body}px; line-height: 1.4; }
.stat h2 a, .chapter-head h2 a { text-decoration: none; }
.details { font-family: ${mono}; font-size: ${sizes.small}px; line-height: 18px; color: var(--secondary); }
.micro + .details { margin-top: 22px; }
.details .warning { color: var(--ink); }
.chip { display: inline-flex; align-items: center; gap: 8px; height: 26px; padding: 0 10px; border: 1px solid var(--rule-strong); border-radius: ${radius.control}px; font-family: ${mono}; font-size: ${sizes.caption}px; ${capitalsOf("tag")} white-space: nowrap; color: var(--secondary); }
.stack-legend { display: flex; flex-wrap: wrap; gap: 6px 20px; margin: 26px 0 20px; padding: 0; list-style: none; font-size: ${sizes.compact}px; line-height: 18px; color: var(--secondary); }
.stack-legend li { display: inline-flex; align-items: center; gap: 8px; }
.stack-legend i { width: 12px; height: 12px; border-radius: ${radius.mark}px; background: var(--secondary); }
.stack-legend .good i { background: var(--good); }
.stack-legend .bad i { background: var(--bad); }
.stack-legend .unclear i { box-sizing: border-box; background: none; border: 1.5px solid var(--secondary); }
.stack-legend .likely i { background: linear-gradient(90deg, color-mix(in srgb, var(--good) 38%, transparent) 50%, color-mix(in srgb, var(--bad) 38%, transparent) 50%); }
.stacks { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: center; gap: 12px 16px; margin: 0 0 24px; }
.stack-row { display: contents; }
.stack-name { font-size: ${sizes.ui}px; color: var(--ink); }
.stack-bar { position: relative; height: 30px; }
.stack-zero { position: absolute; top: -6px; bottom: -6px; width: 1px; margin-left: -0.5px; background: var(--rule-strong); }
.stack-rest { grid-column: 2; margin-top: -6px; font-family: ${mono}; font-size: ${sizes.small}px; color: var(--secondary); }
.segment { display: flex; min-width: 0; color: var(--secondary); }
.stack-bar .segment { position: absolute; top: 0; height: 100%; box-sizing: border-box; padding: 0 1px; }
.segment.good { color: var(--good); }
.segment.bad { color: var(--bad); }
.segment i { display: flex; align-items: center; justify-content: center; height: 100%; overflow: hidden; }
.segment i:first-child { border-top-left-radius: ${radius.mark * 1.5}px; border-bottom-left-radius: ${radius.mark * 1.5}px; }
.segment i:last-child { border-top-right-radius: ${radius.mark * 1.5}px; border-bottom-right-radius: ${radius.mark * 1.5}px; }
.segment .firm { background: currentColor; }
.segment .likely { background: color-mix(in srgb, currentColor 38%, transparent); }
.segment .open { box-sizing: border-box; border: 1.5px solid currentColor; }
.segment b { font-family: ${mono}; font-size: ${sizes.compact}px; font-style: normal; font-weight: ${weights.medium}; font-variant-numeric: tabular-nums; color: var(--ink); }
.segment .firm b { color: var(--background); }
.count-groups { margin: 0 0 24px; }
.count-heading { display: flex; align-items: center; gap: 8px; margin: 18px 0 10px; font-size: ${sizes.compact}px; line-height: 18px; color: var(--secondary); }
.count-heading i { width: 12px; height: 12px; border-radius: ${radius.mark}px; background: var(--secondary); }
.count-heading.good i { background: var(--good); }
.count-heading.bad i { background: var(--bad); }
.count-heading.unclear i { box-sizing: border-box; background: none; border: 1.5px solid var(--secondary); }
.count-groups .stacks { gap: 8px 16px; margin: 0; }
.count-bar { display: flex; align-items: center; gap: 8px; height: 20px; font-family: ${mono}; font-size: ${sizes.compact}px; }
.count-bar .segment { height: 100%; flex: none; }
.count-bar > b { font-family: ${mono}; font-size: ${sizes.compact}px; font-weight: ${weights.medium}; font-variant-numeric: tabular-nums; color: var(--ink); white-space: nowrap; }
.chip::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.chip.good { color: var(--good); border-color: color-mix(in srgb, var(--good) 40%, transparent); }
.chip.bad { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 40%, transparent); }

.micro { display: block; width: 100%; max-width: 520px; height: auto; overflow: visible; color: var(--secondary); }
.micro .band { fill: var(--band); }
.micro .track { stroke: var(--rule-strong); }
.micro .zero { stroke: var(--secondary); }
.micro .stem { stroke: currentColor; stroke-opacity: 0.4; }
.micro .interval { stroke: currentColor; stroke-width: ${theme.marks.intervalStroke + 0.5}; stroke-linecap: round; fill: none; }
.micro .dot { fill: currentColor; stroke: var(--background); stroke-width: 1.5; }
.micro .halo { fill: currentColor; fill-opacity: ${theme.marks.halo.opacity}; }
.micro.good { color: var(--good); }
.micro.bad { color: var(--bad); }
.micro svg { display: block; width: 100%; height: auto; overflow: visible; }
.strip-labels { position: relative; height: 16px; margin-top: 4px; font-family: ${mono}; font-size: ${sizes.small}px; line-height: 16px; color: var(--secondary); }
.strip-labels span { position: absolute; top: 0; transform: translateX(-50%); white-space: nowrap; }
.micro.values { display: grid; grid-template-columns: fit-content(45%) minmax(48px, 1fr) auto; align-items: center; gap: 8px 10px; }
.micro.values .name { font-size: ${sizes.compact}px; line-height: 17px; font-weight: ${weights.medium}; color: var(--ink); }
.micro.values .track { display: block; height: 12px; border-left: 1px solid var(--secondary); }
.micro.values .bar { display: block; height: 100%; border-radius: 0 ${radius.mark}px ${radius.mark}px 0; background: var(--series, var(--ink)); }
.micro.values .value { font-family: ${mono}; font-size: ${sizes.small}px; color: var(--secondary); white-space: nowrap; }

.chapter, .trust-section { display: grid; grid-template-columns: ${page.chapterHeadWidth}px minmax(0, 1fr); }
.chapter-head { padding: ${space(48)} ${page.gutter}px; border-right: 1px solid var(--rule); }
.chapter-label { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.chapter-head h2 { margin: 28px 0 0; ${displayOf(type.heading)} text-wrap: balance; }
.chapter-head .reading { color: var(--secondary); }
.chapter-head .reading-below { margin: 14px 0 0; font-size: ${sizes.lead}px; line-height: ${type.lineHeight}; color: var(--secondary); text-wrap: pretty; }
.chapter-tools { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 28px 0 0; }
.chapter-body { min-width: 0; padding: ${space(56)} ${page.gutter}px ${space(40)}; }
${page.chapterHead === "above" ? headingAboveOf(space) : ""}.chapter-body figure { margin: 0; }
.chapter-body svg { display: block; max-width: 100%; height: auto; overflow: visible; }
.chapter-body figure svg[role="img"] { width: 100%; }
.how-to-read { margin: 24px 0 0; padding: 14px 0 0; border-top: 1px dashed var(--rule-strong); font-family: ${mono}; font-size: ${sizes.small}px; line-height: 18px; color: var(--secondary); }
.how-to-read p { margin: 10px 0 0; }
.chart-key { display: flex; flex-wrap: wrap; gap: 8px 28px; }
.chart-key li { display: flex; align-items: center; gap: 10px; max-width: 100%; }
.key-mark { flex: none; width: 18px; height: 12px; overflow: visible; }
.key-fill { fill: var(--ink); }
.key-stroke { fill: none; stroke: var(--ink); stroke-width: 1.5; }
.key-dashed { stroke: var(--secondary); stroke-dasharray: 3 3; }
.key-band { fill: var(--rule-strong); }
.chart-data { margin: 12px 0 0; }
.chart-data summary, .aside summary { cursor: pointer; width: fit-content; font-family: ${mono}; font-size: ${sizes.small}px; ${capitalsOf("label")} color: var(--secondary); }
.chart-data summary:hover, .aside summary:hover { color: var(--ink); }
.pointer-tip { position: fixed; top: 0; left: 0; z-index: 30; max-width: 300px; padding: 8px 11px; border: 1px solid var(--rule-strong); border-radius: ${radius.control}px; background: var(--background); box-shadow: 0 8px 28px rgb(0 0 0 / 0.14); font-size: ${sizes.small}px; line-height: 18px; color: var(--secondary); pointer-events: none; }
.pointer-tip strong { display: block; margin-bottom: 2px; font-weight: ${weights.strong}; color: var(--ink); }
.pointer-tip span { display: block; }
svg [data-candidate] { transition: opacity 160ms; }
svg .is-faded { opacity: 0.25; }
[data-tip] { cursor: default; }
.chart-data table { margin-top: 12px; }
.chart-data th, .chart-data td { padding-top: 7px; padding-bottom: 7px; }
tr.group-start > * { box-shadow: inset 0 1px 0 var(--rule-strong); }
.icon-button { flex: none; display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: ${radius.control}px; color: var(--quiet); opacity: 0; transition: opacity 200ms; }
.chapter:hover .icon-button, .icon-button:focus-visible, .icon-button.is-done { opacity: 1; }
@media (hover: none) { .icon-button { opacity: 1; } }
.icon-button:hover { color: var(--ink); background: var(--surface); }
.icon-button svg { width: 14px; height: 14px; }
.icon-button .done, .icon-button.is-done .ready { display: none; }
.icon-button.is-done .done { display: block; }
.prose { max-width: 720px; font-size: ${sizes.lead}px; }

.segmented { border: 0; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.segmented legend { float: left; padding: 0; }
.segmented .track { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 3px; border: 1px solid var(--rule-strong); border-radius: ${radius.control * 1.5}px; }
.segmented label { position: relative; cursor: pointer; }
.segmented input { position: absolute; opacity: 0; width: 1px; height: 1px; margin: 0; }
.segmented span { display: inline-block; padding: 4px 12px; border-radius: ${radius.control}px; font-size: ${sizes.compact}px; line-height: 18px; color: var(--secondary); transition: background-color 200ms, color 200ms; }
.segmented label:hover span { color: var(--ink); }
.segmented input:checked + span { background: var(--surface); color: var(--ink); box-shadow: inset 0 0 0 1px var(--rule-strong); }
.segmented input:focus-visible + span { outline: 2px solid var(--ink); outline-offset: 2px; }
.segmented[hidden], [data-static-state][hidden] { display: none; }

.table-scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-size: ${sizes.compact}px; font-variant-numeric: tabular-nums; }
th, td { padding: 12px; border-bottom: 1px solid var(--rule); vertical-align: middle; text-align: right; }
th:first-child, td:first-child { padding-left: 0; }
th:last-child, td:last-child { padding-right: 0; }
thead th { font-family: ${mono}; font-size: ${sizes.caption}px; line-height: 16px; font-weight: ${weights.regular}; ${capitalsOf("column")} color: var(--secondary); white-space: nowrap; }
th[scope="row"], thead th:first-child, .text { text-align: left; }
th[scope="row"] { font-weight: ${weights.medium}; }
td:not(.text) { white-space: nowrap; }
.cell-detail { display: block; color: var(--secondary); font-family: ${mono}; font-size: ${sizes.caption}px; white-space: nowrap; }
.value-table td, .value-table th { text-align: left; }
.value-table .cell-detail { margin-top: 4px; white-space: normal; min-width: 120px; }
.value-table tbody th[scope="row"] { min-width: 150px; }
.value-table thead th[data-candidate] { white-space: normal; }
.value-table.candidate-rows thead th { white-space: normal; }
.value-table.candidate-rows tbody th[scope="row"] { min-width: 110px; }
.value-table.candidate-rows .cell-line { flex-wrap: wrap; row-gap: 6px; }
.value-table tbody tr[data-candidate] th[scope="row"]::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: var(--series, var(--ink)); }
.value-table thead th[data-candidate]::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: var(--series, var(--ink)); }
.cell-line { display: flex; align-items: center; gap: 10px; }
.effects-table { table-layout: fixed; }
.effects-table thead th:first-child { width: 36%; }
.effects-table .effect-cell { color: var(--secondary); }
.effects-table .effect-cell.good { color: var(--good); }
.effects-table .effect-cell.bad { color: var(--bad); }
.effects-table .effect-cell .cell-value { min-width: 52px; color: inherit; }
.effects-table .cell-detail { min-width: 0; white-space: nowrap; }
.effects-table .cell-detail.dim { margin-top: 2px; color: var(--quiet); }
.effect-bar { position: relative; flex: 0 0 56px; height: 10px; background: linear-gradient(var(--rule-strong), var(--rule-strong)) 50% 0 / 1px 100% no-repeat; }
.effect-bar i { position: absolute; top: 2px; height: 6px; border-radius: ${radius.mark / 2}px; background: currentColor; opacity: 0.85; }
.effect-cell:not(.firm) .effect-bar i { opacity: 0.45; }
.effect-verdict { font-family: ${mono}; font-size: ${sizes.small}px; white-space: nowrap; }
.table-heading { margin: 0 0 12px; font-size: ${sizes.body}px; font-weight: ${weights.medium}; }
.table-heading .dim { color: var(--secondary); font-weight: ${weights.regular}; }
.table-definition { margin: -6px 0 14px; max-width: 64ch; font-size: ${sizes.compact}px; line-height: 19px; color: var(--secondary); }
.table-scroll + .table-note + .table-heading, .table-scroll + .table-heading { margin-top: 36px; }
.table-note { margin: 14px 0 0; font-family: ${mono}; font-size: ${sizes.small}px; line-height: 18px; color: var(--secondary); }
.value-table .cell-value { min-width: 44px; font-family: ${mono}; font-weight: ${weights.medium}; font-size: ${sizes.ui}px; }
.cell-ci { font-family: ${mono}; font-size: ${sizes.small}px; color: var(--quiet); white-space: nowrap; }
.cell-bar { position: relative; flex: 1 1 110px; min-width: 90px; max-width: 160px; height: 10px; background: linear-gradient(var(--rule-strong), var(--rule-strong)) center / 100% 1px no-repeat; color: var(--series, var(--ink)); }
.cell-bar::before { content: ""; position: absolute; top: 3px; left: var(--from); width: calc(var(--to) - var(--from)); height: 4px; border-radius: ${radius.mark}px; background: currentColor; opacity: 0.45; }
.cell-bar::after { content: ""; position: absolute; top: 1px; left: var(--at); width: 8px; height: 8px; margin-left: -4px; border-radius: 50%; background: currentColor; }

.trust-body { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 0; }
.trust-body > .block { min-width: 0; padding: ${space(32)} ${page.gutter}px; border-bottom: 1px solid var(--rule); }
.trust-body > .methodology, .trust-body > .text { grid-column: 1 / -1; }
.trust-body > .environment + .limitations { border-left: 1px solid var(--rule); }
.trust-body > .block:is(.environment, .limitations) { border-bottom: 0; }
.trust-body > .methodology { padding: 0; }
.pipeline { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); margin: 0; padding: ${space(48)} ${page.gutter}px ${space(40)}; list-style: none; }
.pipeline li { position: relative; padding: 0 28px 0 0; }
.step-link { position: absolute; top: 17px; right: 6px; width: 20px; height: 1px; overflow: hidden; background: var(--rule-strong); }
.step-link::after { content: ""; position: absolute; top: -1px; left: -6px; width: 6px; height: 3px; border-radius: ${radius.mark}px; background: var(--ink); animation: flow 2.4s ${motion.easeOut} infinite; animation-delay: calc(var(--step) * 0.4s); }
@keyframes flow { to { left: 100%; } }
.step-figure { margin: 0; ${displayOf(type.stepFigure)} font-weight: ${weights.medium}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.step-figure small { display: block; margin-top: 10px; font-family: ${mono}; font-size: ${sizes.caption}px; ${capitalsOf("tag")} color: var(--secondary); white-space: normal; }
.step-note { margin: 10px 0 0; font-size: ${sizes.compact}px; line-height: 1.45; color: var(--secondary); }
.parts { padding: ${space(32)} ${page.gutter}px; border-top: 1px solid var(--rule); }
.parts .mono-label { margin: 0 0 8px; }
.part-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); column-gap: 32px; margin: 0; padding: 0; list-style: none; }
.part-list li { border-bottom: 1px solid var(--rule); }
.part-list summary, .part-name { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0; padding: 12px 0; font-size: ${sizes.ui}px; }
.part-list summary { cursor: pointer; list-style: none; }
.part-list summary::-webkit-details-marker { display: none; }
.part-list summary::after { content: "+"; font-family: ${mono}; color: var(--secondary); }
.part-list details[open] summary::after { content: "−"; }
.part-list summary:hover::after { color: var(--ink); }
.part-list details p { margin: 0 0 14px; font-size: ${sizes.ui}px; line-height: ${type.lineHeight}; color: var(--secondary); }
.part-list details:target summary { color: var(--ink); text-decoration: underline; text-decoration-color: var(--rule-strong); text-underline-offset: 4px; }
.part-link { color: inherit; text-decoration: underline dotted var(--rule-strong); text-underline-offset: 4px; }
.part-link:hover { text-decoration-color: currentColor; }
svg .part-link { text-decoration: none; }
svg .part-link:hover .part-underline { stroke: var(--ink); stroke-dasharray: none; }
.verdicts { padding: ${space(32)} ${page.gutter}px; border-top: 1px solid var(--rule); }
.verdicts .mono-label { margin: 0 0 8px; }
.verdict-list + .aside, .verdict-list + .aside-note { margin: 14px 0 28px; }
.verdict-list li { display: grid; grid-template-columns: minmax(0, 1fr) 120px 210px 140px; align-items: center; gap: 4px 12px; padding: 12px 0; border-bottom: 1px solid var(--rule); font-size: ${sizes.ui}px; }
.verdict-list .effect, .verdict-list .interval { font-family: ${mono}; font-size: ${sizes.compact}px; font-variant-numeric: tabular-nums; }
.verdict-list .interval { color: var(--secondary); }
.verdict-list .chip { justify-self: start; }
.verdict-list .notes { grid-column: 1 / -1; font-size: ${sizes.small}px; color: var(--secondary); }
.aside p { margin: 10px 0 0; font-size: ${sizes.compact}px; color: var(--secondary); max-width: 720px; }
.aside-note { font-size: ${sizes.compact}px; color: var(--secondary); max-width: 720px; }
.facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid var(--rule); }
.fact { min-width: 0; margin: 0; padding: ${space(24)} ${page.gutter}px; border-bottom: 1px solid var(--rule); }
.fact:nth-child(odd) { border-right: 1px solid var(--rule); }
.fact:last-child:nth-child(odd) { grid-column: 1 / -1; border-right: 0; }
.fact dt, .fact-title { margin: 0 0 10px; font-family: ${mono}; font-size: ${sizes.caption}px; font-weight: ${weights.regular}; ${capitalsOf("tag")} color: var(--secondary); }
.fact dd { margin: 0 0 4px; font-size: ${sizes.ui}px; overflow-wrap: anywhere; }
.fact dd.dim { font-size: ${sizes.compact}px; }
.fact-lines li { margin: 0 0 6px; font-size: ${sizes.ui}px; overflow-wrap: anywhere; }

.footer { padding: ${space(28)} ${page.gutter}px ${space(72)}; border-top: 1px solid var(--rule); }
.footer-line { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; font-family: ${mono}; font-size: ${sizes.small}px; line-height: 16px; color: var(--secondary); }
.footer-line .credit { margin-left: auto; }
.footer a { text-decoration: none; }
.footer a:hover { color: var(--ink); }

[data-width="narrow"] { display: none; }

.motion :is(${ARRIVING}):not(.is-in) { opacity: 0; transform: translateY(16px); filter: blur(6px); }
.motion :is(${ARRIVING}) { transition: opacity ${motion.arrival}ms ${motion.easeOut}, transform ${motion.arrival}ms ${motion.easeOut}, filter ${motion.arrival}ms ${motion.easeOut}; transition-delay: var(--delay, 0ms); }
.motion .hero h1:not(.is-split) { opacity: 0; }
.motion .hero h1 .word { display: inline-block; transition: opacity ${motion.arrival}ms ${motion.easeOut}, transform ${motion.arrival}ms ${motion.easeOut}, filter ${motion.arrival}ms ${motion.easeOut}; transition-delay: calc(var(--word) * 38ms + 150ms); }
.motion .hero h1:not(.is-in) .word { opacity: 0; transform: translateY(0.35em); filter: blur(10px); }
/* Without the page's script, every part shows itself after 4 s. With it, a part waits for the reader: shown early, its marks would be drawn, then grown again from zero. */
.motion:not(.arriving) :is(${ARRIVING}):not(.is-in), .motion:not(.arriving) .hero h1:not(.is-split), .motion:not(.arriving) .hero h1:not(.is-in) .word { animation: appear 0s 4s forwards; }
@keyframes appear { to { opacity: 1; transform: none; filter: none; } }

@media (max-width: ${page.singleColumnBelow}px) {
  .chapter, .trust-section, .stats { grid-template-columns: minmax(0, 1fr); }
${page.chapterHead === "beside" ? `  .chapter-head { border-right: 0; border-bottom: 1px solid var(--rule); padding-bottom: ${space(32)}; }\n` : ""}  .stat + .stat { border-left: 0; border-top: 1px solid var(--rule); }
}
@media (max-width: ${page.narrowBelow}px) {
  .hero, .stat, .chapter-head, .chapter-body, .trust-body > .block, .pipeline, .verdicts, .fact, .footer { padding-left: 20px; padding-right: 20px; }
  .hero { padding-top: ${space(56)}; padding-bottom: ${space(48)}; }
  .trust-body, .facts { grid-template-columns: minmax(0, 1fr); }
  .trust-body > .environment + .limitations { border-left: 0; }
  .fact:nth-child(odd) { border-right: 0; }
  .verdict-list li { grid-template-columns: minmax(0, 1fr) auto; }
  .verdict-list .interval { grid-column: 1 / -1; grid-row: 2; }
  .pipeline { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 0; }
  .step-link { display: none; }
  [data-width="wide"] { display: none; }
  [data-width="narrow"] { display: block; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { animation: none !important; transition: none !important; } }
@media print { .rail, .chapter-tools, .icon-button { display: none; } .motion * { opacity: 1 !important; transform: none !important; filter: none !important; } }
`;
}
