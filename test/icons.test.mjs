import { test } from "node:test";
import assert from "node:assert/strict";
import * as named from "../dist/icons/index.js";
import { renderIcon } from "../dist/index.js";

const { icons, icon: _factory, ...exported } = named;

test("every exported icon is in the set under a unique name", () => {
  assert.equal(Object.keys(icons).length, Object.keys(exported).length);
});

test("icons stay on the grid and use only M L C Z", () => {
  for (const [name, { strokes }] of Object.entries(icons)) {
    assert.match(name, /^[a-z0-9-]+$/);
    for (const d of strokes) {
      assert.match(d, /^M[MLCZ0-9. -]+$/, name);
      for (const n of d.match(/-?[\d.]+/g)) assert.ok(+n >= 0 && +n <= 24, `${name}: ${n}`);
    }
    assert.ok(!renderIcon(icons[name]).includes("NaN"), name);
  }
});
