import type { GlyphDatabase } from "./types.js";
import { mapPoints } from "./vary.js";

/** Accent strokes around x = 0, y = 0, keyed by Unicode combining mark. */
const MARKS: Record<string, string> = {
  "\u0300": "M-1.5 -1 L1 1", // grave
  "\u0301": "M1.5 -1 L-1 1", // acute
  "\u0302": "M-2.2 1 L0 -1 L2.2 1", // circumflex
  "\u0303": "M-2.5 0.5 C -1 -1.5 1 1.5 2.5 -0.5", // tilde
  "\u0306": "M-2 -1 C -1.5 1.5 1.5 1.5 2 -1", // breve
  "\u0308": "M-2 0 L-1.8 0.2 M2 0 L2.2 0.2", // diaeresis
  "\u0307": "M0 0 L0.2 0.2", // dot above
  "\u030A": "M0 -1.3 C -1.8 -1.3 -1.8 1.3 0 1.3 C 1.8 1.3 1.8 -1.3 0 -1.3", // ring
  "\u030C": "M-2.2 -1 L0 1 L2.2 -1", // caron
  "\u0327": "M0 0 C 2 1 1 3 -1.5 2.5", // cedilla, hangs below
  "\u0328": "M0.5 0 C -2 1.5 -1.5 4 1.5 3", // ogonek, hangs below
};

/** Which letters take which marks: German, French, Spanish, Portuguese, Italian, Nordic, Czech, Polish, Greek, and Russian Ё/Й. */
const COMBOS: Record<string, string> = {
  "\u0300": "aeiouAEIOU",
  "\u0301": "aeiouyAEIOUYcnszrCNSZRαεηιουω",
  "\u0302": "aeiouAEIOU",
  "\u0303": "anoANO",
  "\u0306": "ИиaAgG",
  "\u0308": "aeiouyAEIOUYЕеιυΙΥ",
  "\u0307": "zZ",
  "\u030A": "aAuU",
  "\u030C": "cdenrstzCDENRSTZ",
  "\u0327": "cCsS",
  "\u0328": "aeAE",
};

/** Where the ogonek joins each letter: its right foot, or the bottom of the e. */
const OGONEK_AT: Record<string, [number, number]> = { a: [10.75, 20], A: [12.75, 20], e: [6, 20.2], E: [9, 20] };

const shift = (d: string, dx: number, dy: number) => mapPoints(d, (x, y) => [x + dx, y + dy]);

/** Builds precomposed accented glyphs (é, Ü, ñ, ё …) from base letters already in `base`. */
export function accented(base: GlyphDatabase): GlyphDatabase {
  const out: GlyphDatabase = {};
  for (const [mark, letters] of Object.entries(COMBOS)) {
    for (const letter of letters) {
      const char = (letter + mark).normalize("NFC");
      const entry = base[letter];
      if ([...char].length !== 1 || !entry) continue;
      // Below the baseline for cedilla and ogonek; otherwise above the capital or above the x-height.
      const [x, y] =
        mark === "\u0328"
          ? OGONEK_AT[letter]
          : [entry.width / 2 - 0.5, mark === "\u0327" ? 20.5 : letter === letter.toUpperCase() ? 1.5 : 5.5];
      out[char] = {
        width: entry.width,
        variants: entry.variants.map((d) => {
          // An accented i loses its own dot.
          const body = letter === "i" ? d.slice(0, d.lastIndexOf("M")).trim() : d;
          return `${body} ${shift(MARKS[mark], x, y)}`;
        }),
      };
    }
  }
  // ΐ and ΰ carry two marks: the tonos goes between the dots of ϊ and ϋ.
  for (const letter of "ϊϋ") {
    const entry = out[letter];
    if (!entry) continue;
    const tonos = shift("M0.5 -2 L-0.3 0.5", entry.width / 2 - 0.5, 5);
    out[`${letter}\u0301`.normalize("NFC")] = { width: entry.width, variants: entry.variants.map((d) => `${d} ${tonos}`) };
  }
  // Greek capitals take the tonos to their upper left, not on top.
  for (const letter of "ΑΕΗΙΟΥΩ") {
    const entry = base[letter];
    if (!entry) continue;
    out[`${letter}\u0301`.normalize("NFC")] = {
      width: entry.width + 3,
      variants: entry.variants.map((d) => `M2.5 3 L1.2 7 ${shift(d, 3, 0)}`),
    };
  }
  return out;
}
