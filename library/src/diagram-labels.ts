/** Finds every edge label a spot clear of nodes, group titles, lines and the other labels. */
import { cut, flatten, length, lineOf } from "./diagram-edges.js";
import { EDGE_SCALE, GROUP_PAD, GROUP_SCALE, GROUP_TITLE, textWidth, wordsSize, type Box, type DiagramEdge, type DiagramPlan } from "./diagram-layout.js";
import { type Point } from "./engine/shapes.js";
import { LETTER_HEIGHT } from "./renderer.js";

/** `owner` is the edge a line belongs to. */
type Obstacle = { box: Box } | { a: Point; b: Point; owner?: number };

const CELL = 64;

/** Length of the segment a → b inside the box. */
function inside([x1, y1]: Point, [x2, y2]: Point, { x, y, w, h }: Box): number {
  let [enter, leave] = [0, 1];
  for (const [p, d, c, size] of [[x1, x2 - x1, x, w], [y1, y2 - y1, y, h]]) {
    const [low, high] = [c - size / 2 + 1 - p, c + size / 2 - 1 - p];
    if (!d) {
      if (low > 0 || high < 0) return 0;
      continue;
    }
    enter = Math.max(enter, Math.min(low / d, high / d));
    leave = Math.min(leave, Math.max(low / d, high / d));
  }
  return Math.max(0, leave - enter) * Math.hypot(x2 - x1, y2 - y1);
}

/** How badly `box` sits on an obstacle; 0 when they are apart. */
function cost(box: Box, o: Obstacle): number {
  if (!("box" in o)) return inside(o.a, o.b, box) * 4;
  const w = Math.min(box.x + box.w / 2, o.box.x + o.box.w / 2) - Math.max(box.x - box.w / 2, o.box.x - o.box.w / 2);
  const h = Math.min(box.y + box.h / 2, o.box.y + o.box.h / 2) - Math.max(box.y - box.h / 2, o.box.y - o.box.h / 2);
  return w > 0 && h > 0 ? w * h * 4 : 0;
}

/** Obstacles filed by the grid cells they reach, so a spot is only checked against its neighbourhood. */
function grid() {
  const cells = new Map<string, Obstacle[]>();
  /** Too big to file (absurdly far pins), so always checked. */
  const big: Obstacle[] = [];
  const keys = (x1: number, y1: number, x2: number, y2: number) => {
    const [a, b, c, d] = [x1, y1, x2, y2].map((v) => Math.floor(v / CELL));
    // Past 2^53 a counter can no longer step, so such obstacles are not filed.
    if (![a, b, c, d].every(Number.isSafeInteger) || (c - a + 1) * (d - b + 1) > 256) return;
    const out: string[] = [];
    for (let i = a; i <= c; i++) for (let j = b; j <= d; j++) out.push(`${i},${j}`);
    return out;
  };
  const file = (o: Obstacle, x1: number, y1: number, x2: number, y2: number) => {
    const own = keys(x1, y1, x2, y2);
    if (!own) big.push(o);
    else for (const key of own) if (!cells.get(key)?.push(o)) cells.set(key, [o]);
  };
  const bounds = ({ x, y, w, h }: Box) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2] as const;
  return {
    box: (box: Box) => file({ box }, ...bounds(box)),
    line(points: Point[], owner?: number) {
      for (let i = 1; i < points.length; i++) {
        const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]];
        // Cut into short pieces, so a long diagonal doesn't fill its whole bounding box.
        const n = Math.max(1, Math.min(256, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / CELL) || 1));
        const at = (t: number): Point => [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
        for (let k = 0; k < n; k++) {
          const [a, b] = [at(k / n), at((k + 1) / n)];
          file({ a, b, owner }, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
        }
      }
    },
    /** `skip`: an edge whose own line doesn't count. */
    cost(box: Box, skip?: number): number {
      const near = new Set(big);
      for (const key of keys(...bounds(box)) ?? []) for (const o of cells.get(key) ?? []) near.add(o);
      let total = 0;
      for (const o of near) if (skip === undefined || "box" in o || o.owner !== skip) total += cost(box, o);
      return total;
    },
  };
}

/** The point `s` along the polyline, and the unit direction there. */
function walk(path: Point[]) {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const at = (s: number): [Point, Point] => {
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
    const [a, b] = [path[i], path[i + 1] ?? path[i]];
    const length = lengths[i] || 1;
    const t = Math.max(0, Math.min(1, s / length));
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    return [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [ux, uy]];
  };
  return { at, total };
}

/**
 * Sets `label`, `fromLabel`, `toLabel` and `gap` on the planned edges. `preferred` is where each middle label would go
 * with nothing in the way. Each label takes the first free candidate spot, else the least crowded one.
 * ponytail: greedy, one label at a time; nothing moves once placed.
 */
export function placeLabels(
  plan: DiagramPlan,
  edges: DiagramEdge[],
  /** Letter scale of each edge. */
  scales: number[],
  groups: { title: string; scale: number }[],
  preferred: (Point | undefined)[],
  /** Which edges turn only at right angles. */
  straight: boolean[],
  /** Room around an edge's label if it goes on the line; undefined if it goes beside. */
  pads: (number | undefined)[],
): void {
  if (!edges.some((e) => e.label || e.fromLabel || e.toLabel)) return;
  const taken = grid();
  for (const box of plan.nodes.values()) taken.box(box);
  plan.groups.forEach(({ x, y, w, h }, i) => {
    const [left, top, right, bottom] = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    taken.line([[left, top], [right, top], [right, bottom], [left, bottom], [left, top]]);
    const { title, scale } = groups[i];
    const width = title ? textWidth(title, scale) : 0;
    const strip = GROUP_TITLE * (scale / GROUP_SCALE);
    if (width) taken.box({ x: left + GROUP_PAD + width / 2, y: top + strip / 2, w: width, h: LETTER_HEIGHT * scale });
  });
  // Every 4th point of the curve is close enough to steer labels, and a quarter of the memory.
  const lines = plan.edges.map((e, i) => (straight[i] ? e.points : flatten(e.points).filter((_, i, all) => i % 4 === 0 || i === all.length - 1)));
  lines.forEach((line, i) => taken.line(line, i));

  /** `first`, then beside the line at each of `spots` (distances along it), either side, then further out. */
  const settle = (first: Box, path: ReturnType<typeof walk>, spots: number[]): Box => {
    let [best, least] = [first, taken.cost(first)];
    for (const extra of [0, 12, 28]) {
      for (const s of spots) {
        for (const side of [1, -1]) {
          if (!least) break;
          const [[px, py], [ux, uy]] = path.at(s);
          const [nx, ny] = [-uy * side, ux * side];
          const off = (Math.abs(nx) * first.w) / 2 + (Math.abs(ny) * first.h) / 2 + 3 + extra;
          const box = { x: px + nx * off, y: py + ny * off, w: first.w, h: first.h };
          const c = taken.cost(box);
          if (c < least) [best, least] = [box, c];
        }
      }
    }
    taken.box(best);
    return best;
  };

  // End labels first: they can only go near their end.
  edges.forEach((edge, i) => {
    const end = (words: string | undefined, points: Point[]) => {
      if (!words) return;
      const [w, h] = wordsSize(words, scales[i]);
      const path = walk(points);
      // Bigger letters have to start further from the node.
      const far = Math.max(1, scales[i] / EDGE_SCALE);
      const [[x, y], [ux, uy]] = path.at(Math.min(16 * far, path.total / 2));
      const first = Math.abs(uy) > Math.abs(ux) ? { x: x + 7 + w / 2, y, w, h } : { x, y: y - 10 * (scales[i] / EDGE_SCALE), w, h };
      return settle(first, path, [16, 28, 42, 58].map((s) => Math.min(s * far, path.total / 2)));
    };
    const [from, to] = [end(edge.fromLabel, lines[i]), end(edge.toLabel, [...lines[i]].reverse())];
    if (from) plan.edges[i].fromLabel = from;
    if (to) plan.edges[i].toLabel = to;
  });
  // Labels on their line: the free spot nearest the middle that leaves line at both ends.
  edges.forEach((edge, i) => {
    const pad = pads[i];
    if (pad === undefined) return;
    const { start, end, run } = lineOf(edge, plan.edges[i].points);
    const drawn = straight[i] ? run : flatten(run);
    const path = walk(drawn);
    const [w, h] = wordsSize(edge.label!, scales[i]);
    /** Line that has to show before an end: more where an arrowhead sits on it. */
    const stubs = [start, end].map((mark) => (mark === "arrow" ? 12 : 8));
    const step = Math.max(4, path.total / 400);
    const ends = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
    for (const whole of straight[i] ? [true, false] : [false])
      for (let k = 0; k * step <= path.total; k++) {
        // Middle, then a step after, a step before, two after...
        const s = path.total / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step;
        const [[x, y]] = path.at(s);
        // Clear of everything by enough that other hand-drawn lines don't wobble into the words.
        if (taken.cost({ x, y, w: w + pad * 1.5, h: h + pad * 1.5 }, i)) continue;
        const gap = { x, y, w: w + pad * 2, h: h + pad * 2 };
        // First try spots that leave every right angle showing.
        if (whole && run.slice(1, -1).some(([a, b]) => Math.abs(a - x) < gap.w / 2 && Math.abs(b - y) < gap.h / 2)) continue;
        const pieces = cut(drawn, gap);
        const [first, last] = [pieces[0], pieces[pieces.length - 1]];
        if (pieces.length < 2 || !ends(first[0], drawn[0]) || !ends(last[last.length - 1], drawn[drawn.length - 1])) continue;
        if (length(first) < stubs[0] || length(last) < stubs[1]) continue;
        plan.edges[i].label = { x, y, w, h };
        plan.edges[i].gap = gap;
        taken.box(plan.edges[i].label!);
        return;
      }
  });
  edges.forEach((edge, i) => {
    const at = preferred[i];
    if (!at || plan.edges[i].label) return;
    const path = walk(lines[i]);
    const spots = [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85].map((t) => t * path.total);
    plan.edges[i].label = settle({ x: at[0], y: at[1], w: wordsSize(edge.label!, scales[i])[0], h: wordsSize(edge.label!, scales[i])[1] }, path, spots);
  });
}
