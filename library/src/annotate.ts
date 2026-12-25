import { rngFor, signed, type Rng } from "./engine/random.js";
import { sketch } from "./engine/sketch.js";
import { curve, ellipse, head, line, poly, rect, type Point } from "./engine/shapes.js";
import { DRAW_CLASS, STAGGER_MS, escapeAttr, fmt, strokePath, applyPen, type Pen } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, animateWriting, layoutLine } from "./renderer.js";

export type AnnotationType =
  | "underline"
  | "circle"
  | "box"
  | "highlight"
  | "strike"
  | "cross"
  | "bracket"
  | "wavy"
  | "arrow"
  | "check"
  | "scribble";

export interface AnnotationOptions {
  /** What it is drawn with (default "pen"). */
  pen?: Pen;
  type: AnnotationType;
  /** `arrow` only: handwritten text at the arrow's tail, also read out by screen readers. */
  note?: string;
  /** Where `arrow` comes from (default "right"). `check` honours "left"; otherwise it sits on the right. */
  side?: "left" | "right" | "top" | "bottom";
  /** Stroke color. Default `var(--hw-color, #000)`; highlight defaults to a marker yellow. */
  color?: string;
  /** Pen width in px (default 2; highlight defaults to the element's height). */
  strokeWidth?: number;
  /** Space between the element and the mark, in px (default 4). */
  padding?: number;
  /** Times the pen goes over the mark (default 1, `scribble` 2; 2 reads as emphatic). */
  passes?: number;
  roughness?: number;
  seed?: number;
  animate?: boolean;
  /** ms before drawing starts — e.g. let the words finish writing first. */
  delay?: number;
  /** ms for each pass to draw (default scales with the mark's length). */
  duration?: number;
  /** Show a dot where each stroke will start before it draws (default false: strokes stay hidden until their turn). */
  dots?: boolean;
}

/** Margin around the element's box inside the overlay, so wobble and overshoot never clip. */
const BLEED = 12;
const HIGHLIGHTER = "#ffd54a";
/** Breathing room between an arrow's tail and its note. */
const NOTE_GAP = 6;

type Side = NonNullable<AnnotationOptions["side"]>;

/** Where an arrow ends (just off the element) and where it starts, in svg coordinates. */
function arrowEnds(side: Side, w: number, h: number, pad: number): { tip: Point; tail: Point } {
  const gap = pad + 2;
  if (side === "left" || side === "right") {
    const dir = side === "left" ? -1 : 1;
    const tip: Point = [BLEED + (dir < 0 ? -gap : w + gap), BLEED + h / 2];
    return { tip, tail: [tip[0] + dir * 36, tip[1] + 12] };
  }
  const dir = side === "top" ? -1 : 1;
  const tip: Point = [BLEED + w / 2, BLEED + (dir < 0 ? -gap : h + gap)];
  return { tip, tail: [tip[0] + 14, tip[1] + dir * 32] };
}

function shapes(type: AnnotationType, w: number, h: number, pad: number, side: Side, rng: Rng): string[] {
  const [l, t, r, b] = [BLEED - pad, BLEED - pad, BLEED + w + pad, BLEED + h + pad];
  const midY = BLEED + h / 2;
  switch (type) {
    case "underline": {
      const y = BLEED + h + pad / 2;
      return [line(l + signed(rng, 2), y + signed(rng, 1), r + signed(rng, 2), y + signed(rng, 1))];
    }
    case "wavy": {
      const y = BLEED + h + pad / 2 + 1;
      const steps = Math.max(4, Math.round((r - l) / (5 + signed(rng, 0.6))));
      const first = rng() < 0.5 ? 1 : -1;
      const points = Array.from({ length: steps + 1 }, (_, i): Point => [
        l + ((r - l) * i) / steps,
        y + first * (i % 2 ? -1 : 1) * (2 + signed(rng, 0.6)),
      ]);
      return [curve(points)];
    }
    case "scribble": {
      const steps = Math.max(5, Math.round((r - l) / Math.max(6, h * 0.35)));
      const points = Array.from({ length: steps + 1 }, (_, i): Point => [
        l + ((r - l) * i) / steps + signed(rng, 3),
        midY + (i % 2 ? -1 : 1) * h * (0.28 + signed(rng, 0.08)),
      ]);
      return [curve(points, false, 0.8)];
    }
    case "arrow": {
      const { tip, tail } = arrowEnds(side, w, h, pad);
      // Bend the shaft by pushing its middle sideways, either way.
      const dx = tip[0] - tail[0];
      const dy = tip[1] - tail[1];
      const bend = (rng() < 0.5 ? -1 : 1) * (0.12 + rng() * 0.08);
      const mid: Point = [tail[0] + dx / 2 - dy * bend, tail[1] + dy / 2 + dx * bend];
      const deg = (Math.atan2(tip[1] - mid[1], tip[0] - mid[0]) * 180) / Math.PI;
      return [curve([tail, mid, tip]), head(tip[0], tip[1], deg, 7)];
    }
    case "check": {
      const size = Math.min(28, Math.max(14, h));
      const x = side === "left" ? l - size : r;
      return [
        poly([
          [x, midY],
          [x + size * 0.35, midY + size * 0.35],
          [x + size + signed(rng, 2), midY - size * 0.5 + signed(rng, 2)],
        ]),
      ];
    }
    case "strike":
      return [line(l, midY + signed(rng, 1), r, midY + signed(rng, 1))];
    case "cross":
      return [line(l, t, r, b), line(r, t, l, b)];
    case "box":
      return [rect(l, t, r - l, b - t)];
    case "circle":
      // An ellipse circumscribing the box, not inscribed in it, so it doesn't cut through the text.
      return [ellipse(BLEED + w / 2, midY, (w / 2 + pad) * 1.12, (h / 2 + pad) * 1.3, -160 + signed(rng, 20))];
    case "highlight":
      return [line(l, midY + signed(rng, 1), r, midY + signed(rng, 1))];
    case "bracket": {
      const arm = Math.min(8, w / 4);
      return [
        poly([[l + arm, t], [l, t], [l, b], [l + arm, b]]),
        poly([[r - arm, t], [r, t], [r, b], [r - arm, b]]),
      ];
    }
  }
}

/**
 * Renders an annotation sized for a `width` × `height` box as an <svg> string. The svg is larger than
 * the box by at least `annotationBleed` on every side (`arrow` and `check` grow it to fit what they draw
 * outside the box); its inline style positions it relative to the box's top-left corner.
 * Pure — no DOM, SSR-safe. `annotate()` does the measuring and placing for you.
 */
export function renderAnnotation(width: number, height: number, options: AnnotationOptions): string {
  const {
    type,
    padding = 4,
    passes = type === "scribble" ? 2 : 1,
    roughness = 1,
    seed,
    animate = true,
    delay = 0,
    dots,
    side = "right",
  } = options;
  const note = type === "arrow" ? options.note?.replace(/\s+/g, " ").trim() : undefined;
  const rng = rngFor(seed);
  const highlight = type === "highlight";
  const color = options.color ?? (highlight ? HIGHLIGHTER : undefined);
  const strokeWidth = options.strokeWidth ?? (highlight ? height + padding : 2);
  const duration = options.duration ?? Math.min(900, 300 + (width + height) * 1.5);
  // The svg's extent in its own coordinates; arrows, notes and checks push it outwards.
  let [x0, y0, x1, y1] = [0, 0, width + BLEED * 2, height + BLEED * 2];
  const fit = (left: number, top: number, right: number, bottom: number) => {
    [x0, y0, x1, y1] = [Math.min(x0, left), Math.min(y0, top), Math.max(x1, right), Math.max(y1, bottom)];
  };
  if (type === "check") {
    const reach = padding + 28;
    if (side === "left") fit(-reach, -8, x1, y1 + 8);
    else fit(0, -8, x1 + reach, y1 + 8);
  }

  const paths: string[] = [];
  for (let pass = 0; pass < passes; pass++) {
    const parts = shapes(type, width, height, padding, side, rng);
    parts.forEach((d, i) => {
      paths.push(
        strokePath({
          d: sketch(d, rng, { roughness: roughness * 1.4 }),
          animate,
          dots,
          pen: options.pen,
          delay: delay + (pass * parts.length + i) * duration * 0.8,
          duration,
          color,
          width: strokeWidth,
          opacity: highlight ? 0.55 : undefined,
          linecap: highlight ? "butt" : "round",
          className: `hw-annotation-stroke`,
        }),
      );
    });
  }

  if (type === "arrow") {
    const { tip, tail } = arrowEnds(side, width, height, padding);
    // 12: room for the shaft's bend and the arrow head's barbs.
    fit(Math.min(tip[0], tail[0]) - 12, Math.min(tip[1], tail[1]) - 12, Math.max(tip[0], tail[0]) + 12, Math.max(tip[1], tail[1]) + 12);
    if (note) {
      // The note starts once the arrow is down (each shaft + head pass takes two strokes' worth).
      const delayOffset = (delay + passes * 2 * duration * 0.8) / STAGGER_MS;
      const text = layoutLine(note, { animate, dots, delayOffset, pen: options.pen });
      const x =
        side === "left" ? tail[0] - NOTE_GAP - text.width : side === "right" ? tail[0] + NOTE_GAP : tail[0] - text.width / 2;
      const y =
        side === "top"
          ? tail[1] - NOTE_GAP - LETTER_HEIGHT
          : side === "bottom"
            ? tail[1] + NOTE_GAP
            : tail[1] - LETTER_HEIGHT / 2;
      // Margin covers accents and descenders that reach outside the letter box.
      fit(x - 8, y - 8, x + text.width + 8, y + LETTER_HEIGHT + 8);
      const ink = color ? text.paths.split('stroke="var(--hw-color, #000)"').join(`stroke="${escapeAttr(color)}"`) : text.paths;
      paths.push(`<g class="hw-note" transform="translate(${fmt(x)} ${fmt(y)})">${ink}</g>`);
    }
  }
  const w = x1 - x0;
  const h = y1 - y0;

  return (
    `<svg class="hw-annotation ${DRAW_CLASS}" data-annotation="${type}" xmlns="http://www.w3.org/2000/svg" ` +
    `width="${fmt(w)}" height="${fmt(h)}" viewBox="${fmt(x0)} ${fmt(y0)} ${fmt(w)} ${fmt(h)}" ` +
    `${note ? `role="img" aria-label="${escapeAttr(note)}"` : `aria-hidden="true"`} ` +
    `style="position:absolute;left:${fmt(x0 - BLEED)}px;top:${fmt(y0 - BLEED)}px;pointer-events:none;overflow:visible;` +
    `${highlight ? "mix-blend-mode:multiply;z-index:-1;" : ""}">${applyPen(options.pen, paths.join(""), undefined, [x0, y0, w, h])}</svg>`
  );
}

/** The least a rendered annotation svg extends past its box on each side, in px. */
export const annotationBleed = BLEED;

export interface Annotation {
  /** Re-measures the element and draws a fresh mark (new wobble unless seeded). */
  redraw(): void;
  remove(): void;
}

export interface AnnotateOptions extends AnnotationOptions, AttachOptions {}

/**
 * Draws a hand-drawn mark around, under, or through `target` — underline, circle, box, highlight,
 * strike, cross, bracket, wavy underline, arrow (with a note), checkmark, scribble-out. Draws in when scrolled into view (unless `animate: false`).
 */
export function annotate(target: HTMLElement | string, options: AnnotateOptions): Annotation {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  const noop: Annotation = { redraw() {}, remove() {} };
  if (!el) return noop;

  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  if (options.type === "highlight") el.style.isolation = "isolate";

  const host = document.createElement("span");
  host.className = "hw-annotation-host";
  host.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none";
  el.append(host);

  const draw = (animate: boolean) => {
    // An inline element that wraps has one box per line; mark each line, not the whole bounding box.
    const rects = [...el.getClientRects()];
    if (rects.length < 2) {
      host.innerHTML = renderAnnotation(el.offsetWidth, el.offsetHeight, { ...options, animate });
      return;
    }
    const origin = host.getBoundingClientRect();
    // An arrow or check points at the whole phrase: draw it once, on the line nearest its side.
    const once = options.type === "arrow" || options.type === "check";
    const first = options.side === "left" || options.side === "top";
    const marked = once ? [rects[first ? 0 : rects.length - 1]] : rects;
    const perLine = Math.min(options.duration ?? 600, 600);
    host.innerHTML = marked
      .map(
        (r, i) =>
          `<span style="position:absolute;left:${fmt(r.left - origin.left)}px;top:${fmt(r.top - origin.top)}px">` +
          renderAnnotation(r.width, r.height, { ...options, animate, delay: (options.delay ?? 0) + i * perLine }) +
          `</span>`,
      )
      .join("");
  };

  draw(options.animate !== false);
  const detach = options.animate !== false ? attach(host, options) : undefined;

  // Text reflows (resize, late web fonts); re-measure so the mark stays on its words. Inline elements
  // don't report resizes themselves, so watch the block they sit in.
  let size = "";
  const reflow = () => {
    const next = [...el.getClientRects()].map((r) => `${r.left - el.getBoundingClientRect().left},${r.width},${r.height}`).join();
    // Not drawn in yet: keep it hidden for the observer. Already on screen: redraw in place.
    if (size && next !== size && host.isConnected) draw(options.animate !== false && !host.querySelector(".hw-visible"));
    size = next;
  };
  const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(reflow);
  resize?.observe(el.parentElement ?? el);
  document.fonts?.ready.then(reflow);

  return {
    redraw() {
      draw(options.animate !== false);
      if (options.animate === false) return;
      host.getBoundingClientRect(); // flush styles so the fresh strokes start hidden, then draw them
      for (const svg of host.querySelectorAll(`.${DRAW_CLASS}`)) animateWriting(svg);
    },
    remove() {
      resize?.disconnect();
      detach?.();
      host.remove();
    },
  };
}
