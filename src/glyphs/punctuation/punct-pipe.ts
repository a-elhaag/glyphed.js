import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "|", 3 wobble variants. */
export const punctPipe: GlyphEntry = {
  width: 6,
  variants: [
    "M3 4 L3 21",
    "M2.9 3.9 L3.1 21.1",
    "M3.1 4.1 L2.9 20.9",
  ],
};
