import { create, type Font, type PathCommand } from "fontkit";
import type { GlyphData, WeightGlyphs } from "./theme.js";

/** The characters the SVG renderer can draw: Latin, the figures and the signs the generator writes. */
const CHARACTER_RANGES: [number, number][] = [
  [0x0020, 0x007e],
  [0x00a0, 0x00ff],
  [0x2010, 0x2027],
  [0x2030, 0x203a],
  [0x20ac, 0x20ac],
  [0x2122, 0x2122],
  [0x2190, 0x2193],
  [0x2212, 0x2212],
];

type List<Item> = Item[] | { toArray(): Item[] };

interface Coverage {
  version: number;
  glyphs?: List<number>;
  rangeRecords?: List<{ start: number; end: number }>;
}

interface ClassDefinition {
  version: number;
  startGlyph?: number;
  classValueArray?: List<number>;
  classRangeRecord?: List<{ start: number; end: number; class: number }>;
}

interface ValueRecord {
  xAdvance?: number;
}

interface PairAdjustment {
  version: number;
  coverage: Coverage;
  pairSets?: List<List<{ secondGlyph: number; value1?: ValueRecord }>>;
  classDef1?: ClassDefinition;
  classDef2?: ClassDefinition;
  classRecords?: List<List<{ value1?: ValueRecord }>>;
}

interface SingleSubstitution {
  version: number;
  coverage: Coverage;
  deltaGlyphID?: number;
  substitute?: List<number>;
}

interface Lookup<Subtable> {
  lookupType: number;
  subTables: List<Subtable | { lookupType: number; extension: Subtable }>;
}

interface LayoutTable<Subtable> {
  featureList: List<{ tag: string; feature: { lookupListIndexes: List<number> } }>;
  lookupList: List<Lookup<Subtable>>;
}

const listOf = <Item>(list: List<Item> | undefined): Item[] => (list === undefined ? [] : Array.isArray(list) ? list : list.toArray());

/** Half-way coordinates round to the even number, as the extraction always has, so that outlines stay the same. */
function roundHalfToEven(value: number): number {
  const floor = Math.floor(value);
  const rounded = Math.abs(value - floor - 0.5) < 1e-9 ? (floor % 2 === 0 ? floor : floor + 1) : Math.round(value);

  return rounded === 0 ? 0 : rounded;
}

const numberText = (value: number) => String(roundHalfToEven(value));

/** An outline as an SVG path in font units, y upwards: whole numbers, H and V for straight lines, no letter for a line right after a move. */
function pathOf(commands: PathCommand[]): string {
  const parts: string[] = [];
  let last: string | undefined;
  let [lastX, lastY]: (number | undefined)[] = [];
  const point = (x: number, y: number) => `${numberText(x)} ${numberText(y)}`;

  for (const { command, args } of commands) {
    if (command === "moveTo") {
      if (last === "M") parts.pop();

      parts.push(`M${point(args[0], args[1])}`);
      last = "M";
      [lastX, lastY] = args;
    } else if (command === "lineTo") {
      const [x, y] = args;

      if (x === lastX && y === lastY) continue;

      if (x === lastX) {
        parts.push(`V${numberText(y)}`);
        last = "V";
      } else if (y === lastY) {
        parts.push(`H${numberText(x)}`);
        last = "H";
      } else if (last === "M") {
        parts.push(` ${point(x, y)}`);
      } else {
        parts.push(`L${point(x, y)}`);
        last = "L";
      }

      [lastX, lastY] = [x, y];
    } else if (command === "quadraticCurveTo") {
      parts.push(`Q${point(args[0], args[1])} ${point(args[2], args[3])}`);
      last = "Q";
      [lastX, lastY] = [args[2], args[3]];
    } else if (command === "bezierCurveTo") {
      parts.push(`C${point(args[0], args[1])} ${point(args[2], args[3])} ${point(args[4], args[5])}`);
      last = "C";
      [lastX, lastY] = [args[4], args[5]];
    } else {
      parts.push("Z");
      last = "Z";
      [lastX, lastY] = [undefined, undefined];
    }
  }

  return parts.join("");
}

function glyphsCovered(coverage: Coverage): number[] {
  if (coverage.version === 1) return listOf(coverage.glyphs);

  return listOf(coverage.rangeRecords).flatMap(({ start, end }) => Array.from({ length: end - start + 1 }, (_, index) => start + index));
}

function classesOf(definition: ClassDefinition | undefined): Map<number, number> {
  const classes = new Map<number, number>();

  if (!definition) return classes;

  if (definition.version === 1)
    listOf(definition.classValueArray).forEach((value, index) => classes.set(definition.startGlyph! + index, value));
  else
    for (const { start, end, class: value } of listOf(definition.classRangeRecord))
      for (let glyph = start; glyph <= end; glyph++) classes.set(glyph, value);

  return classes;
}

/** Every subtable of the lookups a feature names, extensions opened, with the type it really has. */
function subtablesOf<Subtable>(
  table: LayoutTable<Subtable> | undefined,
  tag: string,
  extensionType: number,
): { type: number; subtable: Subtable }[] {
  if (!table) return [];

  const lookups = listOf(table.lookupList);
  const indexes = [
    ...new Set(
      listOf(table.featureList)
        .filter((record) => record.tag === tag)
        .flatMap((record) => listOf(record.feature.lookupListIndexes)),
    ),
  ].sort((first, second) => first - second);

  return indexes.flatMap((index) =>
    listOf(lookups[index].subTables).map((entry) =>
      lookups[index].lookupType === extensionType
        ? { type: (entry as { lookupType: number }).lookupType, subtable: (entry as { extension: Subtable }).extension }
        : { type: lookups[index].lookupType, subtable: entry as Subtable },
    ),
  );
}

/** The glyph each glyph becomes with tabular figures (the tnum feature). */
function tabularOf(font: Font): Map<number, number> {
  const tabular = new Map<number, number>();

  for (const { type, subtable } of subtablesOf(font.GSUB as unknown as LayoutTable<SingleSubstitution> | undefined, "tnum", 7)) {
    if (type !== 1) continue;

    glyphsCovered(subtable.coverage).forEach((glyph, index) =>
      tabular.set(glyph, subtable.version === 1 ? (glyph + subtable.deltaGlyphID!) & 0xffff : listOf(subtable.substitute)[index]),
    );
  }

  return tabular;
}

/** Horizontal kerning of the kern feature between the glyphs drawn, from pair adjustments of both formats; the first lookup to cover a pair wins. */
function kerningOf(font: Font, drawn: Set<number>): Map<string, number> {
  const kerning = new Map<string, number>();
  const keep = (left: number, right: number, value: number) => {
    if (!kerning.has(`${left},${right}`)) kerning.set(`${left},${right}`, value);
  };

  for (const { type, subtable } of subtablesOf(font.GPOS as unknown as LayoutTable<PairAdjustment> | undefined, "kern", 9)) {
    if (type !== 2) continue;

    const covered = glyphsCovered(subtable.coverage);

    if (subtable.version === 1)
      listOf(subtable.pairSets).forEach((pairSet, index) => {
        if (!drawn.has(covered[index])) return;

        for (const pair of listOf(pairSet))
          if (drawn.has(pair.secondGlyph)) keep(covered[index], pair.secondGlyph, pair.value1?.xAdvance ?? 0);
      });
    else {
      const [leftClasses, rightClasses] = [classesOf(subtable.classDef1), classesOf(subtable.classDef2)];
      const records = listOf(subtable.classRecords);

      for (const left of covered.filter((glyph) => drawn.has(glyph))) {
        const row = listOf(records[leftClasses.get(left) ?? 0]);

        for (const right of drawn) {
          const value = row[rightClasses.get(right) ?? 0]?.value1?.xAdvance ?? 0;

          if (value !== 0) keep(left, right, value);
        }
      }
    }
  }

  return kerning;
}

export interface ReadFont {
  family: string;
  metrics: Omit<GlyphData, "weights">;
  glyphs: WeightGlyphs;
  /** Why the font may not be embedded in a page or drawn into an image, when it says so. */
  embeddingRefused?: string;
}

/** What the SVG renderer needs of one font file: the outline and advance of every character it can draw, the tabular figures, the kerning. */
export function readFont(bytes: Uint8Array): ReadFont {
  const font = create(bytes);
  const characters = CHARACTER_RANGES.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, index) => first + index))
    .filter((codePoint) => font.hasGlyphForCodePoint(codePoint))
    .map((codePoint) => String.fromCodePoint(codePoint))
    .sort();
  const glyphOf = new Map(characters.map((character) => [character, font.glyphForCodePoint(character.codePointAt(0)!)]));
  const tabular = tabularOf(font);
  const characterOf = new Map(characters.map((character) => [glyphOf.get(character)!.id, character]));
  const nameOf = (id: number) => font.getGlyph(id).name;
  const kerning = [...kerningOf(font, new Set(characterOf.keys())).entries()]
    .filter(([, value]) => value !== 0)
    .map(([pair, value]) => ({ pair: pair.split(",").map(Number), value }))
    .sort((first, second) => {
      const [[firstLeft, firstRight], [secondLeft, secondRight]] = [first.pair.map(nameOf), second.pair.map(nameOf)];

      return firstLeft === secondLeft ? (firstRight < secondRight ? -1 : 1) : firstLeft < secondLeft ? -1 : 1;
    });
  const permissions = font["OS/2"]?.fsType;

  return {
    family: font.familyName,
    metrics: { units_per_em: font.unitsPerEm, ascender: font.ascent, descender: font.descent, cap_height: font.capHeight },
    glyphs: {
      glyphs: Object.fromEntries(characters.map((character) => [character, glyphEntry(glyphOf.get(character)!)])),
      tabular: Object.fromEntries(
        characters
          .filter((character) => tabular.has(glyphOf.get(character)!.id))
          .map((character) => [character, glyphEntry(font.getGlyph(tabular.get(glyphOf.get(character)!.id)!))]),
      ),
      kerning: Object.fromEntries(
        kerning.map(({ pair: [left, right], value }) => [characterOf.get(left)! + characterOf.get(right)!, value]),
      ),
    },
    embeddingRefused: permissions?.noEmbedding
      ? "its licence forbids embedding it"
      : permissions?.noSubsetting
        ? "its licence forbids drawing part of it"
        : permissions?.bitmapOnly
          ? "its licence allows embedding only as bitmaps"
          : undefined,
  };
}

const glyphEntry = (glyph: { advanceWidth: number; path: { commands: PathCommand[] } }) => ({
  advance: glyph.advanceWidth,
  path: pathOf(glyph.path.commands),
});

/** A face's glyph data, from its files read by weight; the metrics are those of its heaviest file. */
export function glyphDataOf(weights: [number, ReadFont][]): GlyphData {
  const sorted = [...weights].sort(([first], [second]) => first - second);

  return {
    ...sorted[sorted.length - 1][1].metrics,
    weights: Object.fromEntries(sorted.map(([weight, font]) => [String(weight), font.glyphs])),
  };
}
