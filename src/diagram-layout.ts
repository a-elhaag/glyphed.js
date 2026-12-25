/** Geometry only: sizing, ranking, ordering, coordinates, routes and label boxes. No markup. */
import { placeLabels } from "./diagram-labels.js";
import { position, settle, type Variable } from "./diagram-position.js";
import { HEAD, ICON_GAP, ICON_SIZE, LID, LINE_HEIGHT, NODE_SCALE, ROW_PAD, border, checkShape, shapeOf, table } from "./diagram-nodes.js";
import type { Shade } from "./engine/shade.js";
import type { Point } from "./engine/shapes.js";
import type { Pen } from "./engine/stroke.js";
import type { Icon } from "./icons/types.js";
import { LETTER_HEIGHT, layoutLine } from "./renderer.js";
import { lookOf, scaleOf, type ItemStyle, type LineStyle } from "./style.js";

export interface DiagramNode extends ItemStyle {
  id: string;
  /** "\n" starts a new line. */
  label: string;
  /** Default "box". */
  shape?: "box" | "ellipse" | "diamond" | "database" | "cloud" | "person" | "none" | CustomShape;
  /** Drawn above the label. */
  icon?: Icon;
  /** Makes the node a table (ER / class box): `label` is the title, these lines sit under it. `shape` is ignored. */
  rows?: string[];
  /** Pins the node's center here. Used only when `x` and `y` are both finite. */
  x?: number;
  y?: number;
  /** Outline and label color of this node. */
  color?: string;
  /** Smallest box this node is drawn in (20 to 4000). Text that needs more still gets it; a custom shape stretches. */
  width?: number;
  height?: number;
  /** A hand of its own: the node keeps its wobble and lettering when others change or move. */
  seed?: number;
}

/** Your own outline: absolute M / L / C / Z, with coordinates from 0 to `width` and 0 to `height`. */
export interface CustomShape {
  path: string;
  width: number;
  height: number;
}

export interface DiagramEdge extends LineStyle {
  from: string;
  to: string;
  label?: string;
  /** Default "solid". */
  line?: "solid" | "dashed" | "dotted";
  /** Mark at the `from` end. Default "none". */
  start?: "none" | "arrow" | "triangle" | "diamond" | "circle";
  /** Mark at the `to` end. Default "arrow". */
  end?: "none" | "arrow" | "triangle" | "diamond" | "circle";
  /** Words beside each end, e.g. "1" and "*". */
  fromLabel?: string;
  toLabel?: string;
  /** Where `label` goes: "beside" the line (default) or "on" it, the line broken around the words. */
  labelPosition?: "beside" | "on";
  /** Overrides the diagram's `routing`. */
  routing?: "curved" | "orthogonal";
  /** A hand of its own, as for nodes. */
  seed?: number;
}

export interface DiagramOptions {
  /** Defaults for every node, edge and group. An item's own field wins. */
  style?: ItemStyle;
  /** Shade it in: "hatch", "cross" or "solid". Default none. */
  shade?: Shade;
  /** What it is drawn with (default "pen"). */
  pen?: Pen;
  nodes: DiagramNode[];
  /** Edges naming an unknown node id are ignored. */
  edges: DiagramEdge[];
  /** A titled frame around nodes. A node belongs to the first group that names it; unknown ids are ignored. */
  groups?: ({ id: string; label: string; nodes: string[] } & ItemStyle)[];
  /** `labelPosition` for every edge that doesn't set its own. */
  labelPosition?: DiagramEdge["labelPosition"];
  /** Which way the flow runs (default "down"). */
  direction?: "down" | "right";
  /** How edges run (default "curved"). "orthogonal" turns only at right angles. */
  routing?: "curved" | "orthogonal";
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

/** `x`, `y` is the center. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where everything goes, in the drawing's own units. */
export interface DiagramPlan {
  nodes: Map<string, Box>;
  groups: (Box & { id: string })[];
  edges: { from: string; to: string; points: Point[]; label?: Box; fromLabel?: Box; toLabel?: Box; /** What an "on" label cuts out of its line. */ gap?: Box }[];
}

export const EDGE_SCALE = 0.45;
const CROSS_GAP = 32;
const LAYER_GAP = 56;
export const GROUP_PAD = 12;
/** Height of the strip along a group's top that holds its title. */
export const GROUP_TITLE = 24;
export const GROUP_SCALE = 0.5;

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
  /** Placed by the caller, so it takes no room in its layer. */
  pinned?: boolean;
  /** Index into the framed groups. */
  group?: number;
}

interface Edge extends DiagramEdge {
  /** Points against the flow (closes a cycle), so it is ignored for ranking. */
  back: boolean;
  /** The slots it runs through, in from → to order. */
  chain: Slot[];
}

/** A space's drawn width varies from render to render, so it is measured at its middle value. */
export const textWidth = (value: string, scale: number) =>
  value.split(" ").reduce((sum, word) => sum + 8 + layoutLine(word, { animate: false }).width, -8) * scale;

/** Width and height of edge words, which may run over several lines. */
export function wordsSize(value: string, scale: number): [number, number] {
  const lines = value.split("\n");
  return [Math.max(...lines.map((line) => textWidth(line, scale))), (LETTER_HEIGHT + (lines.length - 1) * LINE_HEIGHT / NODE_SCALE) * scale];
}

/** Clear space between an "on" label's letters and the ends of its line: wobble, pen width and the random width of spaces. */
export const gapPad = (edge: DiagramEdge, look: ItemStyle, scale: number, roughness = 1) =>
  2 + (look.strokeWidth ?? 2) + (look.roughness ?? roughness) + scale * (3 + (edge.label!.split(" ").length - 1) / 2);

const isOn = (options: DiagramOptions, e: DiagramEdge) => !!e.label && (e.labelPosition ?? options.labelPosition) === "on";

/** How far a self-loop stands out from its node, and half how wide it opens. An "on" label needs more of both. */
function loop(options: DiagramOptions, e: DiagramEdge, down: boolean) {
  if (!isOn(options, e)) return;
  const look = lookOf(options.style, e);
  const scale = scaleOf(look, EDGE_SCALE);
  const [w, h] = wordsSize(e.label!, scale);
  const pad = gapPad(e, look, scale, options.roughness);
  const [along, across] = down ? [h, w] : [w, h];
  return { reach: Math.max(24, across / 2 + pad + 18), open: Math.max(down ? 12 : 16, along / 2 + pad + 10), across };
}

function size(node: DiagramNode, scale: number): [number, number] {
  const { icon } = node;
  const shape = shapeOf(node);
  if (shape && typeof shape === "object") {
    checkShape(shape);
    return [shape.width, shape.height];
  }
  const lines = node.label.split("\n");
  const lineHeight = LINE_HEIGHT * (scale / NODE_SCALE);
  const text = Math.max(icon ? ICON_SIZE : 0, ...lines.map((line) => textWidth(line, scale)));
  /** Height beyond the single line of text each base size is made for. */
  const extra =
    icon && !node.label
      ? ICON_SIZE - LETTER_HEIGHT * NODE_SCALE // the icon takes the text line's place
      : lines.length * lineHeight - LINE_HEIGHT + (icon ? ICON_SIZE + ICON_GAP : 0);
  const rows = table(node, scale);
  if (rows) {
    const widest = Math.max(0, ...rows.lines.map((line) => textWidth(line, scale)));
    return [Math.max(60, text + 28, widest + ROW_PAD * 2), rows.head + rows.body];
  }
  switch (shape) {
    case "ellipse":
      return [Math.max(72, text * (extra ? 1.4 : 1.25) + 28), 46 + extra * 1.3];
    case "diamond":
      // The content's box has to sit inside the diamond: textW / w + textH / h <= 1.
      return extra
        ? [Math.max(84, (text + 12) / 0.55), (LETTER_HEIGHT * NODE_SCALE + extra + 4) / 0.45]
        : [Math.max(84, (text + 12) / 0.66), 58];
    case "database":
      return [Math.max(60, text + 28), 40 + LID * 2 + extra];
    case "cloud":
      return [Math.max(96, text * 1.35 + 36), 64 + extra * 1.2];
    case "person":
      return [Math.max(60, text + 28), 40 + HEAD * 2 + extra];
    case "none":
      return [Math.max(24, text + 8), 24 + extra];
    default:
      return [Math.max(60, text + 28), 40 + extra];
  }
}

/** `size`, stretched to the node's own `width` and `height`. */
function boxSize(node: DiagramNode, scale: number): [number, number] {
  const [w, h] = size(node, scale);
  const least = (v: number | undefined) => (Number.isFinite(v) ? Math.min(Math.max(v!, 20), 4000) : 0);
  return [Math.max(w, least(node.width)), Math.max(h, least(node.height))];
}

export const isSquare = (options: DiagramOptions, e: DiagramEdge) => (e.routing ?? options.routing) === "orthogonal";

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

/** The groups that hold at least one node, their members marked with their index. */
function claim(options: DiagramOptions, slots: Map<string, Slot>) {
  const groups: { id: string; title: string; style: ItemStyle; scale: number; members: Slot[] }[] = [];
  for (const g of options.groups ?? []) {
    const members: Slot[] = [];
    for (const id of g.nodes ?? []) {
      const s = slots.get(id);
      if (s && s.group === undefined) {
        s.group = groups.length;
        members.push(s);
      }
    }
    if (!members.length) continue;
    const style = lookOf(options.style, g);
    groups.push({ id: g.id, title: String(g.label ?? "").replace(/\n/g, " "), style, scale: scaleOf(style, GROUP_SCALE), members });
  }
  return groups;
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/**
 * Gives every group a column of its own across the flow, on all the layers its frame reaches, so nothing else
 * can end up inside. Takes any placement: it sets the left-to-right order, then draws linked slots back
 * together as far as the columns allow. Returns the frames. Pinned members stretch their frame, with no promise about what else is in there.
 */
function frame(groups: ReturnType<typeof claim>, layers: Slot[][], bands: [number, number][], down: boolean) {
  const pos = (s: Slot) => (down ? s.x : s.y);
  const half = (s: Slot) => (down ? s.w : s.h) / 2 + s.pad;
  const middle = (s: Slot) => (down ? s.y : s.x);
  const depth = (s: Slot) => (down ? s.h : s.w) / 2;
  /** Height of each title strip. */
  const strips = groups.map((g) => GROUP_TITLE * (g.scale / GROUP_SCALE));
  const tallest = Math.max(...strips);

  const units = groups.map((g, i) => {
    const free = layers.map((layer) => layer.filter((s) => s.group === i && !s.pinned));
    const all = free.flat();
    const titled = textWidth(g.title, g.scale) + GROUP_PAD * 2;
    /** Room the frame keeps before its members: across the flow and along it. */
    const [lead, head] = down ? [GROUP_PAD, strips[i]] : [strips[i], GROUP_PAD];
    const from = Math.min(...all.map((s) => middle(s) - depth(s))) - head;
    let to = Math.max(...all.map((s) => middle(s) + depth(s))) + GROUP_PAD;
    if (!down) to = Math.max(to, from + titled);
    // Every layer the frame reaches, or comes close enough to for another frame there to touch it.
    const ranks = bands.flatMap(([a, b], r) => (from - GROUP_PAD < b && to + tallest > a ? [r] : []));
    const key = mean(all.map(pos));
    return { key, lead, free, ranks, from, to, titled: down ? titled : 0, lo: Infinity, hi: -Infinity };
  });
  const loose = layers.flatMap((layer) =>
    layer
      .filter((s) => s.group === undefined && !s.pinned)
      .map((slot) => ({ key: pos(slot), slot, rank: slot.rank })),
  );

  const columns = units.filter((u) => u.free.some((layer) => layer.length));

  // A column splits whatever it sorts between, so linked things take keys close to each other first.
  type Item = (typeof columns)[number] | (typeof loose)[number];
  const items: Item[] = [...columns, ...loose];
  const home = new Map<Slot, Item>();
  for (const u of columns) for (const s of u.free.flat()) home.set(s, u);
  for (const l of loose) home.set(l.slot, l);
  const linked = new Map(
    items.map((item) => {
      const own = "slot" in item ? [item.slot] : item.free.flat();
      return [item, own.flatMap((s) => s.links.map((n) => home.get(n)!)).filter((other) => other && other !== item)];
    }),
  );
  for (let sweep = 0; sweep < 8; sweep++) {
    for (const item of items) item.key = mean([item.key, ...linked.get(item)!.map((other) => other.key)]);
  }

  // Left to right: each one starts no earlier than what is already there on its layers.
  const move = (s: Slot, at: number) => (down ? (s.x = at) : (s.y = at));
  const variables: Variable[] = [];
  const spots = new Map<Slot, Variable>();
  const walls: { unit: (typeof columns)[number]; lo: Variable; hi: Variable }[] = [];
  /** Per layer: what the next thing there has to clear, and by how much. */
  const next: ([Variable, number] | undefined)[] = [];
  const spot = (s: Slot, floor?: [Variable, number]) => {
    const at = pos(s);
    const v: Variable = {
      x: at,
      // Toward the middle of what it links to.
      want: () => {
        const near = [...new Set(s.links)].flatMap((n) => spots.get(n)?.x ?? []).sort((a, b) => a - b);
        return near.length ? (near[(near.length - 1) >> 1] + near[near.length >> 1]) / 2 : at;
      },
      after: floor ? [[floor[0], floor[1] + half(s)]] : [],
    };
    variables.push(v);
    spots.set(s, v);
    return v;
  };
  const left = (u: (typeof columns)[number]) => Math.min(...u.free.flat().map((s) => spots.get(s)!.x - half(s))) - u.lead;
  const right = (u: (typeof columns)[number]) => Math.max(...u.free.flat().map((s) => spots.get(s)!.x + half(s))) + GROUP_PAD;

  for (const item of items.sort((a, b) => a.key - b.key)) {
    if ("slot" in item) {
      next[item.rank] = [spot(item.slot, next[item.rank]), half(item.slot) + CROSS_GAP];
      continue;
    }
    const lo: Variable = {
      x: Math.min(...item.free.flat().map((s) => pos(s) - half(s))) - item.lead,
      want: () => left(item),
      after: item.ranks.flatMap((r) => (next[r] ? [next[r]!] : [])),
    };
    variables.push(lo);
    const hi: Variable = { x: lo.x + item.titled, want: () => right(item), after: [[lo, item.titled]] };
    for (const layer of item.free) {
      let floor: [Variable, number] = [lo, item.lead];
      for (const s of layer) floor = [spot(s, floor), half(s) + CROSS_GAP];
      if (layer.length) hi.after.push([floor[0], floor[1] - CROSS_GAP + GROUP_PAD]);
    }
    variables.push(hi);
    for (const r of item.ranks) next[r] = [hi, CROSS_GAP];
    walls.push({ unit: item, lo, hi });
  }

  settle(variables);
  for (const [s, v] of spots) move(s, v.x);
  for (const { unit, lo, hi } of walls) {
    // Pull the walls in against the members, leaving room for the title.
    unit.lo = Math.max(lo.x, Math.min(left(unit), hi.x - unit.titled));
    unit.hi = Math.max(unit.lo + unit.titled, right(unit));
  }

  // Things have moved, so center them again.
  const placed = layers.flat().filter((s) => !s.pinned);
  const framed = units.filter((u) => u.lo <= u.hi);
  let [low, high] = [Infinity, -Infinity];
  for (const s of placed) [low, high] = [Math.min(low, pos(s) - half(s)), Math.max(high, pos(s) + half(s))];
  for (const u of framed) [low, high] = [Math.min(low, u.lo), Math.max(high, u.hi)];
  const shift = placed.length ? (low + high) / 2 : 0;
  for (const s of placed) move(s, pos(s) - shift);

  return groups.map((g, i): Box & { id: string } => {
    const u = units[i];
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    const add = (l: number, t: number, r: number, b: number) =>
      ([left, top, right, bottom] = [Math.min(left, l), Math.min(top, t), Math.max(right, r), Math.max(bottom, b)]);
    if (u.lo <= u.hi) {
      const [a, b] = [u.lo - shift, u.hi - shift];
      down ? add(a, u.from, b, u.to) : add(u.from, a, u.to, b);
    }
    for (const s of g.members) {
      if (!s.pinned) continue;
      add(s.x - s.w / 2 - GROUP_PAD, s.y - s.h / 2 - strips[i], s.x + s.w / 2 + GROUP_PAD, s.y + s.h / 2 + GROUP_PAD);
    }
    right = Math.max(right, left + textWidth(g.title, g.scale) + GROUP_PAD * 2);
    return { id: g.id, x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  });
}

/** Tabs and other odd spaces have no glyph, so words would run together. */
const spaced = (value: string) => value.replace(/[^\S\n]+/g, " ");

/** Places every slot: layers along the flow, aligned with their neighbours across it. */
function place(options: DiagramOptions) {
  const down = options.direction !== "right";
  const slots = new Map<string, Slot>();
  for (const given of options.nodes) {
    const node = {
      ...given,
      label: spaced(given.label),
      ...(Array.isArray(given.rows) && { rows: given.rows.map((row) => spaced(String(row ?? ""))) }),
    };
    const [w, h] = boxSize(node, scaleOf(lookOf(options.style, node), NODE_SCALE));
    const pinned = Number.isFinite(node.x) && Number.isFinite(node.y);
    const [x, y] = pinned ? [node.x!, node.y!] : [0, 0];
    slots.set(node.id, { node, rank: 0, w, h, x, y, pad: 0, links: [], pinned });
  }
  const edges: Edge[] = options.edges
    .filter((e) => slots.has(e.from) && slots.has(e.to))
    .map((e) => ({ ...e, back: false, chain: [] }));
  rank(slots, edges);
  const groups = claim(options, slots);
  const scale = (e: DiagramEdge) => scaleOf(lookOf(options.style, e), EDGE_SCALE);

  const layers: Slot[][] = [];
  const add = (s: Slot) => (layers[s.rank] ??= []).push(s);
  for (const s of slots.values()) add(s);

  for (const e of edges) {
    const [from, to] = [slots.get(e.from)!, slots.get(e.to)!];
    if (from === to) {
      const room = loop(options, e, down);
      from.pad = Math.max(from.pad, 40, room ? room.reach + room.across / 2 + 4 : 0);
      e.chain = [from];
      continue;
    }
    // Layers say nothing about where a pinned node is, so its edges go straight there.
    if (from.pinned || to.pinned) {
      e.chain = [from, to];
      continue;
    }
    const [low, high] = from.rank < to.rank ? [from, to] : [to, from];
    const chain = [low];
    for (let r = low.rank + 1; r < high.rank; r++) {
      // An edge between two members stays inside their frame.
      const group = from.group === to.group ? from.group : undefined;
      const waypoint: Slot = { rank: r, w: 0, h: 0, x: 0, y: 0, pad: 0, links: [], group };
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

  // Labels on neighbouring lines need to sit side by side, so the quieter end of each takes up their width.
  const worded = edges.filter((e) => e.from !== e.to && isOn(options, e));
  const fan = (id: string) => worded.filter((e) => e.from === id || e.to === id).length;
  for (const e of worded) {
    const [many, few] = fan(e.from) < fan(e.to) ? [e.to, e.from] : [e.from, e.to];
    const end = slots.get(few)!;
    const [w, h] = wordsSize(e.label!, scale(e));
    const wide = (down ? w : h) + gapPad(e, lookOf(options.style, e), scale(e), options.roughness) * 2;
    // Lines fanning from one node are only half as far apart in the middle as at their far ends.
    const need = fan(many) > 1 ? Math.max(wide, wide * 2 - CROSS_GAP) : wide;
    end.pad = Math.max(end.pad, (need - (down ? end.w : end.h)) / 2);
  }

  // Barycenter sweeps: order each layer by where its neighbours sit, to untangle crossings.
  const seat = new Map<Slot, number>();
  const index = (layer: Slot[]) => layer.forEach((s, i) => seat.set(s, i - (layer.length - 1) / 2));
  layers.forEach(index);
  for (let sweep = 0; sweep < 4; sweep++) {
    const downward = sweep % 2 === 0;
    for (const layer of downward ? layers : [...layers].reverse()) {
      const weight = new Map(
        layer.map((s) => {
          const near = s.links.filter((n) => (downward ? n.rank < s.rank : n.rank > s.rank));
          const sum = near.reduce((total, n) => total + seat.get(n)!, 0);
          return [s, near.length ? sum / near.length : seat.get(s)!];
        }),
      );
      layer.sort((a, b) => weight.get(a)! - weight.get(b)!);
      index(layer);
    }
  }

  // Nothing pulls an unlinked slot anywhere, so it goes last, out of the way of the edges.
  for (const layer of layers) layer.sort((a, b) => Number(!a.links.length && a.group === undefined) - Number(!b.links.length && b.group === undefined));

  const cross = (s: Slot) => (down ? s.w : s.h) + s.pad * 2;
  const main = (s: Slot) => (down ? s.h : s.w);
  // Downwards it also has to hold the tallest group title.
  const free = layers.map((layer) => layer.filter((s) => !s.pinned));
  const at = position(
    free,
    (s) => cross(s) / 2,
    (a, b) => (cross(a) + cross(b)) / 2 + CROSS_GAP,
  );
  const beside = (e: Edge) => {
    // With a set fontSize, end labels may be too big for the usual gap, so all three are stacked up in it.
    if (lookOf(options.style, e).fontSize) {
      const words = [e.label, e.fromLabel, e.toLabel].filter((w): w is string => !!w);
      if (!words.length) return 0;
      return down
        ? words.reduce((sum, w) => sum + wordsSize(w, scale(e))[1] + 8, 24)
        : words.reduce((sum, w) => sum + wordsSize(w, scale(e))[0] + 12, 36);
    }
    // Sideways edge labels live in the gap, so it has to be wide enough for them.
    return down || !e.label ? 0 : wordsSize(e.label, scale(e))[0] + 36;
  };
  // An "on" label also needs a stretch of line and the end marks either side of it.
  const room = edges.map((e) => {
    if (!isOn(options, e) || e.from === e.to) return beside(e);
    const along = (words: string) => wordsSize(words, scale(e))[down ? 1 : 0];
    const ends = [e.fromLabel, e.toLabel].reduce((sum, words) => sum + (words ? along(words) + 8 : 0), 0);
    // A frame's edge or title may lie in the gap too.
    const border = slots.get(e.from)!.group === slots.get(e.to)!.group ? 0 : down ? GROUP_TITLE + GROUP_PAD : GROUP_PAD * 2;
    const need = along(e.label!) + gapPad(e, lookOf(options.style, e), scale(e), options.roughness) * 2;
    // A right-angled line with a jog has only half the gap on each leg, and the words shouldn't hide a corner.
    const jogs = isSquare(options, e) && Math.abs((at.get(slots.get(e.from)!) ?? 0) - (at.get(slots.get(e.to)!) ?? 0)) > 1;
    return Math.max(beside(e), (jogs ? need * 2 + 12 : need) + 34 + ends + border);
  });
  const strips = down ? groups.map((g) => GROUP_TITLE * (g.scale / GROUP_SCALE) + GROUP_PAD * 2) : [];
  const gap = Math.max(LAYER_GAP, ...room, ...strips);
  let [low, high] = [Infinity, -Infinity];
  for (const [s, c] of at) [low, high] = [Math.min(low, c - cross(s) / 2), Math.max(high, c + cross(s) / 2)];
  const center = at.size ? (low + high) / 2 : 0;
  const bands: [number, number][] = [];
  let m = 0;
  for (const layer of free) {
    if (!layer.length) {
      bands.push([m, m]);
      continue;
    }
    const depth = Math.max(...layer.map(main));
    for (const s of layer) {
      const c = at.get(s)! - center;
      [s.x, s.y] = down ? [c, m + depth / 2] : [m + depth / 2, c];
    }
    bands.push([m, m + depth]);
    m += depth + gap;
  }

  const frames = groups.length ? frame(groups, layers, bands, down) : [];
  return { down, slots, edges, layers, bands, frames, groups };
}

/** The points an edge passes through, already stopped at both node outlines. */
function route(e: Edge, bow: number, down: boolean, bands: [number, number][], room?: ReturnType<typeof loop>): Point[] {
  const first = e.chain[0];
  const edgeOf = (s: Slot, dx: number, dy: number) => border(shapeOf(s.node!), s, dx, dy);
  if (e.from === e.to) {
    // A small loop off the side the flow doesn't use.
    const { x, y, w, h } = first;
    const { reach, open } = room ?? { reach: 24, open: down ? 12 : 16 };
    return down
      ? [edgeOf(first, w / 2, -h / 4), [x + w / 2 + reach, y - open], [x + w / 2 + reach, y + open], edgeOf(first, w / 2, h / 4)]
      : [edgeOf(first, -w / 5, -h / 2), [x - open, y - h / 2 - reach], [x + open, y - h / 2 - reach], edgeOf(first, w / 5, -h / 2)];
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
    let [ox, oy] = down ? [bow, 0] : [0, bow];
    if (first.pinned || last.pinned) {
      // A pinned edge can run any way, so bow square to it, the same way round for both directions.
      const flip = e.from < e.to ? 1 : -1;
      const [dx, dy] = [(last.x - first.x) * flip, (last.y - first.y) * flip];
      const length = Math.hypot(dx, dy) || 1;
      [ox, oy] = [(-dy / length) * bow, (dx / length) * bow];
    }
    const mid: Point = [(a[0] + b[0]) / 2 + ox, (a[1] + b[1]) / 2 + oy];
    points.splice(i + 1, 0, mid);
  }
  const [p0, p1] = points;
  const [q1, q0] = points.slice(-2);
  points[0] = edgeOf(first, p1[0] - p0[0], p1[1] - p0[1]);
  points[points.length - 1] = edgeOf(last, q1[0] - q0[0], q1[1] - q0[1]);
  return points;
}

/** Where an edge leaves a node going up or down (`vertical`) or sideways, `offset` from the middle. */
function exit(s: Slot, vertical: boolean, sign: number, offset: number): Point {
  const shape = shapeOf(s.node!);
  const [half, depth] = vertical ? [s.w / 2, s.h / 2] : [s.h / 2, s.w / 2];
  const t = offset / half;
  const reach = depth * (shape === "ellipse" ? Math.sqrt(1 - t * t) : shape === "diamond" ? 1 - Math.abs(t) : 1) + 3;
  return vertical ? [s.x + t * half, s.y + sign * reach] : [s.x + sign * reach, s.y + t * half];
}

/** Which way an orthogonal edge runs: up and down (`vertical`) or sideways, and toward which end of that axis. */
function heading(e: Edge, down: boolean) {
  const first = e.chain[0];
  const last = e.chain[e.chain.length - 1];
  const pinned = first.pinned || last.pinned;
  let vertical = down;
  if (pinned) {
    // No layers to go by: run along the flow if the nodes are apart that way, else across it.
    const apart = (v: boolean) => (v ? Math.abs(last.y - first.y) - (first.h + last.h) / 2 : Math.abs(last.x - first.x) - (first.w + last.w) / 2) > 8;
    if (!apart(down) && apart(!down)) vertical = !down;
  }
  const sign = (vertical ? last.y < first.y : last.x < first.x) ? -1 : 1;
  return { pinned, vertical, sign };
}

/**
 * Where on a node's side the edges that go to different nodes attach, so their last runs don't merge into one.
 * Each entry is `[from end, to end]`; undefined keeps the usual spot.
 */
function fan(options: DiagramOptions, edges: Edge[], bows: number[], down: boolean) {
  type End = { edge: number; end: 0 | 1; other: Slot; near: number; size: number };
  const sides = new Map<Slot, Map<string, End[]>>();
  edges.forEach((e, edge) => {
    if (e.from === e.to || !isSquare(options, e)) return;
    const { vertical, sign } = heading(e, down);
    const cross = (s: Slot) => (vertical ? s.x : s.y);
    const n = e.chain.length;
    const ends = [e.chain[0], e.chain[n - 1]];
    ([0, 1] as const).forEach((end) => {
      const node = ends[end];
      const side = `${vertical}${end ? -sign : sign}`;
      const own = sides.get(node) ?? sides.set(node, new Map()).get(node)!;
      const list = own.get(side) ?? own.set(side, []).get(side)!;
      list.push({ edge, end, other: ends[1 - end], near: cross(e.chain[end ? n - 2 : 1]), size: vertical ? node.w : node.h });
    });
  });
  const spots: [number?, number?][] = edges.map(() => []);
  for (const own of sides.values()) {
    for (const list of own.values()) {
      if (new Set(list.map((x) => x.other)).size < 2) continue;
      // In the order of where they head, so they don't cross on the way out.
      list.sort((a, b) => a.near - b.near || bows[a.edge] - bows[b.edge]);
      const step = Math.min(16, (0.7 * list[0].size) / (list.length - 1));
      list.forEach(({ edge, end }, i) => (spots[edge][end] = (i - (list.length - 1) / 2) * step));
    }
  }
  return spots;
}

/** `route` with right-angle turns only, made in the gaps between layers. `spread` is the widest bow of its twins. */
function square(e: Edge, bow: number, down: boolean, bands: [number, number][], spread: number, spots: [number?, number?], reach = 24): Point[] {
  const first = e.chain[0];
  const last = e.chain[e.chain.length - 1];
  if (e.from === e.to) {
    const { x, y, w, h } = first;
    const [a, b] = [-1, 1].map((side) => exit(first, !down, down ? 1 : -1, side * (down ? h / 4 : w / 5)));
    return down
      ? [a, [x + w / 2 + reach, a[1]], [x + w / 2 + reach, b[1]], b]
      : [a, [a[0], y - h / 2 - reach], [b[0], y - h / 2 - reach], b];
  }
  const { pinned, vertical, sign } = heading(e, down);
  const cross = (s: Slot) => (vertical ? s.x : s.y);
  const xy = (c: number, a: number): Point => (vertical ? [c, a] : [a, c]);
  /** The bow shrunk so that all the twins fit within `limit`, still in the same order and apart. */
  const fit = (limit: number) => bow * Math.min(1, limit / (spread || 1));
  const offset = fit(0.4 * Math.min(vertical ? first.w : first.h, vertical ? last.w : last.h));
  let [a0, a1] = spots;
  // Between nodes that line up, the other end follows, so the edge stays one straight line.
  if (e.chain.length === 2 && Math.abs(cross(first) - cross(last)) < 1) [a0, a1] = [a0 ?? a1, a1 ?? a0];
  const start = exit(first, vertical, sign, a0 ?? offset);
  const end = exit(last, vertical, -sign, a1 ?? offset);
  // Waypoints are CROSS_GAP from their neighbours, so a bowed one must stay closer than that.
  const aside = fit(CROSS_GAP * 0.75);
  const [from, to] = vertical ? [start[0], end[0]] : [start[1], end[1]];
  const shift = bow * Math.min(0.25, 20 / (spread || 1));
  const points: Point[] = [start];
  for (let i = 1; i < e.chain.length; i++) {
    const low = Math.min(e.chain[i - 1].rank, e.chain[i].rank);
    const middle = pinned
      ? ((vertical ? start[1] + end[1] : start[0] + end[0]) / 2)
      : (bands[low][1] + bands[low + 1][0]) / 2;
    const a = i === 1 ? from : cross(e.chain[i - 1]) + aside;
    const b = i === e.chain.length - 1 ? to : cross(e.chain[i]) + aside;
    points.push(xy(a, middle + shift), xy(b, middle + shift));
  }
  points.push(end);
  // Drop repeats and points in the middle of a straight run.
  const same = (a: number, b: number) => Math.abs(a - b) < 0.01;
  return points.reduce<Point[]>((kept, p) => {
    const [a, b] = kept.slice(-2);
    if (b && ((same(a[0], b[0]) && same(b[0], p[0])) || (same(a[1], b[1]) && same(b[1], p[1])))) kept.pop();
    const tip = kept[kept.length - 1];
    if (kept.length < 2 || !(same(tip[0], p[0]) && same(tip[1], p[1]))) kept.push(p);
    return kept;
  }, []);
}

/** Where an edge's label would sit with nothing in the way: middle of the route, then stepped to the outer side so the line doesn't cross the words. */
function labelSpot(e: Edge, points: Point[], down: boolean, scale: number): Point {
  const i = Math.floor((points.length - 1) / 2);
  const [a, b] = points.length % 2 ? [points[i], points[i]] : [points[i], points[i + 1]];
  const [dx, dy] = [points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]];
  let [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // An edge that skips layers is labelled away from the middle of the drawing, where the nodes are.
  const from = e.chain.length > 2 ? { x: 0, y: 0 } : e.chain[0];
  const lean = down ? x - from.x : y - from.y;
  const side = lean > 0.5 ? 1 : lean < -0.5 ? -1 : down ? 1 : -1;
  const [w, h] = wordsSize(e.label!, scale);
  if (down) x += side * (w / 2 + 7 + Math.min(20, Math.abs(dx / (dy || 1)) * 6));
  else y += side * ((h - LETTER_HEIGHT * scale) / 2 + 11 * (scale / EDGE_SCALE) + Math.min(20, Math.abs(dy / (dx || 1)) * (w / 2)));
  return [x, y];
}

/** The plan, plus what drawing it needs: which nodes share a layer, and the edges that named known nodes. */
export function arrange(options: DiagramOptions) {
  const { down, slots, edges, layers, bands, frames, groups } = place(options);

  // Edges between the same two nodes would lie on top of each other, so they bow apart.
  const pair = (e: Edge) => JSON.stringify([e.from, e.to].sort());
  const pairs = new Map<string, Edge[]>();
  for (const e of edges) if (!pairs.get(pair(e))?.push(e)) pairs.set(pair(e), [e]);
  const squared = edges.map((e) => isSquare(options, e));
  const bows = edges.map((e) => {
    const same = pairs.get(pair(e))!;
    // Twins with words on them stand far enough apart that neither line runs through the other's.
    const apart = Math.max(40, ...same.map((t) => (isOn(options, t) ? wordsSize(t.label!, scaleOf(lookOf(options.style, t), EDGE_SCALE))[down ? 0 : 1] / 2 + 12 : 0)));
    return e.from === e.to ? 0 : (same.indexOf(e) - (same.length - 1) / 2) * (isSquare(options, e) ? 40 : apart);
  });
  const spots = fan(options, edges, bows, down);
  const plan: DiagramPlan = {
    nodes: new Map([...slots].map(([id, { x, y, w, h }]) => [id, { x, y, w, h }])),
    groups: frames,
    edges: edges.map((e, i) => {
      const spread = (pairs.get(pair(e))!.length - 1) * 20;
      const room = e.from === e.to ? loop(options, e, down) : undefined;
      const points = squared[i] ? square(e, bows[i], down, bands, spread, spots[i], room?.reach) : route(e, bows[i], down, bands, room);
      return { from: e.from, to: e.to, points };
    }),
  };
  const scales = edges.map((e) => scaleOf(lookOf(options.style, e), EDGE_SCALE));
  const preferred = edges.map((e, i) => (e.label ? labelSpot(e, plan.edges[i].points, down, scales[i]) : undefined));
  const pads = edges.map((e, i) => (isOn(options, e) ? gapPad(e, lookOf(options.style, e), scales[i], options.roughness) : undefined));
  placeLabels(plan, edges, scales, groups, preferred, squared, pads);
  return {
    plan,
    /** Title, look and member ids of each frame, in the order of `plan.groups`. */
    groups: groups.map(({ title, style, members }) => ({ title, style, ids: members.map((s) => s.node!.id) })),
    edges: edges.map(({ back, chain, ...edge }) => edge),
    layers: layers.map((layer) => layer.flatMap((s) => (s.node ? [s.node] : []))),
  };
}

/** The geometry `renderDiagram` draws, without the drawing. Throws on a bad custom shape. */
export function planDiagram(options: DiagramOptions): DiagramPlan {
  return arrange(options).plan;
}
