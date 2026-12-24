import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "€", 3 wobble variants. */
export const punctEuro: GlyphEntry = {
  width: 12,
  variants: [
    "M11 7 C 7 3 3 7 3 12 C 3 17 7 22 11 17.5 M1 10.5 L8 10.5 M1 14 L7 14",
    "M11.1 6.9 C 6.9 3.1 2.9 6.9 3.1 12.1 C 2.9 17.1 7.1 21.9 11.1 17.4 M0.9 10.6 L8.1 10.4 M0.9 14.1 L7.1 13.9",
    "M10.9 7.1 C 7.1 2.9 3.1 7.1 2.9 11.9 C 3.1 16.9 6.9 22.1 10.9 17.6 M1.1 10.4 L7.9 10.6 M1.1 13.9 L6.9 14.1",
  ],
};
