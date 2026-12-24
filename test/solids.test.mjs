import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSolid, renderBarChart3D } from "../dist/index.js";
import { visibleEdges } from "../dist/solids.js";

const points = [];
for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) points.push([x, y, z]);
const cube = { points, faces: [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]].map((at) => ({ at })) };

test("hidden edges are not drawn", () => {
  assert.equal(visibleEdges(cube, 0, 0).length, 4); // head on: one face
  assert.equal(visibleEdges(cube, 35, 25).length, 9); // corner: three faces
});

test("every shape renders, seeds repeat, and no seed means a new hand", () => {
  for (const shape of ["cube", "sphere", "cylinder", "cone", "pyramid"]) {
    for (const turn of [0, 90, 200]) {
      const svg = renderSolid({ shape, turn });
      assert.ok(svg.includes("hw-stroke") && !/NaN|Infinity/.test(svg), `${shape} ${turn}`);
    }
    assert.equal(renderSolid({ shape, seed: 4 }), renderSolid({ shape, seed: 4 }));
    assert.notEqual(renderSolid({ shape }), renderSolid({ shape }));
  }
});

test("3D bar chart copes with bad and empty data", () => {
  for (const data of [[], [{ label: "a", value: NaN }, { label: "b", value: -3 }]]) {
    assert.doesNotMatch(renderBarChart3D({ data }), /NaN|Infinity/);
  }
});

test("a seeded chart keeps the same lettering, so it can turn without flicker", () => {
  const options = { data: [{ label: "Monday", value: 12 }], seed: 9 };
  assert.equal(renderBarChart3D(options), renderBarChart3D(options));
});
