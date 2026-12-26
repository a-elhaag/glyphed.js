import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText, hands } from "../dist/index.js";

const places = (hand) => [...renderText("mmmmmm", { hand, animate: false, copyable: false }).matchAll(/translate\(([-\d.]+)/g)].map((m) => Number(m[1]));
const gaps = (xs) => new Set(xs.slice(1).map((x, i) => (x - xs[i]).toFixed(1)));

test("natural letters are unevenly spaced, clean ones are not, and the width holds", () => {
  assert.ok(gaps(places("natural")).size > 2);
  assert.equal(gaps(places("clean")).size, 1);
  const width = () => renderText("mmmmmm", { hand: "natural", copyable: false }).match(/ width="([^"]+)"/)[1];
  assert.equal(width(), width());
  assert.equal(hands.clean.uneven, 0);
});
