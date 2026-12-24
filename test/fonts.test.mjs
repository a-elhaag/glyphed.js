import test from "node:test";
import assert from "node:assert/strict";
import { applyFont } from "../dist/index.js";

test("applyFont loads a font once, sets it, and puts the old one back", () => {
  const links = new Map();
  globalThis.document = {
    getElementById: (id) => links.get(id),
    createElement: () => ({}),
    head: { appendChild: (link) => links.set(link.id, link) },
  };
  globalThis.getComputedStyle = (node) => ({ fontFamily: node.style.fontFamily });
  const el = { style: { fontFamily: "serif" } };
  const undo = applyFont(el);
  applyFont({ style: {} });
  assert.equal(links.size, 1);
  assert.match(links.get("hw-font-patrick-hand").href, /family=Patrick\+Hand/);
  assert.equal(el.style.fontFamily, '"Patrick Hand", serif, cursive');
  undo();
  assert.equal(el.style.fontFamily, "serif");
  delete globalThis.document;
  delete globalThis.getComputedStyle;
});
