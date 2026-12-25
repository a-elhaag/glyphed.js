export interface GlyphEntry {
  width: number;
  /** One pen drawing; the hand bends it anew each time it is written. */
  d: string;
}

export type GlyphDatabase = Record<string, GlyphEntry>;

/** { char: [width, path] } → glyphs. */
export const table = (rows: Record<string, [number, string]>): GlyphDatabase =>
  Object.fromEntries(Object.entries(rows).map(([char, [width, d]]) => [char, { width, d }]));
