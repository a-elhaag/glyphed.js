import type { GlyphDatabase } from "./types.js";
export type { GlyphEntry, GlyphDatabase } from "./types.js";

import { cyrillic } from "./cyrillic.js";
import { greek } from "./greek.js";
import { arabicDigits } from "./arabic-digits.js";
import { latinExtra } from "./latin-extra.js";
import { accented } from "./accents.js";
import { punctuation } from "./punctuation.js";
import { rounded } from "./rounded.js";

const drawn: GlyphDatabase = { ...rounded, ...punctuation };

const scripts: GlyphDatabase = { ...drawn, ...latinExtra, ...cyrillic, ...greek, ...arabicDigits };

/** Cyrillic and Greek letters shaped like an already drawn one reuse its drawing. */
const LOOKALIKES: Record<string, string> = {
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X",
  а: "a", е: "e", о: "o", р: "p", с: "c", у: "y", х: "x",
  Α: "A", Β: "B", Γ: "Г", Ε: "E", Ζ: "Z", Η: "H", Ι: "I", Κ: "K", Μ: "M", Ν: "N",
  Ο: "O", Π: "П", Ρ: "P", Τ: "T", Υ: "Y", Φ: "Ф", Χ: "X",
  κ: "к", ν: "v", ο: "o",
};

const letters: GlyphDatabase = {
  ...scripts,
  ...Object.fromEntries(Object.entries(LOOKALIKES).map(([alias, source]) => [alias, scripts[source]])),
};

export const glyphs: GlyphDatabase = { ...letters, ...accented(letters) };
