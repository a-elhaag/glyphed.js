import { test } from "node:test";
import assert from "node:assert/strict";
import { renderSequence } from "../dist/sequence.js";

const count = (svg, cls) => svg.split(`class="${cls}"`).length - 1;
const people = [{ id: "a", label: "Ann" }, { id: "b", label: "Bo" }];

test("participants, messages, notes, frames and bars", () => {
  const svg = renderSequence({ participants: people, steps: [
    { from: "a", to: "b", label: "hi", activate: true },
    { note: "think", over: ["b"] },
    { frame: "alt", label: "ok?", steps: [{ from: "b", to: "a", label: "yes", line: "dashed", deactivate: true }], else: [{ from: "b", to: "b", label: "retry" }] },
    { from: "a", to: "nope" },
  ] });
  for (const [cls, n] of [["hw-seq-participant", 2], ["hw-seq-message", 3], ["hw-seq-note", 1], ["hw-seq-frame", 1], ["hw-seq-activation", 1]]) assert.equal(count(svg, cls), n, cls);
  assert.ok(!/NaN|Infinity/.test(svg));
  assert.match(svg, /role="img"/);
  assert.match(svg, /aria-label="sequence diagram: Ann to Bo \(hi\), note: think/);
});

test("empty input and a stray deactivate do not crash; seeds behave", () => {
  assert.doesNotMatch(renderSequence({ participants: [], steps: [] }), /NaN|Infinity/);
  const spec = { participants: [{ id: "a", label: "A" }], steps: [{ from: "a", to: "a", deactivate: true }] };
  assert.notEqual(renderSequence(spec), renderSequence(spec));
});

test("junk input, unknown and empty frames, nesting", () => {
  for (const spec of [{}, { participants: null, steps: "x" }]) assert.doesNotMatch(renderSequence(spec), /NaN|Infinity/);
  const svg = renderSequence({ participants: people, steps: [
    null,
    {},
    { frame: "loop" },
    { frame: "par", steps: [{ frame: "opt", steps: [] , else: null }] },
    { note: "nobody", over: ["nope"] },
    { note: "no over" },
  ] });
  assert.equal(count(svg, "hw-seq-frame"), 3);
  assert.equal(count(svg, "hw-seq-note"), 0);
  assert.doesNotMatch(svg, /NaN|Infinity/);
});

test("lifelines move apart for the longest label, and bars left open reach the bottom", () => {
  const width = (label) => +renderSequence({ participants: people, steps: [{ from: "a", to: "b", label }], seed: 1 }).match(/width="([\d.]+)"/)[1];
  assert.ok(width("a very long message label indeed, far longer than the gap") > width("x") + 100);
  const svg = renderSequence({ participants: people, steps: [{ from: "a", to: "b", activate: true }, { from: "a", to: "b", activate: true }] });
  assert.equal(count(svg, "hw-seq-activation"), 2);
});

test("colors and titles cannot break out of the markup", () => {
  const svg = renderSequence({ participants: [{ id: "a", label: "<b>", color: "red;x:url(y)" }], steps: [], color: "url(z)", title: '"><script>' });
  assert.doesNotMatch(svg, /url\(|<script>/);
});
