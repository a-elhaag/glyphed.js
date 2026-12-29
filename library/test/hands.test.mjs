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

test("Abgadhoz writes its own letters with a flat pen, and still draws in", () => {
  const draw = (text, hand = "Abgadhoz") => renderText(text, { ...opts, hand, animate: true });
  const count = (svg) => svg.match(/<path /g).length;
  for (const text of ["أبجد هوز حطي كلمن سعفص قرشت ثخذ ضظغ", "لا لأ لإ لآ ة ى ئ ؤ ء", "Abgadhoz 0123456789", "٠١٢٣٤٥٦٧٨٩ ۴۵۶ (é)"]) {
    const svg = draw(text);
    assert.doesNotMatch(svg, /NaN|undefined/, text);
    for (const path of svg.match(/<path [^>]*>/g)) assert.match(path, /pathLength="1"[^>]*matrix\(|matrix\([^>]*pathLength="1"/, text);
  }
  assert.equal(count(draw("ب")), 1);
  assert.equal(count(draw("أ")), 2, "the hamza is a stroke of its own");
  assert.equal(count(draw("بَ")), 2, "so is a vowel mark");
  assert.doesNotMatch(draw("أ", "Penlet"), /matrix\(/);
});
