import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "$", 3 wobble variants. */
export const punctDollar: GlyphEntry = {
  width: 11,
  variants: [
    "M9 7.5 C 8 5.5 2 5.5 2 9 C 2 12 9 11.5 9 15.5 C 9 19 3 19.5 1.5 17 M5.5 3.5 L5.5 21",
    "M9.1 7.4 C 7.9 5.6 1.9 5.4 2.1 9.1 C 1.9 12.1 9.1 11.4 8.9 15.6 C 9.1 19.1 3.1 19.4 1.4 16.9 M5.4 3.4 L5.6 21.1",
    "M8.9 7.6 C 8.1 5.4 2.1 5.6 1.9 8.9 C 2.1 11.9 8.9 11.6 9.1 15.4 C 8.9 18.9 2.9 19.6 1.6 17.1 M5.6 3.6 L5.4 20.9",
  ],
};
