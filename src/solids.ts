/**
 * Hand-drawn 3D: convex solids and 3D bar charts, drawn flat (orthographic) with the same pen as everything else.
 * Every solid here is convex, so hiding the faces that look away is exact hidden-line removal.
 */
import { seeded } from "./engine/random.js";
import { shade, type Shade } from "./engine/shade.js";
import { sketch } from "./engine/sketch.js";
import { circle, poly, type Point } from "./engine/shapes.js";
import { DRAW_CLASS, applyPen, escapeAttr, fmt, strokePath, type Pen, fitGrain } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, layoutLine } from "./renderer.js";

export type SolidShape = "cube" | "cuboid" | "sphere" | "cylinder" | "cone" | "pyramid";

export type Vec = [number, number, number];

interface Mesh {
  points: Vec[];
  /** Point indices, counter-clockwise seen from outside. `smooth` faces are one curved surface. */
  faces: { at: number[]; smooth?: boolean }[];
}

export interface ViewOptions {
  /** Corners of every solid but the sphere, and of 3D bars. "squircle" is the smooth, app-icon kind. Default "sharp". */
  corners?: "sharp" | "round" | "squircle";
  /** How big those corners are, from 0 to 1 (default 0.5). */
  cornerRadius?: number;
  /** Line thickness (default 2). */
  strokeWidth?: number;
  /** How lines end and turn corners (default "round"). The difference shows with thicker lines. */
  edges?: "round" | "square" | "pointed";
  /** Color of the faces (default the `--hw-paper` variable, or white). */
  faceColor?: string;
  /** Color of the shading lines (default: the line color). */
  shadeColor?: string;
  /**
   * Where the light comes from, as seen by the viewer: [right, up, towards you]. Default upper left, a little in front.
   * Affects `shade` and `shadow`.
   */
  light?: Vec;
  /** Cast a shadow on the ground (default false). Uses the `shade` style, or hatching. */
  shadow?: boolean;
  /** How dark the cast shadow is, from 0 (invisible) to 1 (black). Default 0.3. */
  shadowDarkness?: number;
  /** How soft the shadow's edge is, from 0 (hard, default) to 1 (very soft). */
  shadowSoftness?: number;
  /** Default: the drawing's ink color. */
  shadowColor?: string;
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
  /** Stretch: 1 is the regular shape. Ignored by "cube" and "sphere", which keep their proportions (use `size`); use "cuboid" to stretch (its width starts at 1.6). */
  dimensions?: { width?: number; height?: number; depth?: number };
}

export interface BarChart3DOptions extends ViewOptions {
  data: { label: string; value: number; color?: string }[];
  width?: number;
  height?: number;
}

const INK = "var(--hw-color, #000)";
const LIGHT: Vec = [-0.5, 0.6, 0.62];
const PAPER = "var(--hw-paper, #fff)";
const SIDES = 32;
/** [stroke-linecap, stroke-linejoin] for each edge style. */
const EDGES = { round: ["round", "round"], square: ["square", "bevel"], pointed: ["butt", "miter"] } as const;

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
  if (shape === "cube" || shape === "cuboid") return box(-1, -1, -1, 2, 2, 2);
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
  const draw = (d: string, ink = color, loose = 1.3) => {
    // A seed per stroke, so one outline changing length while turning doesn't reshuffle the others.
    const rng = seeded(seed + ++count * 7919);
    const [linecap, linejoin] = EDGES[options.edges ?? "round"] ?? EDGES.round;
    const markup = strokePath({ d: sketch(d, rng, { roughness: roughness * loose }), animate, pen, color: ink, delay, duration: 450, width: options.strokeWidth, linecap, linejoin, className: "hw-solid-stroke" });
    delay += 120;
    return markup;
  };
  let slot = 0;
  /**
   * Shades `shape` at darkness `level` (1 light to 3 darkest). Every call takes a slot, even with nothing to
   * shade, so each patch keeps its own lines while the light moves and only its outline changes.
   */
  const fill = (shape: string, box: [number, number, number, number], level: number, ink = color, style = options.shade, evenodd = false, strength?: number) => {
    const rng = seeded(seed + ++slot * 104729);
    if (!style || !shape) return "";
    const [gap, opacity] = [[8, 0.14], [5, 0.28], [3.2, 0.45]][level - 1];
    return shade(shape, box, style, { rng, color: ink === color ? (options.shadeColor ?? color) : ink, animate, delay, roughness, pen, gap, opacity: strength ?? (style === "solid" ? opacity : undefined) }, evenodd);
  };
  return Object.assign(draw, { fill, shaded: !!options.shade, light: normalize(options.light ?? LIGHT), face: escapeAttr(options.faceColor ?? PAPER) });
}

function normalize(v: Vec): Vec {
  const length = Math.hypot(...v);
  return length ? (v.map((n) => n / length) as Vec) : LIGHT;
}

type Hand = ReturnType<typeof hand>;

/** Lambert's cosine law: how directly a face's outward normal points at the light, 0 (away) to 1 (head on). */
export function brightness(points: Vec[], at: number[], light: Vec): number {
  const [a, b, c] = [points[at[0]], points[at[1]], points[at[2]]];
  const [u, v] = [b.map((n, i) => n - a[i]), c.map((n, i) => n - a[i])];
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return Math.max(0, normal.reduce((sum, n, i) => sum + n * light[i], 0) / (Math.hypot(...normal) || 1));
}

function bounds(points: Point[]): [number, number, number, number] {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

/** Shades the faces by how little light they get, grouped by tone so a curved side reads as one patch. */
function toneMarkup(points: Vec[], screen: Point[], faces: Mesh["faces"], stroke: Hand, ink?: string): string {
  // The box of the whole shape, not of the patch, so hatch lines don't slide as the light moves.
  const box = bounds(faces.flatMap((f) => f.at.map((i) => screen[i])));
  const tones = faces.map((f) => {
    const lit = brightness(points, f.at, stroke.light);
    return lit > 0.7 ? 0 : lit > 0.45 ? 1 : lit > 0.15 ? 2 : 3;
  });
  return [1, 2, 3]
    .map((level) => {
      const patch = faces.filter((_, i) => tones[i] === level).map((f) => poly(f.at.map((i) => screen[i]), true));
      return stroke.fill(patch.join(" "), box, level, ink);
    })
    .join("");
}

/** Convex hull (monotone chain). */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * Where the light throws `points` onto the ground at height `floor`: each point slides away from the light
 * until it lands. A convex solid's shadow is the hull of those landing spots.
 */
export function castShadow(points: Vec[], light: Vec, turn: number, tilt: number, floor: number): Vec[] {
  // The light is given as the viewer sees it; the ground is level before the tilt, so undo the tilt first.
  const [x, y, z] = rotate(light, 0, -tilt);
  // No light from above, no shadow on the ground.
  if (y <= 0) return [];
  // A light near the horizon would throw an endless shadow.
  const up = Math.max(y, 0.35);
  return points.map((p) => {
    const [px, py, pz] = rotate(p, turn, 0);
    const t = (py - floor) / up;
    return rotate([px - x * t, floor, pz - z * t], 0, tilt);
  });
}

/** The ground is only visible from above. */
function shadowMarkup(points: Vec[], floor: number, turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, options: ViewOptions): string {
  if (!options.shadow) return "";
  const spots = tilt > 0 ? hull(castShadow(points, stroke.light, turn, tilt, floor).map(to)) : [];
  const shape = spots.length > 2 ? poly(spots, true) : "";
  const unit = (n: number | undefined, fallback: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n!)) : fallback);
  const style = options.shade ?? "hatch";
  const darkness = unit(options.shadowDarkness, 0.3);
  // Lines leave paper showing between them, so they need more ink than a solid patch to look as dark.
  const strength = style === "solid" ? darkness : Math.min(1, darkness * 2.5);
  const markup = stroke.fill(shape, shape ? bounds(spots) : [0, 0, 0, 0], 2, options.shadowColor, style, false, strength);
  const blur = unit(options.shadowSoftness, 0) * 8;
  if (!markup || !blur) return markup;
  // Named by its blur alone: two drawings sharing a name get the same filter, which is harmless.
  const id = `hw-soft-${Math.round(blur * 100)}`;
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-2000" y="-2000" width="5000" height="5000"><feGaussianBlur stdDeviation="${fmt(blur)}" /></filter>` +
    `<g filter="url(#${id})">${markup}</g>`
  );
}

/** Paper-colored faces hide what is behind; the edges go on top. */
function solidMarkup(m: Mesh, turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, ink?: string): string {
  const turned = m.points.map((p) => rotate(p, turn, tilt));
  const screen = turned.map(to);
  const front = m.faces.filter((f) => facing(turned, f.at));
  const fills = front.map((f) => `<path d="${poly(f.at.map((i) => screen[i]), true)}" fill="${stroke.face}" stroke="none" />`);
  const lines = chain(visibleEdges(m, turn, tilt)).map((path) => stroke(poly(path.map((i) => screen[i])), ink));
  return fills.join("") + toneMarkup(turned, screen, front, stroke, ink) + lines.join("");
}

/** A ball of little flat faces, whose corners throw the sphere's shadow. */
function ball(rows = 9, columns = 18): Mesh {
  const points: Vec[] = [];
  for (let r = 0; r <= rows; r++) {
    const lat = (r / rows - 0.5) * Math.PI;
    for (let c = 0; c < columns; c++) {
      const lon = (c / columns) * Math.PI * 2;
      points.push([Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)]);
    }
  }
  const faces: Mesh["faces"] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [a, b] = [r * columns + c, r * columns + ((c + 1) % columns)];
      // The rows at the poles are triangles.
      faces.push({ at: r === 0 ? [a, b + columns, a + columns] : r === rows - 1 ? [a, b, a + columns] : [a, b, b + columns, a + columns] });
    }
  }
  return { points, faces };
}

/**
 * Outline of the part of a unit sphere brighter than `t`, as the viewer sees it: the circle of points where the
 * light meets the surface at that brightness, with its far side pulled round onto the sphere's edge.
 */
function litCap(light: Vec, t: number): Vec[] {
  const [x, y, z] = light;
  const flat = Math.hypot(x, y);
  // Two directions square to the light and to each other.
  const u: Vec = flat > 1e-6 ? [-y / flat, x / flat, 0] : [1, 0, 0];
  const v: Vec = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
  const r = Math.sqrt(1 - t * t);
  const ring = Array.from({ length: 64 }, (_, i): Vec => {
    const a = (i / 64) * Math.PI * 2;
    return light.map((n, k) => n * t + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * r) as Vec;
  });
  if (ring.every((p) => p[2] < 0)) return [];
  return ring.map(([px, py, pz]) => (pz >= 0 ? [px, py, pz] : [px / (Math.hypot(px, py) || 1), py / (Math.hypot(px, py) || 1), 0]));
}

/** A sphere's outline is a circle from every side; two great circles show it turning. */
function sphereMarkup(turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, shaded: boolean, size: number): string {
  const [cx, cy] = to([0, 0, 0]);
  const radius = to([size, 0, 0])[0] - cx;
  const guides: Vec[][] = [(a: number): Vec => [Math.cos(a), 0, Math.sin(a)], (a: number): Vec => [0, Math.sin(a), Math.cos(a)]].map((at) =>
    Array.from({ length: SIDES }, (_, i) => rotate(at((i / SIDES) * Math.PI * 2), turn, tilt)),
  );
  const front = guides.map((ring) => {
    // Start just after the hidden half, so the visible half is one run.
    const start = ring.findIndex((p, i) => p[2] > 0 && ring[(i + SIDES - 1) % SIDES][2] <= 0);
    const from = Math.max(start, 0);
    const run = [...ring.slice(from), ...ring.slice(0, from)].filter((p) => p[2] > 0);
    return run.length > 1 ? stroke(poly(run.map(([x, y, z]): Point => to([x * size, y * size, z * size])))) : "";
  });
  // The ball looks the same however it turns, so its lighting depends only on the light.
  let shading = "";
  if (shaded) {
    const box: [number, number, number, number] = [cx - radius, cy - radius, radius * 2, radius * 2];
    // Each tone is the band between two lines of equal brightness; the darkest runs out to the outline.
    const caps = [0.7, 0.45, 0.15].map((t) => litCap(stroke.light, t).map(([x, y, z]): Point => to([x * size, y * size, z * size])));
    const outline = circle(cx, cy, radius);
    const path = (cap: Point[]) => (cap.length ? poly(cap, true) : "");
    shading = [1, 2, 3]
      .map((level) => {
        const outer = level === 3 ? outline : path(caps[level]);
        return stroke.fill(outer && `${outer} ${path(caps[level - 1])}`, box, level, undefined, undefined, true);
      })
      .join("");
  }
  return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}" fill="${stroke.face}" />${shading}${stroke(circle(cx, cy, radius))}${front.join("")}`;
}

function frame(w: number, h: number, title: string, body: string, pen?: Pen): string {
  return (
    `<svg class="hw-solid ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt(h)}" ` +
    `viewBox="0 0 ${fmt(w)} ${fmt(h)}" role="img" aria-label="${escapeAttr(title)}" style="overflow:visible">${applyPen(pen, body)}</svg>`
  );
}

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/**
 * How a corner curves: [its size as a share of half the shortest side, how close its handles pull to the corner,
 * the superellipse power of its surface,
 * how far face outlines sit inside the edge (in radii), more where the surface falls away sooner]. A squircle is bigger and hugs the corner, so the curve eases in.
 */
const CORNERS = { round: [0.65, 0.55, 2, 0.75], squircle: [0.95, 0.8, 4, 0.45] } as const;

/** A box from `low` to `low + sides`, with its corners worn down. */
function rounded(low: Vec, sides: Vec, options: ViewOptions) {
  const [share, handle, power, inset] = CORNERS[options.corners as keyof typeof CORNERS];
  const radius = Number.isFinite(options.cornerRadius) ? Math.min(1, Math.max(0, options.cornerRadius!)) : 0.5;
  const half = sides.map((n) => n / 2) as Vec;
  const middle = low.map((n, i) => n + half[i]) as Vec;
  const r = Math.min(...half) * radius * share;

  // Points all over the corners. The box is convex, so their hull on screen is its outline.
  const points: Vec[] = [];
  const steps = Array.from({ length: 13 }, (_, i) => (i * Math.PI) / 24);
  for (let corner = 0; corner < 8; corner++) {
    const sign = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1, corner & 4 ? 1 : -1];
    for (const a of steps) {
      for (const b of steps) {
        const d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
        const length = d.reduce((sum, n) => sum + Math.abs(n) ** power, 0) ** (1 / power);
        points.push(d.map((n, i) => middle[i] + sign[i] * (half[i] - r + (n / length) * r)) as Vec);
      }
    }
  }

  /** The flat part of each of the six faces: its normal, and its outline as a path once projected. */
  const faces = [0, 1, 2].flatMap((axis) =>
    [-1, 1].map((side) => {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const normal: Vec = [0, 0, 0];
      normal[axis] = side;
      // Pulled in from the edge, leaving the curved band between neighbouring faces.
      const [a, b] = [half[u] - r * inset, half[v] - r * inset];
      const e = Math.min(r, a, b);
      const path = (to: (p: Vec) => Point) => {
        const at = (x: number, y: number) => {
          const p: Vec = [...middle];
          p[axis] += side * half[axis];
          p[u] += x;
          p[v] += y;
          return to(p).map(fmt).join(" ");
        };
        let d = `M${at(-a + e, -b)}`;
        // Each corner: a straight side up to it, then one curve. Orthographic projection keeps the curve exact.
        for (const [cx, cy, inX, inY, outX, outY] of [[a, -b, -1, 0, 0, 1], [a, b, 0, -1, -1, 0], [-a, b, 1, 0, 0, -1], [-a, -b, 0, 1, 1, 0]]) {
          d += ` L${at(cx + inX * e, cy + inY * e)} C${at(cx + inX * e * (1 - handle), cy + inY * e * (1 - handle))} ${at(cx + outX * e * (1 - handle), cy + outY * e * (1 - handle))} ${at(cx + outX * e, cy + outY * e)}`;
        }
        return `${d} Z`;
      };
      return { normal, path };
    }),
  );
  const core = Array.from({ length: 8 }, (_, i) => middle.map((n, k) => n + (i & (1 << k) ? 1 : -1) * (half[k] - r)) as Vec);
  const flats = faces.map(({ normal }) => {
    const axis = normal.findIndex(Boolean);
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const p: Vec = [...middle];
      p[axis] += normal[axis] * half[axis];
      p[u] += a * (half[u] - r);
      p[v] += b * (half[v] - r);
      return p;
    });
    return { points: quad, normal };
  });
  return { points, faces, core, r, power, flats };
}

interface Soft {
  points: Vec[];
  /** `line` is false for the facets of a curved side, which are shaded but not outlined. */
  faces: { normal: Vec; path: (to: (p: Vec) => Point) => string; line?: boolean }[];
  /** The surface again, for shading: the shape is `core` grown by a ball of radius `r`, with `flats` as its flat parts. */
  core: Vec[];
  r: number;
  power: number;
  flats: { points: Vec[]; normal: Vec }[];
}

/**
 * The whole surface of a rounded shape as small patches, corners and edges included, each with the way it faces.
 * A patch spans four neighbouring directions: its corners are the farthest points of the shape in each.
 */
function patches({ core, r, power, flats }: Soft): { points: Vec[]; normal: Vec }[] {
  const [rows, columns] = [18, 36];
  const direction = (row: number, column: number): Vec => {
    const [a, b] = [(column / columns) * Math.PI * 2, (row / rows - 0.5) * Math.PI];
    return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
  };
  const farthest = (n: Vec): Vec => {
    const along = (p: Vec) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    const from = core.reduce((best, p) => (along(p) > along(best) ? p : best));
    // Where a ball with a superellipse profile faces `n`.
    const bent = n.map((v) => Math.sign(v) * Math.abs(v) ** (1 / (power - 1)));
    const length = bent.reduce((sum, v) => sum + Math.abs(v) ** power, 0) ** (1 / power);
    return from.map((v, i) => v + (bent[i] / length) * r) as Vec;
  };
  const grid = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns }, (_, column) => farthest(direction(row, column))));
  const curved = grid.slice(1).flatMap((above, row) =>
    above.map((_, column) => {
      const next = (column + 1) % columns;
      return { points: [grid[row][column], grid[row][next], above[next], above[column]], normal: direction(row + 0.5, column + 0.5) };
    }),
  );
  return [...flats, ...curved];
}

/**
 * A cylinder, cone or pyramid with its corners worn down: a smaller copy inside, grown back by a ball.
 * `half` is the shape's half width, height and depth.
 */
function roundedMesh(m: Mesh, [w, h, d]: Vec, shape: "cylinder" | "cone" | "pyramid", options: ViewOptions): Soft {
  const [share, handle, power, inset] = CORNERS[options.corners as keyof typeof CORNERS];
  const radius = Number.isFinite(options.cornerRadius) ? Math.min(1, Math.max(0, options.cornerRadius!)) : 0.5;
  /** The outward unit normal of a face (Newell's method). */
  const normalOf = (points: Vec[], at: number[]): Vec => {
    const n: Vec = [0, 0, 0];
    at.forEach((index, i) => {
      const [a, b] = [points[index], points[at[(i + 1) % at.length]]];
      for (let k = 0; k < 3; k++) {
        const [u, v] = [(k + 1) % 3, (k + 2) % 3];
        n[k] += (a[u] - b[u]) * (a[v] + b[v]);
      }
    });
    return normalize(n);
  };

  // How far inside the shape a ball of radius r rolls: straight in for a cylinder, toward the incentre otherwise.
  let r: number;
  let core: Vec[];
  if (shape === "cylinder") {
    r = Math.min(w, h, d) * radius * share;
    core = m.points.map(([x, y, z]): Vec => [x * (1 - r / w), y * (1 - r / h), z * (1 - r / d)]);
  } else {
    const flattest = Math.min(...m.faces.map((f) => normalOf(m.points, f.at)[1]).filter((y) => y > 0));
    const inner = Math.min(w, d, (2 * h * flattest) / (1 + flattest));
    // Pointed shapes stop looking like themselves sooner than a box, so their corners are smaller.
    r = inner * radius * share * 0.55;
    const middle: Vec = [0, -h + inner, 0];
    core = m.points.map((p) => p.map((n, i) => middle[i] + (n - middle[i]) * (1 - r / inner)) as Vec);
  }

  // ponytail: every core point times every ball point (up to 30k) per redraw; thin these if spinning stutters.
  const ball: Vec[] = [];
  for (let i = -6; i <= 6; i++) {
    for (let j = 0; j < 36; j++) {
      const [a, b] = [(j / 36) * Math.PI * 2, (i / 12) * Math.PI];
      const unit = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      const length = unit.reduce((sum, n) => sum + Math.abs(n) ** power, 0) ** (1 / power);
      ball.push(unit.map((n) => (n / length) * r) as Vec);
    }
  }
  const points = core.flatMap((p) => ball.map((q) => p.map((n, i) => n + q[i]) as Vec));

  const curved = m.faces.filter((f) => f.smooth).map((f) => ({ at: f.at, normal: normalOf(m.points, f.at) }));
  const cornerNormal = (index: number): Vec => {
    const around = curved.filter((f) => f.at.includes(index));
    return normalize([0, 1, 2].map((k) => around.reduce((sum, f) => sum + f.normal[k], 0)) as Vec);
  };

  const faces = m.faces.map(({ at, smooth }) => {
    const normal = normalOf(m.points, at);
    const corners = at.map((i) => core[i]);
    const centre = [0, 1, 2].map((k) => corners.reduce((sum, p) => sum + p[k], 0) / corners.length) as Vec;
    // The flat part, spread a little into the curve so it reads as a face and not as a hole.
    const flat = corners.map((p, corner) => {
      const out = smooth ? cornerNormal(at[corner]) : normal;
      const away = Math.hypot(...p.map((n, i) => n - centre[i])) || 1;
      const spread = smooth ? 1 : 1 + (r * (1 - inset)) / away;
      return p.map((n, i) => centre[i] + (n - centre[i]) * spread + out[i] * r) as Vec;
    });
    const path = (to: (p: Vec) => Point) => {
      const screen = flat.map(to);
      // A ring or a curved side is smooth already; only real corners get eased.
      if (smooth || screen.length > 4) return poly(screen, true);
      const toward = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const text = (p: Point) => p.map(fmt).join(" ");
      const bends = screen.map((corner, i) => {
        const [before, after] = [screen[(i + screen.length - 1) % screen.length], screen[(i + 1) % screen.length]];
        const ease = (other: Point) => Math.min(0.4, radius * share * 0.45) * (other ? 1 : 0);
        const [from, until] = [toward(corner, before, ease(before)), toward(corner, after, ease(after))];
        return { from, until, curve: `C${text(toward(from, corner, handle))} ${text(toward(until, corner, handle))} ${text(until)}` };
      });
      return `M${text(bends[0].until)} ${[...bends.slice(1), bends[0]].map((b) => `L${text(b.from)} ${b.curve}`).join(" ")} Z`;
    };
    return { normal, path, line: !smooth };
  });
  // The curved sides come out of the patches; only the flat faces are added to them.
  const flats = m.faces.filter((f) => !f.smooth).map(({ at }) => {
    const normal = normalOf(m.points, at);
    return { points: at.map((i) => core[i].map((n, k) => n + normal[k] * r) as Vec), normal };
  });
  return { points, faces, core, r, power, flats };
}

function roundedMarkup(shape: Soft, turn: number, tilt: number, to: (p: Vec) => Point, stroke: Hand, ink?: string): string {
  const screen = (p: Vec) => to(rotate(p, turn, tilt));
  const outline = hull(shape.points.map(screen));
  const front = shape.faces.filter((f) => rotate(f.normal, turn, tilt)[2] > 0.02);
  const box = bounds(outline);
  const tones: string[][] = [[], [], [], []];
  if (stroke.shaded) {
    for (const patch of patches(shape)) {
      const normal = rotate(patch.normal, turn, tilt);
      if (normal[2] <= 0) continue;
      const lit = Math.max(0, normal.reduce((sum, n, i) => sum + n * stroke.light[i], 0));
      const level = lit > 0.7 ? 0 : lit > 0.45 ? 1 : lit > 0.15 ? 2 : 3;
      if (!level) continue;
      const on = patch.points.map(screen);
      // All wound the same way, so patches that overlap add up instead of cutting holes.
      const area = on.reduce((sum, [x, y], i) => sum + x * on[(i + 1) % on.length][1] - on[(i + 1) % on.length][0] * y, 0);
      tones[level].push(poly(area < 0 ? on.reverse() : on, true));
    }
  }
  const shading = [1, 2, 3].map((level) => stroke.fill(tones[level].join(" "), box, level, ink));
  return (
    `<path d="${poly(outline, true)}" fill="${stroke.face}" stroke="none" />${shading.join("")}` +
    stroke(poly(outline, true), ink, 0.2) +
    front.filter((f) => f.line !== false).map((f) => stroke(f.path(screen), ink, 0.5)).join("")
  );
}

const isRounded = (options: ViewOptions) => options.corners === "round" || options.corners === "squircle";

/** Renders a hand-drawn 3D shape as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderSolid(options: SolidOptions): string {
  const { shape, size = 200, tilt = 25, turn = 35, seed = newSeed() } = options;
  const stretch = (n: number | undefined) => (Number.isFinite(n) && n! > 0 ? n! : 1);
  // A cuboid left alone should not look like a cube.
  const w = stretch(options.dimensions?.width ?? (shape === "cuboid" ? 1.6 : 1));
  const even = shape === "cube" || shape === "sphere";
  const [h, d] = even ? [w, w] : [stretch(options.dimensions?.height), stretch(options.dimensions?.depth)];
  // Room for the farthest corner at any angle, so nothing clips while turning.
  const scale = size / 2 / (1.8 * (shape === "sphere" ? w : Math.hypot(w, h, d) / Math.sqrt(3)));
  const to = ([x, y]: Vec): Point => [size / 2 + x * scale, size / 2 - y * scale];
  const stroke = hand(options, seed);
  const plain = shape === "sphere" ? ball() : mesh(shape);
  const solid: Mesh = { ...plain, points: plain.points.map(([x, y, z]): Vec => [x * w, y * h, z * d]) };
  const soft =
    !isRounded(options) || shape === "sphere"
      ? undefined
      : shape === "cube" || shape === "cuboid"
        ? rounded([-w, -h, -d], [w * 2, h * 2, d * 2], options)
        : roundedMesh(solid, [w, h, d], shape, options);
  const points = soft?.points ?? solid.points;
  const floor = Math.min(...points.map((p) => p[1]));
  const shadow = shadowMarkup(points, floor, turn, tilt, to, stroke, options);
  const body =
    shadow +
    (shape === "sphere"
      ? sphereMarkup(turn, tilt, to, stroke, !!options.shade, w)
      : soft
        ? roundedMarkup(soft, turn, tilt, to, stroke)
        : solidMarkup(solid, turn, tilt, to, stroke));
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
  // Every shadow lies on the floor, so all of them go under all the bars.
  const shadows = bars.map(({ x, tall }) => shadowMarkup(box(x, -1.5, -0.5, 1, tall, 1).points, -1.5, turn, tilt, to, stroke, options));
  // Far bars first, so near ones cover them.
  const body = [...bars]
    .sort((a, b) => a.depth - b.depth)
    .map(({ d, i, x, tall }) => {
      const ink = d.color ?? options.color ?? INK;
      const shapes = isRounded(options)
        ? roundedMarkup(rounded([x, -1.5, -0.5], [1, tall, 1], options), turn, tilt, to, stroke, ink)
        : solidMarkup(box(x, -1.5, -0.5, 1, tall, 1), turn, tilt, to, stroke, ink);
      const [vx, vy] = to(rotate([x + 0.5, -1.5 + tall, 0], turn, tilt));
      const [lx, ly] = to(rotate([x + 0.5, -1.5, 0.5], turn, tilt));
      return `<g>${shapes}${text(String(values[i]), [vx, vy - 20])}${text(d.label, [lx, ly + 16])}</g>`;
    });
  const title = options.title ?? `3D bar chart: ${data.map((d, i) => `${d.label} ${values[i]}`).join(", ")}`;
  return frame(width, height, title, shadows.join("") + body.join(""), options.pen);
}

export interface InteractiveOptions extends AttachOptions {
  /** Degrees per second to turn on its own (default 0). Ignored with reduced motion. */
  spin?: number;
  /** The light follows the pointer around the page (default false). Needs `shade` or `shadow` to show. */
  follow?: boolean;
  /**
   * An element that acts as a lamp: drag it (or focus it and use the arrow keys), leave it anywhere, and the
   * light comes from there. Several drawings can share one. Position it yourself; `follow` overrides it.
   */
  lamp?: HTMLElement | string;
  /**
   * Told where the light is whenever `lamp` or `follow` moves it. Place the light by eye, keep the numbers,
   * then pass them as `light` and ship without a lamp.
   */
  onLight?: (light: Vec) => void;
  /** Let people turn it by dragging or with the arrow keys (default true). */
  drag?: boolean;
}

const LAMP_MOVED = "hw-lamp";
const lamps = new WeakSet<HTMLElement>();

/** Makes `lamp` draggable, once however many drawings share it. It stays where it is let go. */
function movable(lamp: HTMLElement): void {
  if (lamps.has(lamp)) return;
  lamps.add(lamp);
  let [x, y] = [0, 0];
  let held: { x: number; y: number } | undefined;
  const moveBy = (dx: number, dy: number) => {
    [x, y] = [x + dx, y + dy];
    lamp.style.translate = `${x}px ${y}px`;
    window.dispatchEvent(new Event(LAMP_MOVED));
  };
  lamp.tabIndex = 0;
  lamp.style.touchAction = "none";
  lamp.style.cursor = "move";
  if (!lamp.hasAttribute("aria-label")) lamp.setAttribute("aria-label", "Light source: drag, or use the arrow keys");
  lamp.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    held = { x: e.clientX, y: e.clientY };
    lamp.setPointerCapture(e.pointerId);
  });
  lamp.addEventListener("pointermove", (e) => {
    if (!held) return;
    moveBy(e.clientX - held.x, e.clientY - held.y);
    held = { x: e.clientX, y: e.clientY };
  });
  for (const type of ["pointerup", "pointercancel"]) lamp.addEventListener(type, () => (held = undefined));
  lamp.addEventListener("keydown", (e) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
    if (!step[e.key]) return;
    e.preventDefault();
    moveBy(...step[e.key]);
  });
}

function interactive(
  target: HTMLElement | string,
  options: ViewOptions & InteractiveOptions,
  render: (view: { turn: number; tilt: number; seed: number; animate: boolean; light: Vec }) => string,
): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  const { spin = 0, drag = true, follow = false, animate = true } = options;
  const view = { turn: options.turn ?? 35, tilt: options.tilt ?? 25, seed: options.seed ?? newSeed(), light: options.light ?? LIGHT };
  const redraw = () => {
    el.innerHTML = render({ ...view, animate: false });
    fitGrain(el);
  };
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
  // One redraw per frame however fast the pointer moves.
  let pending = 0;
  /** Points the light from this drawing towards a spot on screen. */
  const aim = (x: number, y: number) => {
    const r = el.getBoundingClientRect();
    const reach = Math.max(r.width, r.height) || 1;
    view.light = [(x - r.left - r.width / 2) / reach, (r.top + r.height / 2 - y) / reach, 0.6];
    options.onLight?.(view.light.map((n) => Math.round(n * 100) / 100) as Vec);
    pending ||= requestAnimationFrame(() => {
      pending = 0;
      redraw();
    });
  };
  const shine = (e: PointerEvent) => aim(e.clientX, e.clientY);
  const lamp = follow ? null : typeof options.lamp === "string" ? document.querySelector<HTMLElement>(options.lamp) : options.lamp;
  const fromLamp = () => {
    const r = lamp!.getBoundingClientRect();
    aim(r.left + r.width / 2, r.top + r.height / 2);
  };
  if (follow) window.addEventListener("pointermove", shine);
  if (lamp) {
    movable(lamp);
    window.addEventListener(LAMP_MOVED, fromLamp);
    // A lamp pinned to the screen moves relative to the drawing when the page scrolls or resizes.
    window.addEventListener("scroll", fromLamp, { passive: true });
    window.addEventListener("resize", fromLamp);
  }
  // Drawn once the lamp has had its say, so the first draw-in is already lit from it.
  el.innerHTML = render({ ...view, animate });
  if (lamp) {
    // The lamp's direction depends on where the drawing sits, which is only known once it has its size.
    // Aim, then draw again before anything has started to animate.
    fromLamp();
    el.innerHTML = render({ ...view, animate });
  }
  const detach = animate
    ? attach(el, { ...options, onFinish: (done) => (start(), options.onFinish?.(done)) })
    : (fitGrain(el), start(), () => {});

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
    cancelAnimationFrame(pending);
    window.removeEventListener("pointermove", shine);
    window.removeEventListener(LAMP_MOVED, fromLamp);
    window.removeEventListener("scroll", fromLamp);
    window.removeEventListener("resize", fromLamp);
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
