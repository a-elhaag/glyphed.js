import type { GlyphDatabase } from "./types.js";

/** Rewrites every "x y" pair of a path, rounded to one decimal. */
export const mapPoints = (d: string, f: (x: number, y: number) => [number, number]) =>
  d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => f(+x, +y).map((n) => Math.round(n * 10) / 10).join(" "));

/** The drawing plus two wobbled redraws. The nudge depends only on position, so joined points stay joined. */
const wobbles = (d: string) =>
  [0, 1, 2].map((k) =>
    k ? mapPoints(d, (x, y) => [x + 0.25 * Math.sin(x * 1.7 + y * 0.9 + k * 2), y + 0.25 * Math.sin(x * 1.1 - y * 1.3 + k * 4)]) : d,
  );

/** { char: [width, path] } → glyphs with 3 variants each. */
export const threeVariants = (table: Record<string, [number, string]>): GlyphDatabase =>
  Object.fromEntries(Object.entries(table).map(([char, [width, d]]) => [char, { width, variants: wobbles(d) }]));
