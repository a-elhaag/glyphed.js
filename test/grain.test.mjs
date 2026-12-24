import test from "node:test";
import assert from "node:assert/strict";
import { fitGrain, renderText } from "../dist/index.js";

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
