import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText, hands } from "../dist/index.js";

const paths = (html) => [...html.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
const opts = { animate: false, copyable: false };

test("letters are new each time, without turning or resizing", () => {
  for (const text of ["hello", "Привет", "γεια", "مرحبا"]) {
    const a = renderText(text, opts);
    assert.notDeepEqual(paths(a), paths(renderText(text, opts)), text);
    assert.doesNotMatch(a, /rotate|scale|NaN/, text);
  }
});

test("clean changes only a touch", () => {
  const numbers = (text) => paths(renderText(text, { ...opts, hand: "clean" })).join(" ").match(/-?[\d.]+/g).map(Number);
  for (const text of ["hello 123", "مرحبا"]) {
    const a = numbers(text), b = numbers(text);
    assert.notDeepEqual(a, b, text);
    assert.ok(a.every((n, i) => Math.abs(n - b[i]) < 0.6), text);
  }
});

test("hands differ, and random or unknown hands still draw", () => {
  const width = (hand) => Number(renderText("hello", { ...opts, hand }).match(/width="([\d.]+)"/)[1]);
  assert.ok(width("tall") < width("natural"));
  for (const hand of [...Object.keys(hands), "random", "nope"]) assert.ok(paths(renderText("ab ا", { ...opts, hand })).length, hand);
});
