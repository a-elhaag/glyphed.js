import test from "node:test";
import assert from "node:assert/strict";
import { applyTheme, bodyFonts, themes } from "../dist/index.js";

function element(style = null) {
  const set = {};
  const el = {
    style: { setProperty: (name, value) => (set[name] = value) },
    getAttribute: () => style,
    setAttribute: (_, value) => (el.restored = value),
    removeAttribute: () => (el.restored = null),
  };
  return { el, set };
}

test("a theme sets ink and paper, and its cleanup restores the element", () => {
  for (const name of Object.keys(themes)) {
    assert.ok(bodyFonts.includes(themes[name].font));
    // No `document` exists here, so applyTheme cannot be loading a font.
    const { el, set } = element("margin: 0");
    const undo = applyTheme(el, name);
    assert.equal(set["--hw-color"], themes[name].ink);
    assert.equal(set["--hw-paper"], themes[name].paper);
    assert.match(el.style.backgroundImage, /^url\("data:image\/svg/);
    undo();
    assert.equal(el.restored, "margin: 0");
  }
});
