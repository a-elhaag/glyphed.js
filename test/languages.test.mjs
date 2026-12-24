import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText } from "../dist/index.js";

const strokes = (text) => renderText(text, { copyable: false }).match(/<path/g)?.length ?? 0;
const missing = (chars) => [...chars].filter((c) => strokes(c) !== 1);

test("Russian alphabet draws", () => {
  const lower = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
  assert.deepEqual(missing(lower + lower.toUpperCase()), []);
});

test("German and other European letters draw", () => {
  assert.deepEqual(missing("äöüÄÖÜßẞéèêàçñåøæœ¿¡«»„“”‘’–…"), []);
});

test("decomposed accents draw the same as precomposed", () => {
  assert.equal(strokes("u\u0308"), 1);
});
