import { test } from "node:test";
import assert from "node:assert/strict";
import { renderAnnotation } from "../dist/index.js";

const paths = (svg) => svg.match(/<path/g)?.length ?? 0;
const box = (svg) => svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);

test("new marks draw, differ each render, and repeat only when seeded", () => {
  for (const [type, strokes] of [["wavy", 1], ["scribble", 2], ["check", 1], ["arrow", 2]]) {
    for (const width of [1, 120]) {
      const svg = renderAnnotation(width, 24, { type });
      assert.equal(paths(svg), strokes, type);
      assert.ok(!svg.includes("NaN"), type);
      assert.match(svg, /aria-hidden="true"/);
    }
    assert.notEqual(renderAnnotation(120, 24, { type }), renderAnnotation(120, 24, { type }));
    assert.equal(renderAnnotation(120, 24, { type, seed: 7 }), renderAnnotation(120, 24, { type, seed: 7 }));
  }
});

test("existing marks keep the fixed bleed", () => {
  assert.deepEqual(box(renderAnnotation(100, 24, { type: "underline", note: "x", side: "left" })), [0, 0, 124, 48]);
});

test("an arrow note is labelled, coloured, drawn after the arrow and fits inside the svg", () => {
  for (const side of ["left", "right", "top", "bottom"]) {
    for (const note of ["a rather long note", "ملاحظة", "заметка"]) {
      const svg = renderAnnotation(100, 24, { type: "arrow", side, note, color: "red" });
      assert.match(svg, new RegExp(`role="img" aria-label="${note}"`));
      assert.ok(!svg.includes("aria-hidden"));
      assert.ok(!svg.includes("--hw-color"));
      const [x0, y0, w, h] = box(svg);
      const [, tx, ty] = svg.match(/class="hw-note" transform="translate\((\S+) (\S+)\)/).map(Number);
      assert.ok(tx >= x0 && ty >= y0 && tx < x0 + w && ty + 24 <= y0 + h, `${side} ${note}`);
      assert.match(svg, new RegExp(`left:${Math.round((x0 - 12) * 100) / 100}px`));
      const waits = [...svg.matchAll(/visibility 0s linear (\d+)ms/g)].map((m) => +m[1]);
      assert.ok(waits[2] > waits[1]);
    }
  }
});

test("the note is escaped", () => {
  assert.match(renderAnnotation(50, 20, { type: "arrow", note: '"><b>' }), /aria-label="&quot;&gt;&lt;b&gt;"/);
});
