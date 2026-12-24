import type { GlyphEntry } from "../types.js";

/** Real hand-drawn glyph: "#", 3 wobble variants. */
export const punctHash: GlyphEntry = {
  width: 12,
  variants: [
    "M5 6 L3.5 19 M9.5 6 L8 19 M2 10 L11 10 M1 15 L10 15",
    "M5.1 5.9 L3.4 19.1 M9.6 6.1 L7.9 18.9 M1.9 10.1 L11.1 9.9 M0.9 14.9 L10.1 15.1",
    "M4.9 6.1 L3.6 18.9 M9.4 5.9 L8.1 19.1 M2.1 9.9 L10.9 10.1 M1.1 15.1 L9.9 14.9",
  ],
};
