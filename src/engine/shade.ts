/** Pencil-style shading: pen strokes clipped to a shape, so it draws in like everything else. */
import type { Rng } from "./random.js";
import { sketch } from "./sketch.js";
import { hatch } from "./shapes.js";
import { escapeAttr, fmt, strokePath, type Pen } from "./stroke.js";

/** "hatch" is parallel lines, "cross" hatches twice, "solid" colors in like a marker. */
export type Shade = "hatch" | "cross" | "solid";

export interface ShadeOptions {
  rng: Rng;
  color: string;
  animate: boolean;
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

/** Shades inside the path `shape`, whose bounding box is `box`. `evenodd` cuts overlapping parts of `shape` out. */
export function shade(shape: string, box: [number, number, number, number], style: Shade, options: ShadeOptions, evenodd = false): string {
  const { rng, color, animate, delay = 0, duration = 900, roughness = 1, pen, dots, deg = 45, gap = 4.5 } = options;
  // Drawn from the same rng as the strokes: unique per drawing, and repeatable with a seed.
  const id = `hw-shade-${Math.floor(rng() * 2 ** 40).toString(36)}`;
  const solid = style === "solid";
  const lines = (style === "cross" ? [deg, deg + 90] : [deg]).map((angle, i) =>
    strokePath({
      d: sketch(hatch(...box, solid ? gap * 0.8 : gap, angle), rng, { roughness: roughness * 0.6 }),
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
