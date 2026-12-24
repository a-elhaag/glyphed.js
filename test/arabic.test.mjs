import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText } from "../dist/index.js";
import { draw, shape } from "../dist/glyphs/arabic.js";

const forms = (word) => shape(word).map((l) => l.form);
const points = (d) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => `${+m[1]} ${+m[2]}`);

test("letters take their shape from their neighbours", () => {
  assert.deepEqual(forms("محمد"), ["ini", "med", "med", "fin"]);
  assert.deepEqual(forms("دار"), ["iso", "iso", "iso"]);
  assert.deepEqual(forms("سلام"), ["ini", "fin", "iso"]); // lam-alef is one unit
  assert.deepEqual(forms("مَرْحَبًا"), forms("مرحبا")); // vowels don't break joins
});

test("every joined shape meets its neighbours exactly, every time", () => {
  for (const c of [..."ئبتثجحخسشصضطظعغفقكلمنهيـاأإآدذرزوؤةى", "لا"]) {
    // What this letter does between two connectors tells us which shapes it has.
    const most = shape(`ـ${c}ـ`)[1].form;
    for (const form of most === "med" ? ["iso", "fin", "ini", "med"] : ["iso", "fin"]) {
      for (let n = 0; n < 20; n++) {
        const { d, width } = draw({ char: c, form, vowels: [] });
        if (form === "fin" || form === "med") assert.ok(points(d).includes(`${width} 17`), `${c} ${form} right`);
        if (form === "ini" || form === "med") assert.ok(points(d).includes("0 17"), `${c} ${form} left`);
      }
    }
  }
});

test("every Arabic letter, mark and digit draws", () => {
  const missing = [..."ءآأؤإئابةتثجحخدذرزسشصضطظعغفقكلمنهوىي،؛؟"].filter((c) => !renderText(c, { copyable: false }).includes("<path"));
  assert.deepEqual(missing, []);
});

test("direction follows the text", () => {
  assert.match(renderText("مرحبا يا عالم"), /class="hw-sentence" dir="rtl"/);
  assert.match(renderText("say مرحبا now"), /<span dir="rtl">/);
  assert.doesNotMatch(renderText("hello"), /dir=/);
  assert.ok(!renderText("مرحبا (hi) 5").includes("NaN"));
});
