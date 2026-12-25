/** Per-item looks for diagrams and sequence diagrams. */
import { escapeAttr } from "./engine/stroke.js";
import { LETTER_HEIGHT } from "./renderer.js";

export interface ItemStyle {
  /** Fill color. Default none. */
  fill?: string;
  /** Default "solid": a flat fill. */
  fillStyle?: "solid" | "hatch" | "cross";
  /** Outline or line color; "none" hides it. */
  stroke?: string;
  /** Outline or line width (default 2). */
  strokeWidth?: number;
  textColor?: string;
  /** Letter height in drawing units. */
  fontSize?: number;
  /** 0 (invisible) to 1. */
  opacity?: number;
  /** Overrides the diagram's `roughness`. */
  roughness?: number;
  /** Overrides the diagram's `animate`. */
  animate?: boolean;
}

/** For edges and messages, which have nothing to fill. */
export type LineStyle = Omit<ItemStyle, "fill" | "fillStyle">;

/** A color goes into a style attribute, so it must not be able to start another declaration or load a URL. */
export const cssColor = (value: string) => (/[;{}\\]|\/\*|url\s*\(/i.test(value) ? "" : escapeAttr(value));

const color = (v: unknown) => (typeof v === "string" && cssColor(v) ? v : undefined);
const size = (v: unknown, max: number) => (typeof v === "number" && v > 0 && v < Infinity ? Math.min(v, max) : undefined);

/** Like `size`, but 0 counts. */
const amount = (v: unknown, max: number) => (typeof v === "number" && v >= 0 && v < Infinity ? Math.min(v, max) : undefined);

/** The usable fields of a style; the rest are left out, so they can't override a default. */
function clean(style: ItemStyle | null | undefined): ItemStyle {
  const s = style || {};
  const all = {
    fill: color(s.fill),
    fillStyle: ["solid", "hatch", "cross"].includes(s.fillStyle!) ? s.fillStyle : undefined,
    stroke: color(s.stroke),
    strokeWidth: size(s.strokeWidth, 100),
    textColor: color(s.textColor),
    fontSize: size(s.fontSize, 500),
    opacity: amount(s.opacity, 1),
    roughness: amount(s.roughness, 10),
    animate: typeof s.animate === "boolean" ? s.animate : undefined,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined));
}

/**
 * `item` over the defaults in `base`. With `colored` (nodes and participants, which take the old `color`),
 * that color beats a default `stroke` and `textColor`.
 */
export function lookOf(base: ItemStyle | undefined, item: ItemStyle & { color?: string }, colored = false): ItemStyle {
  const defaults = clean(base);
  if (colored && color(item.color)) {
    delete defaults.stroke;
    delete defaults.textColor;
  }
  return { ...defaults, ...clean(item) };
}

/** The attribute that fades an item's whole group. */
export const fade = ({ opacity }: ItemStyle) => (opacity === undefined ? "" : ` opacity="${opacity}"`);

/** What letters are scaled by: from `fontSize`, else the usual `fallback`. */
export const scaleOf = ({ fontSize }: ItemStyle, fallback: number) => (fontSize ? fontSize / LETTER_HEIGHT : fallback);
