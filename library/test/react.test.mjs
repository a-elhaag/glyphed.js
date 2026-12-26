import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { Glyphed, GlyphedBody, GlyphedAnnotation, GlyphedChart, GlyphedDiagram, GlyphedIcon, GlyphedMermaid, GlyphedSequence } from "../dist/react.js";
import { icons } from "../dist/icons/index.js";

const page = () =>
  h(
    "div",
    null,
    h(Glyphed, { text: "a < b", as: "h1", className: "title" }),
    h(GlyphedIcon, { icon: icons.heart }),
    h(GlyphedChart, { type: "bar", data: [{ label: "a", value: 1 }] }),
    h(GlyphedDiagram, { nodes: [{ id: "a", label: "a" }], edges: [] }),
    h(GlyphedSequence, { participants: [{ id: "a", label: "a" }], steps: [], className: "seq" }),
    h(GlyphedAnnotation, { type: "underline" }, "marked"),
    h(GlyphedBody, { font: "Quillow", className: "body" }, "long text"),
    h(GlyphedMermaid, { text: "graph TD\n a --> b", className: "mmd" }),
  );

test("server rendering needs no DOM and is deterministic, so hydration matches", () => {
  assert.equal(typeof window, "undefined");
  const html = renderToString(page());
  assert.equal(html, renderToString(page()));
  assert.match(html, /<h1 class="title"><span><\/span><span>a &lt; b<\/span><\/h1>/);
  assert.match(html, />marked</);
  assert.match(html, /<div class="body">long text<\/div>/);
  assert.match(html, /<div class="seq"><\/div>/);
  assert.match(html, /<div class="mmd"><\/div>/);
});

test("the core entry does not import react", () => {
  const seen = new Set();
  const walk = (url) => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    for (const [, from] of readFileSync(url, "utf8").matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      assert.ok(from.startsWith("."), `${url.pathname} imports ${from}`);
      walk(new URL(from, url));
    }
  };
  walk(new URL("../dist/index.js", import.meta.url));
});
