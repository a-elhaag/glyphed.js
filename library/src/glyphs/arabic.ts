/**
 * Joined handwritten Arabic. One drawing per letter shape, pen moving right to left.
 *
 * Joining rule: the baseline is y = 17. A shape that connects to the letter before it starts at
 * (width, 17); one that connects to the letter after it ends at (0, 17). Those two points are never
 * wobbled, so neighbours always meet, however differently the rest of each letter comes out.
 */
export type Form = "iso" | "fin" | "ini" | "med";

interface Shape {
  w: number;
  d: string;
  /** Where dots go: x, y above, y below. */
  at: [number, number, number];
}

/** Letters that share a body: [width, path, dot x, y above, y below] for iso, fin, ini, med. */
type Raw = [number, string, number?, number?, number?];
const body = (...forms: Raw[]): Partial<Record<Form, Shape>> =>
  Object.fromEntries(
    forms.map(([w, d, x = w / 2, above = 9, below = 21], i) => [["iso", "fin", "ini", "med"][i], { w, d, at: [x, above, below] }]),
  );

const toothIni: Raw = [6, "M4.5 12.5 C 5 15.5 4 17 0 17", 3.5, 8.5, 21];
const toothMed: Raw = [6, "M6 17 C 4.5 17 3.5 16 3 12.5 C 3 16 2 17 0 17", 3, 8.5, 21];

const BEH = body(
  [14, "M13 13 C 14 18 11 18 7 18 C 3 18 0.5 17 1.5 13", 7, 11.5, 21.5],
  [15, "M15 17 C 14 17 13 16 13 13.5 C 13 17 11 18 7 18 C 3 18 0.5 17 1.5 13", 7, 11.5, 21.5],
  toothIni,
  toothMed,
);
const NOON = body(
  [12, "M10.5 13 C 12 19 9 22 6 22 C 3 22 1 19.5 2 14", 6, 12],
  [13, "M13 17 L11 17 C 11 21 9 22 6.5 22 C 3 22 1.5 19.5 2.5 14.5", 6.5, 12],
  toothIni,
  toothMed,
);
const YEH = body(
  [14, "M12.5 12 C 10 10.5 7 12 8 14 C 9 16 12.5 16 12.5 18.5 C 12.5 22 3 23 1.5 20 C 1 18.5 1.5 17 2 16", 7, 7, 23],
  [14, "M14 17 C 11 16.5 8 14.5 8.5 16.5 C 9 18 12 18 11.5 20 C 10 23 2.5 23 1.5 20 C 1 18.5 1.5 17 2 16", 6, 11, 23],
  toothIni,
  toothMed,
);
const HAH = body(
  [12, "M2 11 C 5 9 8 12 11 11 C 6 12 2 15 2 18 C 2 22 7 23 11 21.5", 6.5, 7, 18],
  [13, "M13 17 L10 17 C 9 14 5 11 2.5 11.5 M10 17 C 5 15 2 18 2.5 20 C 3.5 23 8 23 11 21.5", 6, 7.5, 19.5],
  [11, "M2 11.5 C 5 9.5 7 13 10 12 C 8 14 5 17 0 17", 5.5, 7, 21],
  [11, "M11 17 L0 17 M7.5 17 C 6 14 4 12 2 12 C 5 10 7 13 10 12", 5.5, 7.5, 21],
);
const DAL = body(
  [9, "M4 9.5 C 6 11 8 14 7 16.5 C 5.5 17.8 3 17.5 1.5 16.5", 4, 6],
  [10, "M10 17 L7 17 M4 10 C 5.5 12 8 15 7 17 C 5 17.8 3 17.5 1.5 16.5", 4, 6.5],
);
const REH = body(
  [8, "M6.5 14 C 7.5 18 5 21.5 1 22.5", 5.5, 10],
  [8, "M8 17 C 7 17 6 16 6 14 C 7 19 5 22 1 22.5", 5.5, 10],
);
const SEEN = body(
  [20, "M19 14 C 19.5 18 15.5 18 15 14.5 C 15 18 11 18 11 14.5 C 11 17 10 17 9.5 17 C 10 23 1 23 2 15.5", 14.5, 10],
  [21, "M21 17 C 19 17 18 16 18 14.5 C 18 18 14 18 14 14.5 C 14 18 11 18 10 16 C 10.5 23 1 23 2 15.5", 15, 10],
  [12, "M11 13 C 11.5 18 7.5 18 7.5 13.5 C 7.5 18 4 18 4 13.5 C 4 16.5 3 17 0 17", 7.5, 9],
  [13, "M13 17 C 11 17 10.5 16 10.5 13.5 C 10.5 18 7 18 7 13.5 C 7 18 4 18 4 13.5 C 4 16.5 3 17 0 17", 7, 9],
);
const SAD = body(
  [20, "M10 17 C 12 14 15 11 17.5 11.5 C 20 12.5 19 16 16 17 C 13 17.5 11 17.3 10 17 L9.5 13.5 M10 17 C 10 23 1 23 2 15.5", 15, 8],
  [21, "M21 17 C 19 17.3 14 17.3 11 17 C 13 14 16 11 18.5 11.5 C 20.5 12.5 20 16.5 17 17 M11 17 L10.5 13.5 M11 17 C 11 23 1.5 23 2.5 15.5", 16, 8],
  [13, "M3 13.5 L3 17 C 5 14 8 11 10.5 11.5 C 13 12.5 12 16 9 17 C 6 17.5 4 17 0 17", 8.5, 8],
  [14, "M14 17 L4 17 C 6 14 9 11 11.5 11.5 C 14 12.5 13 16 10 17 M4 17 L3.5 13.5 M4 17 L0 17", 9.5, 8],
);
const TAH = body(
  [14, "M1 17 L8 17 C 12 16.5 13.5 12.5 10.5 11.5 C 8 11 4 14 2 17 M4.5 3.5 L4.5 15", 9, 7.5],
  [15, "M15 17 L2 17 C 4 14 9 11 11 11.5 C 14 12.5 13 16.5 9 17 M4.5 3.5 L4.5 15", 10, 7.5],
  [13, "M4.5 3.5 L4.5 15 M3 17 C 5 14 8 11 10.5 11.5 C 13 12.5 12 16 8 17 L0 17", 9, 7.5],
  [14, "M14 17 L0 17 M3 17 C 5 14 9 11 11 11.5 C 13.5 12.5 12.5 16 9 17 M4.5 3.5 L4.5 15", 9.5, 7.5],
);
const AIN = body(
  [11, "M9 9.5 C 6 8 3.5 10 5 12 C 6 13.5 8.5 13 9.5 12.5 C 3 14 1 17 2 20 C 3 23 7 23 10 21.5", 6.5, 5.5],
  [12, "M12 17 L9 17 L6 13 C 8 12 10 12 11.5 13 L9 17 C 4 17 1.5 19.5 3 21.5 C 4.5 23.5 8 23 11 21.5", 8.5, 8.5],
  [10, "M9 11 C 6 9.5 3 11 3.5 13.5 C 4 16 6 16.5 8 16 C 6 17 3 17 0 17", 6, 6.5],
  [9, "M9 17 L5 17 L2 13 C 3.5 12 6 12 7.5 13 L4.5 17 L0 17", 4.8, 8.5],
);
const FEH_INI: Raw = [8, "M5 16.5 C 2 15 2 10 5 10 C 8 10 7.5 15 5 16.5 C 4 17 2 17 0 17", 5, 6.5];
const FEH_MED: Raw = [9, "M9 17 L5 17 C 1.5 16 1.5 11 4.5 11 C 7.5 11 7.5 16 5 17 L0 17", 4.5, 7.5];
const FEH = body(
  [15, "M12 14 C 9 14 9 9 12 9 C 14.5 9.5 14 13 13 16 C 12 18 9 18 6 18 C 3 18 0.5 17 1.5 13.5", 11.5, 5.5],
  [16, "M16 17 L13 16.5 C 9.5 15 9 9.5 12 9.5 C 15 9.5 14.5 14 13 16.5 C 11 18 9 18 6 18 C 3 18 0.5 17 1.5 13.5", 11.5, 6],
  FEH_INI,
  FEH_MED,
);
const QAF = body(
  [13, "M10.5 16 C 7 16 7 10.5 10 11 C 12.5 11.5 12 15 11.5 17 C 11 23 1 23 2 15", 9.5, 7],
  [14, "M14 17 L11 16.5 C 8 15.5 7.5 11 10.5 11 C 13 11 13 15 11.5 17 C 10 23 1 23 2 15.5", 10, 7],
  FEH_INI,
  FEH_MED,
);
const KAF = body(
  [13, "M11 4 L11 14 C 11 17 9 18 6 18 C 2.5 18 1 16 2 12.5 M7.5 10 C 5 10 5 12 6.5 12.5 C 8 13 7.5 15 5 15"],
  [14, "M14 17 L12 17 L11.5 4 M12 17 C 10 18.5 3 19 2 16.5 C 1.5 15 1.5 13.5 2 12.5 M8 10 C 5.5 10 5.5 12 7 12.5 C 8.5 13 8 15 5.5 15"],
  [11, "M10 3.5 L3.5 9 C 6 10.5 10 13 8 16 C 7 17 4 17 0 17"],
  [11, "M11 17 L8 17 C 10 14 6 11 3.5 9.5 L10 4 M8 17 L0 17"],
);
const LAM = body(
  [11, "M9.5 3.5 L9.5 17 C 9.5 23 1 23 1.5 16"],
  [12, "M12 17 L10 17 L10 3.5 M10 17 C 10 23 1.5 23 2 16"],
  [5, "M3 3.5 L3 14.5 C 3 16.5 2 17 0 17"],
  [6, "M6 17 L3.5 17 L3.5 3.5 M3.5 17 L0 17"],
);
const MEEM = body(
  [10, "M7 17 C 3.5 17 4 11.5 7 12 C 9.5 12.5 9.5 17 7 17 C 5 17 2 16.5 2 19 L2 23.5"],
  [11, "M11 17 C 10 13 5 11.5 4.5 14.5 C 4 18 9 18 9 15 M4.5 16 C 2.5 17 2 19 2 23.5"],
  [8, "M6.5 17 C 2.5 17 2.5 12 5.5 12 C 8 12 8.5 17 5 17 L0 17"],
  [9, "M9 17 C 8 17 7 16 6 15 C 4 13.5 2 15 3 17 C 4 19 6.5 18.5 6 16.5 M3 17 L0 17"],
);
const HEH = body(
  [9, "M5.5 11 C 1 13 0.5 17 4 17 C 8 17 8.5 12 4 11.5", 4.5, 7.5],
  [10, "M10 17 L7.5 17 C 7.5 14 6 11 4 12 C 1 13.5 2 17.5 5 17.5 C 6.5 17.5 7.5 17 7.5 17", 4.5, 8],
  [11, "M3.5 9 C 8 9.5 11.5 13 9.5 16 C 8 18 3 17.8 2.5 15 C 2.2 12.5 6.5 12 6.8 14.5 C 7 16.5 5 17 0 17"],
  [9, "M9 17 L4.5 17 C 8 15 7 11.5 5 12 C 3 12.5 3.5 15.5 4.5 17 C 7 19 6 22 4 21.5 C 2 21 2.5 18 4.5 17 L0 17"],
);
const ALEF = body([5, "M2.5 3.5 L2.5 17"], [6, "M6 17 L3 17 L2.5 3.5"]);
/** Shorter alef that leaves room for hamza or madda. */
const SHORT_ALEF = body([5, "M2.5 7.5 L2.5 17", 2.6, 3], [6, "M6 17 L3 17 L2.5 7.5", 2.6, 3]);
const WAW = body(
  [10, "M8 17 C 4.5 17 4.5 11.5 7.5 12 C 10 12.5 9 18 7 20 C 5.5 21.5 3.5 22.5 1 22.5", 6.5, 8],
  [11, "M11 17 L8 16.5 C 5 15.5 5 11.5 8 12 C 10.5 12.5 9.5 18 7.5 20 C 6 21.5 4 22.5 1.5 22.5", 7, 8],
);
const LAM_ALEF = body(
  [11, "M9 3.5 C 8 8 6 13 4 16.5 C 4 18 8 18 7 16 C 6 13 3.5 8 2 3.5", 5.5, 3, 21],
  [12, "M12 17 L9 17 C 7 13 4 7 3 3.5 M9 17 C 8 18.5 4 18.5 4 16.5 C 5 12 8 7 9 3.5", 5.5, 3, 21],
);
/** Its alef is shorter, to leave room for hamza or madda. */
const SHORT_LAM_ALEF = body(
  [11, "M9 3.5 C 8 8 6 13 4 16.5 C 4 18 8 18 7 16 C 6 13 4.5 10 3.2 7.5", 3.2],
  [12, "M12 17 L9 17 C 7 13 5.5 10.5 4.2 7.5 M9 17 C 8 18.5 4 18.5 4 16.5 C 5 12 8 7 9 3.5", 3.3],
);
const HAMZA_BODY = body([9, "M7 11 C 4 9.5 2 12 4 13.5 L7 13.5 L2 16"]);
const TATWEEL = body([4, "M4 17 L0 17"], [4, "M4 17 L0 17"], [4, "M4 17 L0 17"], [4, "M4 17 L0 17"]);
const COMMA = body([6, "M2 13 C 1 15 2 17 4.5 17"]);
const SEMICOLON = body([6, "M2 10 C 1 12 2 14 4.5 14 M3 18 L3.2 18.2"]);
const QUESTION = body([10, "M8 7 C 7 3.5 2 4 2 7.5 C 2 10 5 10.5 5 13 M5 17 L5.2 17.2"]);

type Mark = [dx: number, side: "above" | "below"][];
const ONE_UP: Mark = [[0, "above"]];
const TWO_UP: Mark = [[-1.6, "above"], [1.6, "above"]];
const ONE_DOWN: Mark = [[0, "below"]];
const TWO_DOWN: Mark = [[-1.6, "below"], [1.6, "below"]];

interface Sign {
  /** Drawn around 0,0. */
  d: string;
  /** From its middle to its edge nearest the letter. */
  half: number;
  side: "above" | "below";
}

interface Letter {
  forms: Partial<Record<Form, Shape>>;
  dots?: Mark;
  /** Three dots: extra strokes placed at the dot anchor. */
  extra?: (at: Shape["at"]) => string;
  /** Hamza or madda, kept clear of the letter's ink. */
  sign?: Sign;
}

const dot = (x: number, y: number) => `M${x} ${y} L${x + 0.2} ${y + 0.2}`;
const threeDots = ([x, y]: Shape["at"]) => `${dot(x - 1.6, y)} ${dot(x + 1.6, y)} ${dot(x, y - 2.5)}`;
const HAMZA = { d: "M2 -2 C -0.4 -3.2 -2 -1.2 -0.4 0 L2 0 L-2 2", half: 2.3 };
const hamzaAbove: Sign = { ...HAMZA, side: "above" };
const hamzaBelow: Sign = { ...HAMZA, side: "below" };
const madda: Sign = { d: "M-2.6 0.6 C -1 -1.6 1 1.6 2.6 -0.6", half: 0.7, side: "above" };

const LETTERS: Record<string, Letter> = {
  ء: { forms: HAMZA_BODY },
  آ: { forms: SHORT_ALEF, sign: madda },
  أ: { forms: SHORT_ALEF, sign: hamzaAbove },
  ؤ: { forms: WAW, sign: hamzaAbove },
  إ: { forms: SHORT_ALEF, sign: hamzaBelow },
  ئ: { forms: YEH, sign: hamzaAbove },
  ا: { forms: ALEF },
  ب: { forms: BEH, dots: ONE_DOWN },
  ة: { forms: HEH_END(), dots: TWO_UP },
  ت: { forms: BEH, dots: TWO_UP },
  ث: { forms: BEH, extra: threeDots },
  ج: { forms: HAH, dots: ONE_DOWN },
  ح: { forms: HAH },
  خ: { forms: HAH, dots: ONE_UP },
  د: { forms: DAL },
  ذ: { forms: DAL, dots: ONE_UP },
  ر: { forms: REH },
  ز: { forms: REH, dots: ONE_UP },
  س: { forms: SEEN },
  ش: { forms: SEEN, extra: threeDots },
  ص: { forms: SAD },
  ض: { forms: SAD, dots: ONE_UP },
  ط: { forms: TAH },
  ظ: { forms: TAH, dots: ONE_UP },
  ع: { forms: AIN },
  غ: { forms: AIN, dots: ONE_UP },
  ـ: { forms: TATWEEL },
  ف: { forms: FEH, dots: ONE_UP },
  ق: { forms: QAF, dots: TWO_UP },
  ك: { forms: KAF },
  ل: { forms: LAM },
  م: { forms: MEEM },
  ن: { forms: NOON, dots: ONE_UP },
  ه: { forms: HEH },
  و: { forms: WAW },
  ى: { forms: YEH },
  ي: { forms: YEH, dots: TWO_DOWN },
  "،": { forms: COMMA },
  "؛": { forms: SEMICOLON },
  "؟": { forms: QUESTION },
  // Lam-alef ligatures, keyed by the two letters they replace.
  لا: { forms: LAM_ALEF },
  لأ: { forms: SHORT_LAM_ALEF, sign: hamzaAbove },
  لإ: { forms: LAM_ALEF, sign: hamzaBelow },
  لآ: { forms: SHORT_LAM_ALEF, sign: madda },
};

/** Teh marbuta only ever ends a word, so it takes heh's first two shapes. */
function HEH_END(): Letter["forms"] {
  return { iso: HEH.iso, fin: HEH.fin };
}

/** Short vowels and friends: drawn over or under the letter they follow. x = 0 is the letter's anchor. */
export const VOWELS: Record<string, { side: "above" | "below"; d: string }> = {
  "\u064B": { side: "above", d: "M-1.5 1 L1.5 -0.5 M-1.5 -1 L1.5 -2.5" }, // fathatan
  "\u064C": { side: "above", d: "M1 0 C -1.5 -2.5 -2 1.5 1 0 L-2 1.5 M2.5 -1 L1 1" }, // dammatan
  "\u064D": { side: "below", d: "M-1.5 0 L1.5 -1.5 M-1.5 2 L1.5 0.5" }, // kasratan
  "\u064E": { side: "above", d: "M-1.5 0.5 L1.5 -1" }, // fatha
  "\u064F": { side: "above", d: "M1 0 C -1.5 -2.5 -2 1.5 1 0 L-1.5 1.5" }, // damma
  "\u0650": { side: "below", d: "M-1.5 0.5 L1.5 -1" }, // kasra
  "\u0651": { side: "above", d: "M2 -1.5 C 2 1 0 1 0 -0.5 C 0 1 -2 1 -2 -1.5" }, // shadda
  "\u0652": { side: "above", d: "M0 -1.2 C -1.6 -1.2 -1.6 1.2 0 1.2 C 1.6 1.2 1.6 -1.2 0 -1.2" }, // sukun
};

/** The hamza or madda a letter carries. */
export const signOf = (char: string) => LETTERS[char]?.sign;

export const ARABIC_CHARS = "\\u060C\\u061B\\u061F\\u0621-\\u063A\\u0640-\\u0652";

const joinsNext = (c: string | undefined) => !!c && !!LETTERS[c]?.forms.ini;
const joinsPrevious = (c: string | undefined) => !!c && !!LETTERS[c]?.forms.fin;

export interface ShapedLetter {
  char: string;
  form: Form;
  vowels: string[];
}

/** Picks each letter's shape from its neighbours. Vowel marks don't interrupt joining. Logical order in and out. */
export function shape(text: string): ShapedLetter[] {
  const units: { char: string; vowels: string[] }[] = [];
  for (const c of text) {
    const last = units[units.length - 1];
    if (VOWELS[c]) last?.vowels.push(c);
    else if (last?.char === "ل" && LETTERS[`ل${c}`]) last.char += c;
    else units.push({ char: c, vowels: [] });
  }
  // A lam-alef joins backwards like lam, and never forwards like alef.
  const head = (u?: { char: string }) => u?.char[0];
  const tail = (u?: { char: string }) => u && [...u.char].pop();
  return units.map((u, i) => {
    const before = joinsNext(tail(units[i - 1])) && joinsPrevious(head(u));
    const after = joinsNext(tail(u)) && joinsPrevious(head(units[i + 1]));
    return { ...u, form: before && after ? "med" : before ? "fin" : after ? "ini" : "iso" };
  });
}

const round = (n: number) => Math.round(n * 10) / 10;

const move = (d: string, x: number, y: number) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, px, py) => `${round(x + +px)} ${round(y + +py)}`);

/** Heights of the points of a path near `x`. */
const heights = (d: string, x: number) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].filter((m) => Math.abs(+m[1] - x) < 2.6).map((m) => +m[2]);

/** The drawing for one shaped letter: body, then dots, then vowels. `null` if we don't draw it. `pen` is the pen's width. */
export function draw({ char, form, vowels }: ShapedLetter, pen = 2): { d: string; width: number } | null {
  const letter = LETTERS[char];
  const s = letter?.forms[form] ?? letter?.forms.iso;
  if (!s) return null;
  let [x, above, below] = s.at;
  const bowl = "يىئ".includes(char) && (form === "iso" || form === "fin"); // yeh's low bowl: dots go under it, spread by the pen
  const parts = [s.d];
  if (bowl) below = Math.max(below, 23.2 + pen);
  const spread = bowl ? Math.max(1, (pen + 1.4) / 3.2) : 1;
  for (const [dx, side] of letter.dots ?? []) parts.push(dot(round(x + dx * spread), side === "above" ? above : below));
  if (letter.extra) parts.push(letter.extra(s.at));
  if (letter.sign) {
    const { d, half, side } = letter.sign;
    const near = heights(s.d, x);
    const gap = pen + 0.7 + half;
    const y = side === "above" ? Math.min(...near) - gap : Math.max(...near) + gap;
    parts.push(move(d, x, y));
    // a vowel goes beyond the sign
    if (side === "above") above = y - half;
    else below = y + half;
  }
  const taken = (side: "above" | "below") => !!letter.extra || letter.sign?.side === side || !!letter.dots?.some((m) => m[1] === side);
  for (const v of vowels) {
    const { side, d } = VOWELS[v];
    // Clear of the dots if the letter has any on that side.
    const signed = letter.sign?.side === side;
    const y = side === "above"
      ? Math.max(signed ? -Infinity : 1.5, above - (signed ? pen : taken(side) ? 3.5 : 0))
      : Math.min(signed || bowl ? Infinity : 22.5, below + (signed ? pen + 1 : taken(side) ? 2 : 0));
    parts.push(move(d, x, y));
  }
  return { d: parts.join(" "), width: s.w };
}
