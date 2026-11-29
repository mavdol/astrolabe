/** The part of fontkit 3 that the glyph extraction reads; the package ships no types of its own. */
declare module "fontkit" {
  export interface PathCommand {
    command: "moveTo" | "lineTo" | "quadraticCurveTo" | "bezierCurveTo" | "closePath";
    args: number[];
  }

  export interface Glyph {
    id: number;
    name: string;
    advanceWidth: number;
    path: { commands: PathCommand[] };
  }

  /** An OpenType layout table, read lazily: every list is a plain array or has toArray(). */
  export type LayoutTable = Record<string, unknown>;

  export interface Font {
    type: string;
    familyName: string;
    unitsPerEm: number;
    ascent: number;
    descent: number;
    capHeight: number;
    hasGlyphForCodePoint(codePoint: number): boolean;
    glyphForCodePoint(codePoint: number): Glyph;
    getGlyph(id: number): Glyph;
    GSUB?: LayoutTable;
    GPOS?: LayoutTable;
    /** The embedding permissions the font declares. */
    "OS/2"?: { fsType: { noEmbedding: boolean; viewOnly: boolean; editable: boolean; noSubsetting: boolean; bitmapOnly: boolean } };
  }

  export function create(buffer: Uint8Array): Font;
}
