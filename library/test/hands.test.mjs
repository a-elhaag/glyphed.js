import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText, hands, bodyFonts } from "../dist/index.js";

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
  assert.ok(width("Lankytop") < width("natural"));
  for (const hand of [...Object.keys(hands), "random", "nope"]) assert.ok(paths(renderText("ab ا", { ...opts, hand })).length, hand);
});

test("hands are named like the fonts, and the old names still work", () => {
  assert.deepEqual(Object.keys(hands).slice(2), bodyFonts);
  const draw = (hand) => paths(renderText("ab", { ...opts, hand, seed: 3 })).join();
  assert.equal(draw("neat"), draw("Penlet"));
  assert.deepEqual(hands.bold, hands.Thudmark);
});

test("the names fonts had before 5.2 still draw the same hand", () => {
  for (const [old, name] of [["Inkling", "Penlet"], ["Quillow", "Wispnib"], ["Scribbloo", "Muddlenib"], ["Plumpkin", "Puddlo"]])
    assert.deepEqual(hands[old], hands[name]);
});
