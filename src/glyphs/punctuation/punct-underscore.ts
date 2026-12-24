import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "_", 3 wobble variants. */
export const punctUnderscore: GlyphEntry = {
  width: 11,
  variants: [
    "M1 21 L10 21",
    "M0.9 21.1 L10.1 20.9",
    "M1.1 20.9 L9.9 21.1",
  ],
};
