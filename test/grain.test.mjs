import test from "node:test";
import assert from "node:assert/strict";
import { fitGrain, renderAnnotation, renderDiagram, renderText } from "../dist/index.js";

test("chalk and pencil grain stays the same size however large the drawing is", () => {
  const data = renderText("a", { pen: "chalk" }).match(/data-grain="([^"]+)"/)[1];
  const [frequency, shift] = data.split(" ").map(Number);
  const set = {};
  const filter = {
    getAttribute: () => data,
    closest: () => ({ getScreenCTM: () => ({ a: 4, b: 0 }) }),
    querySelector: (name) => ({ setAttribute: (_, value) => (set[name] = Number(value)) }),
  };
  fitGrain({ querySelectorAll: () => [filter] });
  assert.equal(set.feTurbulence, frequency * 4);
  assert.equal(set.feDisplacementMap, shift / 4);
});

/** The grain filter must cover the whole viewBox, wherever that is, or the drawing is cut off. */
function assertCovered(svg) {
  const [vx, vy, vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  const region = svg.match(/<filter [^>]*? x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/).slice(1);
  // Percentages are of the viewport's size, measured from 0,0.
  const [x, y, w, h] = region.map((v, i) => (v.endsWith("%") ? (parseFloat(v) / 100) * (i % 2 ? vh : vw) : Number(v)));
  assert.ok(x <= vx && y <= vy && x + w >= vx + vw && y + h >= vy + vh, `region ${region} misses viewBox ${[vx, vy, vw, vh]}`);
}

test("grain covers a diagram drawn far from 0,0", () => {
  for (const at of [5000, -5000]) assertCovered(renderDiagram({ pen: "chalk", nodes: [{ id: "a", label: "A", x: at, y: at }], edges: [] }));
});

test("grain covers an annotation note reaching left of or above its element", () => {
  for (const side of ["left", "top"]) assertCovered(renderAnnotation(40, 20, { type: "arrow", pen: "pencil", side, note: "a rather long note beside it" }));
});
