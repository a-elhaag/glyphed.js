import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "^", 3 wobble variants. */
export const punctCaret: GlyphEntry = {
  width: 10,
  variants: [
    "M1.5 10 L5 5 L8.5 10",
    "M1.4 10.1 L5.1 4.9 L8.6 9.9",
    "M1.6 9.9 L4.9 5.1 L8.4 10.1",
  ],
};
