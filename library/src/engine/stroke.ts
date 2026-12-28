import { hash, signed, type Rng } from "./random.js";

/** Delay between consecutive strokes (letters, icon parts, chart marks). */
export const STAGGER_MS = 60;
/** How long one stroke takes to draw in. */
const STROKE_MS = 400;
/** Every drawn stroke carries this class; `animateWriting()` flips its dashoffset to 0. */
export const STROKE_CLASS = "hw-stroke";
/** Every drawn <svg> carries this class; `attach()` animates whatever it finds with it. */
export const DRAW_CLASS = "hw-draw";

const JITTER_ROTATE_DEG = 7;
const JITTER_BASELINE = 1;
const JITTER_SCALE = 0.1;

export interface Jitter {
  rotate: number;
  dy: number;
  scale: number;
}

/** Small per-instance wobble (rotation, baseline drift, scale). `amount` scales all three (1 = letter-sized wobble). */
export function randomJitter(rng: Rng = Math.random, amount = 1): Jitter {
  return {
    rotate: signed(rng, JITTER_ROTATE_DEG * amount),
    dy: signed(rng, JITTER_BASELINE * amount),
    scale: 1 + signed(rng, JITTER_SCALE * amount),
  };
}

/**
 * Positions a mark at (x, y), then rotates/scales it around its own center (cx, cy) so the
 * jitter can't nudge neighbouring marks out of place. `scale` is an extra fixed scale applied last.
 */
export function jitterTransform(
  x: number,
  y: number,
  cx: number,
  cy: number,
  jitter: Jitter,
  scale = 1,
): string {
  const fixed = scale === 1 ? "" : ` scale(${fmt(scale)})`;
  return (
    `translate(${fmt(x)} ${fmt(y + jitter.dy)})${fixed} translate(${fmt(cx)} ${fmt(cy)}) ` +
    `rotate(${jitter.rotate.toFixed(1)}) scale(${jitter.scale.toFixed(3)}) translate(${fmt(-cx)} ${fmt(-cy)})`
  );
}

/** What the drawing is made with. "pencil" and "chalk" get their grain from `applyPen()`. */
export type Pen = "pen" | "marker" | "pencil" | "chalk";

/** Width and opacity multipliers per pen. */
const PENS: Record<Pen, [width: number, opacity: number]> = {
  pen: [1, 1],
  marker: [1.8, 0.75],
  pencil: [0.75, 0.85],
  chalk: [1.6, 0.95],
};

/** Noise [frequency, edge displacement, alpha slope, alpha offset] for the pens with grain. */
const GRAIN: Partial<Record<Pen, [number, number, number, number]>> = {
  pencil: [1.3, 0.7, 3, -0.6],
  chalk: [0.9, 1.3, 4, -1.15],
};

/**
 * Wraps drawn strokes in the pen's grain filter; other pens return `markup` untouched. Wrap once per
 * <svg>: the filter region is relative to it, so flat lines (zero-height boxes) don't vanish. Pass the
 * svg's `viewBox` when it doesn't start at 0,0, or the region misses what is drawn there. The id is
 * random so server- and client-rendered drawings on one page don't clash. With a `seed` it repeats: the
 * id comes from the markup, so only identical drawings share one, and the grain stays put across edits.
 */
export function applyPen(pen: Pen | undefined, markup: string, seed?: number, viewBox?: [x: number, y: number, width: number, height: number]): string {
  const grain = pen && GRAIN[pen];
  if (!grain || !markup) return markup;
  const [frequency, shift, slope, offset] = grain;
  const seeded = seed !== undefined;
  const id = `hw-${pen}-${seeded ? hash(`${seed} ${markup}`).toString(36) : Math.random().toString(36).slice(2, 10)}`;
  const noise = seeded ? (seed >>> 0) % 1000 : Math.floor(Math.random() * 1000);
  // Half a box of slack on every side.
  const [x, y, width, height] = viewBox
    ? [viewBox[0] - viewBox[2] / 2, viewBox[1] - viewBox[3] / 2, viewBox[2] * 2, viewBox[3] * 2].map(fmt)
    : ["-50%", "-50%", "200%", "200%"];
  return (
    `<filter id="${id}" data-grain="${frequency} ${shift}" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="2" seed="${noise}" result="noise" />` +
    `<feDisplacementMap in="SourceGraphic" in2="noise" scale="${shift}" xChannelSelector="R" yChannelSelector="G" result="rough" />` +
    `<feColorMatrix in="noise" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${slope} 0 0 0 ${offset}" result="grain" />` +
    `<feComposite in="rough" in2="grain" operator="in" /></filter><g filter="url(#${id})">${markup}</g>`
  );
}

/**
 * Keeps pencil and chalk grain the same size on screen. Filter noise is measured in drawing units, so a
 * drawing shown large would otherwise turn to blotches.
 * ponytail: measured when drawn, not on later resizes; add a ResizeObserver if that shows.
 */
export function fitGrain(root: Element): void {
  for (const filter of root.querySelectorAll<SVGFilterElement>("filter[data-grain]")) {
    const matrix = filter.closest("svg")?.getScreenCTM();
    const scale = matrix && Math.hypot(matrix.a, matrix.b);
    if (!scale) continue;
    const [frequency, shift] = filter.getAttribute("data-grain")!.split(" ").map(Number);
    filter.querySelector("feTurbulence")?.setAttribute("baseFrequency", String(frequency * scale));
    filter.querySelector("feDisplacementMap")?.setAttribute("scale", String(shift / scale));
  }
}

export interface StrokeOptions {
  /** Scales `width` and `opacity` to match the pen (default "pen"). */
  pen?: Pen;
  d: string;
  /** Draw in (default true). False gives a finished stroke. */
  animate?: boolean;
  /** ms before this stroke starts drawing. */
  delay?: number;
  /** ms this stroke takes to draw. */
  duration?: number;
  transform?: string;
  color?: string;
  width?: number;
  opacity?: number;
  linecap?: "round" | "butt" | "square";
  linejoin?: "round" | "bevel" | "miter";
  /** Extra classes after `hw-stroke`. */
  className?: string;
  /**
   * Leave the round-cap dot visible on a stroke that hasn't drawn yet (default false). When false,
   * an animated stroke is `visibility:hidden` until its delay starts, so the pen never shows ahead.
   */
  dots?: boolean;
}

/** The one place a drawn stroke's markup is built: letters, icons, annotations and charts all go through here. */
export function strokePath(options: StrokeOptions): string {
  const {
    d,
    animate = true,
    delay = 0,
    duration = STROKE_MS,
    transform,
    color = "var(--hw-color, #000)",
    width = 2,
    opacity,
    pen = "pen",
    linecap = "round",
    linejoin = "round",
    className,
    dots = false,
  } = options;
  const [penWidth, penOpacity] = PENS[pen];
  const alpha = (opacity ?? 1) * penOpacity;
  const ms = Math.round(duration);
  const wait = Math.round(delay);
  // A zero-length dash still gets its round cap painted, which shows as a dot at every undrawn
  // stroke's start. Unless dots are wanted, keep the stroke hidden and flip it visible (a 0s
  // transition) at the same moment its dashoffset transition begins.
  const style = !animate
    ? ""
    : dots
      ? `stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset ${ms}ms ease ${wait}ms;`
      : `stroke-dasharray:1;stroke-dashoffset:1;visibility:hidden;` +
        `transition:stroke-dashoffset ${ms}ms ease ${wait}ms,visibility 0s linear ${wait}ms;`;
  const cls = className ? `${STROKE_CLASS} ${className}` : STROKE_CLASS;

  return (
    `<path d="${escapeAttr(d)}"${transform ? ` transform="${escapeAttr(transform)}"` : ""} stroke="${escapeAttr(color)}" fill="none" ` +
    `stroke-width="${fmt(width * penWidth)}" stroke-linecap="${escapeAttr(linecap)}" stroke-linejoin="${escapeAttr(linejoin)}"` +
    `${alpha === 1 ? "" : ` stroke-opacity="${fmt(alpha)}"`} pathLength="1" style="${style}" class="${escapeAttr(cls)}" />`
  );
}

/**
 * A flat fill that is there from the moment `delay` (ms). It is classed as a stroke and hidden the way
 * one is, so attach(), controls() and export treat it as part of the drawing.
 */
export function fillPath(d: string, fill: string, animate: boolean, delay: number): string {
  const wait = Math.round(delay);
  const style = animate
    ? ` style="stroke-dasharray:1;stroke-dashoffset:1;visibility:hidden;transition:stroke-dashoffset 0ms linear ${wait}ms,visibility 0s linear ${wait}ms;"`
    : "";
  return `<path d="${escapeAttr(d)}" fill="${escapeAttr(fill)}" stroke="none"${style} class="${STROKE_CLASS} hw-fill" />`;
}

export function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
