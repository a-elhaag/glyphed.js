import { threeVariants } from "./vary.js";
import type { GlyphDatabase } from "./types.js";

/** Arabic-Indic digits ٠-٩ and ٪. They are not in ARABIC_CHARS, so they lay out left to right like any number. */
const arabicIndic = threeVariants({
  "٠": [8, "M3.5 12 L5 13.5 L3.5 15 L2 13.5 L3.5 12"],
  "١": [8, "M3 5 C 4 8 4.5 12 4.5 20"],
  "٢": [11, "M1.5 5 C 2 9.5 5 10.5 9 7 M2.8 8.8 C 4 12 4.5 15 4.5 20"],
  "٣": [13, "M1.5 5 C 1.5 9.5 5 10 6 6 C 6.5 10 9.5 10.5 11 5.5 M2 8 C 3.5 12 4 15 4 20"],
  "٤": [11, "M8.5 5.5 C 6 4.5 2.5 6 2.5 9 C 2.5 12 6 12.5 8 12 C 4 12.5 2 14.5 2 17 C 2 20 6 20.5 9 19"],
  "٥": [12, "M5.5 7 C 3 9.5 1 13 1.5 16 C 2 20 9 20 9.5 16 C 10 13 8 9.5 5.5 7"],
  "٦": [11, "M1.5 6.5 C 4 6.5 6 6 9 5 L9 20"],
  "٧": [13, "M1 5 L6 20 L11 5"],
  "٨": [13, "M1 20 L6 5 L11 20"],
  "٩": [11, "M8.5 10 C 6.5 12 2 12 2 8.5 C 2 4.5 8 3.5 8.5 8 L8.5 20"],
  "٪": [12, "M9 5 L2 20 M3 6.5 L4 7.5 L3 8.5 L2 7.5 L3 6.5 M8 16.5 L9 17.5 L8 18.5 L7 17.5 L8 16.5"],
});

/** Persian ۰-۹: only four, five and six are shaped differently. */
export const arabicDigits: GlyphDatabase = {
  ...arabicIndic,
  ...Object.fromEntries([..."۰۱۲۳۷۸۹"].map((c) => [c, arabicIndic[String.fromCharCode(c.charCodeAt(0) - 0x90)]])),
  ...threeVariants({
    "۴": [11, "M8.5 5 C 5.5 4.5 3.5 6 4.5 8 C 5 9.5 7 10 8.5 9.5 M8.5 9.5 C 5 8.5 2 10 2.5 12.5 C 3 14.5 6 14 8 13 M2.5 12.5 L3 20"],
    "۵": [12, "M5.5 6 C 3 9 1 13 1.5 16.5 C 2 20 5 20 5.5 16 C 6 20 9 20 9.5 16.5 C 10 13 8 9 5.5 6"],
    "۶": [11, "M8.5 6.5 C 7 4 2.5 4.5 2.5 8 C 2.5 11.5 7 11.5 9 9 C 8 13 5 17 1.5 20"],
  }),
};
