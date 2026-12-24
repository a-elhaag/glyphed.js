import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText } from "../dist/index.js";
import { glyphs } from "../dist/glyphs/glyphs.js";

// Looks the glyph up directly: the renderer's lowercase fallback would hide a missing capital.
const missing = (chars) => [...chars].filter((c) => glyphs[c]?.variants.length !== 3 || new Set(glyphs[c].variants).size !== 3);

test("Greek alphabet and accented vowels draw, 3 ways each", () => {
  assert.deepEqual(missing("αβγδεζηθικλμνξοπρσςτυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩάέήίόύώϊϋΐΰΆΈΉΊΌΎΏΪΫ"), []);
});

test("Polish letters draw", () => {
  assert.deepEqual(missing("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ"), []);
});

test("Arabic-Indic and Persian digits draw and stay left to right", () => {
  assert.deepEqual(missing("٠١٢٣٤٥٦٧٨٩٪۰۱۲۳۴۵۶۷۸۹"), []);
  const xs = [...renderText("مرحبا ١٢", { copyable: false }).split("</svg>").at(-2).matchAll(/transform="translate\(([\d.-]+)/g)].map((m) => +m[1]);
  assert.ok(xs.length === 2 && xs[0] < xs[1]);
});
