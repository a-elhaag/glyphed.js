import { test } from "node:test";
import assert from "node:assert/strict";
import { renderChart, renderDiagram, renderAnnotation, renderSparkline } from "../dist/index.js";

test("charts, diagrams and annotations take a pen", () => {
  const all = [
    renderChart({ type: "bar", data: [{ label: "a", value: 1 }], pen: "chalk" }),
    renderDiagram({ nodes: [{ id: "a", label: "a" }], edges: [], pen: "chalk" }),
    renderAnnotation(40, 20, { type: "box", pen: "chalk" }),
    renderSparkline([1, 2], { pen: "chalk" }),
  ];
  for (const svg of all) assert.match(svg, /<filter id="hw-chalk-/);
});
