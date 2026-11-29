# Style: colour, titles and tables

Read at the presentation step, when writing `style`, a title, a description or a table block. Colours are written as intent and the generator derives the rest; titles are claims checked against the verdicts; tables keep what a reader needs to weigh a number.

The examples continue example.benchmark.json: `quickmark` against the baseline `markly`, with `wall_time` and `identical_pages` as primary metrics. Where an example needs a level of `structure`, the pages are grouped by `size`.

## Contents

- Colour
- Themes
- Titles and descriptions
- Tables
- Rules

## Colour

The default needs nothing: the `astrolabe` theme, a dark page, the first candidate in cyan and the others in greys, told apart by their labels and marker shapes. Set `mode` only when the user wants the page light, or following the reader's system.

The colours are your choice, from what the user wants the reader to see; ask when the request does not say. The default puts the eye on the first candidate, which suits a page about it (then name it in `highlight`). On a page of peers, decide whether one should stand out: when none should, give each candidate a colour of its own in `series`, of similar weight, so that colour ranks no one. In a chart of results the candidates' bars sit side by side on every part, so choose colours a reader tells apart at a glance.

```json
{
  "style": {
    "mode": "light",
    "accent": "#2f6fed",
    "series": { "quickmark": "#2f6fed" },
    "highlight": "quickmark",
    "attribution": true
  }
}
```

| Field | Use |
| --- | --- |
| `theme` | `astrolabe` (the default; can be left out), `paper`, or the path of a theme file inside the benchmark's folder, such as `theme/brand.json`; see Themes below |
| `mode` | `dark` (default), `light`, or `auto` to follow the reader's system. README cards and images keep their own modes, set in `exports[]` |
| `accent` | One colour for the highlighted candidate, written `#rrggbb` |
| `series` | A colour per candidate id, kept on every chart and export. Unlisted candidates take the theme's greys in the order of `candidates[]` |
| `highlight` | The candidate the page is about, when it is the user's own project: it takes the accent, the others grey. Its values are drawn exactly like the others |
| `attribution` | `false` removes the "Built with Astrolabe" mention; the hash, the date and the source stay |

- **Colours go in `style` only**, never in a block. The generator checks every colour against the background in both modes, adjusts its lightness when the contrast is too low, and refuses what it cannot fix.
- **Four candidates fit in the theme's colours.** Beyond that, set `highlight`, ask the user for colours, or split the chart.
- **Better and worse have their own colours, always beside their word**: green and orange on the verdicts, the headline figures and the README card. A candidate's own colour never changes with a verdict, so no candidate looks bad because of its colour.
- **Colour is never the only cue**: labels sit on the chart and markers differ in shape; in a chart of results, the candidates keep one order on every part and the legend names them in it, so the page reads in greyscale and for colour-blind readers.

## Themes

A theme decides how the page, the charts, the images and the README card look; the file still decides what they show and in which order. Leave `theme` out unless the user asks for another look.

- **`paper`**, shipped with astrolabe: a light report as printed, warm paper and dark ink, labels as written, each chapter's heading above its chart, fine marks, no ruler and nothing moving. Use it when the user wants a light, sober or printable report: `"theme": "paper"`. Its page is light unless `mode` says otherwise.
- **A theme file**, for the user's own brand: write `theme/brand.json` beside `benchmark.json` and name it in `style.theme`. Give only what changes; every field left out is astrolabe's. `astrolabe schema theme` prints every field (the same as theme.schema.json in this folder).

```json
{
  "name": "brand",
  "mode": "light",
  "colours": {
    "light": { "background": "#ffffff", "ink": "#14213d", "series": ["#2f6fed", "#53565c", "#7a7d82", "#929599"] }
  },
  "fonts": {
    "text": {
      "family": "Brand Sans",
      "files": { "400": "fonts/brand-sans-400.woff2", "600": "fonts/brand-sans-600.woff2" },
      "licence": "fonts/OFL.txt"
    }
  },
  "page": { "chapter_head": "above", "hero": "centre" }
}
```

- **Colours**: ask for the brand's background, text colour and main colour. The main colour goes first in the theme's `series`, the colour of the first candidate; when the file names a `highlight`, that candidate takes `style.accent` instead, so put the main colour there too. Colours are given by mode: the README card is drawn light and dark, so give `dark` colours too, or set the card's `mode` in `exports[]`.
- **Fonts**: only files the user gives, or fonts whose licence allows embedding them in a page (the SIL Open Font License does; most fonts of Google Fonts and Fontsource are under it). One file per weight, 400 at least and 600 for headings, with the licence file beside them (V58). Without `fonts`, the text stays in Inter and the figures in Geist Mono.
- **Arrangement**: `page.chapter_head` (`beside` or `above`), `page.ruler`, `page.hero` (`start` or `centre`), `page.spacing` (0.5 to 2), and `marks` (marker radius, interval stroke, halo) change how the page is laid out and drawn, never which blocks show or their order.
- **What no theme changes**: the blocks, the rows and their order, the data tables, the intervals, how to read each chart, the provenance line, and which chart draws what. `validate` refuses a theme a reader would struggle with, and names the field to change: text under 4.5:1 or marks under 3:1 against the background in either mode (V19), better or worse sharing a colour or given to a candidate (V22), chart text read under 12 px (V49), a chart column narrower than the phone version (V53), a font that cannot be embedded or lacks a character (V58). Fix the theme rather than the page.

## Titles and descriptions

A reader remembers the title more than the chart, so a title states the finding, and only a finding the results support. Then the chart speaks: the page writes the title in ink and your reading right after it in grey, as one short paragraph beside the chart (when the two pass 90 characters, the reading moves under the title in smaller type), and the images do the same above it. Keep both short enough to read at a glance:

- **Each metric is named as a reader would name it**: its `label` is the everyday word ("Build time", "Accuracy", "Cost per request"), never the measuring term ("wall time", "pass@1", "p50"), which goes with how it was measured in `definition`; the page prints the definition with each chart and table of values. The labels appear in every heading, summary and card, so they are worth the user's confirmation.
- **The title is the claim, in a few words**: 60 characters at most as the reader sees it (a template counts as the text it becomes), no second clause; `validate` warns past that. "The gap comes from coding", not "Model A is more accurate than Model B overall, and most of the difference comes from the coding tasks".
- **The reading is one sentence**, about 20 words at most, saying what the title does not: where the difference comes from, what to watch, the caveat. Leave out what the chart already labels (the values, the candidates, the unit) and everything the generator writes under it (the direction, how to read the marks, the interval's level, the number of runs).
- **A headline's title says what the figure is about**, in a few words: the scope ("all pages", "large files"), and the pair only when the headlines compare different pairs; when they all compare the same two candidates, the page and the card name them once. The figure, its unit and its verdict are drawn beside it, and the page and the README card leave out a title that only restates them.
- **The first headline is the answer**: it is the first thing read under the question, which titles the page alone, so place first in `layout` the comparison on the metric the goal names first; when the goal names none, the one with the firmest verdict. The goal was written before measuring, so this choice cannot follow the results. Three headlines at most: a fourth result goes in the `comparison-rows` chart with the others, where it is still seen.
- **"Likely" stays in the words**: in a sentence, write the word yourself and assert the full verdict ("a likely slower tail", with `"likely worse"` in `asserts`); `{verdict:id}` prints the verdict on its own ("likely better"), so use it only where it stands alone, after a colon or in brackets ("Identical pages: {verdict:identical_pages__quickmark}"). `validate` warns when a title asserts the bare verdict without either.

- **Numbers and names by template, never typed**: `{effect:id}` (the effect of a comparison, with its unit), `{verdict:id}`, `{candidate:id}`, `{metric:id}`, `{node:id}`. A digit typed in a title is refused: after a rerun it would be stale.
- **List in `asserts` the verdicts the title relies on**, comparison id to verdict word (`better`, `worse`, `equivalent`, `inconclusive`, `likely better`, `likely worse`). `validate` fails as soon as a rerun changes one of them, so the title cannot outlive its evidence.
- **Only primary comparisons in a title or a headline.** An exploratory comparison is shown in charts and tables, labelled exploratory, and never claimed.
- **Words follow the verdict**, as presentation.md says: its wording rules hold for titles as for sentences.
- **A title without a verdict describes** ("Every run, build time"); it needs no `asserts`.
- **`description` is that one-sentence reading**, with templates. The generator adds the factual part (what is plotted, the values, the comparisons) to it for the long text alternative; together they are what a screen reader hears. It reads only what the chart draws: the generator draws no reference or threshold line, so a threshold that matters (a time budget, a score) is said with its number, not pointed at ("only quickmark stays under the 2 s budget", not "the line marks the budget").
- **Text blocks** (`"type": "text"`) are the last resort: context no chart and no trust block can carry (why the benchmark was run, a decision taken from it), three sentences at most, under the same template rules. A finding is never a text block: draw it (charts.md).

| Instead of | Write |
| --- | --- |
| "quickmark is 35% faster" | `"{candidate:quickmark} is faster: {effect:wall_time__quickmark}"` with `asserts: { "wall_time__quickmark": "better" }` |
| "quickmark renders pages more faithfully" (verdict equivalent) | `"Same share of identical pages"` with `asserts: { "identical_pages__quickmark": "equivalent" }` |
| "Huge gains on large files" (an exploratory node) | `"Build time by file size"`, and the reading in `description`, labelled exploratory |
| A reading that repeats the chart: "This chart shows the build time of quickmark and markly for each file size, with 95% confidence intervals; lower is better." | A reading that adds to it: `"Exploratory: the gap widens with file size."` |
| A text block explaining that the gain comes from large files | A chart with `"breakdown": "size"`, titled `"Build time by file size"` |

## Tables

```json
{
  "blocks": [
    {
      "id": "table-sizes",
      "type": "table",
      "metrics": ["wall_time", "identical_pages"],
      "rows": "size",
      "columns": "candidate",
      "show": ["n", "ci", "failures", "evidence"]
    }
  ]
}
```

| Field | Content |
| --- | --- |
| `metrics` | One or more metric ids |
| `rows` | A level of `structure`: one row per node of that level. Left out, one row for `node` (or the whole benchmark) |
| `columns` | `candidate` |
| `cells` | `values` (the default): each candidate's value. `effects`: each compared candidate's change against the baseline, with its verdict in its colour and a bar from zero |
| `vs` | On a table of effects: the candidate the changes are against, the baseline by default (the plan must compare those pairs) |
| `show` | What sits under each value: `n`, `ci`, `failures`, and `evidence` (a link to the raw file). `n` always, `ci` when values have intervals, `failures` when any attempt failed: `validate` refuses a table without them. A table of effects needs only `ci` |

A **table of effects** is a section of its own, after the results, when the question asks how much changed against one candidate (the version in use today, or the other of the two that decide, with `vs`). It is the recommended way to show a long breakdown of changes: one row per node and one column per compared candidate, the metrics stacked as one table each (a metric measured on a few nodes shows only those rows), so thirty files compared on two metrics still fit the page's width. Past about 8 rows it reads faster than an `effect` chart (charts.md). Without a title, a table is headed by what it holds ("Build time compared with markly, size by size"; with several measures, whose names its own tables carry, "Changes against markly, size by size" or "Every measure, size by size").

```json
{
  "blocks": [
    { "id": "table-effects", "type": "table", "metrics": ["wall_time", "identical_pages"], "rows": "size", "cells": "effects", "show": ["ci"] }
  ]
}
```

The generator aligns figures on the right with the same decimals down a column, rounds each value to what its interval supports, marks declared values as declared and writes "successful attempts only" where failures are left out. Past about 20 rows or 8 columns, prefer a table of effects, a `shaded-table` chart or a sort, and keep the full table in `dist/benchmark.md`.

## Rules

| Rule | Level | Instruction | Pitfall it prevents | Proved by |
| --- | --- | --- | --- | --- |
| V16 | Must | Write colours only in `style`, never in a block: a theme, an accent, optional colours per candidate. Leave every derived colour to the generator. | Hand-picked colours that break in dark mode, in an export or after a theme change | style |
| V17 | Must | Give each candidate one colour and keep it on every chart, table marker and export of the page; unlisted candidates take the theme's colours in the order of `candidates[]`. | A reader relearning the legend on each chart, or the same colour meaning two things | style.series |
| V18 | Must | Never let colour be the only way to tell candidates apart: label them directly on the chart, and vary line style or marker shape. | Charts unreadable for the roughly 8% of men with a colour-vision deficiency, or in greyscale | enforced by the generator |
| V19 | Must | Marks needed to read the chart have a contrast of at least 3:1 against what is next to them, text at least 4.5:1. The generator checks the user's colours in both modes and adjusts their lightness, or refuses. | Brand colours that vanish on the background | style (validated) |
| V20 | Should | Use at most 8 distinct colours in one chart. | Colours too close to be matched to their label | undefined |
| V21 | Should | When the page is about one candidate (the user's own project), name it in `highlight`: it takes the accent and the others take greys. Its rank, value and interval are drawn exactly like the others. | Every candidate shouting equally, or emphasis obtained by distorting the data | style.highlight |
| V22 | Should | Keep one reserved pair of colours for better and worse, always with a sign or a word, and never give those colours to a candidate. Do not use red against green. | A candidate that looks "bad" because of its colour; a verdict invisible to colour-blind readers | reserved by the theme |
| V23 | Must | For ordered values (shaded tables, heat maps) use one hue going from light to dark; use two hues only around a meaningful midpoint such as zero difference; never a rainbow scale. | Equal steps that look unequal, and a bright band that draws the eye to arbitrary values | theme ramps |
| V24 | Should | Let the generator produce the light and dark variants from the same `style`; `mode` is `auto`, `light` or `dark`. | A page that is only legible in the mode its author used | style.mode |
| V25 | Must | Write titles that state the finding in 60 characters at most as the reader sees them, and list in `asserts` the verdicts the title relies on. Use "better" words only for a better verdict, "same" only for equivalent, and say inconclusive when it is. Rely only on primary comparisons (S11); an exploratory one never makes a headline or a claim in a title. | A slanted title that readers remember instead of the data, and that survives a rerun that no longer supports it | blocks[].asserts |
| V26 | Must | Never type a result into a title or description: insert it with a template (`{effect:id}`, `{verdict:id}`, `{candidate:id}`). | Figures left over from a previous run | blocks[].title, blocks[].description |
| V27 | Must | Under every chart, say how to read it: what is measured, the unit, the direction, the number of items and runs, and what the interval is. The generator writes this line from `results`. | A chart that cannot be read without the page around it | generated |
| V28 | Should | Label candidates on the chart itself instead of a separate legend. Put the overall message in the title, and statistics or context next to the data point they describe. | Eyes going back and forth to a legend; a message stated far from its evidence | blocks[].annotations |
| V29 | Should | Lay tables out for comparison: numbers right-aligned with the same number of decimals down a column, text left-aligned, the unit once in the header, headers set apart, light dividers, the row or cell that matters highlighted. | Numbers that cannot be compared by eye down a column | enforced by the generator |
| V30 | Should | Show no more digits than the uncertainty supports: round a value to the decimal of the first significant digit of its standard error, and show the interval with the same decimals. Percentages: whole numbers, one decimal below 10%. | 82.4137% displayed for a result known to within 5 points | enforced by the generator |
| V31 | Must | In any table of results, keep the columns that let the reader judge the number: items, runs, interval, failures; in a table of effects, each effect's interval. | A bare score with nothing to weigh it by | blocks[].show |
| V32 | Should | When a table grows past about 20 rows or 8 columns, shade the cells (V23), sort it, or replace it with a chart; keep the full table one click away. | A wall of numbers nobody reads | blocks[].type |
| V56 | Must | Never present a declared figure like a computed one. The generator marks every declared value "declared" wherever it appears (label, table cell, headline, export), writes "likely" and "exploratory" with the verdicts they qualify, writes "successful attempts only" next to every result that leaves failures out and a visible warning when the candidates' failure shares differ, and lists in the methodology block what was computed from raw data and what was only declared, with the number of comparisons of each kind. | A typed-in figure or an unchecked declaration read with the same trust as a computed result | values[].source, comparisons[].qualifier and .role (generated) |
| V58 | Must | A theme's fonts come with their licence, allow embedding, and draw every character the pages and images write. validate reads each font file and refuses one that forbids embedding or lacks a character, before anything is built. | A brand font published without the right to embed it, or a figure drawn as a question mark | style.theme (fonts of the theme file, checked by validate) |
