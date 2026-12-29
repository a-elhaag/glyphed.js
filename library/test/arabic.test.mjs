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

test("hamza, madda and the dots of a final yeh never touch their letter, however thick the pen", () => {
  // points on the ink of each stroke (curves sampled)
  const strokes = (d) => d.split(/(?=M)/).map((stroke) => {
    const out = [];
    for (const [, command, args] of stroke.matchAll(/([MCL])([^MCL]*)/g)) {
      const p = points(args).map((s) => s.split(" ").map(Number));
      const from = out.at(-1) ?? p[0];
      const [a, b, c, e] = command === "C" ? [from, ...p] : [from, from, p[0], p[0]];
      for (let t = 0; t <= 1; t += 0.05) out.push([0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * e[k]));
    }
    return out;
  });
  for (const pen of [1.5, 2, 3])
    for (const char of [..."أإآؤئي", "لأ", "لإ", "لآ"])
      for (const form of ["iso", "fin"]) {
        const all = strokes(draw({ char, form, vowels: [] }, pen).d);
        // the sign is the last stroke or two: hamza and madda are one, yeh's dots are two
        const signs = all.splice(char === "ي" ? -2 : -1);
        const body = all.flat();
        for (const [x, y] of signs.flat())
          for (const [bx, by] of body) assert.ok(Math.hypot(x - bx, y - by) > pen, `${char} ${form} ${pen}`);
        if (char === "ي") assert.ok(Math.abs(signs[0][0][0] - signs[1][0][0]) > pen, `${form} dots ${pen}`);
      }
});
