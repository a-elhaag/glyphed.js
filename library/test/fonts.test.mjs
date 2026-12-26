import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { applyFont, bodyFonts } from "../dist/index.js";
import { fontURL } from "../dist/fonts.js";

test("applyFont loads a font once, sets it, and puts the old one back", () => {
  const styles = new Map();
  globalThis.document = {
    getElementById: (id) => styles.get(id),
    createElement: () => ({}),
    head: { appendChild: (style) => styles.set(style.id, style) },
  };
  globalThis.getComputedStyle = (node) => ({ fontFamily: node.style.fontFamily });
  const el = { style: { fontFamily: "serif" } };
  const undo = applyFont(el);
  applyFont({ style: {} });
  assert.equal(styles.size, 1);
  assert.match(styles.get("hw-font-inkling").textContent, /fonts\/Inkling\.woff2/);
  assert.equal(el.style.fontFamily, '"Inkling", serif, cursive');
  undo();
  assert.equal(el.style.fontFamily, "serif");
  delete globalThis.document;
  delete globalThis.getComputedStyle;
});

test("every font file is shipped, and found from dist and from the CDN bundle", () => {
  for (const name of bodyFonts) assert.ok(existsSync(new URL(fontURL(name))), name);
  assert.equal(fontURL("Inkling", "https://cdn.example/glyphed.js@5.0.0/+esm"), "https://cdn.example/glyphed.js@5.0.0/fonts/Inkling.woff2");
});
