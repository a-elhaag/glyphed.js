import { rngFor, type Rng } from "./engine/random.js";
import { sketch } from "./engine/sketch.js";
import { arcTo, circle, curve, line, poly, polar, rect, type Point } from "./engine/shapes.js";
import { DRAW_CLASS, STAGGER_MS, escapeAttr, escapeText, fmt, strokePath, applyPen, type Pen } from "./engine/stroke.js";
import { shade, type Shade } from "./engine/shade.js";
import { fitGrain } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";
import { LETTER_HEIGHT, layoutLine } from "./renderer.js";

export interface ChartDatum {
  label: string;
  /** The mark's value; y for scatter. Non-finite counts as 0 (scatter skips the point). */
  value?: number;
  /** Scatter only: horizontal position. */
  x?: number;
  /** Grouped / stacked bars only: one non-negative value per name in `series`. */
  values?: number[];
  /** Overrides the series / palette color for this one mark. Ignored when `series` is set. */
  color?: string;
}

export interface ChartOptions {
  /** What it is drawn with (default "pen"). */
  pen?: Pen;
  type: "bar" | "line" | "area" | "scatter" | "pie" | "donut";
  /** Non-negative values (scatter takes any sign). Pie and donut fold anything past the palette length into "Other". */
  data: ChartDatum[];
  width?: number;
  height?: number;
  /** Bar charts only: series names. Draws grouped bars from each datum's `values`, with a legend. */
  series?: string[];
  /** With `series`, stack the bars instead of placing them side by side. */
  stacked?: boolean;
  /** Mark color for single-series bar, line, area and scatter charts. Default `var(--hw-color, #000)`. */
  color?: string;
  /** Categorical colors for series and for pie and donut slices, assigned in order. Default `chartPalette`. */
  colors?: string[];
  /** Shading inside bars and slices and under lines. Default "none": outlines only. */
  fill?: Shade | "none";
  /** How values print in labels. Stick to characters glyphed.js can draw (digits, `. , - + :`, letters). */
  format?: (value: number) => string;
  /** Accessible name. Defaults to a summary of the data. */
  title?: string;
  animate?: boolean;
  roughness?: number;
  seed?: number;
  /** Show a dot where each stroke will start before it draws (default false: strokes stay hidden until their turn). */
  dots?: boolean;
}

/** Colorblind-checked categorical order (validated against the paper surface). */
export const chartPalette = ["#2458be", "#c63d24", "#077d62", "#8a4fb8", "#b06f00", "#0a7fa8"];

const INK = "var(--hw-color, #000)";
const LABEL_SCALE = 0.5;
const VALUE_SCALE = 0.42;
const AXIS_MS = 700;
const MARK_MS = 500;
const HATCH_MS = 900;
/** Hatch angle per series, a second cue beside color. */
const SERIES_HATCH = [45, 135, 0, 90, 20, 110];

/** A datum after sanitizing: `value` and `values` are finite. */
type Datum = ChartDatum & { value: number };
type Style = Required<Pick<ChartOptions, "color" | "fill" | "format">>;

/** Everything one chart render shares: the pen, the clock, and the output buffer. */
class Canvas {
  readonly parts: string[] = [];
  readonly defs: string[] = [];
  /** ms at which the next stroke starts. */
  clock = 0;

  constructor(
    readonly rng: Rng,
    readonly animate: boolean,
    readonly roughness: number,
    readonly dots: boolean,
    readonly pen?: Pen,
    readonly fill: Shade | "none" = "hatch",
  ) {}

  stroke(d: string, opts: { color?: string; width?: number; duration?: number; opacity?: number; roughness?: number; advance?: number } = {}) {
    const duration = opts.duration ?? MARK_MS;
    const markup = strokePath({
      d: sketch(d, this.rng, { roughness: opts.roughness ?? this.roughness }),
      animate: this.animate,
      dots: this.dots,
      pen: this.pen,
      delay: this.clock,
      duration,
      color: opts.color ?? INK,
      width: opts.width ?? 2,
      opacity: opts.opacity,
      className: "hw-chart-stroke",
    });
    this.clock += opts.advance ?? duration * 0.35;
    return markup;
  }

  /** Shading clipped to `shape`, in the chart's fill style. */
  hatch(shape: string, box: [number, number, number, number], color: string, deg: number, gap = 4.5) {
    const style = this.fill === "none" ? "hatch" : this.fill;
    const markup = shade(shape, box, style, { rng: this.rng, color, animate: this.animate, delay: this.clock, roughness: this.roughness, pen: this.pen, dots: this.dots, deg, gap });
    this.clock += 90;
    return markup;
  }

  /** Handwritten label. `y` is the vertical center of the text. */
  text(value: string, x: number, y: number, anchor: "start" | "middle" | "end", scale = LABEL_SCALE, maxWidth = Infinity) {
    const layout = layoutLine(value, { delayOffset: this.clock / STAGGER_MS, animate: this.animate, dots: this.dots, pen: this.pen });
    const s = Math.min(scale, maxWidth / Math.max(layout.width, 1));
    const w = layout.width * s;
    const left = anchor === "start" ? x : anchor === "middle" ? x - w / 2 : x - w;
    this.clock += layout.count * STAGGER_MS * 0.5;
    return `<g class="hw-chart-label" transform="translate(${fmt(left)} ${fmt(y - (LETTER_HEIGHT * s) / 2)}) scale(${fmt(s)})">${layout.paths}</g>`;
  }
}

function hitArea(shape: string, tip: string, marks: string): string {
  return `<g class="hw-chart-mark"><title>${escapeText(tip)}</title><path d="${shape}" fill="transparent" stroke="none" />${marks}</g>`;
}

function barChart(c: Canvas, data: Datum[], w: number, h: number, o: Style) {
  const [left, right, top, bottom] = [14, w - 14, 26, h - 30];
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const slot = (right - left) / data.length;
  const barW = Math.min(slot * 0.62, 64);

  c.parts.push(c.stroke(line(left - 6, bottom, right + 6, bottom), { duration: AXIS_MS }));

  data.forEach((d, i) => {
    const cx = left + slot * (i + 0.5);
    const x = cx - barW / 2;
    const barTop = bottom - (Math.max(d.value, 0) / max) * (bottom - top);
    const color = d.color ?? o.color;
    const outline = rect(x, barTop, barW, bottom - barTop);
    const marks = [c.stroke(poly([[x, bottom], [x, barTop], [x + barW, barTop], [x + barW, bottom]]), { color })];
    if (o.fill !== "none" && bottom - barTop > 3) {
      marks.push(c.hatch(outline, [x, barTop, barW, bottom - barTop], color, 45));
    }
    marks.push(c.text(o.format(d.value), cx, barTop - 10, "middle", VALUE_SCALE, slot - 4));
    marks.push(c.text(d.label, cx, bottom + 15, "middle", LABEL_SCALE, slot - 4));
    c.parts.push(hitArea(rect(x - 4, top - 20, barW + 8, bottom - top + 44), `${d.label}: ${o.format(d.value)}`, marks.join("")));
  });
}

function seriesBarChart(c: Canvas, data: Datum[], w: number, h: number, names: string[], colors: string[], stacked: boolean, o: Style) {
  // Legend: equal-width columns, wrapping to more rows on narrow charts.
  const perRow = Math.max(1, Math.min(names.length, Math.floor(w / 80)));
  const col = Math.min(w / perRow, 100);
  const rows = Math.ceil(names.length / perRow);
  const [left, right, top, bottom] = [14, w - 14, 26 + rows * 16, h - 30];

  names.forEach((name, j) => {
    const x = (w - col * perRow) / 2 + col * (j % perRow) + 4;
    const y = 8 + Math.floor(j / perRow) * 16;
    const color = colors[j] ?? INK;
    const swatch = rect(x, y - 5, 10, 10);
    c.parts.push(c.stroke(swatch, { color, width: 1.5, duration: 200, advance: 40, roughness: c.roughness * 0.5 }));
    if (o.fill !== "none") c.parts.push(c.hatch(swatch, [x, y - 5, 10, 10], color, SERIES_HATCH[j % SERIES_HATCH.length], 3));
    c.parts.push(c.text(name, x + 15, y, "start", VALUE_SCALE, col - 24));
  });

  const heights = data.map((d) => names.map((_, j) => d.values?.[j] ?? 0));
  const max = Math.max(0, ...heights.map((v) => (stacked ? v.reduce((a, b) => a + b, 0) : Math.max(0, ...v)))) || 1;
  const slot = (right - left) / data.length;
  const groupW = Math.min(slot * 0.74, stacked ? 56 : names.length * 34);
  const barW = stacked ? groupW : groupW / names.length;

  c.parts.push(c.stroke(line(left - 6, bottom, right + 6, bottom), { duration: AXIS_MS }));

  data.forEach((d, i) => {
    const cx = left + slot * (i + 0.5);
    let base = bottom;
    names.forEach((name, j) => {
      const v = heights[i][j];
      const x = cx - groupW / 2 + (stacked ? 0 : barW * j);
      const y0 = stacked ? base : bottom;
      const y = y0 - (v / max) * (bottom - top);
      base = y;
      if (v <= 0) return;
      const color = colors[j] ?? INK;
      // A sliver of air between neighbouring bars.
      const [bx, bw] = stacked ? [x, barW] : [x + 1, Math.max(barW - 2, 1)];
      const outline = rect(bx, y, bw, y0 - y);
      const marks = [c.stroke(outline, { color })];
      if (o.fill !== "none" && y0 - y > 3) marks.push(c.hatch(outline, [bx, y, bw, y0 - y], color, SERIES_HATCH[j % SERIES_HATCH.length]));
      // Narrow bars would shrink the number past reading; the tooltip still has it.
      if (!stacked && barW >= 16) marks.push(c.text(o.format(v), bx + bw / 2, y - 9, "middle", VALUE_SCALE, barW));
      c.parts.push(hitArea(outline, `${d.label}, ${name}: ${o.format(v)}`, marks.join("")));
    });
    if (stacked) {
      const total = heights[i].reduce((a, b) => a + b, 0);
      c.parts.push(c.text(o.format(total), cx, base - 10, "middle", VALUE_SCALE, slot - 4));
    }
    c.parts.push(c.text(d.label, cx, bottom + 15, "middle", LABEL_SCALE, slot - 4));
  });
}

function scatterChart(c: Canvas, data: Datum[], w: number, h: number, o: Style) {
  const [left, right, top, bottom] = [44, w - 14, 18, h - 30];
  c.parts.push(c.stroke(line(left, bottom, right + 6, bottom), { duration: AXIS_MS }));
  c.parts.push(c.stroke(line(left, bottom, left, top - 8), { duration: AXIS_MS }));
  if (data.length === 0) return;

  // Maps [min, max] of the data onto [from, to]; a single distinct value sits in the middle.
  const axis = (values: number[], from: number, to: number) => {
    const min = values.reduce((a, b) => Math.min(a, b));
    const max = values.reduce((a, b) => Math.max(a, b));
    const at = (v: number) => from + (max > min ? (v - min) / (max - min) : 0.5) * (to - from);
    return { at, ticks: max > min ? [min, max] : [min] };
  };
  const xs = axis(data.map((d) => d.x as number), left + 14, right - 10);
  const ys = axis(data.map((d) => d.value), bottom - 12, top);

  // ponytail: only the extremes are labelled; add round-number ticks if readers need to read values off the axis.
  for (const v of xs.ticks) c.parts.push(c.text(o.format(v), xs.at(v), bottom + 14, "middle", VALUE_SCALE, 56));
  for (const v of ys.ticks) c.parts.push(c.text(o.format(v), left - 6, ys.at(v), "end", VALUE_SCALE, left - 8));

  data.forEach((d) => {
    const [px, py] = [xs.at(d.x as number), ys.at(d.value)];
    const color = d.color ?? o.color;
    const mark = c.stroke(circle(px, py, 3.2), { color, duration: 200, advance: Math.min(60, 1200 / data.length) });
    const point = `(${o.format(d.x as number)}, ${o.format(d.value)})`;
    c.parts.push(hitArea(circle(px, py, 7), d.label ? `${d.label}: ${point}` : point, mark));
  });
}

/** Line and area charts. Area closes the shape down to the baseline, cross-hatches it and drops the point markers. */
function lineChart(c: Canvas, data: Datum[], w: number, h: number, area: boolean, o: Style) {
  const [left, right, top, bottom] = [22, w - 22, 26, h - 30];
  const values = data.map((d) => Math.max(d.value, 0));
  const max = Math.max(...values, 0) || 1;
  const step = data.length > 1 ? (right - left) / (data.length - 1) : 0;
  const points: Point[] = values.map((v, i) => [left + step * i, bottom - (v / max) * (bottom - top)]);

  c.parts.push(c.stroke(line(left - 10, bottom, right + 10, bottom), { duration: AXIS_MS }));
  c.parts.push(c.stroke(line(left - 10, bottom, left - 10, top - 8), { duration: AXIS_MS }));
  if (points.length === 0) return;

  // Low tension: a data line should pass through its points, not swing past them.
  // The smoothing swings past a zero; holding every point of the curve above the axis keeps data from reading negative.
  const path = curve(points, false, 0.45).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${x} ${Math.min(Number(y), bottom)}`);
  // Pen draws the line first, then shades under it; shading sits beneath the line in the markup.
  const trend = c.stroke(path, { color: o.color, duration: 400 + data.length * 120, roughness: c.roughness * 0.7 });
  if (points.length > 1) {
    const under = `${path} L${fmt(right)} ${fmt(bottom)} L${fmt(left)} ${fmt(bottom)} Z`;
    const box: [number, number, number, number] = [left, top, right - left, bottom - top];
    if (o.fill !== "none") c.parts.push(c.hatch(under, box, o.color, 135, area ? 6 : 5.5));
    if (o.fill === "hatch" && area) /* "cross" already crosses */ c.parts.push(c.hatch(under, box, o.color, 45, 6));
    if (area) {
      for (const [px, py] of [points[0], points[points.length - 1]]) c.parts.push(c.stroke(line(px, bottom, px, py), { color: o.color, duration: 250 }));
    }
  }
  c.parts.push(trend);

  // Direct labels only where they earn it: first, last, and the peak.
  const peak = values.indexOf(Math.max(...values));
  const labelled = new Set([0, data.length - 1, peak]);
  const every = Math.ceil(data.length / Math.max(1, Math.floor((right - left) / 44)));

  data.forEach((d, i) => {
    const [px, py] = points[i];
    const marks = area && points.length > 1 ? [] : [c.stroke(circle(px, py, 3.2), { color: o.color, duration: 200, advance: 40 })];
    if (labelled.has(i)) marks.push(c.text(o.format(d.value), px, py - 13, "middle", VALUE_SCALE));
    if (i % every === 0 || i === data.length - 1) marks.push(c.text(d.label, px, bottom + 15, "middle", LABEL_SCALE, Math.max(step, 40) - 4));
    c.parts.push(hitArea(rect(px - 10, top - 20, 20, bottom - top + 44), `${d.label}: ${o.format(d.value)}`, marks.join("")));
  });
}

function pieChart(c: Canvas, data: Datum[], w: number, h: number, donut: boolean, colors: string[], o: Required<Pick<ChartOptions, "fill" | "format">>) {
  const total = data.reduce((sum, d) => sum + Math.max(d.value, 0), 0) || 1;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(20, Math.min(h / 2 - 22, w / 2 - 84));
  const inner = donut ? r * 0.55 : 0;
  let angle = -90;

  data.forEach((d, i) => {
    const sweep = (Math.max(d.value, 0) / total) * 360;
    if (sweep <= 0) return;
    const a0 = angle;
    const a1 = angle + sweep;
    angle = a1;
    const color = d.color ?? colors[i] ?? INK;
    const [sx, sy] = polar(cx, cy, r, r, a0);
    let shape: string;
    if (donut) {
      const [ix, iy] = polar(cx, cy, inner, inner, a1);
      shape = `M${fmt(sx)} ${fmt(sy)}${arcTo(cx, cy, r, r, a0, a1)} L${fmt(ix)} ${fmt(iy)}${arcTo(cx, cy, inner, inner, a1, a0)} Z`;
    } else {
      shape = sweep >= 359.9 ? circle(cx, cy, r, a0) : `M${fmt(cx)} ${fmt(cy)} L${fmt(sx)} ${fmt(sy)}${arcTo(cx, cy, r, r, a0, a1)} Z`;
    }

    const marks = [c.stroke(shape, { color, duration: 350 + sweep * 2 })];
    if (o.fill !== "none") {
      // Alternate hatch direction as a second cue beside color, so neighbours read apart without it.
      marks.push(c.hatch(shape, [cx - r, cy - r, r * 2, r * 2], color, i % 2 === 0 ? 45 : 135, 4 + (i % 3)));
    }

    const mid = (a0 + a1) / 2;
    const [lx, ly] = polar(cx, cy, r + 12, r + 12, mid);
    const anchor = Math.cos((mid * Math.PI) / 180) >= 0 ? "start" : "end";
    marks.push(c.text(d.label, lx, ly - 5, anchor, LABEL_SCALE, 80));
    marks.push(c.text(o.format(d.value), lx, ly + 8, anchor, VALUE_SCALE, 80));
    c.parts.push(hitArea(shape, `${d.label}: ${o.format(d.value)}`, marks.join("")));
  });
}

/** Folds slices past the palette into one "Other" slice, so no hue is ever invented or reused. */
function foldOther(data: Datum[], limit: number): Datum[] {
  if (data.length <= limit) return data;
  const kept = data.slice(0, limit - 1);
  const rest = data.slice(limit - 1).reduce((sum, d) => sum + Math.max(d.value, 0), 0);
  return [...kept, { label: "Other", value: rest, color: INK }];
}

/** Renders a hand-drawn chart as an <svg> string. Pure — no DOM, SSR-safe. */
export function renderChart(options: ChartOptions): string {
  const {
    type,
    width = 360,
    height = 220,
    color = INK,
    colors = chartPalette,
    fill = "none",
    format = (v: number) => String(Math.round(v * 100) / 100),
    animate = true,
    roughness = 1,
    seed,
    dots = false,
  } = options;
  const round = type === "pie" || type === "donut";
  const scatter = type === "scatter";
  const finite = (v: number | undefined) => (Number.isFinite(v) ? (v as number) : 0);
  // Non-finite numbers never reach the geometry. A scatter point without a position is dropped, not moved to 0.
  const clean: Datum[] = scatter
    ? (options.data.filter((d) => Number.isFinite(d.x) && Number.isFinite(d.value)) as Datum[])
    : options.data.map((d) => ({ ...d, value: finite(d.value), values: d.values?.map((v) => Math.max(finite(v), 0)) }));
  let data = round ? foldOther(clean, colors.length) : clean;
  let series = type === "bar" && options.series?.length ? options.series : undefined;
  // Same rule as slices: series past the palette fold into "Other".
  const hues = [...colors];
  if (series && series.length > colors.length) {
    const keep = colors.length - 1;
    series = [...series.slice(0, keep), "Other"];
    hues[keep] = INK;
    const end = options.series!.length;
    data = data.map((d) => ({
      ...d,
      values: [...series!.slice(0, keep).map((_, j) => d.values?.[j] ?? 0), (d.values?.slice(keep, end) ?? []).reduce((a, b) => a + b, 0)],
    }));
  }
  const c = new Canvas(rngFor(seed), animate, roughness, dots, options.pen, fill);

  const style: Style = { color, fill, format };
  if (series) seriesBarChart(c, data, width, height, series, hues, options.stacked ?? false, style);
  else if (type === "bar") barChart(c, data, width, height, style);
  else if (type === "line" || type === "area") lineChart(c, data, width, height, type === "area", style);
  else if (scatter) scatterChart(c, data, width, height, style);
  else pieChart(c, data, width, height, type === "donut", colors, { fill, format });

  const summary = data.map((d) => {
    if (series) return `${d.label} ${series.map((name, j) => `${name} ${format(d.values?.[j] ?? 0)}`).join(", ")}`;
    return scatter ? `${d.label} (${format(d.x as number)}, ${format(d.value)})` : `${d.label} ${format(d.value)}`;
  });
  const kind = series ? `${options.stacked ? "stacked" : "grouped"} bar` : type;
  const title = options.title ?? `${kind} chart: ${summary.join(series ? "; " : ", ")}`;

  return (
    `<svg class="hw-chart ${DRAW_CLASS}" data-chart="${escapeAttr(type)}" xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" ` +
    `height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}" role="img" aria-label="${escapeAttr(title)}" ` +
    `style="overflow:visible"><defs>${c.defs.join("")}</defs>${applyPen(options.pen, c.parts.join(""))}</svg>`
  );
}

export interface DrawChartOptions extends ChartOptions, AttachOptions {}

/** Renders a chart into `target` and draws it in when scrolled into view (unless `animate: false`). */
export function drawChart(target: HTMLElement | string, options: DrawChartOptions): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  el.innerHTML = renderChart(options);
  if (options.animate !== false) return attach(el, options);
  fitGrain(el);
  return () => {};
}

export interface SparklineOptions {
  /** What it is drawn with (default "pen"). */
  pen?: Pen;
  /** Width in px (default 64). Height matches one line of glyphed text (24). */
  width?: number;
  color?: string;
  animate?: boolean;
  roughness?: number;
  seed?: number;
  /** ms before it starts drawing — e.g. after the sentence it sits in. */
  delay?: number;
  label?: string;
  /** Show a dot where each stroke will start before it draws (default false: strokes stay hidden until their turn). */
  dots?: boolean;
}

/** A tiny hand-drawn trend line sized to sit inline with glyphed text. */
export function renderSparkline(values: number[], options: SparklineOptions = {}): string {
  const { width = 64, color = INK, animate = true, roughness = 1, seed, delay = 0, label, dots } = options;
  values = values.filter(Number.isFinite);
  const top = 5;
  const bottom = LETTER_HEIGHT - 4;
  // Not Math.min(...values): a long series overflows the call stack.
  const min = values.reduce((a, b) => Math.min(a, b), Infinity);
  const span = values.reduce((a, b) => Math.max(a, b), -Infinity) - min || 1;
  const step = values.length > 1 ? (width - 6) / (values.length - 1) : 0;
  const points: Point[] = values.map((v, i) => [3 + step * i, bottom - ((v - min) / span) * (bottom - top)]);
  const rng = rngFor(seed);
  const [ex, ey] = points[points.length - 1] ?? [0, 0];
  const strokes =
    points.length > 0 &&
    strokePath({ d: sketch(curve(points, false, 0.45), rng, { roughness: roughness * 0.6 }), animate, dots, pen: options.pen, delay, duration: 700, color, className: "hw-chart-stroke" }) +
    strokePath({ d: sketch(circle(ex, ey, 1.6), rng, { roughness: 0.3 }), animate, dots, pen: options.pen, delay: delay + 650, duration: 150, color, className: "hw-chart-stroke" });
  const a11y = label ? `role="img" aria-label="${escapeAttr(label)}"` : `aria-hidden="true"`;

  return (
    `<svg class="hw-sparkline ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${LETTER_HEIGHT}" ` +
    `viewBox="0 0 ${fmt(width)} ${LETTER_HEIGHT}" style="overflow:visible;vertical-align:middle" ${a11y}>${applyPen(options.pen, strokes || "")}</svg>`
  );
}
