/** How an edge is drawn: its line style, the marks at its ends and the words beside them. */
import { EDGE_SCALE, type Box, type DiagramEdge, type DiagramPlan } from "./diagram-layout.js";
import type { NodePen } from "./diagram-nodes.js";
import { circle, curve, head, line, polar, poly, type Point } from "./engine/shapes.js";
import { escapeAttr } from "./engine/stroke.js";

const EDGE_MS = 450;
/** [dash, gap] of each broken line style. */
const DASHES = { dashed: [7, 6], dotted: [1, 5] };
/** How far each end mark reaches back from its tip, so a hollow mark isn't crossed by its own line. */
const REACH = { none: 0, arrow: 0, triangle: 9, diamond: 14, circle: 7 };

/** `curve(points, false, 0.5)` as a fine polyline. */
export function flatten(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const n = curve(points, false, 0.5).match(/-?[\d.]+(?:e[-+]?\d+)?/g)!.map(Number);
  const out: Point[] = [[n[0], n[1]]];
  for (let i = 2; i < n.length; i += 6) {
    const [x, y] = out[out.length - 1];
    for (let step = 1; step <= 16; step++) {
      const t = step / 16;
      const u = 1 - t;
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      out.push([a * x + b * n[i] + c * n[i + 2] + d * n[i + 4], a * y + b * n[i + 1] + c * n[i + 3] + d * n[i + 5]]);
    }
  }
  return out;
}

/** Separate straight pieces along the curve (or, `straight`, the polyline) through `points`, with a dash at both ends. */
export function dashed(points: Point[], dash: number, gap: number, straight = false): string {
  const path = straight ? points : flatten(points);
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lengths.reduce((sum, l) => sum + l, 0);
  const at = (s: number): Point => {
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
    const t = lengths[i] ? Math.min(1, s / lengths[i]) : 0;
    const [a, b] = [path[i], path[i + 1] ?? path[i]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const count = total > dash ? Math.max(2, Math.round((total + gap) / (dash + gap) || 0)) : 1;
  const step = count > 1 ? (total - dash) / (count - 1) : 0;
  return Array.from({ length: count }, (_, i) => line(...at(i * step), ...at(Math.min(total, i * step + dash)))).join(" ");
}

/** The mark at an edge's end, its tip at `tip`, pointing the way `deg` does. "" for "none". */
export function endMark(kind: string, tip: Point, deg: number): string {
  const [x, y] = tip;
  const back = (distance: number, turn = 0) => polar(x, y, distance, distance, deg + 180 + turn);
  switch (kind) {
    case "arrow":
      return head(x, y, deg, 7);
    case "triangle":
      return poly([tip, back(10, 28), back(10, -28)], true);
    case "diamond":
      return poly([tip, back(8, 30), back(14), back(8, -30)], true);
    case "circle":
      return circle(...back(3.5), 3.5);
    default:
      return "";
  }
}

/** `p` moved `distance` towards `next`, at most halfway there. */
function pull(p: Point, next: Point, distance: number): Point {
  const t = Math.min(0.5, distance / (Math.hypot(next[0] - p[0], next[1] - p[1]) || 1));
  return [p[0] + (next[0] - p[0]) * t, p[1] + (next[1] - p[1]) * t];
}

const degrees = (from: Point, to: Point) => (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;

export function drawEdge(edge: DiagramEdge, planned: DiagramPlan["edges"][number], pen: NodePen, straight = false): string {
  const { points, label } = planned;
  const kind = (value: string | undefined, fallback: keyof typeof REACH) =>
    value && Object.prototype.hasOwnProperty.call(REACH, value) ? (value as keyof typeof REACH) : fallback;
  const [start, end] = [kind(edge.start, "none"), kind(edge.end, "arrow")];
  const n = points.length;
  const run = [...points];
  run[0] = pull(points[0], points[1], REACH[start]);
  run[n - 1] = pull(points[n - 1], points[n - 2], REACH[end]);
  const dashes = edge.line === "dashed" || edge.line === "dotted" ? DASHES[edge.line] : undefined;
  let marks = pen.stroke(dashes ? dashed(run, dashes[0], dashes[1], straight) : straight ? poly(run) : curve(run, false, 0.5), EDGE_MS, EDGE_MS * 0.8);

  /** An end: its mark, and its words where the plan put them. */
  const finish = (mark: keyof typeof REACH, tip: Point, next: Point, words?: string, box?: Box) => {
    const d = endMark(mark, tip, degrees(next, tip));
    if (d) marks += pen.stroke(d, 180, 60);
    if (box) marks += pen.text(words!, box.x, box.y, EDGE_SCALE);
  };
  finish(start, points[0], points[1], edge.fromLabel, planned.fromLabel);
  finish(end, points[n - 1], points[n - 2], edge.toLabel, planned.toLabel);

  if (label) marks += pen.text(edge.label!, label.x, label.y, EDGE_SCALE);
  return `<g class="hw-diagram-edge" data-from="${escapeAttr(planned.from)}" data-to="${escapeAttr(planned.to)}">${marks}</g>`;
}
