import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: ";", 3 wobble variants. */
export const punctSemicolon: GlyphEntry = {
  width: 6,
  variants: [
    "M3.5 9.5 L3.7 9.7 M4 17.5 C 4 19 2.8 20.5 1.8 21",
    "M3.4 9.4 L3.6 9.7 M4.1 17.4 C 4.1 19.1 2.7 20.5 1.7 21.1",
    "M3.6 9.6 L3.4 9.8 M3.9 17.6 C 3.9 19 2.9 20.4 1.9 20.9",
  ],
};
