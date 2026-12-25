import { test } from "node:test";
import assert from "node:assert/strict";
import { icon, renderChart, renderDiagram, renderIcon, renderSparkline, renderText } from "../dist/index.js";

test("a chart type cannot break out of its attribute", () => {
  const svg = renderChart({ type: '"><script>x</script>', data: [{ label: "a", value: 1 }] });
  assert.doesNotMatch(svg, /<script/);
});

test("prototype names are not icons", () => {
  assert.match(renderText("a :constructor: b", { icons: {} }), /aria-label="a :constructor: b"/);
  assert.match(renderIcon(icon("constructor", ["M0 0 L1 1"]), { hover: true }), /hw-hover-constructor/);
});

test("a sparkline takes more values than a call can spread", () => {
  assert.match(renderSparkline(Array.from({ length: 300_000 }, (_, i) => i % 5)), /^<svg/);
});

test("a dashed edge to a very far pin has a bounded number of dashes", () => {
  for (const line of ["dashed", "dotted"]) {
    const svg = renderDiagram({
      nodes: [{ id: "a", label: "a", x: 0, y: 0 }, { id: "b", label: "b", x: 1e12, y: 1e12 }],
      edges: [{ from: "a", to: "b", line }],
    });
    assert.ok(svg.length < 1e6);
  }
});

test("a line or area curve never swings below the zero baseline", () => {
  const data = [12, 19, 3, 0, 25, 0, 0, 9].map((value) => ({ label: "a", value }));
  for (const type of ["line", "area"]) {
    const svg = renderChart({ type, data, height: 220, roughness: 0, fill: "hatch" });
    const curves = [...svg.matchAll(/ d="(M[^"]* C[^"]*)"/g)];
    // The trend line and the shape shaded under it; 190 is the baseline.
    const under = curves.filter(([, d]) => d.startsWith("M22 "));
    assert.ok(under.length);
    for (const [, d] of under) {
      for (const [, , y] of d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) assert.ok(Number(y) <= 190, `${type}: ${y}`);
    }
  }
});
