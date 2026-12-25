import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText, animateWriting } from "../dist/index.js";

test("every printable ASCII character (and €) draws a stroke", () => {
  const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
  const missing = [...ascii, "€"].filter((c) => !renderText(c, { copyable: false }).includes("<path"));
  assert.deepEqual(missing, []);
});

test("reduced motion removes the draw-in transition", () => {
  for (const reduce of [true, false]) {
    globalThis.matchMedia = () => ({ matches: reduce });
    const path = { style: {} };
    animateWriting({ classList: { add() {} }, querySelectorAll: () => [path] });
    assert.equal(path.style.transition, reduce ? "none" : undefined);
    assert.equal(path.style.strokeDashoffset, "0");
  }
  delete globalThis.matchMedia;
});
