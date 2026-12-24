import type { GlyphDatabase } from "./types.js";
export type { GlyphEntry, GlyphDatabase } from "./types.js";

import { punctPeriod } from "./punctuation/punct-period.js";
import { punctComma } from "./punctuation/punct-comma.js";
import { punctExclamation } from "./punctuation/punct-exclamation.js";
import { punctQuestion } from "./punctuation/punct-question.js";
import { punctApostrophe } from "./punctuation/punct-apostrophe.js";
import { punctHyphen } from "./punctuation/punct-hyphen.js";
import { punctAmpersand } from "./punctuation/punct-ampersand.js";
import { punctParenOpen } from "./punctuation/punct-paren-open.js";
import { punctParenClose } from "./punctuation/punct-paren-close.js";
import { punctEmDash } from "./punctuation/punct-em-dash.js";
import { punctQuote } from "./punctuation/punct-quote.js";
import { punctBacktick } from "./punctuation/punct-backtick.js";
import { punctBraceOpen } from "./punctuation/punct-brace-open.js";
import { punctBraceClose } from "./punctuation/punct-brace-close.js";
import { punctBracketOpen } from "./punctuation/punct-bracket-open.js";
import { punctBracketClose } from "./punctuation/punct-bracket-close.js";
import { punctAsterisk } from "./punctuation/punct-asterisk.js";
import { punctEquals } from "./punctuation/punct-equals.js";
import { punctPlus } from "./punctuation/punct-plus.js";
import { punctAt } from "./punctuation/punct-at.js";
import { punctColon } from "./punctuation/punct-colon.js";
import { punctHash } from "./punctuation/punct-hash.js";
import { punctDollar } from "./punctuation/punct-dollar.js";
import { punctPercent } from "./punctuation/punct-percent.js";
import { punctSlash } from "./punctuation/punct-slash.js";
import { punctBackslash } from "./punctuation/punct-backslash.js";
import { punctSemicolon } from "./punctuation/punct-semicolon.js";
import { punctLessThan } from "./punctuation/punct-less-than.js";
import { punctGreaterThan } from "./punctuation/punct-greater-than.js";
import { punctCaret } from "./punctuation/punct-caret.js";
import { punctUnderscore } from "./punctuation/punct-underscore.js";
import { punctPipe } from "./punctuation/punct-pipe.js";
import { punctTilde } from "./punctuation/punct-tilde.js";
import { punctEuro } from "./punctuation/punct-euro.js";
import { cyrillic } from "./cyrillic.js";
import { greek } from "./greek.js";
import { arabicDigits } from "./arabic-digits.js";
import { latinExtra } from "./latin-extra.js";
import { accented } from "./accents.js";
import { space } from "./space.js";
import { rounded } from "./rounded.js";

const drawn: GlyphDatabase = {
  " ": space,
  ...rounded,
  ".": punctPeriod,
  ",": punctComma,
  "!": punctExclamation,
  "?": punctQuestion,
  "'": punctApostrophe,
  "-": punctHyphen,
  "&": punctAmpersand,
  "(": punctParenOpen,
  ")": punctParenClose,
  "—": punctEmDash,
  '"': punctQuote,
  "`": punctBacktick,
  "{": punctBraceOpen,
  "}": punctBraceClose,
  "[": punctBracketOpen,
  "]": punctBracketClose,
  "*": punctAsterisk,
  "=": punctEquals,
  "+": punctPlus,
  "@": punctAt,
  ":": punctColon,
  "#": punctHash,
  "$": punctDollar,
  "%": punctPercent,
  "/": punctSlash,
  "\\": punctBackslash,
  ";": punctSemicolon,
  "<": punctLessThan,
  ">": punctGreaterThan,
  "^": punctCaret,
  "_": punctUnderscore,
  "|": punctPipe,
  "~": punctTilde,
  "€": punctEuro,
};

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
