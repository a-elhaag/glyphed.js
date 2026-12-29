import type { Rng } from "./engine/random.js";
import { ARABIC, LATIN, PIECE, STEP } from "./learned.js";

/**
 * Hands: ways of writing. A hand moves each pen line the way real writers stray from a clean letter
 * (learned from handwriting, see model/export_style.py), so no two letters come out alike, without
 * turning them or changing their size.
 */
export interface Hand {
  /** Lean to the right; 0 is upright. */
  lean: number;
  /** Letter width, 1 is normal. */
  wide: number;
  /** Height of the parts above small letters, 1 is normal. */
  tall: number;
  /** How much the pen strays, 0 is none; the "natural" hand uses 1.7. */
  wobble: number;
  /** How soft the corners are; 0 keeps them sharp. */
  round: number;
  /** How far the line of writing rises and falls, in glyph units. */
  bounce: number;
  /** Pen width in glyph units. */
  weight: number;
  /** How uneven the gaps between letters and words are, and how letters sit on the line; 0 (default) is regular. */
  uneven?: number;
  /** A flat pen instead of a round one: its long side, its short side, and the angle of the long side in degrees. */
  nib?: [long: number, short: number, angle: number];
  /** Letters of its own instead of the library's. */
  letters?: "Abgadhoz";
}

const base: Hand = { lean: 0.05, wide: 1, tall: 1, wobble: 2, round: 1, bounce: 0.45, weight: 2, uneven: 1 };

/** `natural` (the default) and `clean`, then one hand for each of our fonts, under the font's name. */
export const hands = {
  natural: base,
  clean: { ...base, lean: 0, wobble: 0.2, round: 0.5, bounce: 0, weight: 1.8, uneven: 0 },
  Penlet: { ...base, lean: 0, wobble: 0.8, bounce: 0.1, weight: 1.8, uneven: 0.3 },
  Wispnib: { ...base, lean: 0.14, wide: 0.88, tall: 1.32, wobble: 2.4, round: 0.5, weight: 1.5 },
  Muddlenib: { ...base, lean: 0.08, wide: 1.1, tall: 1.05, wobble: 2.4, bounce: 0.6, uneven: 1.5 },
  Tiltwind: { ...base, lean: 0.28, tall: 1.08, weight: 1.8 },
  Lankytop: { ...base, wide: 0.86, tall: 1.28, round: 0.3, weight: 1.8 },
  Puddlo: { ...base, wide: 1.3, tall: 0.82, wobble: 0.9, round: 3.2, weight: 2.9 },
  Thudmark: { ...base, wide: 1.08, tall: 0.95, weight: 3 },
  Abgadhoz: { lean: 0, wide: 1, tall: 1, wobble: 0.4, round: 0.4, bounce: 0, uneven: 0, weight: 2.5, nib: [3.3, 1.15, 58], letters: "Abgadhoz" },
} satisfies Record<string, Hand>;

// The names before the fonts had theirs. They still work, but are not listed in `hands`.
const OLD = { neat: "Penlet", loose: "Muddlenib", slanted: "Tiltwind", tall: "Lankytop", round: "Puddlo", bold: "Thudmark", Inkling: "Penlet", Quillow: "Wispnib", Scribbloo: "Muddlenib", Plumpkin: "Puddlo" } as const;
for (const [old, name] of Object.entries(OLD)) Object.defineProperty(hands, old, { value: hands[name] });

/** A built-in hand, "random" for one that never existed, or your own settings. */
export type HandChoice = keyof typeof hands | keyof typeof OLD | "random" | Hand;

export function pickHand(choice: HandChoice = "natural", rng: Rng = Math.random): Hand {
  const between = (low: number, high: number) => low + rng() * (high - low);
  if (typeof choice !== "string") return choice;
  if (choice !== "random") return (hands as Record<string, Hand>)[choice] ?? base;
  return {
    lean: between(-0.08, 0.34),
    wide: between(0.82, 1.2),
    tall: between(0.8, 1.3),
    wobble: between(1.1, 2.2),
    round: between(0, 3),
    bounce: between(0, 0.8),
    weight: between(1.7, 2.6),
    uneven: between(0.3, 1.4),
  };
}

const BASELINE = 18;
const SMALL_TOP = 9;
type Point = [number, number];

export const gauss = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

/** One pen stroke ("M … C … L …") as points STEP apart. */
function points(stroke: string): Point[] {
  const dense: Point[] = [];
  for (const [, command, args] of stroke.matchAll(/([MCL])([^MCL]*)/g)) {
    const n = (args.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command !== "C") {
      for (let i = 0; i + 1 < n.length; i += 2) dense.push([n[i], n[i + 1]]);
      continue;
    }
    for (let i = 0; i + 5 < n.length; i += 6) {
      const [x0, y0] = dense[dense.length - 1];
      for (let s = 1; s <= 16; s++) {
        const t = s / 16;
        const u = 1 - t;
        const at = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
        dense.push([at(x0, n[i], n[i + 2], n[i + 4]), at(y0, n[i + 1], n[i + 3], n[i + 5])]);
      }
    }
  }
  const out: Point[] = [dense[0]];
  let left = STEP;
  for (let i = 1; i < dense.length; i++) {
    let [x, y] = dense[i - 1];
    const [tx, ty] = dense[i];
    let length = Math.hypot(tx - x, ty - y);
    while (length >= left) {
      x += ((tx - x) * left) / length;
      y += ((ty - y) * left) / length;
      length -= left;
      out.push([x, y]);
      left = STEP;
    }
    left -= length;
  }
  out.push(dense[dense.length - 1]);
  return out;
}

/** Softens corners; the two ends stay put. */
function soften(pts: Point[], sigma: number): Point[] {
  if (sigma <= 0) return pts;
  const reach = Math.ceil(sigma * 2.5);
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    let x = 0;
    let y = 0;
    let total = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp((-k * k) / (2 * sigma * sigma));
      const [px, py] = pts[Math.max(0, Math.min(pts.length - 1, i + k))];
      x += w * px;
      y += w * py;
      total += w;
    }
    return [x / total, y / total];
  });
}

/** A new learned movement for every point of a stroke: overlapping pieces, each a random mix of the learned ways. */
function movement(length: number, basis: number[][], rng: Rng): Point[] {
  const move: Point[] = Array.from({ length }, () => [0, 0]);
  const weight = new Array<number>(length).fill(0);
  for (let start = -PIECE / 2; start < length; start += PIECE / 2) {
    const mix = basis.map(() => gauss(rng));
    for (let j = 0; j < PIECE; j++) {
      const i = start + j;
      if (i < 0 || i >= length) continue;
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (j + 1)) / (PIECE + 1));
      basis.forEach((way, k) => {
        move[i][0] += w * mix[k] * way[2 * j];
        move[i][1] += w * mix[k] * way[2 * j + 1];
      });
      weight[i] += w;
    }
  }
  return move.map(([x, y], i) => [x / weight[i], y / weight[i]]);
}

/**
 * How to draw a line with a hand's pen. A flat pen is a round one on a stretched page: the line is squashed along
 * the pen's long side, and `transform` stretches it back together with its ink, so it still draws in like any stroke.
 */
export function penStroke(hand: Hand, d: string, x: number, width: number): { d: string; transform: string; width: number } {
  const at = `translate(${fix(x)} 0)`;
  if (!hand.nib) return { d, transform: at, width };
  const [long, short, angle] = hand.nib;
  const [c, s] = [Math.cos((angle * Math.PI) / 180), -Math.sin((angle * Math.PI) / 180)]; // y runs down
  const along = (k: number) => [1 + (k - 1) * c * c, (k - 1) * c * s, 1 + (k - 1) * s * s];
  const [a, b, e] = along(short / long);
  const [A, B, E] = along(long / short).map((n) => Math.round(n * 1e4) / 1e4);
  return {
    d: d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, px, py) => `${Math.round((a * px + b * py) * 1e3) / 1e3} ${Math.round((b * px + e * py) * 1e3) / 1e3}`),
    transform: `${at} matrix(${A} ${B} ${B} ${E} 0 0)`,
    width: (short * width) / hand.weight,
  };
}

const fix = (n: number) => Math.round(n * 100) / 100;

/**
 * A fresh writing of one line. Returns a function that rewrites a glyph path placed at `offset`.
 * In joined script the stroke ends do not move, so letters stay connected.
 */
export function bender(hand: Hand, joined = false, rng: Rng = Math.random): (d: string, offset: number) => string {
  const phase = rng() * 7;
  const basis = joined ? ARABIC : LATIN;
  const place = ([x, y]: Point, offset: number): Point => {
    const bounce = hand.bounce * Math.sin(((offset + x * hand.wide) / 24) * 2.3 + phase);
    if (y < SMALL_TOP) y = SMALL_TOP + (y - SMALL_TOP) * hand.tall;
    return [x * hand.wide + hand.lean * (BASELINE - y), y + bounce];
  };
  return (d, offset) => {
    // a letter sits a touch high or low on the line; joined script must not, or it comes apart
    const lift = joined ? 0 : gauss(rng) * 0.3 * (hand.uneven ?? 0);
    return d
      .split(/(?=M)/)
      .filter((stroke) => stroke.trim())
      .map((stroke) => {
        let pts = points(stroke);
        if (pts.length < 6) {
          // a dot: move it a hair, keep it a dot
          const dx = gauss(rng) * 0.15 * hand.wobble;
          const dy = gauss(rng) * 0.15 * hand.wobble;
          const [a, b] = [pts[0], pts[pts.length - 1]].map(([x, y]) => place([x + dx, y + dy], offset));
          return `M${fix(a[0])} ${fix(a[1])} L${fix(b[0])} ${fix(b[1])}`;
        }
        pts = soften(pts, hand.round);
        const move = movement(pts.length, basis, rng);
        const last = pts.length - 1;
        const out = pts.map(([x, y], i) => {
          const hold = Math.max(joined ? 0 : 0.35, Math.min(1, Math.min(i, last - i) / 10)) * hand.wobble;
          return place([x + move[i][0] * hold, y + move[i][1] * hold], offset);
        });
        // every second point is enough for a smooth curve
        let path = `M${fix(out[0][0])} ${fix(out[0][1])}`;
        for (let i = 2; i < last; i += 2) {
          const [x, y] = out[i];
          const next = out[Math.min(i + 2, last)];
          path += ` Q${fix(x)} ${fix(y)} ${fix((x + next[0]) / 2)} ${fix((y + next[1]) / 2)}`;
        }
        return `${path} L${fix(out[last][0])} ${fix(out[last][1])}`;
      })
      .join(" ")
      .replace(/([MLQ])([-\d.]+) ([-\d.]+)( ([-\d.]+) ([-\d.]+))?/g, (_, c, x, y, pair, x2, y2) => `${c}${x} ${fix(+y + lift)}${pair ? ` ${x2} ${fix(+y2 + lift)}` : ""}`);
  };
}
