import { fontStackOf, type Glyph, type GlyphData, type TextStyle, type Theme } from "../themes/theme.js";

/** Text made safe inside an SVG attribute or element. */
export const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const MISSING_CHARACTER = "?";
const ELLIPSIS = "…";
/** The width in px of the background drawn around text that sits over lines, so that no line strikes it through. */
const HALO_WIDTH = 3;

const weightsIn = (glyphs: GlyphData) => Object.keys(glyphs.weights).map(Number);

/**
 * The weight a browser draws when the face lacks the one asked for: between 400 and 500, the next heavier
 * up to 500, then lighter ones, then heavier; below 400, lighter first; above 500, heavier first.
 */
export function nearestWeight(available: number[], wanted: number): number {
  if (available.includes(wanted)) return wanted;

  const lighter = available.filter((weight) => weight < wanted).sort((first, second) => second - first);
  const heavier = available.filter((weight) => weight > wanted).sort((first, second) => first - second);

  if (wanted >= 400 && wanted <= 500) {
    const upToMedium = heavier.filter((weight) => weight <= 500);

    return [...upToMedium, ...lighter, ...heavier.filter((weight) => weight > 500)][0];
  }

  return (wanted < 400 ? [...lighter, ...heavier] : [...heavier, ...lighter])[0];
}

/**
 * Draws text as paths with the theme's faces, so a standalone SVG looks the
 * same on every device. Each glyph is defined once in <defs> and reused.
 */
export class SvgTextRenderer {
  private readonly glyphDefinitions = new Map<string, string>();
  private readonly missingCharacters = new Set<string>();
  /** Real text, for an SVG inside a page that loads the same font: lighter, selectable, read by search engines. */
  private readonly realText: boolean;
  private readonly fonts: Theme["fonts"];
  private readonly weights: { text: number[]; mono: number[] };
  private readonly capHeightRatio: number;
  /** The theme's text styles, for the plots, the chart images and the card. */
  readonly styles: Theme["text"];

  constructor(theme: Theme, options: { realText?: boolean } = {}) {
    this.realText = options.realText === true;
    this.fonts = theme.fonts;
    this.styles = theme.text;
    this.weights = { text: weightsIn(theme.fonts.text.glyphs), mono: weightsIn(theme.fonts.mono.glyphs) };
    this.capHeightRatio = theme.fonts.text.glyphs.cap_height / theme.fonts.text.glyphs.units_per_em;
  }

  /** A label, an axis title or a verdict tag as the theme sets them: in capitals, or as written. */
  asLabel(label: string): string {
    return this.styles.page.labels.capitals ? label.toUpperCase() : label;
  }

  /** The height of a capital letter of the text face at this size, to centre a line on a mark. */
  capHeight(size: number): number {
    return size * this.capHeightRatio;
  }

  private faceOf(style: TextStyle): GlyphData {
    return style.mono ? this.fonts.mono.glyphs : this.fonts.text.glyphs;
  }

  /** The weight drawn: the one asked for, or the nearest the face has, as a browser chooses it (CSS Fonts, font matching). */
  private weightOf(style: TextStyle): number {
    return nearestWeight(style.mono ? this.weights.mono : this.weights.text, style.weight);
  }

  private glyphFor(character: string, style: TextStyle): { key: string; glyph: Glyph } {
    const weight = this.weightOf(style);
    const weightData = this.faceOf(style).weights[String(weight)];
    const face = style.mono ? "m" : "";
    const tabularGlyph = style.tabular ? weightData.tabular[character] : undefined;

    if (tabularGlyph) return { key: `${face}${weight}t${character.codePointAt(0)}`, glyph: tabularGlyph };

    const glyph = weightData.glyphs[character];

    if (glyph) return { key: `${face}${weight}-${character.codePointAt(0)}`, glyph };

    this.missingCharacters.add(character);

    return this.glyphFor(MISSING_CHARACTER, style);
  }

  private kerningBetween(left: string, right: string, style: TextStyle): number {
    return this.faceOf(style).weights[String(this.weightOf(style))].kerning[left + right] ?? 0;
  }

  measure(text: string, style: TextStyle): number {
    const characters = [...text];
    const face = this.faceOf(style);
    let widthInFontUnits = 0;

    const trackingInFontUnits = (style.tracking ?? 0) * face.units_per_em;

    characters.forEach((character, index) => {
      widthInFontUnits += this.glyphFor(character, style).glyph.advance;

      if (index > 0)
        widthInFontUnits += trackingInFontUnits + (style.tabular ? 0 : this.kerningBetween(characters[index - 1], character, style));
    });

    return (widthInFontUnits * style.size) / face.units_per_em;
  }

  /** Splits text into lines no wider than maxWidth, breaking between words. */
  wrap(text: string, style: TextStyle, maxWidth: number): string[] {
    const lines: string[] = [];
    let currentLine = "";

    for (const word of text.split(/\s+/).filter(Boolean)) {
      const candidateLine = currentLine ? `${currentLine} ${word}` : word;

      if (currentLine && this.measure(candidateLine, style) > maxWidth) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = candidateLine;
      }
    }

    if (currentLine) lines.push(currentLine);

    return lines;
  }

  /** Joins parts with a separator into lines no wider than maxWidth, breaking only between parts unless one alone is too wide. */
  wrapParts(parts: string[], style: TextStyle, maxWidth: number, separator = " · "): string[] {
    const lines: string[] = [];
    let currentLine = "";

    for (const part of parts) {
      const candidateLine = currentLine ? `${currentLine}${separator}${part}` : part;

      if (this.measure(candidateLine, style) <= maxWidth) currentLine = candidateLine;
      else {
        if (currentLine) lines.push(currentLine);

        const pieces = this.wrap(part, style, maxWidth);

        lines.push(...pieces.slice(0, -1));
        currentLine = pieces[pieces.length - 1] ?? "";
      }
    }

    if (currentLine) lines.push(currentLine);

    return lines;
  }

  /** Shortens text with an ellipsis until it fits; used only for names, never for numbers. */
  fit(text: string, style: TextStyle, maxWidth: number): string {
    if (this.measure(text, style) <= maxWidth) return text;

    let shortened = [...text];

    while (shortened.length > 1 && this.measure(`${shortened.join("").trimEnd()}${ELLIPSIS}`, style) > maxWidth)
      shortened = shortened.slice(0, -1);

    return `${shortened.join("").trimEnd()}${ELLIPSIS}`;
  }

  /**
   * One line of text whose baseline starts at (x, y), or ends there when
   * anchored at the end. Returns the SVG of its glyphs.
   */
  draw(text: string, x: number, y: number, style: TextStyle & { fill: string; anchor?: "start" | "end"; halo?: string }): string {
    if (this.realText) return this.textElement(text, x, y, style);

    const scale = style.size / this.faceOf(style).units_per_em;
    const characters = [...text];
    let penInFontUnits = 0;
    const placements: string[] = [];
    const startX = style.anchor === "end" ? x - this.measure(text, style) : x;

    const trackingInFontUnits = (style.tracking ?? 0) * this.faceOf(style).units_per_em;

    characters.forEach((character, index) => {
      if (index > 0)
        penInFontUnits += trackingInFontUnits + (style.tabular ? 0 : this.kerningBetween(characters[index - 1], character, style));

      const { key, glyph } = this.glyphFor(character, style);

      if (glyph.path) {
        this.glyphDefinitions.set(key, glyph.path);
        placements.push(`<use href="#g${key}" x="${round(penInFontUnits)}"/>`);
      }

      penInFontUnits += glyph.advance;
    });

    if (placements.length === 0) return "";

    const transform = `translate(${round(startX)} ${round(y)}) scale(${round(scale, 6)} ${round(-scale, 6)})`;

    const halo = style.halo
      ? ` stroke="${style.halo}" stroke-width="${round(HALO_WIDTH / scale)}" stroke-linejoin="round" paint-order="stroke"`
      : "";

    return `<g fill="${style.fill}"${halo} transform="${transform}">${placements.join("")}</g>`;
  }

  private textElement(
    text: string,
    x: number,
    y: number,
    style: TextStyle & { fill: string; anchor?: "start" | "end"; halo?: string },
  ): string {
    if (text === "") return "";

    const attributes = [
      `x="${round(x)}"`,
      `y="${round(y)}"`,
      style.mono ? `font-family='${fontStackOf(this.fonts.mono)}'` : "",
      `font-size="${style.size}"`,
      `font-weight="${style.weight}"`,
      `fill="${style.fill}"`,
      style.anchor === "end" ? 'text-anchor="end"' : "",
      style.tracking ? `letter-spacing="${round(style.tracking * style.size, 2)}"` : "",
      style.tabular && !style.mono ? 'style="font-variant-numeric:tabular-nums"' : "",
      style.halo ? `stroke="${style.halo}" stroke-width="${HALO_WIDTH}" stroke-linejoin="round" paint-order="stroke"` : "",
    ].filter(Boolean);
    const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    return `<text ${attributes.join(" ")}>${escaped}</text>`;
  }

  /** The <defs> holding every glyph drawn so far, in font units with the y axis pointing up. */
  definitions(): string {
    const paths = [...this.glyphDefinitions.entries()]
      .sort(([first], [second]) => (first < second ? -1 : 1))
      .map(([key, path]) => `<path id="g${key}" d="${path}"/>`);

    return paths.length > 0 ? `<defs>${paths.join("")}</defs>` : "";
  }

  charactersWithoutGlyph(): string[] {
    return [...this.missingCharacters];
  }
}

function round(value: number, decimals = 1): string {
  const factor = 10 ** decimals;

  return String(Math.round(value * factor) / factor);
}
