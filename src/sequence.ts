/** Sequence diagrams: participants across the top, their lifelines, and the steps between them from top to bottom. */
import { canvas, mount } from "./diagram.js";
import { dashed, endMark } from "./diagram-edges.js";
import { textWidth } from "./diagram-layout.js";
import { poly, rect, type Point } from "./engine/shapes.js";
import { escapeAttr, type Pen } from "./engine/stroke.js";
import type { AttachOptions } from "./observer.js";
import { cssColor, fade, lookOf, scaleOf, type ItemStyle, type LineStyle } from "./style.js";

export type SequenceStep =
  | ({ from: string; to: string; label?: string; line?: "solid" | "dashed"; activate?: boolean; deactivate?: boolean } & LineStyle)
  | ({ note: string; over: string[] } & ItemStyle)
  | ({ frame: "loop" | "alt" | "opt"; label?: string; steps: SequenceStep[]; else?: SequenceStep[]; elseLabel?: string } & ItemStyle);

export interface SequenceOptions {
  participants: ({ id: string; label: string; color?: string } & ItemStyle)[];
  /** Defaults for every participant, message, note and frame. An item's own field wins. */
  style?: ItemStyle;
  steps: SequenceStep[];
  color?: string;
  title?: string;
  animate?: boolean;
  roughness?: number;
  seed?: number;
  pen?: Pen;
  dots?: boolean;
}

export interface DrawSequenceOptions extends SequenceOptions, AttachOptions {}

const NAME_SCALE = 0.6;
const NAME_LINE = 16;
const SCALE = 0.45;
const LINE = 14;
/** Least room between two participant boxes. */
const GAP = 40;
/** Width of an activation bar, and how far each nested one steps to the right. */
const BAR = 10;
const NEST = 5;
/** How far a self message loops out, and how tall it is. */
const LOOP = 30;
const LOOP_HEIGHT = 20;

const linesOf = (value: unknown) => (value == null || value === "" ? [] : String(value).split("\n"));
const widest = (lines: string[], scale: number) => lines.reduce((w, line) => Math.max(w, textWidth(line, scale)), 0);
const list = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value.filter(Boolean) : []);

/** Renders a hand-drawn sequence diagram as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderSequence(options: SequenceOptions): string {
  const c = canvas(options, "seq");
  /** An item's look, letter scale and line height. */
  const styled = (item: ItemStyle, fallback: number, line: number, colored = false) => {
    const look = lookOf(options.style, item, colored);
    const scale = scaleOf(look, fallback);
    return { look, scale, line: line * (scale / fallback) };
  };
  const stepStyle = (step: ItemStyle) => styled(step, SCALE, LINE);
  const people = list(options.participants).map((p, i) => {
    const lines = linesOf(p.label ?? p.id);
    const style = styled(p, NAME_SCALE, NAME_LINE, true);
    return { ...p, ...style, i, lines, name: lines.join(" "), w: Math.max(70, widest(lines, style.scale) + 24), x: 0 };
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  type Person = (typeof people)[number];
  const known = (ids: string[] | undefined) =>
    list(ids).flatMap((id) => byId.get(id) ?? []).sort((a, b) => a.i - b.i);

  // Lifelines first: needs[j] lists how far participant j must be from earlier ones.
  const needs: [from: number, distance: number][][] = people.map(() => []);
  const need = (i: number, j: number, distance: number) => needs[j]?.push([i, distance]);
  const measure = (steps: SequenceStep[] | undefined) => {
    for (const step of list(steps)) {
      if ("frame" in step) {
        measure(step.steps);
        measure(step.else);
      } else if ("note" in step) {
        const over = known(step.over);
        if (!over.length) continue;
        const w = widest(linesOf(step.note), stepStyle(step).scale) + 16;
        const [a, b] = [over[0].i, over[over.length - 1].i];
        if (a !== b) need(a, b, w - 24);
        else {
          if (a > 0) need(a - 1, a, w / 2 + 12);
          need(a, a + 1, w / 2 + 12);
        }
      } else {
        const [from, to] = [byId.get(step.from), byId.get(step.to)];
        if (!from || !to) continue;
        const w = widest(linesOf(step.label), stepStyle(step).scale);
        if (from === to) need(from.i, from.i + 1, LOOP + w + 24);
        else need(Math.min(from.i, to.i), Math.max(from.i, to.i), w + 36);
      }
    }
  };
  measure(options.steps);
  people.forEach((p, j) => {
    const left = people[j - 1];
    p.x = left ? needs[j].reduce((x, [i, d]) => Math.max(x, people[i].x + d), left.x + (left.w + p.w) / 2 + GAP) : p.w / 2;
  });

  // Then the steps, top to bottom. Each job draws one thing; they run in order so the draw-in does too.
  const head = people.reduce((h, p) => Math.max(h, p.lines.length * p.line + 16), 32);
  let y = head + 8;
  const jobs: (() => string)[] = [];
  /** Takes the next place in the drawing order for something whose size isn't known yet. */
  const reserve = () => {
    const slot = jobs.push(() => "") - 1;
    return (job: () => string) => {
      jobs[slot] = job;
    };
  };
  const bars = new Map<Person, { top: number; fill: ReturnType<typeof reserve> }[]>(people.map((p) => [p, []]));
  const depth = (p: Person) => bars.get(p)!.length;
  /** Where a message meets `p`'s lifeline, or the side of its bars facing `dir`. */
  const side = (p: Person, dir: number, open = depth(p)) =>
    open ? p.x + (dir > 0 ? BAR / 2 + (open - 1) * NEST : -BAR / 2) : p.x;
  const closeBar = (p: Person, bottom: number) => {
    const bar = bars.get(p)!.pop();
    if (!bar) return;
    const left = p.x - BAR / 2 + depth(p) * NEST;
    const height = Math.max(8, bottom - bar.top);
    bar.fill(() => {
      c.bound(left + BAR, bar.top + height);
      const pieces = clear(left + BAR / 2, bar.top, bar.top + height);
      return `<g class="hw-seq-activation"${fade(p.look)}>${pieces.map(([a, b]) => c.stroke(rect(left, a, BAR, b - a), 250, undefined, p.look)).join("")}</g>`;
    });
  };
  const summary: string[] = [];
  /** Horizontal extent of what a list of steps drew. */
  type Extent = [left: number, right: number];
  const add = (extent: Extent, left: number, right: number) => {
    extent[0] = Math.min(extent[0], left);
    extent[1] = Math.max(extent[1], right);
  };
  /** Boxes holding notes and words; lifelines and bars stop short of them instead of striking through. */
  const holes: [left: number, top: number, right: number, bottom: number][] = [];
  type Style = ReturnType<typeof styled>;
  const hole = (lines: string[], x: number, top: number, { scale, line }: Style, left = false) => {
    const w = widest(lines, scale);
    const start = left ? x : x - w / 2;
    if (w) holes.push([start - 3, top - line / 2, start + w + 3, top + (lines.length - 0.5) * line]);
  };
  /** The parts of [top, bottom] in which a vertical at `x` is clear of every hole. */
  // ponytail: scans every hole for every line, fine for diagrams a person can read
  const clear = (x: number, top: number, bottom: number) => {
    const spans: [number, number][] = [];
    let from = top;
    for (const [left, a, right, b] of [...holes].sort((h, k) => h[1] - k[1])) {
      if (x < left || x > right || b <= from || a >= bottom) continue;
      if (a > from) spans.push([from, a]);
      from = b;
    }
    if (from < bottom) spans.push([from, bottom]);
    return spans;
  };
  const writeLines = (lines: string[], x: number, top: number, { scale, line, look }: Style, left = false) =>
    lines.map((words, i) => c.text(words, x, top + i * line, scale, left, look)).join("");
  /** Frame fills, painted behind the lifelines that cross them. */
  const backs: string[] = [];
  let frames = 0;

  const walk = (steps: SequenceStep[] | undefined, extent: Extent) => {
    for (const step of list(steps)) {
      if ("frame" in step) frame(step, extent);
      else if ("note" in step) note(step, extent);
      else message(step, extent);
    }
  };

  const message = (step: Extract<SequenceStep, { from: string }>, extent: Extent) => {
    const [from, to] = [byId.get(step.from), byId.get(step.to)];
    if (!from || !to) return;
    const self = from === to;
    const lines = linesOf(step.label);
    const style = stepStyle(step);
    const { look, scale, line } = style;
    const w = widest(lines, scale);
    const top = y;
    const at = self ? top + 8 : top + Math.max(1, lines.length) * line + 6;
    const bottom = self ? at + Math.max(LOOP_HEIGHT, lines.length * line) : at;
    const dir = self || to.i > from.i ? 1 : -1;
    const x1 = side(from, dir);
    if (step.deactivate) closeBar(from, at);
    const x2 = side(to, self ? 1 : -dir, depth(to) + (step.activate ? 1 : 0));
    const out = Math.max(x1, x2) + LOOP;
    const points: Point[] = self ? [[x1, at], [out, at], [out, at + LOOP_HEIGHT], [x2, at + LOOP_HEIGHT]] : [[x1, at], [x2, at]];
    const middle = (x1 + x2) / 2;
    if (self) add(extent, from.x, out + (w ? w + 6 : 0));
    else add(extent, Math.min(x1, x2, middle - w / 2), Math.max(x1, x2, middle + w / 2));
    const [wordsX, wordsY] = self ? [out + 6, at + line / 2] : [middle, at - lines.length * line + 4 * (scale / SCALE)];
    hole(lines, wordsX, wordsY, style, self);
    jobs.push(() => {
      points.forEach((p) => c.bound(...p));
      let marks = c.stroke(step.line === "dashed" ? dashed(points, 7, 6, true) : poly(points), 350, undefined, look);
      marks += c.stroke(endMark("arrow", points[points.length - 1], self || dir < 0 ? 180 : 0), 180, 60, look);
      marks += writeLines(lines, wordsX, wordsY, style, self);
      return `<g class="hw-seq-message" data-from="${escapeAttr(from.id)}" data-to="${escapeAttr(to.id)}"${fade(look)}>${marks}</g>`;
    });
    const arrived = self ? at + LOOP_HEIGHT : at;
    if (step.activate) bars.get(to)!.push({ top: arrived, fill: reserve() });
    y = bottom + 14;
    summary.push(`${from.name} to ${to.name}${lines.length ? ` (${lines.join(" ")})` : ""}`);
  };

  const note = (step: Extract<SequenceStep, { note: string }>, extent: Extent) => {
    const over = known(step.over);
    if (!over.length) return;
    const lines = linesOf(step.note);
    const [a, b] = [over[0].x, over[over.length - 1].x];
    const style = stepStyle(step);
    const w = Math.max(widest(lines, style.scale) + 16, b - a + (a === b ? 0 : 24));
    const [left, top, h] = [(a + b - w) / 2, y, Math.max(1, lines.length) * style.line + 10];
    add(extent, left, left + w);
    holes.push([left, top, left + w, top + h]);
    jobs.push(() => {
      c.bound(left, top);
      c.bound(left + w, top + h);
      const d = rect(left, top, w, h, 3);
      const marks =
        c.paint(d, [left, top, w, h], style.look) +
        c.stroke(d, 400, undefined, style.look) +
        writeLines(lines, left + w / 2, top + 5 + style.line / 2, style);
      return `<g class="hw-seq-note"${fade(style.look)}>${marks}</g>`;
    });
    y += h + 12;
    summary.push(`note: ${lines.join(" ")}`);
  };

  const frame = (step: Extract<SequenceStep, { frame: string }>, extent: Extent) => {
    const words = `${step.frame ?? ""}${step.label ? ` [${String(step.label).replace(/\n/g, " ")}]` : ""}`;
    const top = y;
    const slot = reserve();
    const number = frames++;
    const style = stepStyle(step);
    const { look, scale } = style;
    const k = scale / SCALE;
    const inside: Extent = [Infinity, -Infinity];
    summary.push(`${words} start`);
    const titleY = y + 11 * k;
    y += 24 * k;
    walk(step.steps, inside);
    let split: number | undefined;
    const otherwise = `else${step.elseLabel ? ` [${String(step.elseLabel).replace(/\n/g, " ")}]` : ""}`;
    if (list(step.else).length) {
      split = y;
      y += 22 * k;
      summary.push(otherwise);
      walk(step.else, inside);
    }
    summary.push(`${words} end`);
    // An empty frame spans the participants.
    if (inside[0] > inside[1]) add(inside, people[0]?.x ?? 0, people[people.length - 1]?.x ?? 80);
    const left = inside[0] - 12;
    const titles = split === undefined ? [words] : [words, otherwise];
    const right = Math.max(inside[1] + 12, left + widest(titles, scale) + 24);
    hole([words], left + 8, titleY, style, true);
    if (split !== undefined) hole([otherwise], left + 8, split + 11 * k, style, true);
    const bottom = y + 4;
    add(extent, left, right);
    y = bottom + 12;
    slot(() => {
      c.bound(left, top);
      c.bound(right, bottom);
      const d = rect(left, top, right - left, bottom - top, 4);
      const back = c.paint(d, [left, top, right - left, bottom - top], look);
      // A filled frame is two groups; the number ties them together.
      const tie = back ? ` data-frame="${number}"` : "";
      if (back) backs.push(`<g class="hw-seq-frame-fill"${tie}${fade(look)}>${back}</g>`);
      let marks = c.stroke(d, 500, undefined, look) + c.text(words, left + 8, titleY, scale, true, look);
      if (split !== undefined) {
        marks +=
          c.stroke(dashed([[left, split], [right, split]], 7, 6, true), 350, undefined, look) +
          c.text(otherwise, left + 8, split + 11 * k, scale, true, look);
      }
      return `<g class="hw-seq-frame"${tie}${fade(look)}>${marks}</g>`;
    });
  };

  walk(options.steps, [Infinity, -Infinity]);
  const end = y + 8;
  for (const p of people) while (depth(p)) closeBar(p, end - 4);

  const tint = (p: Person) => {
    const color = p.color && cssColor(p.color);
    return color ? ` style="--hw-color:${color}"` : "";
  };
  const parts = people.map((p) => {
    c.bound(p.x - p.w / 2, 0);
    c.bound(p.x + p.w / 2, head);
    const top = head / 2 - ((p.lines.length - 1) * p.line) / 2;
    const d = rect(p.x - p.w / 2, 0, p.w, head, 6);
    const marks =
      c.paint(d, [p.x - p.w / 2, 0, p.w, head], p.look) +
      c.stroke(d, 500, undefined, p.look) +
      writeLines(p.lines, p.x, top, p);
    return `<g class="hw-seq-participant" data-id="${escapeAttr(p.id)}"${tint(p)}${fade(p.look)}>${marks}</g>`;
  });
  c.sync();
  // All lifelines are drawn together, ahead of the steps.
  const lifelines = people.map((p) => {
    c.bound(p.x, end);
    const d = clear(p.x, head, end).map(([a, b]) => dashed([[p.x, a], [p.x, b]], 7, 6, true)).join(" ");
    return `<g class="hw-seq-lifeline"${tint(p)}${fade(p.look)}>${c.stroke(d, 600, 0, p.look)}</g>`;
  });
  const drawn = jobs.map((job) => job());
  parts.push(...backs, ...lifelines, ...drawn);

  const described = summary.length ? summary : people.map((p) => p.name);
  return c.svg(parts, options.title ?? `sequence diagram: ${described.join(", ")}`);
}

/** Renders a sequence diagram into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function drawSequence(target: HTMLElement | string, options: DrawSequenceOptions): () => void {
  return mount(target, () => renderSequence(options), options);
}
