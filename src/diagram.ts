import { rngFor } from "./engine/random.js";
import { shade, type Shade } from "./engine/shade.js";
import { sketch } from "./engine/sketch.js";
import { curve, ellipse, head, poly, rect, type Point } from "./engine/shapes.js";
import { DRAW_CLASS, STAGGER_MS, escapeAttr, fmt, strokePath, applyPen, type Pen } from "./engine/stroke.js";
import { fitGrain } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, layoutLine } from "./renderer.js";

export interface DiagramNode {
  id: string;
  label: string;
  /** Default "box". */
  shape?: "box" | "ellipse" | "diamond";
  /** Outline and label color of this node. */
  color?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface DiagramOptions {
  /** Shade it in: "hatch", "cross" or "solid". Default none. */
  shade?: Shade;
  /** What it is drawn with (default "pen"). */
  pen?: Pen;
  nodes: DiagramNode[];
  /** Edges naming an unknown node id are ignored. */
  edges: DiagramEdge[];
  /** Which way the flow runs (default "down"). */
  direction?: "down" | "right";
  /** Ink color. Default `var(--hw-color, #000)`. */
  color?: string;
  /** Accessible name. Defaults to a summary of the connections. */
  title?: string;
  animate?: boolean;
  roughness?: number;
  seed?: number;
  /** Show a dot where each stroke will start before it draws (default false). */
  dots?: boolean;
}

const INK = "var(--hw-color, #000)";

/** A color goes into a style attribute, so it must not be able to start another declaration or load a URL. */
const cssColor = (value: string) => (/[;{}\\]|\/\*|url\s*\(/i.test(value) ? "" : escapeAttr(value));
const NODE_SCALE = 0.6;
const EDGE_SCALE = 0.45;
const NODE_MS = 500;
const EDGE_MS = 450;
const CROSS_GAP = 32;
const LAYER_GAP = 56;
const MARGIN = 8;

/** A spot in a layer: a node, or (no `node`) a waypoint reserving room for an edge that skips layers. */
interface Slot {
  node?: DiagramNode;
  rank: number;
  w: number;
  h: number;
  x: number;
  y: number;
  /** Extra room across the flow, for a self-loop. */
  pad: number;
  links: Slot[];
}

interface Edge extends DiagramEdge {
  /** Points against the flow (closes a cycle), so it is ignored for ranking. */
  back: boolean;
  /** The slots it runs through, in from → to order. */
  chain: Slot[];
}

const textWidth = (value: string, scale: number) => layoutLine(value, { animate: false }).width * scale;

function size(node: DiagramNode): [number, number] {
  const text = textWidth(node.label, NODE_SCALE);
  if (node.shape === "ellipse") return [Math.max(72, text * 1.25 + 28), 46];
  // The label's box has to sit inside the diamond: textW / w + textH / h <= 1.
  if (node.shape === "diamond") return [Math.max(84, (text + 12) / 0.66), 58];
  return [Math.max(60, text + 28), 40];
}

/** Where a ray from the slot's center in direction (dx, dy) leaves its outline. */
function border(s: Slot, dx: number, dy: number, gap = 3): Point {
  const [a, b] = [s.w / 2, s.h / 2];
  const t =
    s.node?.shape === "ellipse"
      ? 1 / Math.hypot(dx / a, dy / b)
      : s.node?.shape === "diamond"
        ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
        : Math.min(a / Math.abs(dx), b / Math.abs(dy));
  const out = t + gap / Math.hypot(dx, dy);
  return [s.x + dx * out, s.y + dy * out];
}

/** Ranks by longest path from the roots and marks the edges that close cycles. */
function rank(slots: Map<string, Slot>, edges: Edge[]): void {
  const out = new Map<Slot, Edge[]>();
  for (const e of edges) {
    const from = slots.get(e.from)!;
    out.set(from, [...(out.get(from) ?? []), e]);
  }
  const state = new Map<Slot, "open" | "done">();
  const order: Slot[] = [];
  const visit = (s: Slot) => {
    if (state.has(s)) return;
    state.set(s, "open");
    for (const e of out.get(s) ?? []) {
      const to = slots.get(e.to)!;
      if (state.get(to) === "open") e.back = true;
      else visit(to);
    }
    state.set(s, "done");
    order.unshift(s); // reverse post-order is a topological order
  };
  const targets = new Set(edges.filter((e) => e.from !== e.to).map((e) => e.to));
  // Roots first, so a cycle breaks where the reader would expect; whatever is left is all cycle.
  for (const [id, s] of slots) if (!targets.has(id)) visit(s);
  for (const s of slots.values()) visit(s);
  for (const s of order) {
    for (const e of out.get(s) ?? []) {
      const to = slots.get(e.to)!;
      if (!e.back && to !== s) to.rank = Math.max(to.rank, s.rank + 1);
    }
  }
}

/** Places every slot: layers along the flow, packed and centered across it. */
function layout(options: DiagramOptions) {
  const down = options.direction !== "right";
  const slots = new Map<string, Slot>();
  for (const node of options.nodes) {
    const [w, h] = size(node);
    slots.set(node.id, { node, rank: 0, w, h, x: 0, y: 0, pad: 0, links: [] });
  }
  const edges: Edge[] = options.edges
    .filter((e) => slots.has(e.from) && slots.has(e.to))
    .map((e) => ({ ...e, back: false, chain: [] }));
  rank(slots, edges);

  const layers: Slot[][] = [];
  const add = (s: Slot) => (layers[s.rank] ??= []).push(s);
  for (const s of slots.values()) add(s);

  for (const e of edges) {
    const [from, to] = [slots.get(e.from)!, slots.get(e.to)!];
    if (from === to) {
      from.pad = 40;
      e.chain = [from];
      continue;
    }
    const [low, high] = from.rank < to.rank ? [from, to] : [to, from];
    const chain = [low];
    for (let r = low.rank + 1; r < high.rank; r++) {
      const waypoint: Slot = { rank: r, w: 0, h: 0, x: 0, y: 0, pad: 0, links: [] };
      add(waypoint);
      chain.push(waypoint);
    }
    chain.push(high);
    for (let i = 1; i < chain.length; i++) {
      chain[i - 1].links.push(chain[i]);
      chain[i].links.push(chain[i - 1]);
    }
    e.chain = low === from ? chain : chain.reverse();
  }

  // Barycenter sweeps: order each layer by where its neighbours sit, to untangle crossings.
  const place = new Map<Slot, number>();
  const index = (layer: Slot[]) => layer.forEach((s, i) => place.set(s, i - (layer.length - 1) / 2));
  layers.forEach(index);
  for (let sweep = 0; sweep < 4; sweep++) {
    const downward = sweep % 2 === 0;
    for (const layer of downward ? layers : [...layers].reverse()) {
      const weight = new Map(
        layer.map((s) => {
          const near = s.links.filter((n) => (downward ? n.rank < s.rank : n.rank > s.rank));
          const sum = near.reduce((total, n) => total + place.get(n)!, 0);
          return [s, near.length ? sum / near.length : place.get(s)!];
        }),
      );
      layer.sort((a, b) => weight.get(a)! - weight.get(b)!);
      index(layer);
    }
  }

  const cross = (s: Slot) => (down ? s.w : s.h) + s.pad * 2;
  const main = (s: Slot) => (down ? s.h : s.w);
  // Sideways edge labels live in the gap between layers, so it has to be wide enough for them.
  const gap = down ? LAYER_GAP : Math.max(LAYER_GAP, ...edges.map((e) => textWidth(e.label ?? "", EDGE_SCALE) + 36));
  const bands: [number, number][] = [];
  let m = 0;
  for (const layer of layers) {
    const depth = Math.max(...layer.map(main));
    let c = -(layer.reduce((sum, s) => sum + cross(s), 0) + CROSS_GAP * (layer.length - 1)) / 2;
    for (const s of layer) {
      const at = c + cross(s) / 2;
      [s.x, s.y] = down ? [at, m + depth / 2] : [m + depth / 2, at];
      c += cross(s) + CROSS_GAP;
    }
    bands.push([m, m + depth]);
    m += depth + gap;
  }

  return { down, slots, edges, layers, bands };
}

/** The points an edge passes through, already stopped at both node outlines. */
function route(e: Edge, bow: number, down: boolean, bands: [number, number][]): Point[] {
  const first = e.chain[0];
  if (e.from === e.to) {
    // A small loop off the side the flow doesn't use.
    const { x, y, w, h } = first;
    return down
      ? [border(first, w / 2, -h / 4), [x + w / 2 + 24, y - 12], [x + w / 2 + 24, y + 12], border(first, w / 2, h / 4)]
      : [border(first, -w / 5, -h / 2), [x - 16, y - h / 2 - 24], [x + 16, y - h / 2 - 24], border(first, w / 5, -h / 2)];
  }
  const points: Point[] = [[first.x, first.y]];
  e.chain.slice(1, -1).forEach((s) => {
    // Run straight past the whole layer, so the line can't cut a corner off a neighbouring node.
    const [a, b] = e.back ? [bands[s.rank][1], bands[s.rank][0]] : bands[s.rank];
    points.push(down ? [s.x, a] : [a, s.y], down ? [s.x, b] : [b, s.y]);
  });
  const last = e.chain[e.chain.length - 1];
  points.push([last.x, last.y]);
  if (bow) {
    const i = Math.floor((points.length - 1) / 2);
    const [a, b] = [points[i], points[i + 1]];
    const mid: Point = [(a[0] + b[0]) / 2 + (down ? bow : 0), (a[1] + b[1]) / 2 + (down ? 0 : bow)];
    points.splice(i + 1, 0, mid);
  }
  const [p0, p1] = points;
  const [q1, q0] = points.slice(-2);
  points[0] = border(first, p1[0] - p0[0], p1[1] - p0[1]);
  points[points.length - 1] = border(last, q1[0] - q0[0], q1[1] - q0[1]);
  return points;
}

/** Renders a hand-drawn flowchart as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderDiagram(options: DiagramOptions): string {
  const { color, animate = true, roughness = 1, seed, dots = false } = options;
  const { down, slots, edges, layers, bands } = layout(options);
  const rng = rngFor(seed);
  /** ms at which the next stroke starts, and when the last one so far finishes. */
  let clock = 0;
  let end = 0;
  const box = [0, 0, 0, 0];
  let empty = true;
  const bound = (x: number, y: number) => {
    if (empty) box.splice(0, 4, x, y, x, y);
    else box.splice(0, 4, Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y));
    empty = false;
  };

  const stroke = (d: string, duration: number, advance = duration * 0.4) => {
    const markup = strokePath({
      d: sketch(d, rng, { roughness }),
      animate,
      dots,
      pen: options.pen,
      delay: clock,
      duration,
      color: INK,
      className: "hw-diagram-stroke",
    });
    end = Math.max(end, clock + duration);
    clock += advance;
    return markup;
  };

  /** Handwritten label centered on (x, y). */
  const text = (value: string, x: number, y: number, scale: number) => {
    const line = layoutLine(value, { delayOffset: clock / STAGGER_MS, animate, dots, pen: options.pen });
    const [w, h] = [line.width * scale, LETTER_HEIGHT * scale];
    bound(x - w / 2, y - h / 2);
    bound(x + w / 2, y + h / 2);
    end = Math.max(end, clock + line.count * STAGGER_MS + 400);
    clock += line.count * STAGGER_MS * 0.5;
    return `<g class="hw-diagram-label" transform="translate(${fmt(x - w / 2)} ${fmt(y - h / 2)}) scale(${fmt(scale)})">${line.paths}</g>`;
  };

  const drawNode = (s: Slot) => {
    const { x, y, w, h } = s;
    const { id, label, shape, color: own } = s.node!;
    const outline =
      shape === "ellipse"
        ? ellipse(x, y, w / 2, h / 2)
        : shape === "diamond"
          ? poly([[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]], true)
          : rect(x - w / 2, y - h / 2, w, h, 6);
    bound(x - w / 2, y - h / 2);
    bound(x + w / 2, y + h / 2);
    const tint = own && cssColor(own) ? ` style="--hw-color:${cssColor(own)}"` : "";
    // Kept light so the label stays readable on top.
    const shading = options.shade
      ? `<g opacity="0.45">${shade(outline, [x - w / 2, y - h / 2, w, h], options.shade, { rng, color: INK, animate, delay: clock, roughness, pen: options.pen, dots, gap: 6 })}</g>`
      : "";
    return `<g class="hw-diagram-node" data-id="${escapeAttr(id)}"${tint}>${shading}${stroke(outline, NODE_MS)}${text(label, x, y, NODE_SCALE)}</g>`;
  };

  // Edges between the same two nodes would lie on top of each other, so they bow apart.
  const pair = (e: Edge) => JSON.stringify([e.from, e.to].sort());
  const bows = new Map<Edge, number>();
  for (const e of edges) {
    const same = edges.filter((other) => pair(other) === pair(e));
    bows.set(e, e.from === e.to ? 0 : (same.indexOf(e) - (same.length - 1) / 2) * 40);
  }

  const drawEdge = (e: Edge) => {
    const points = route(e, bows.get(e)!, down, bands);
    points.forEach((p) => bound(...p));
    const [from, to] = points.slice(-2);
    const deg = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
    let marks = stroke(curve(points, false, 0.5), EDGE_MS, EDGE_MS * 0.8) + stroke(head(to[0], to[1], deg, 7), 180, 60);

    if (e.label) {
      // Middle of the route, then stepped to the outer side so the line doesn't cross the words.
      const i = Math.floor((points.length - 1) / 2);
      const [a, b] = points.length % 2 ? [points[i], points[i]] : [points[i], points[i + 1]];
      const [dx, dy] = [points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]];
      let [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // An edge that skips layers is labelled away from the middle of the drawing, where the nodes are.
      const from = e.chain.length > 2 ? { x: 0, y: 0 } : e.chain[0];
      const lean = down ? x - from.x : y - from.y;
      const side = lean > 0.5 ? 1 : lean < -0.5 ? -1 : down ? 1 : -1;
      const half = textWidth(e.label, EDGE_SCALE) / 2;
      if (down) x += side * (half + 7 + Math.min(20, Math.abs(dx / (dy || 1)) * 6));
      else y += side * (11 + Math.min(20, Math.abs(dy / (dx || 1)) * half));
      marks += text(e.label, x, y, EDGE_SCALE);
    }
    return `<g class="hw-diagram-edge" data-from="${escapeAttr(e.from)}" data-to="${escapeAttr(e.to)}">${marks}</g>`;
  };

  const parts: string[] = [];
  for (const layer of layers) {
    for (const s of layer) if (s.node) parts.push(drawNode(s));
    clock = end; // arrows leave a node only once it is drawn
    for (const s of layer) {
      for (const e of edges) if (s.node && e.from === s.node.id) parts.push(drawEdge(e));
    }
    clock = end;
  }

  const name = (id: string) => slots.get(id)!.node!.label;
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const summary = [
    ...edges.map((e) => `${name(e.from)} to ${name(e.to)}${e.label ? ` (${e.label})` : ""}`),
    ...[...slots.keys()].filter((id) => !linked.has(id)).map(name),
  ].join(", ");
  const title = options.title ?? `diagram: ${summary}`;

  const [x, y] = [box[0] - MARGIN, box[1] - MARGIN];
  const [w, h] = [box[2] - box[0] + MARGIN * 2, box[3] - box[1] + MARGIN * 2];
  return (
    `<svg class="hw-diagram ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt(h)}" ` +
    `viewBox="${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)}" role="img" aria-label="${escapeAttr(title)}" ` +
    `style="overflow:visible${color && cssColor(color) ? `;--hw-color:${cssColor(color)}` : ""}">${applyPen(options.pen, parts.join(""))}</svg>`
  );
}

export interface DrawDiagramOptions extends DiagramOptions, AttachOptions {}

/** Renders a diagram into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function drawDiagram(target: HTMLElement | string, options: DrawDiagramOptions): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  el.innerHTML = renderDiagram(options);
  if (options.animate !== false) return attach(el, options);
  fitGrain(el);
  return () => {};
}
