import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSolid } from "../dist/index.js";

const cube = (extra) => renderSolid({ shape: "cube", seed: 1, animate: false, ...extra });

test("edge style sets how lines end and turn", () => {
  assert.match(cube({ edges: "pointed" }), /stroke-linecap="butt" stroke-linejoin="miter"/);
  assert.match(cube({ edges: "square" }), /stroke-linecap="square" stroke-linejoin="bevel"/);
  assert.match(cube({}), /stroke-linecap="round" stroke-linejoin="round"/);
});

test("colors, thickness and dimensions are used", () => {
  const svg = cube({ color: "#111", faceColor: "#222", shade: "hatch", shadeColor: "#333", strokeWidth: 6 });
  for (const part of ['stroke="#111"', 'fill="#222"', 'stroke="#333"', 'stroke-width="6"']) assert.ok(svg.includes(part), part);
  assert.notEqual(renderSolid({ shape: "cuboid", seed: 1, animate: false, dimensions: { width: 2 } }), renderSolid({ shape: "cuboid", seed: 1, animate: false }));
  for (const shape of ["cube", "cuboid", "sphere", "cylinder", "cone", "pyramid"]) {
    assert.doesNotMatch(renderSolid({ shape, dimensions: { width: 2, height: 0.3, depth: NaN }, shade: "solid", shadow: true }), /NaN|Infinity/);
  }
});

test("a cube keeps equal sides; a cuboid stretches", () => {
  const tall = { dimensions: { height: 2, depth: 0.5 } };
  assert.equal(cube(tall), cube({}));
  const box = (extra) => renderSolid({ shape: "cuboid", seed: 1, animate: false, ...extra });
  assert.notEqual(box(tall), box({}));
});

test("round and squircle corners change the shape and stay finite", () => {
  const looks = ["sharp", "round", "squircle"].map((corners) => cube({ corners }));
  assert.equal(new Set(looks).size, 3);
  for (const cornerRadius of [0, 0.5, 1, 7, NaN]) {
    const svg = renderSolid({ shape: "cuboid", corners: "squircle", cornerRadius, dimensions: { width: 2, height: 0.3 }, shade: "hatch", shadow: true });
    assert.doesNotMatch(svg, /NaN|Infinity/);
  }
});

test("corners apply to cylinder, cone and pyramid", () => {
  for (const shape of ["cylinder", "cone", "pyramid"]) {
    const draw = (extra) => renderSolid({ shape, seed: 1, animate: false, ...extra });
    assert.notEqual(draw({ corners: "squircle" }), draw({}));
    for (const cornerRadius of [0, 1]) {
      assert.doesNotMatch(draw({ corners: "round", cornerRadius, dimensions: { width: 2, height: 0.3 }, shade: "hatch", shadow: true }), /NaN|Infinity/);
    }
  }
});

test("shading covers the rounded corners, not just the flat faces", () => {
  // Seen square on, lit from the right: only the curved right-hand side of the front is turned away enough to shade.
  const svg = renderSolid({ shape: "cube", corners: "round", cornerRadius: 1, turn: 0, tilt: 0, light: [1, 0, 1], shade: "solid", seed: 1, animate: false });
  assert.match(svg, /<clipPath/);
});
