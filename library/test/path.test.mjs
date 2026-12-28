import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDiagram, renderIcon, sketch, strokePath, shade } from "../dist/index.js";
import { normalizePath } from "../dist/engine/path.js";
import { seeded } from "../dist/engine/random.js";

const draw = (d) => sketch(d, seeded(7));
const shape = (...strokes) => ({ name: "x", strokes });
const square = "M2 2 L8 2 L8 8 L2 8 Z";
const numbers = (s) => s.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number);

test("relative, H, V and implicit linetos equal the absolute square", () => {
  for (const d of ["m2 2 h6 v6 h-6 z", "M2 2H8V8H2Z", "m2,2 6,0 0,6 -6,0z", "M2 2 8 2 8 8 2 8Z", "m+2 2e0l6-0 0 6-6 0z"]) {
    assert.equal(normalizePath(d), normalizePath(square), d);
    assert.equal(draw(d), draw(square), d);
  }
  assert.equal(normalizePath("M1.5.5-2-3"), "M 1.5 0.5 L -2 -3");
  assert.equal(normalizePath("M0 0 1e-3 1E2"), "M 0 0 L 0.001 100");
});

test("quadratics and smooth commands reflect only their own kind", () => {
  assert.equal(normalizePath("M0 0 Q3 3 6 0"), "M 0 0 C 2 2 4 2 6 0");
  assert.equal(normalizePath("M0 0 Q3 3 6 0 T12 0"), "M 0 0 C 2 2 4 2 6 0 C 8 -2 10 -2 12 0");
  assert.equal(normalizePath("M0 0 C1 1 2 1 3 0 S5 -1 6 0"), "M 0 0 C 1 1 2 1 3 0 C 4 -1 5 -1 6 0");
  assert.equal(normalizePath("M0 0 L3 0 S5 1 6 0"), "M 0 0 L 3 0 C 3 0 5 1 6 0");
  assert.equal(normalizePath("M0 0 C1 1 2 1 3 0 T6 0"), "M 0 0 C 1 1 2 1 3 0 C 3 0 4 0 6 0");
});

test("arcs stay on their circle, packed flags included", () => {
  const d = normalizePath("M2 12 a10 10 0 1020 0a10,10,0,10-20,0z");
  assert.equal(d, normalizePath("M2 12 A10 10 0 1 0 22 12 A10 10 0 1 0 2 12 Z"));
  assert.equal(d.split("C").length - 1, 4);
  for (const part of d.split("C").slice(1)) {
    const [x, y] = numbers(part).slice(4);
    assert.ok(Math.abs(Math.hypot(x - 12, y - 12) - 10) < 1e-6, part);
  }
  assert.match(normalizePath("M0 0 a1 1 0 01 2 2"), /^M 0 0 C .* 2 2$/);
  assert.equal(normalizePath("M0 0 A0 5 0 0 1 4 4"), "M 0 0 L 4 4");
  assert.equal(normalizePath("M1 1 A5 5 0 0 1 1 1"), "M 1 1");
  // Too small a radius is scaled up to span the chord: a half circle of radius 5.
  const [, , , , x, y] = numbers(normalizePath("M0 0 A1 1 0 0 1 10 0").split("C")[1]);
  assert.ok(Math.abs(x - 5) < 1e-6 && Math.abs(y + 5) < 1e-6);
});

test("after Z the pen is back at the subpath start", () => {
  assert.equal(normalizePath("M1 1 L5 1 Z l0 3"), "M 1 1 L 5 1 Z M 1 1 L 1 4");
  assert.equal(normalizePath("m1 1 l4 0 z m1 1 l1 0"), "M 1 1 L 5 1 Z M 2 2 L 3 2");
});

test("a mistake keeps what came before it", () => {
  for (const [d, kept] of [
    ["M0 0 L2 2 L3", "M 0 0 L 2 2"],
    ["M0 0 L2 2 # L4 4", "M 0 0 L 2 2"],
    ["M0 0 A1 1 0 2 1 4 4", "M 0 0"],
    ["M0 0 L1e999 0", "M 0 0"],
    ["m1e308 0 1e308 0", "M 1e+308 0"],
    ["M0 0 Z 4 4", "M 0 0 Z"],
    ["L1 1", ""],
    ["nonsense", ""],
    ["", ""],
  ]) assert.equal(normalizePath(d), kept, d);
  for (const d of ["M0 0 A1e300 1e-300 0 0 1 1 1", "M0 0 A1 1 0 0 1 1e-300 0"]) assert.doesNotMatch(normalizePath(d), /NaN|Infinity/);
});

test("viewBox sets the size and ratio", () => {
  const svg = renderIcon(shape("M0 0 L200 100"), { viewBox: [0, 0, 200, 100], seed: 1, pen: "chalk" });
  assert.match(svg, /width="200" height="100" viewBox="0 0 200 100"/);
  assert.match(svg, /<filter [^>]*x="-100" y="-50" width="400" height="200"/);
  const [, degrees] = svg.match(/rotate\((-?[\d.]+)\)/);
  assert.ok(Math.abs(degrees) <= 0.5);
  assert.match(renderIcon(shape(square), { viewBox: [-5, 0, 50, 100], size: 40 }), /width="20" height="40" viewBox="-5 0 50 100"/);
  for (const viewBox of [[0, 0, 0, 5], [0, 0, 5, -1], [NaN, 0, 5, 5], [0, 0, Infinity, 5]]) {
    assert.equal(renderIcon(shape(square), { viewBox, seed: 1 }), renderIcon(shape(square), { seed: 1 }));
  }
});

test("fill goes under each closed shape, in stroke order and with its timing", () => {
  const svg = renderIcon(shape(square, "M0 0 L9 9", "m4 4h8v8h-8z"), { fill: true, shade: "hatch", seed: 1, delay: 10 });
  const kinds = [...svg.matchAll(/class="(?:hw-stroke )?(hw-fill|hw-shade|hw-icon-stroke)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ["hw-fill", "hw-shade", "hw-icon-stroke", "hw-icon-stroke", "hw-fill", "hw-shade", "hw-icon-stroke"]);
  const fills = svg.match(/<path [^>]*hw-fill[^>]*>/g);
  assert.match(fills[0], /fill="var\(--hw-paper, #fff\)".*visibility 0s linear 10ms/);
  assert.match(fills[1], /visibility 0s linear 190ms/);
});

test("fill follows the sketched outline and takes only closed subpaths", () => {
  for (const roughness of [0, 1]) {
    const svg = renderIcon(shape("M0 0 L5 0 L5 5 z M10 10 L20 20"), { fill: 'r"<', roughness, animate: false, seed: 1 });
    const [path, d] = svg.match(/<path d="([^"]*)" fill="r&quot;&lt;"[^>]*>/);
    assert.equal(d.split("M").length, 2);
    assert.ok(d.endsWith("Z") && !path.includes("style="));
    const outline = svg.match(/<path d="([^"]*)"[^>]*hw-icon-stroke/)[1];
    if (roughness) assert.ok(outline.startsWith(d.slice(0, -2)));
  }
  assert.doesNotMatch(renderIcon(shape("M0 0 L5 5"), { fill: true }), /hw-fill/);
});

test("shading reads any path syntax", () => {
  const shading = (d) => renderIcon(shape(d), { shade: "hatch", seed: 1, roughness: 0 }).match(/<g class="hw-shade".*?<\/g>/)[0].replace(/hw-shade-\w+/, "");
  for (const d of ["m2 2 h6 v6 h-6 z", "M2 2H8V8H2Z"]) assert.equal(shading(d), shading(square), d);
});

test("strokePath and shade work with minimal options, and escape strings", () => {
  assert.match(strokePath({ d: square }), /stroke-dashoffset/);
  const hostile = strokePath({ d: square, transform: '"><x', className: '"><x', linecap: '"><x', linejoin: '"><x' });
  assert.doesNotMatch(hostile, /<x/);
  for (const svg of [shade(square, [2, 2, 6, 6], "hatch"), shade(square, [2, 2, 0, 0], "cross", { gap: 0 })]) {
    assert.match(svg, /stroke="var\(--hw-color, #000\)"[^>]*stroke-dashoffset/);
    assert.doesNotMatch(svg, /NaN/);
  }
});

test("a diagram takes a custom shape with any path syntax", () => {
  const node = { id: "a", label: "a", shape: { path: "m0 5a5 5 0 0 1 10 0v5H0z", width: 10, height: 10 }, fill: "red" };
  const svg = renderDiagram({ nodes: [node], edges: [], seed: 1 });
  assert.ok(svg.includes("hw-fill") && !/NaN|Infinity/.test(svg));
});
