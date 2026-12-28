/** Pencil-style shading: pen strokes clipped to a shape, so it draws in like everything else. */
import { signed, type Rng } from "./random.js";
import { curve, type Point } from "./shapes.js";
import { escapeAttr, fmt, strokePath, type Pen } from "./stroke.js";

/** "hatch" is parallel lines, "cross" hatches twice, "solid" colors in like a marker. */
export type Shade = "hatch" | "cross" | "solid";

export interface ShadeOptions {
  /** Source of randomness (default Math.random). */
  rng?: Rng;
  /** Ink color (default `var(--hw-color, #000)`). */
  color?: string;
  /** Draw the lines in (default true). */
  animate?: boolean;
  delay?: number;
  duration?: number;
  roughness?: number;
  pen?: Pen;
  dots?: boolean;
  /** Hatch angle in degrees (default 45). */
  deg?: number;
  /** Space between lines (default 4.5). */
  gap?: number;
  /** Ink strength from 0 to 1. */
  opacity?: number;
}

/** Most hatch lines one pass may draw, so a huge shape can't freeze the page. */
const MAX_LINES = 2000;

/**
 * Hatching the way a hand does it: no two gaps the same, the angle drifting from stroke to stroke, and each
 * stroke a bit bent and shaky. `amount` 0 gives ruled lines, 1 a normal hand.
 */
function scribble(box: [number, number, number, number], gap: number, deg: number, rng: Rng, amount: number, loose: number): string {
  const [x, y, w, h] = box;
  const half = Math.hypot(w, h) / 2;
  if (!Number.isFinite(x + y + half)) return "";
  // Very big shapes get wider gaps instead of more lines.
  gap = Math.max(gap, (half * 2) / MAX_LINES) || 1; // a zero gap would never advance
  // Points along a stroke, close enough together to show a tremor at the scale of the gap.
  const steps = Math.max(2, Math.min(24, Math.ceil((half * 2) / (gap * 4))));
  const parts: string[] = [];
  let forward = 1;
  for (let o = -half; o <= half; o += gap * (1 + signed(rng, loose * amount)), forward = -forward) {
    const angle = ((deg + signed(rng, 4 * amount)) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(angle) * forward, Math.sin(angle) * forward];
    const base = (deg * Math.PI) / 180;
    const [cx, cy] = [x + w / 2 - Math.sin(base) * o, y + h / 2 + Math.cos(base) * o];
    const bend = signed(rng, gap * 0.9 * amount);
    const points = Array.from({ length: steps + 1 }, (_, i): Point => {
      const t = i / steps;
      // One lazy bow over the whole stroke, plus a small shake at every point.
      const off = bend * Math.sin(t * Math.PI) + signed(rng, gap * 0.22 * amount);
      const along = (t * 2 - 1) * half;
      return [cx + dx * along - dy * off, cy + dy * along + dx * off];
    });
    parts.push(curve(points));
  }
  return parts.join(" ");
}

/** Shades inside the path `shape`, whose bounding box is `box`. `evenodd` cuts overlapping parts of `shape` out. */
export function shade(shape: string, box: [number, number, number, number], style: Shade, options: ShadeOptions = {}, evenodd = false): string {
  const { rng = Math.random, color = "var(--hw-color, #000)", animate = true, delay = 0, duration = 900, roughness = 1, pen, dots, deg = 45, gap = 4.5 } = options;
  // Drawn from the same rng as the strokes: unique per drawing, and repeatable with a seed.
  const id = `hw-shade-${Math.floor(rng() * 2 ** 40).toString(36)}`;
  const solid = style === "solid";
  const lines = (style === "cross" ? [deg, deg + 90] : [deg]).map((angle, i) =>
    strokePath({
      // A marker fill keeps its strokes close, or unevenness would leave bare stripes.
      d: scribble(box, solid ? gap * 0.65 : gap, angle, rng, Math.max(0, Math.min(roughness, 2)), solid ? 0.1 : 0.45),
      animate,
      pen,
      dots,
      delay: delay + i * 90,
      duration,
      color,
      // Wide, faint, touching lines read as a marker fill.
      width: solid ? gap : Math.min(1.3, gap * 0.4),
      opacity: options.opacity ?? (solid ? 0.22 : 0.75),
      className: "hw-shade-stroke",
    }),
  );
  return (
    `<clipPath id="${id}"><path d="${escapeAttr(shape)}"${evenodd ? ` clip-rule="evenodd"` : ""} /></clipPath>` +
    `<g class="hw-shade" data-gap="${fmt(gap)}" clip-path="url(#${id})">${lines.join("")}</g>`
  );
}
