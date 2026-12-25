import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSolid, renderBarChart3D } from "../dist/index.js";
import { brightness, castShadow } from "../dist/solids.js";

const square = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]; // faces the viewer
const at = [0, 1, 2, 3];

test("a face is brightest head on and dark once turned away", () => {
  assert.equal(brightness(square, at, [0, 0, 1]), 1);
  assert.ok(Math.abs(brightness(square, at, [Math.SQRT1_2, 0, Math.SQRT1_2]) - Math.SQRT1_2) < 1e-9);
  assert.equal(brightness(square, at, [0, 0, -1]), 0);
});

test("the shadow falls on the far side of the light", () => {
  const top = [[0, 1, 0]];
  const [straight] = castShadow(top, [0, 1, 0], 0, 0, 0);
  const [fromLeft] = castShadow(top, [-1, 1, 0], 0, 0, 0);
  assert.equal(straight[0], 0);
  assert.equal(fromLeft[0], 1);
});

test("moving the light changes the shading, not the outline or hatch lines", () => {
  const draw = (light) => renderSolid({ shape: "cube", shade: "hatch", seed: 3, light, animate: false });
  const outline = (svg) => svg.match(/<path[^>]*hw-solid-stroke[^>]*>/g).join("");
  assert.equal(outline(draw([-1, 1, 1])), outline(draw([1, 1, 1])));
  assert.notEqual(draw([-1, 1, 1]), draw([1, 1, 1]));
});

test("every shape takes light and shadow without NaN, from any direction", () => {
  for (const light of [[0, 0, 1], [0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 0]]) {
    for (const shape of ["cube", "sphere", "cylinder", "cone", "pyramid"]) {
      assert.doesNotMatch(renderSolid({ shape, shade: "solid", shadow: true, light }), /NaN|Infinity/);
    }
    assert.doesNotMatch(renderBarChart3D({ data: [{ label: "a", value: 2 }], shadow: true, light }), /NaN|Infinity/);
  }
});

test("a light under the ground casts no shadow", () => {
  assert.deepEqual(castShadow([[0, 1, 0]], [0, -1, 0], 0, 0, 0), []);
});

test("shadow darkness, softness and color are adjustable and clamped", () => {
  const draw = (extra) => renderSolid({ shape: "cube", shadow: true, shade: "solid", seed: 5, animate: false, ...extra });
  assert.notEqual(draw({ shadowDarkness: 0.2 }), draw({ shadowDarkness: 0.8 }));
  assert.match(draw({ shadowSoftness: 0.5 }), /stdDeviation="4"/);
  assert.doesNotMatch(draw({}), /feGaussianBlur/);
  assert.match(draw({ shadowColor: "#123456" }), /#123456/);
  assert.doesNotMatch(draw({ shadowDarkness: 9, shadowSoftness: NaN }), /NaN|stroke-opacity="9"/);
});
