import { drawEdge } from "./diagram-edges.js";
import { EDGE_SCALE, GROUP_SCALE, arrange, isSquare, type DiagramOptions } from "./diagram-layout.js";
import { NODE_SCALE, drawGroup, drawNode, table, type NodePen } from "./diagram-nodes.js";
import { hash, rngFor, seeded } from "./engine/random.js";
import { shade } from "./engine/shade.js";
import { sketch } from "./engine/sketch.js";
import { DRAW_CLASS, STAGGER_MS, STROKE_CLASS, escapeAttr, fmt, strokePath, applyPen } from "./engine/stroke.js";
import { fitGrain } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, layoutLine, seededHand, type Hand } from "./renderer.js";
import { cssColor, fade, lookOf, scaleOf, type ItemStyle } from "./style.js";

export { planDiagram } from "./diagram-layout.js";
export type { ItemStyle, LineStyle } from "./style.js";
export type { Box, CustomShape, DiagramEdge, DiagramNode, DiagramOptions, DiagramPlan } from "./diagram-layout.js";

const INK = "var(--hw-color, #000)";

const MARGIN = 8;

type CanvasOptions = Pick<DiagramOptions, "color" | "animate" | "roughness" | "seed" | "pen" | "dots">;

/** What one render shares: the draw-in clock, the bounds of what was drawn and the finished <svg>. */
export function canvas(options: CanvasOptions, kind: "diagram" | "seq") {
  const { color, animate = true, roughness = 1, seed, dots = false } = options;
  /** Outlines and lettering each get their own numbers, so letters don't move the lines. */
  const pair = (rng: ReturnType<typeof rngFor>, seed: number | undefined): { rng: typeof rng; letters?: Hand } => ({
    rng,
    letters: seed === undefined ? undefined : seededHand(seed ^ 0x5eed),
  });
  const shared = pair(rngFor(seed), seed);
  let hand = shared;
  /** Draws with a hand of its own, so the item looks the same whatever else is on the page. */
  const as = (own: number | undefined, draw: () => string) => {
    if (!Number.isFinite(own)) return draw();
    hand = pair(seeded(own!), own);
    const markup = draw();
    hand = shared;
    return markup;
  };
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

  // Static items take no time, so they don't hold up the ones that animate.
  const stroke = (d: string, duration: number, advance = duration * 0.4, look: ItemStyle = {}) => {
    if (look.stroke === "none") return "";
    const moving = look.animate ?? animate;
    const markup = strokePath({
      d: sketch(d, hand.rng, { roughness: look.roughness ?? roughness }),
      animate: moving,
      dots,
      pen: options.pen,
      delay: clock,
      duration,
      color: look.stroke ?? INK,
      width: look.strokeWidth,
      className: `hw-${kind}-stroke`,
    });
    if (moving) {
      end = Math.max(end, clock + duration);
      clock += advance;
    }
    return markup;
  };

  /** Handwritten label centered on (x, y). */
  const text = (value: string, x: number, y: number, scale: number, left = false, look: ItemStyle = {}) => {
    const moving = look.animate ?? animate;
    const line = layoutLine(value, { delayOffset: clock / STAGGER_MS, animate: moving, dots, pen: options.pen, hand: hand.letters });
    const [w, h] = [line.width * scale, LETTER_HEIGHT * scale];
    const start = left ? x : x - w / 2;
    bound(start, y - h / 2);
    bound(start + w, y + h / 2);
    if (moving) {
      end = Math.max(end, clock + line.count * STAGGER_MS + 400);
      clock += line.count * STAGGER_MS * 0.5;
    }
    const tint = look.textColor ? ` style="--hw-color:${escapeAttr(look.textColor)}"` : "";
    return `<g class="hw-${kind}-label" transform="translate(${fmt(start)} ${fmt(y - h / 2)}) scale(${fmt(scale)})"${tint}>${line.paths}</g>`;
  };

  /**
   * The look's fill inside the path `d`, there from the moment its item starts. It is classed as a stroke
   * and hidden the way one is, so attach(), controls() and export treat it as part of the drawing.
   */
  const paint = (d: string, box: [number, number, number, number], look: ItemStyle) => {
    const { fill, fillStyle = "solid" } = look;
    if (!fill || fill === "none") return "";
    const moving = look.animate ?? animate;
    if (fillStyle !== "solid") {
      return shade(d, box, fillStyle, { rng: hand.rng, color: fill, animate: moving, delay: clock, roughness: look.roughness ?? roughness, pen: options.pen, dots, gap: 6 });
    }
    const wait = Math.round(clock);
    const style = moving
      ? ` style="stroke-dasharray:1;stroke-dashoffset:1;visibility:hidden;transition:stroke-dashoffset 0ms linear ${wait}ms,visibility 0s linear ${wait}ms;"`
      : "";
    return `<path d="${escapeAttr(d)}" fill="${escapeAttr(fill)}" stroke="none"${style} class="${STROKE_CLASS} hw-fill" />`;
  };

  /** The <svg> around `parts`, sized to everything bounded so far. */
  const svg = (parts: string[], title: string) => {
    const [x, y] = [box[0] - MARGIN, box[1] - MARGIN];
    const [w, h] = [box[2] - box[0] + MARGIN * 2, box[3] - box[1] + MARGIN * 2];
    return (
      `<svg class="hw-${kind === "seq" ? "sequence" : kind} ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${fmt(w)}" height="${fmt(h)}" ` +
      `viewBox="${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)}" role="img" aria-label="${escapeAttr(title)}" ` +
      `style="overflow:visible${color && cssColor(color) ? `;--hw-color:${cssColor(color)}` : ""}">${applyPen(options.pen, parts.join(""), seed, [x, y, w, h])}</svg>`
    );
  };

  /** Holds the next stroke back until everything so far is drawn. */
  const sync = () => {
    clock = end;
  };

  return { rng: () => hand.rng, as, stroke, text, paint, bound, sync, clock: () => clock, svg };
}

/** Renders a hand-drawn flowchart as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderDiagram(options: DiagramOptions): string {
  const { animate = true, roughness = 1, dots = false } = options;
  const { plan, edges, layers, groups } = arrange(options);
  const { rng, as, stroke, text, paint, bound, sync, clock, svg } = canvas(options, "diagram");

  /** A pen that draws one item in its look. */
  const penFor = (look: ItemStyle): NodePen => ({
    stroke: (d, duration, advance) => stroke(d, duration, advance, look),
    text: (value, x, y, scale, left) => text(value, x, y, scale, left, look),
    // Kept light so the label stays readable on top.
    shade: (outline, area) =>
      options.shade
        ? `<g opacity="0.45">${shade(outline, area, options.shade, { rng: rng(), color: INK, animate: look.animate ?? animate, delay: clock(), roughness: look.roughness ?? roughness, pen: options.pen, dots, gap: 6 })}</g>`
        : "",
    fill: (outline, area) => paint(outline, area, look),
  });

  const parts: string[] = [];
  // Frames go first, so everything else is drawn over them.
  plan.groups.forEach((group, i) => {
    bound(group.x - group.w / 2, group.y - group.h / 2);
    bound(group.x + group.w / 2, group.y + group.h / 2);
    const { title, style } = groups[i];
    parts.push(drawGroup(group, title, fade(style), penFor(style), scaleOf(style, GROUP_SCALE)));
  });
  for (const layer of layers) {
    for (const node of layer) {
      const area = plan.nodes.get(node.id)!;
      bound(area.x - area.w / 2, area.y - area.h / 2);
      bound(area.x + area.w / 2, area.y + area.h / 2);
      const own = node.color && cssColor(node.color);
      const look = lookOf(options.style, node, true);
      const tint = (own ? ` style="--hw-color:${own}"` : "") + fade(look);
      // The id is mixed in, so two nodes with one seed don't share a hatching clip.
      const seed = Number.isFinite(node.seed) ? (hash(node.id) ^ node.seed!) >>> 0 : undefined;
      parts.push(as(seed, () => drawNode(node, area, tint, penFor(look), scaleOf(look, NODE_SCALE))));
    }
    sync(); // arrows leave a node only once it is drawn
    for (const node of layer) edges.forEach((e, i) => {
      if (e.from !== node.id) return;
      plan.edges[i].points.forEach((p) => bound(...p));
      const look = lookOf(options.style, e);
      parts.push(as(e.seed, () => drawEdge(e, plan.edges[i], fade(look), penFor(look), isSquare(options, e), scaleOf(look, EDGE_SCALE))));
    });
    sync();
  }

  const labels = new Map(options.nodes.map((n) => [n.id, n.label.replace(/\n/g, " ")]));
  const name = (id: string) => labels.get(id)!;
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const note = (words?: string) => (words ? ` (${words})` : "");
  const summary = [
    ...edges.map((e) => `${name(e.from)}${note(e.fromLabel)} to ${name(e.to)}${note(e.toLabel)}${note(e.label)}`),
    ...[...labels.keys()].filter((id) => !linked.has(id)).map(name),
    // The drawing is one image to a screen reader, so table rows have to be in its name.
    ...options.nodes.flatMap((n) => {
      const rows = table(n)?.lines.filter(Boolean);
      return rows?.length ? [`${name(n.id)}: ${rows.join(", ")}`] : [];
    }),
    ...groups.map((g) => `${g.title || "group"}: ${g.ids.map(name).join(", ")}`),
  ].join(", ");
  return svg(parts, options.title ?? `diagram: ${summary}`);
}

export interface DrawDiagramOptions extends DiagramOptions, AttachOptions {}

/** Puts `markup` into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function mount(target: HTMLElement | string, markup: () => string, options: AttachOptions & { animate?: boolean }): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  const svg = markup();
  el.innerHTML = svg;
  // `animate: false` overall can still have items that draw in.
  if (options.animate !== false || svg.includes("stroke-dasharray:1")) return attach(el, options);
  fitGrain(el);
  return () => {};
}

/** Renders a diagram into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function drawDiagram(target: HTMLElement | string, options: DrawDiagramOptions): () => void {
  return mount(target, () => renderDiagram(options), options);
}
