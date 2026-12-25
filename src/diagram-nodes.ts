/** Node shapes: their outlines, where an edge meets them, and how one node is drawn. */
import { GROUP_PAD, GROUP_SCALE, GROUP_TITLE, type Box, type CustomShape, type DiagramNode } from "./diagram-layout.js";
import { arc, arcTo, ellipse, poly, rect, type Point } from "./engine/shapes.js";
import { escapeAttr, fmt } from "./engine/stroke.js";

export const NODE_SCALE = 0.6;
export const ICON_SIZE = 24;
export const ICON_GAP = 4;
export const LINE_HEIGHT = 16;
/** Room left and right of a table's rows. */
export const ROW_PAD = 10;
/** Radius of a database's lid and of a person's head. */
export const LID = 7;
export const HEAD = 10;
const NODE_MS = 500;

/** A node with `rows` is drawn as a box, whatever its `shape` says. */
export const shapeOf = ({ rows, shape }: DiagramNode): DiagramNode["shape"] => (Array.isArray(rows) ? "box" : shape);

/** A table's row lines and the heights of its title and row compartments; nothing for other nodes. */
export function table({ rows, label, icon }: DiagramNode, scale = NODE_SCALE) {
  if (!Array.isArray(rows)) return;
  const lines = rows.flatMap((row) => String(row ?? "").split("\n"));
  const titleLines = icon && !label ? 0 : label.split("\n").length;
  const iconHeight = icon ? ICON_SIZE + (titleLines ? ICON_GAP : 0) : 0;
  const lineHeight = LINE_HEIGHT * (scale / NODE_SCALE);
  return {
    lines,
    head: titleLines * lineHeight + iconHeight + 16,
    body: lines.length ? lines.length * lineHeight + 8 : 0,
  };
}

/** Throws unless the path is absolute M / L / C / Z with whole coordinate groups, and the size is positive. */
export function checkShape({ path, width, height }: CustomShape): string[] {
  const bad = () => new Error(`glyphed: a custom shape needs an absolute M L C Z path and a positive width and height`);
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw bad();
  const tokens = String(path).match(/[MLCZ]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[^\s,]/g) ?? [];
  let command = "";
  let count = 0;
  const complete = () => (command === "Z" ? count === 0 : count > 0 && count % (command === "C" ? 6 : 2) === 0);
  for (const token of tokens) {
    if (/^[MLCZ]$/.test(token)) {
      if (command ? !complete() : token !== "M") throw bad();
      [command, count] = [token, 0];
    } else if (command && Number.isFinite(Number(token))) count++;
    else throw bad();
  }
  if (!command || !complete()) throw bad();
  return tokens;
}

/** Moves (and, if the box was dragged bigger, stretches) a checked custom path into its box. Numbers alternate x, y. */
function place(shape: CustomShape, { x, y, w, h }: Box): string {
  let i = 0;
  return checkShape(shape)
    .map((t) => (/^[MLCZ]$/.test(t) ? t : fmt(i++ % 2 ? Number(t) * (h / shape.height) + y - h / 2 : Number(t) * (w / shape.width) + x - w / 2)))
    .join(" ");
}

/** The node's outline as a path; "" draws none. */
function outline(shape: DiagramNode["shape"], box: Box): string {
  const { x, y, w, h } = box;
  const [left, right, top, bottom] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  if (shape && typeof shape === "object") return place(shape, box);
  switch (shape) {
    case "none":
      return "";
    case "ellipse":
      return ellipse(x, y, w / 2, h / 2);
    case "diamond":
      return poly([[x, top], [right, y], [x, bottom], [left, y]], true);
    case "database":
      // The silhouette, then the front edge of the lid.
      return (
        `M${fmt(left)} ${fmt(top + LID)}${arcTo(x, top + LID, w / 2, LID, 180, 360)} L${fmt(right)} ${fmt(bottom - LID)}` +
        `${arcTo(x, bottom - LID, w / 2, LID, 0, 180)} Z ${arc(x, top + LID, w / 2, LID, 0, 180)}`
      );
    case "cloud": {
      // Eight bumps: points round an ellipse, with both handles of each segment pushed outward.
      const at = (i: number, out = 1) => {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        return `${fmt(x + Math.cos(a) * w * 0.43 * out)} ${fmt(y + Math.sin(a) * h * 0.43 * out)}`;
      };
      return `M${at(0)}${Array.from({ length: 8 }, (_, i) => ` C${at(i, 1.3)} ${at(i + 1, 1.3)} ${at(i + 1)}`).join("")} Z`;
    }
    case "person": {
      // A head over round shoulders that hold the label.
      const neck = top + HEAD * 2;
      const r = Math.min(16, w / 2);
      return (
        `${ellipse(x, top + HEAD, HEAD, HEAD)} M${fmt(left)} ${fmt(bottom)} L${fmt(left)} ${fmt(neck + r)}` +
        `${arcTo(left + r, neck + r, r, r, 180, 270)} L${fmt(right - r)} ${fmt(neck)}${arcTo(right - r, neck + r, r, r, 270, 360)}` +
        ` L${fmt(right)} ${fmt(bottom)} Z`
      );
    }
    default:
      return rect(left, top, w, h, 6);
  }
}

/** Where a ray from the node's center in direction (dx, dy) leaves its outline. Other shapes use their box. */
export function border(shape: DiagramNode["shape"], { x, y, w, h }: Box, dx: number, dy: number, gap = 3): Point {
  if (!dx && !dy) return [x, y];
  const [a, b] = [w / 2, h / 2];
  const t =
    shape === "ellipse"
      ? 1 / Math.hypot(dx / a, dy / b)
      : shape === "diamond"
        ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
        : Math.min(a / Math.abs(dx), b / Math.abs(dy));
  const out = t + gap / Math.hypot(dx, dy);
  return [x + dx * out, y + dy * out];
}

/** What a render lends to node drawing; each call moves its clock on. */
export interface NodePen {
  stroke(d: string, duration: number, advance?: number): string;
  /** A handwritten line centered on (x, y), or starting at x when `left`. */
  text(value: string, x: number, y: number, scale: number, left?: boolean): string;
  shade(shape: string, box: [number, number, number, number]): string;
  /** The item's fill inside `shape`; "" when it has none. */
  fill(shape: string, box: [number, number, number, number]): string;
}

export function drawNode(node: DiagramNode, box: Box, tint: string, pen: NodePen, scale: number): string {
  const { x, y, w, h } = box;
  const { id, label, icon } = node;
  const shape = shapeOf(node);
  const rows = table(node, scale);
  const k = scale / NODE_SCALE;
  const lineHeight = LINE_HEIGHT * k;
  const d = outline(shape, box);
  const area: [number, number, number, number] = [x - w / 2, y - h / 2, w, h];
  // A node with no outline can still be filled: its box is.
  const fill = pen.fill(d || rect(...area, 6), area);
  const shading = d ? pen.shade(d, area) : "";
  let marks = fill + shading + (d ? pen.stroke(d, NODE_MS) : "");

  // Icon and label stack in the middle of the room the shape leaves them.
  const top = y - h / 2;
  const middle = rows ? top + rows.head / 2 : y + (shape === "database" ? LID / 2 : shape === "person" ? HEAD : 0);
  const lines = icon && !label ? [] : label.split("\n");
  const textHeight = Math.max(0, lines.length - 1) * lineHeight;
  const iconHeight = icon ? ICON_SIZE + ICON_GAP : 0;
  let at = middle - (textHeight + iconHeight) / 2;
  if (icon) {
    const strokes = icon.strokes.map((s) => pen.stroke(s, 250, 90)).join("");
    // `at` is the middle of the first text line when there is no icon.
    marks += `<g class="hw-diagram-icon" transform="translate(${fmt(x - ICON_SIZE / 2)} ${fmt(label ? at - 7 * k : middle - ICON_SIZE / 2)})">${strokes}</g>`;
    at += iconHeight;
  }
  marks += lines.map((line, i) => pen.text(line, x, at + i * lineHeight, scale)).join("");
  if (rows?.lines.length) {
    const line = top + rows.head;
    marks += pen.stroke(poly([[x - w / 2, line], [x + w / 2, line]]), 200);
    // A blank row keeps its space but has nothing to write.
    marks += rows.lines
      .map((row, i) => (row ? pen.text(row, x - w / 2 + ROW_PAD, line + 4 + (i + 0.5) * lineHeight, scale, true) : ""))
      .join("");
  }
  return `<g class="hw-diagram-node" data-id="${escapeAttr(id)}"${tint}>${marks}</g>`;
}

/** A group's frame with its title in the top left corner. */
export function drawGroup({ id, x, y, w, h }: Box & { id: string }, title: string, attrs: string, pen: NodePen, scale: number): string {
  const [left, top] = [x - w / 2, y - h / 2];
  const d = rect(left, top, w, h, 8);
  const marks = pen.fill(d, [left, top, w, h]) + pen.stroke(d, NODE_MS);
  const strip = GROUP_TITLE * (scale / GROUP_SCALE);
  const words = title ? pen.text(title, left + GROUP_PAD, top + strip / 2, scale, true) : "";
  return `<g class="hw-diagram-group" data-id="${escapeAttr(id)}"${attrs}>${marks}${words}</g>`;
}
