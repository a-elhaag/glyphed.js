import { test } from "node:test";
import assert from "node:assert/strict";
import { planDiagram, renderDiagram } from "../dist/diagram.js";
import { renderSequence } from "../dist/sequence.js";
import { renderText } from "../dist/renderer.js";
import { parseMermaid } from "../dist/mermaid.js";
import { seek } from "../dist/index.js";
import { icons } from "../dist/icons/index.js";

const words = "aaa bee see, مرحبا بك :heart:";
const spec = (extra = {}) => ({
  nodes: [{ id: "a", label: words, fill: "red", fillStyle: "hatch" }, { id: "b", label: "bee bee" }],
  edges: [{ from: "a", to: "b", label: "see the sea" }],
  ...extra,
});
/** One item's markup. */
const item = (svg, mark) => svg.slice(svg.indexOf(mark)).split(/<g class="hw-diagram-(?:node|edge|group)"/)[0];
const node = (svg, id) => item(svg, `data-id="${id}"`);
/** Path shapes only: no delays, and each path's numbers relative to its own start. */
const hand = (markup) =>
  [...markup.matchAll(/<path d="([^"]*)"/g)].map(([, d]) => {
    const n = d.match(/-?[\d.]+/g).map(Number);
    return n.map((v, i) => Math.round(v - n[i % 2]));
  });
const lettering = (markup) => [...markup.matchAll(/<path d="([^"]*)" transform="([^"]*)"[^>]*hw-letter/g)].map((m) => m.slice(1).join("|"));

test("a seed repeats the whole svg, lettering and grain included", () => {
  for (const pen of ["pen", "pencil"]) {
    const draw = [
      () => renderDiagram(spec({ seed: 4, pen, shade: "hatch" })),
      () => renderSequence({ participants: [{ id: "a", label: words }], steps: [{ from: "a", to: "a", label: "bee bee" }], seed: 4, pen }),
      () => renderText(words, { seed: 4, pen, icons }),
    ];
    for (const d of draw) assert.equal(d(), d());
  }
  for (const d of [() => renderDiagram(spec()), () => renderText(words)]) assert.notEqual(d(), d());
});

test("grain ids differ between different drawings with one seed", () => {
  const id = (svg) => svg.match(/<filter id="([^"]+)"/)[1];
  assert.notEqual(id(renderDiagram(spec({ seed: 1, pen: "chalk" }))), id(renderDiagram({ ...spec({ seed: 1, pen: "chalk" }), edges: [] })));
});

test("a node or edge with its own seed keeps its hand", () => {
  const at = (x, extra = []) => ({
    nodes: [...extra, { id: "a", label: "aaa bee", x: 0, y: 0, seed: 5, fill: "red", fillStyle: "hatch" }, { id: "b", label: "bee", x, y: 100, seed: 5, fill: "red", fillStyle: "hatch" }],
    edges: [...extra.map((n) => ({ from: n.id, to: "a" })), { from: "a", to: "b", seed: 9, label: "sea" }],
  });
  const one = renderDiagram(at(200));
  const two = renderDiagram(at(300, [{ id: "z", label: "zzz", x: -300, y: 0 }]));
  for (const id of ["a", "b"]) {
    assert.deepEqual(hand(node(one, id)), hand(node(two, id)));
    assert.deepEqual(lettering(node(one, id)), lettering(node(two, id)));
  }
  assert.deepEqual(lettering(item(one, 'data-from="a"')), lettering(item(two, 'data-from="a"')));
  // Two items with one seed must not share a clip path.
  const clips = [...one.matchAll(/<clipPath id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(clips).size, clips.length);
});

test("width and height are a clamped minimum box", () => {
  const box = (extra) => planDiagram({ nodes: [{ id: "a", label: "a", ...extra }], edges: [] }).nodes.get("a");
  const natural = box({});
  assert.deepEqual([box({ width: 300, height: 200 }).w, box({ width: 300, height: 200 }).h], [300, 200]);
  assert.deepEqual(box({ width: 5, height: -1 }), natural);
  assert.deepEqual(box({ width: NaN, height: Infinity }), natural);
  assert.equal(box({ width: 1e9 }).w, 4000);
  // A custom outline stretches to the box.
  const shape = { path: "M0 0 L10 0 L10 10 Z", width: 10, height: 10 };
  const svg = renderDiagram({ nodes: [{ id: "a", label: "", shape, width: 100, height: 50 }], edges: [], roughness: 0 });
  assert.match(svg, /M -50 0 L 50 0 L 50 50 Z/);
});

test("opacity and roughness per item", () => {
  const svg = renderDiagram({
    nodes: [{ id: "a", label: "a", opacity: 0.5, roughness: 0 }, { id: "b", label: "b", opacity: 7, roughness: -1 }],
    edges: [{ from: "a", to: "b", opacity: 0, roughness: 0 }],
    seed: 1,
  });
  assert.match(svg, /data-id="a" opacity="0.5"/);
  assert.match(svg, /data-id="b" opacity="1"/);
  assert.match(svg, /data-to="b" opacity="0"/);
  const outline = (id) => node(svg, id).match(/<path d="([^"]*)"[^>]*hw-diagram-stroke/)[1];
  assert.doesNotMatch(outline("b"), /^M-?\d+ -?\d+ L/);
  assert.match(outline("a"), / L/);
  const seq = renderSequence({ participants: [{ id: "a", label: "a", opacity: 0.3 }], steps: [{ from: "a", to: "a", opacity: 0.4 }] });
  assert.match(seq, /hw-seq-participant" data-id="a" opacity="0.3"/);
  assert.match(seq, /hw-seq-lifeline" opacity="0.3"/);
  assert.match(seq, /data-to="a" opacity="0.4"/);
});

test("routing per edge wins over the diagram's, in plan and drawing", () => {
  const nodes = [{ id: "a", label: "a", x: 0, y: 0 }, { id: "b", label: "b", x: 200, y: 150 }];
  const points = (routing, own) => planDiagram({ nodes, routing, edges: [{ from: "a", to: "b", routing: own }] }).edges[0].points;
  assert.deepEqual(points(undefined, "orthogonal"), points("orthogonal", undefined));
  assert.deepEqual(points("orthogonal", "curved"), points("curved", undefined));
  assert.notDeepEqual(points("curved"), points("orthogonal"));
  const draw = (o) => renderDiagram({ nodes, seed: 1, ...o }).match(/hw-diagram-edge.*?<\/g>/s)[0].replace(/ease \d+ms|linear \d+ms/g, "");
  assert.equal(draw({ edges: [{ from: "a", to: "b", routing: "orthogonal" }] }), draw({ routing: "orthogonal", edges: [{ from: "a", to: "b" }] }));
});

test("mermaid reads cloud, person and none", () => {
  const { options } = parseMermaid('graph TD\n a@{ shape: cloud, label: "The<br>net" } --> b@{shape:person}\n b --> c@{ shape: none, label: "" }');
  assert.deepEqual(options.nodes.map((n) => [n.id, n.label, n.shape]), [["a", "The\nnet", "cloud"], ["b", "b", "person"], ["c", "", "none"]]);
  for (const bad of ["a@{ shape: hexagon }", 'a@{ label: "x" }', "a@{ shape: cloud", 'a@{ shape: cloud, label: x }'])
    assert.throws(() => parseMermaid(`graph TD\n ${bad}`), /line 2/);
});

test("seek poses the draw-in and keeps its timing", () => {
  const path = (duration, delay, hides) => ({
    style: { strokeDasharray: "1", strokeDashoffset: "1", visibility: hides ? "hidden" : "", transitionProperty: hides ? "stroke-dashoffset, visibility" : "stroke-dashoffset", transitionDuration: duration, transitionDelay: delay },
    closest: () => null,
  });
  const paths = [path("400ms, 0s", "0ms, 0ms", true), path("400ms, 0s", "1s, 1s", true), path("200ms", "1000ms", false)];
  const el = { querySelectorAll: () => paths, getBoundingClientRect() {} };
  assert.equal(seek(el, 0), 1400);
  assert.deepEqual(paths.map((p) => p.style.visibility), ["visible", "hidden", "visible"]);
  seek(el, 1200);
  assert.equal(paths[0].style.strokeDashoffset, "0");
  assert.ok(paths[1].style.strokeDashoffset > 0 && paths[1].style.strokeDashoffset < 1);
  assert.equal(paths[2].style.strokeDashoffset, "0");
  assert.equal(paths[0].style.transitionProperty, "stroke-dashoffset, visibility");
});
