import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSolid, renderBarChart3D, renderChart, renderDiagram, renderIcon } from "../dist/index.js";
import { heart, check } from "../dist/icons/index.js";

const data = [{ label: "a", value: 3 }, { label: "b", value: 5 }];
const renders = (shade) => [
  ...["cube", "sphere", "cylinder", "cone", "pyramid"].map((shape) => renderSolid({ shape, shade })),
  renderBarChart3D({ data, shade }),
  renderDiagram({ nodes: [{ id: "a", label: "a" }], edges: [], shade }),
  renderIcon(heart, { shade }),
  ...["bar", "line", "area", "pie", "donut"].map((type) => renderChart({ type, data, fill: shade })),
];

test("every style shades, without NaN", () => {
  for (const style of ["hatch", "cross", "solid"]) {
    for (const svg of renders(style)) assert.ok(svg.includes("hw-shade") && !/NaN|Infinity/.test(svg));
  }
});

test("off by default, and open icons have nothing to shade", () => {
  assert.doesNotMatch(renderSolid({ shape: "cube" }), /hw-shade/);
  assert.doesNotMatch(renderChart({ type: "bar", data, fill: "none" }), /hw-shade/);
  assert.doesNotMatch(renderIcon(check, { shade: "hatch" }), /hw-shade/);
});

test("seeded shading repeats exactly", () => {
  // Chart lettering is random even with a seed, so compare only the shading.
  const shading = () => renderChart({ type: "pie", data, seed: 2, fill: "hatch" }).match(/<clipPath.*?<\/g>/g).join("");
  assert.equal(shading(), shading());
  assert.equal(renderSolid({ shape: "sphere", shade: "cross", seed: 2 }), renderSolid({ shape: "sphere", shade: "cross", seed: 2 }));
});

test("charts are unshaded unless asked", () => {
  for (const type of ["bar", "line", "area", "pie", "donut"]) assert.doesNotMatch(renderChart({ type, data }), /hw-shade/);
});

test("a hostile icon path cannot break out of its attribute", () => {
  const bad = { name: "x", strokes: ['M0 0"/><script>alert(1)</script><path d="Z'] };
  for (const roughness of [0, 1]) assert.doesNotMatch(renderIcon(bad, { shade: "hatch", roughness }), /<script/);
});

test("shading is uneven by hand, and ruled when roughness is 0", () => {
  const angles = (roughness) => {
    const d = renderIcon(heart, { shade: "hatch", roughness, seed: 1 }).match(/<path d="([^"]*)"[^>]*hw-shade-stroke/)[1];
    return new Set(
      d.split("M").slice(1).map((line) => {
        const n = line.match(/-?[\d.]+/g).map(Number);
        const deg = (Math.atan2(n.at(-1) - n[1], n.at(-2) - n[0]) * 180) / Math.PI;
        return Math.round(((deg % 180) + 180) % 180);
      }),
    ).size;
  };
  assert.equal(angles(0), 1);
  assert.ok(angles(1) > 1);
});

test("a huge shape gets a bounded number of hatch lines", async () => {
  const { renderDiagram } = await import("../dist/diagram.js");
  for (const size of [1e7, 1e300]) {
    const shape = { path: `M0 0 L1 0 L1 1 Z`, width: size, height: size };
    const svg = renderDiagram({ nodes: [{ id: "a", label: "a", shape, fill: "red", fillStyle: "hatch" }], edges: [] });
    assert.ok(svg.length < 2e7, `${size}: ${svg.length}`);
  }
});
