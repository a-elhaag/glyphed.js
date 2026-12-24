/**
 * Hand-drawn 3D: convex solids and 3D bar charts, drawn flat (orthographic) with the same pen as everything else.
 * Every solid here is convex, so hiding the faces that look away is exact hidden-line removal.
 */
import { seeded } from "./engine/random.js";
import { shade, type Shade } from "./engine/shade.js";
import { sketch } from "./engine/sketch.js";
import { circle, poly, type Point } from "./engine/shapes.js";
import { DRAW_CLASS, applyPen, escapeAttr, fmt, strokePath, type Pen } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, layoutLine } from "./renderer.js";

export type SolidShape = "cube" | "sphere" | "cylinder" | "cone" | "pyramid";

type Vec = [number, number, number];

interface Mesh {
  points: Vec[];
  /** Point indices, counter-clockwise seen from outside. `smooth` faces are one curved surface. */
  faces: { at: number[]; smooth?: boolean }[];
}

export interface ViewOptions {
  /** Shade it in: "hatch", "cross" or "solid". Default none. */
  shade?: Shade;
  /** Width and height in px (default 200 for a solid; a chart uses `width` and `height`). */
  size?: number;
  /** Tilt towards the viewer in degrees (default 25). */
  tilt?: number;
  /** Turn around the vertical axis in degrees (default 35). */
  turn?: number;
  color?: string;
  pen?: Pen;
  roughness?: number;
  /** Fixes the hand. Without it every render is different. */
  seed?: number;
  animate?: boolean;
  /** Accessible name. */
  title?: string;
}

export interface SolidOptions extends ViewOptions {
  shape: SolidShape;
}

export interface BarChart3DOptions extends ViewOptions {
  data: { label: string; value: number; color?: string }[];
  width?: number;
  height?: number;
}

const INK = "var(--hw-color, #000)";
const PAPER = "var(--hw-paper, #fff)";
const SIDES = 32;

function box(x: number, y: number, z: number, w: number, h: number, d: number): Mesh {
  const points: Vec[] = [];
  for (const dz of [0, d]) for (const dy of [0, h]) for (const dx of [0, w]) points.push([x + dx, y + dy, z + dz]);
  const faces = [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]].map((at) => ({ at }));
  return { points, faces };
}

/** A base polygon joined to a top polygon of radius `top` (0 makes a point). */
function extrude(sides: number, top: number, smooth: boolean, spin = 0): Mesh {
  const ring = (r: number, y: number): Vec[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2 + spin;
      return [r * Math.cos(a), y, -r * Math.sin(a)];
    });
  const base = [...Array(sides).keys()];
  const next = (i: number) => (i + 1) % sides;
  const points = [...ring(1, -1), ...(top ? ring(top, 1) : [[0, 1, 0] as Vec])];
  const faces: Mesh["faces"] = base.map((i) => ({ at: top ? [i, next(i), sides + next(i), sides + i] : [i, next(i), sides], smooth }));
  faces.push({ at: [...base].reverse() });
  if (top) faces.push({ at: base.map((i) => sides + i) });
  return { points, faces };
}

function mesh(shape: Exclude<SolidShape, "sphere">): Mesh {
  if (shape === "cube") return box(-1, -1, -1, 2, 2, 2);
  if (shape === "cylinder") return extrude(SIDES, 1, true);
  if (shape === "cone") return extrude(SIDES, 0, true);
  return extrude(4, 0, false, Math.PI / 4);
}

/** Turn around y, then tilt around x. +z points at the viewer. */
function rotate([x, y, z]: Vec, turn: number, tilt: number): Vec {
  const [a, b] = [(turn * Math.PI) / 180, (tilt * Math.PI) / 180];
  const [x1, z1] = [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)];
  return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
}

/** True when the face looks at the viewer (its normal has a positive z). */
function facing(points: Vec[], at: number[]): boolean {
  let area = 0;
  at.forEach((p, i) => {
    const [x0, y0] = points[p];
    const [x1, y1] = points[at[(i + 1) % at.length]];
    area += x0 * y1 - x1 * y0;
  });
  return area > 1e-6;
}

/** Edges to draw: sharp edges of faces we can see, and the outline of curved surfaces. */
export function visibleEdges({ points, faces }: Mesh, turn: number, tilt: number): [number, number][] {
  const turned = points.map((p) => rotate(p, turn, tilt));
  const edges = new Map<string, { ends: [number, number]; front: number; smooth: number }>();
  for (const { at, smooth } of faces) {
    const front = facing(turned, at);
    at.forEach((a, i) => {
      const b = at[(i + 1) % at.length];
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      const edge = edges.get(key) ?? { ends: [a, b], front: 0, smooth: 0 };
      if (front) edge.front++;
      if (smooth) edge.smooth++;
      edges.set(key, edge);
    });
  }
  return [...edges.values()].filter((e) => (e.smooth === 2 ? e.front === 1 : e.front > 0)).map((e) => e.ends);
}

/** Joins edges that share a point, so a rim is one pen stroke instead of 32 little ones. */
function chain(edges: [number, number][]): number[][] {
  const left = [...edges];
  const chains: number[][] = [];
  while (left.length) {
    const path: number[] = left.shift()!;
    for (let i = 0; i < left.length; ) {
      const [a, b] = left[i];
      const [head, tail] = [path[0], path[path.length - 1]];
      if (a === tail) path.push(b);
      else if (b === tail) path.push(a);
      else if (a === head) path.unshift(b);
      else if (b === head) path.unshift(a);
      else {
        i++;
        continue;
      }
      left.splice(i, 1);
      i = 0;
    }
    chains.push(path);
  }
  return chains;
}

/** One drawing's pen. Seeded even when the caller gave no seed, so turning it doesn't make the lines jump. */
function hand(options: ViewOptions, seed: number) {
  let count = 0;
  const { animate = true, roughness = 1, color = INK, pen } = options;
  let delay = 0;
  const draw = (d: string, ink = color) => {
    // A seed per stroke, so one outline changing length while turning doesn't reshuffle the others.
    const rng = seeded(seed + ++count * 7919);
    const markup = strokePath({ d: sketch(d, rng, { roughness: roughness * 0.8 }), animate, pen, color: ink, delay, duration: 450, className: "hw-solid-stroke" });
    delay += 120;
    return markup;
  };
  /** `dark` shading is drawn denser. */
  const fill = (shape: string, box: [number, number, number, number], dark: boolean, ink = color, evenodd = false) => {
    if (!options.shade) return "";
    const rng = seeded(seed + ++count * 7919);
    const markup = shade(shape, box, options.shade, { rng, color: ink, animate, delay, roughness, pen, gap: dark ? 3.5 : 6.5, opacity: options.shade === "solid" && dark ? 0.42 : undefined }, evenodd);
    delay += 120;
    return markup;
  };
  return Object.assign(draw, { fill });
}

type Hand = ReturnType<typeof hand>;

/** Light comes from the upper left, a little in front. */
const LIGHT: Vec = [-0.5, 0.6, 0.62];

/** How lit a face is, from -1 to 1: its outward normal against the light. */
function light(points: Vec[], at: number[]): number {
  const [a, b, c] = [points[at[0]], points[at[1]], points[at[2]]];
  const [u, v] = [b.map((n, i) => n - a[i]), c.map((n, i) => n - a[i])];
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return normal.reduce((sum, n, i) => sum + n * LIGHT[i], 0) / (Math.hypot(...normal) || 1);
}

/** Shades the faces turned from the light, grouped by tone so a curved side reads as one patch. */
function toneMarkup(points: Vec[], screen: Point[], faces: Mesh["faces"], stroke: Hand, ink?: string): string {
  const tone = (f: Mesh["faces"][number]) => {
    const lit = light(points, f.at);
    return lit > 0.7 ? 0 : lit > 0.2 ? 1 : 2;
  };
  return [1, 2]
    .map((level) => {
      const patch = faces.filter((f) => tone(f) === level).map((f) => f.at.map((i) => screen[i]));
      if (!patch.length) return "";
      const all = patch.flat();
      const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      return stroke.fill(patch.map((p) => poly(p, true)).join(" "), [x, y, Math.max(...xs) - x, Math.max(...ys) - y], level === 2, ink);
    })
    .join("");
}

/** Paper-colored faces hide what is behind; the edges go on top. */
function solidMarkup(m: Mesh, turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, ink?: string): string {
  const turned = m.points.map((p) => rotate(p, turn, tilt));
  const screen = turned.map(to);
  const front = m.faces.filter((f) => facing(turned, f.at));
  const fills = front.map((f) => `<path d="${poly(f.at.map((i) => screen[i]), true)}" fill="${PAPER}" stroke="none" />`);
  const lines = chain(visibleEdges(m, turn, tilt)).map((path) => stroke(poly(path.map((i) => screen[i])), ink));
  return fills.join("") + toneMarkup(turned, screen, front, stroke, ink) + lines.join("");
}

/** A sphere's outline is a circle from every side; two great circles show it turning. */
function sphereMarkup(turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, seed: number): string {
  const [cx, cy] = to([0, 0, 0]);
  const radius = to([1, 0, 0])[0] - cx;
  const guides: Vec[][] = [(a: number): Vec => [Math.cos(a), 0, Math.sin(a)], (a: number): Vec => [0, Math.sin(a), Math.cos(a)]].map((at) =>
    Array.from({ length: SIDES }, (_, i) => rotate(at((i / SIDES) * Math.PI * 2), turn, tilt)),
  );
  const front = guides.map((ring) => {
    // Start just after the hidden half, so the visible half is one run.
    const start = ring.findIndex((p, i) => p[2] > 0 && ring[(i + SIDES - 1) % SIDES][2] <= 0);
    const from = Math.max(start, 0);
    const run = [...ring.slice(from), ...ring.slice(0, from)].filter((p) => p[2] > 0);
    return run.length > 1 ? stroke(poly(run.map(to))) : "";
  });
  // The shadow is a crescent along the lower right: the ball minus the same circle pushed towards the light.
  const box: [number, number, number, number] = [cx - radius, cy - radius, radius * 2, radius * 2];
  const crescent = (shift: number) => `${circle(cx, cy, radius)} ${circle(cx - radius * shift, cy - radius * shift, radius)}`;
  const inside = (markup: string) => {
    // Even-odd also keeps the sliver of the pushed circle outside the ball, so clip to the ball as well.
    if (!markup) return "";
    const id = `hw-ball-${seed.toString(36)}`;
    return `<clipPath id="${id}"><circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}" /></clipPath><g clip-path="url(#${id})">${markup}</g>`;
  };
  const shadow = inside(stroke.fill(crescent(0.45), box, false, undefined, true) + stroke.fill(crescent(0.18), box, true, undefined, true));
  return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}" fill="${PAPER}" />${shadow}${stroke(circle(cx, cy, radius))}${front.join("")}`;
}

function frame(w: number, h: number, title: string, body: string, pen?: Pen): string {
  return (
    `<svg class="hw-solid ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt(h)}" ` +
    `viewBox="0 0 ${fmt(w)} ${fmt(h)}" role="img" aria-label="${escapeAttr(title)}" style="overflow:visible">${applyPen(pen, body)}</svg>`
  );
}

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/** Renders a hand-drawn 3D shape as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderSolid(options: SolidOptions): string {
  const { shape, size = 200, tilt = 25, turn = 35, seed = newSeed() } = options;
  // Room for the farthest corner at any angle, so nothing clips while turning.
  const scale = size / 2 / 1.8;
  const to = ([x, y]: Vec): Point => [size / 2 + x * scale, size / 2 - y * scale];
  const stroke = hand(options, seed);
  const body = shape === "sphere" ? sphereMarkup(turn, tilt, to, stroke, seed) : solidMarkup(mesh(shape), turn, tilt, to, stroke);
  return frame(size, size, options.title ?? shape, body, options.pen);
}

/** Letter shapes are picked at random, so keep each label's per chart, or it would flicker while turning. */
const labels = new Map<string, ReturnType<typeof layoutLine>>();

function label(value: string, seed: number, animate: boolean, pen?: Pen) {
  const key = JSON.stringify([value, seed, animate, pen]);
  const line = labels.get(key) ?? layoutLine(value, { animate, pen });
  labels.set(key, line);
  // ponytail: oldest-first cap; a page won't have hundreds of live 3D labels.
  if (labels.size > 500) labels.delete(labels.keys().next().value!);
  return line;
}

/** Renders a 3D bar chart as an <svg> string. Negative and non-numeric values count as 0. */
export function renderBarChart3D(options: BarChart3DOptions): string {
  const { data, width = 360, height = 240, tilt = 25, turn = 35, seed = newSeed() } = options;
  const values = data.map((d) => (Number.isFinite(d.value) ? Math.max(d.value, 0) : 0));
  const max = Math.max(...values, 0) || 1;
  const span = Math.max(data.length * 1.5 - 0.5, 1);
  const scale = Math.min((width - 40) / Math.hypot(span, 1), (height - 70) / 4);
  const to = ([x, y]: Vec): Point => [width / 2 + x * scale, height / 2 + 10 - y * scale];
  const stroke = hand(options, seed);
  const bars = data.map((d, i) => {
    const x = -span / 2 + i * 1.5;
    const tall = Math.max((values[i] / max) * 3, 0.02);
    return { d, i, x, tall, depth: rotate([x + 0.5, 0, 0], turn, tilt)[2] };
  });
  const text = (value: string, [x, y]: Point) => {
    const line = label(value, seed, options.animate ?? true, options.pen);
    return `<g transform="translate(${fmt(x - line.width * 0.25)} ${fmt(y - LETTER_HEIGHT * 0.25)}) scale(0.5)">${line.paths}</g>`;
  };
  // Far bars first, so near ones cover them.
  const body = [...bars]
    .sort((a, b) => a.depth - b.depth)
    .map(({ d, i, x, tall }) => {
      const ink = d.color ?? options.color ?? INK;
      const shapes = solidMarkup(box(x, -1.5, -0.5, 1, tall, 1), turn, tilt, to, stroke, ink);
      const [vx, vy] = to(rotate([x + 0.5, -1.5 + tall, 0], turn, tilt));
      const [lx, ly] = to(rotate([x + 0.5, -1.5, 0.5], turn, tilt));
      return `<g>${shapes}${text(String(values[i]), [vx, vy - 20])}${text(d.label, [lx, ly + 16])}</g>`;
    });
  const title = options.title ?? `3D bar chart: ${data.map((d, i) => `${d.label} ${values[i]}`).join(", ")}`;
  return frame(width, height, title, body.join(""), options.pen);
}

export interface InteractiveOptions extends AttachOptions {
  /** Degrees per second to turn on its own (default 0). Ignored with reduced motion. */
  spin?: number;
  /** Let people turn it by dragging or with the arrow keys (default true). */
  drag?: boolean;
}

function interactive(
  target: HTMLElement | string,
  options: ViewOptions & InteractiveOptions,
  render: (view: { turn: number; tilt: number; seed: number; animate: boolean }) => string,
): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  const { spin = 0, drag = true, animate = true } = options;
  const view = { turn: options.turn ?? 35, tilt: options.tilt ?? 25, seed: options.seed ?? newSeed() };
  const redraw = () => (el.innerHTML = render({ ...view, animate: false }));
  const turnBy = (turn: number, tilt: number) => {
    view.turn += turn;
    view.tilt = Math.max(-80, Math.min(80, view.tilt + tilt));
    redraw();
  };

  let frameId = 0;
  let held: { x: number; y: number } | undefined;
  const start = () => {
    if (!spin || frameId || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (!held) turnBy((spin * (now - last)) / 1000, 0);
      last = now;
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
  };

  el.innerHTML = render({ ...view, animate });
  const detach = animate
    ? attach(el, { ...options, onFinish: (done) => (start(), options.onFinish?.(done)) })
    : (start(), () => {});

  const down = (e: PointerEvent) => {
    held = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!held) return;
    turnBy((e.clientX - held.x) * 0.5, (e.clientY - held.y) * 0.5);
    held = { x: e.clientX, y: e.clientY };
  };
  const up = () => (held = undefined);
  const keys: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
  const key = (e: KeyboardEvent) => {
    if (!keys[e.key]) return;
    e.preventDefault();
    turnBy(...keys[e.key]);
  };
  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, keydown: key } as unknown as Record<string, EventListener>;
  if (drag) {
    el.tabIndex = 0;
    el.style.touchAction = "none";
    el.style.cursor = "grab";
    for (const [type, fn] of Object.entries(listeners)) el.addEventListener(type, fn);
  }

  return () => {
    detach();
    cancelAnimationFrame(frameId);
    for (const [type, fn] of Object.entries(listeners)) el.removeEventListener(type, fn);
  };
}

/** Draws a 3D shape into `target`; drag to turn it, or set `spin`. Returns a cleanup. */
export function drawSolid(target: HTMLElement | string, options: SolidOptions & InteractiveOptions): () => void {
  return interactive(target, options, (view) => renderSolid({ ...options, ...view }));
}

/** Draws a 3D bar chart into `target`; drag to turn it, or set `spin`. Returns a cleanup. */
export function drawBarChart3D(target: HTMLElement | string, options: BarChart3DOptions & InteractiveOptions): () => void {
  return interactive(target, options, (view) => renderBarChart3D({ ...options, ...view }));
}
