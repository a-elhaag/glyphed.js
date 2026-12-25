import { test } from "node:test";
import assert from "node:assert/strict";
import { drawDiagram, planDiagram, renderDiagram } from "../dist/diagram.js";
import { renderSequence } from "../dist/sequence.js";

const count = (svg, part) => svg.split(part).length - 1;
/** The markup of one item: from its opening tag to the next item. */
const item = (svg, id) => svg.slice(svg.indexOf(`data-id="${id}"`)).split(/<g class="hw-(?:diagram|seq)-(?:node|edge|group|participant|lifeline|message|note|frame)/)[0];
const nodes = (a, b) => ({ nodes: [{ id: "a", label: "a", ...a }, { id: "b", label: "b", ...b }], edges: [] });
const delays = (svg) => [...svg.matchAll(/ease (\d+)ms/g)].map((m) => +m[1]);
const scales = (svg) => [...svg.matchAll(/hw-(?:diagram|seq)-label" transform="translate\([^)]*\) scale\(([\d.]+)\)/g)].map((m) => +m[1]);

test("a solid fill lies under its outline and label and waits for its item", () => {
  const svg = renderDiagram({ ...nodes({}, { fill: "#fde68a" }), dots: true });
  assert.doesNotMatch(item(svg, "a"), /hw-fill/);
  const b = item(svg, "b");
  assert.ok(b.indexOf("hw-fill") < b.indexOf("hw-diagram-stroke"));
  const path = b.match(/<path [^>]*hw-fill[^>]*>/)[0];
  assert.match(path, /fill="#fde68a" stroke="none"/);
  // Hidden until its turn even with dots, and in the shape controls and export understand.
  assert.match(path, /stroke-dasharray:1;stroke-dashoffset:1;visibility:hidden;transition:stroke-dashoffset 0ms linear (\d+)ms,visibility 0s linear \1ms/);
  assert.ok(+path.match(/linear (\d+)ms/)[1] > 0);
  assert.match(path, /class="hw-stroke hw-fill"/);
  const still = renderDiagram({ ...nodes({ fill: "red" }), animate: false });
  assert.match(still, /fill="red" stroke="none" class="hw-stroke hw-fill"/);
});

test("hatch and cross fills are drawn in the fill color; shape none can be filled", () => {
  const svg = renderDiagram(nodes({ fill: "green", fillStyle: "hatch" }, { fill: "green", fillStyle: "cross", shape: "none" }));
  assert.equal(count(item(svg, "a"), "hw-shade-stroke"), 1);
  assert.equal(count(item(svg, "b"), "hw-shade-stroke"), 2);
  assert.match(item(svg, "a"), /stroke="green"/);
});

test("style is a default, an item's own field wins, color still works", () => {
  const svg = renderDiagram({ ...nodes({}, { fill: "none", color: "teal" }), style: { fill: "red", stroke: "blue", textColor: "navy", strokeWidth: 5 } });
  const a = item(svg, "a");
  assert.match(a, /fill="red"/);
  assert.match(a, /stroke="blue" fill="none" stroke-width="5"/);
  assert.match(a, /hw-diagram-label" [^>]*style="--hw-color:navy"/);
  const b = item(svg, "b");
  assert.doesNotMatch(b, /hw-fill|blue|navy/);
  assert.match(b, /--hw-color:teal/);
  const own = item(renderDiagram(nodes({ color: "teal", stroke: "blue", textColor: "navy" })), "a");
  assert.match(own, /stroke="blue"/);
  assert.match(own, /--hw-color:navy/);
});

test("stroke none hides the outline or line but keeps the words", () => {
  const svg = renderDiagram({ nodes: nodes().nodes, edges: [{ from: "a", to: "b", label: "go", stroke: "none" }] });
  const edge = svg.slice(svg.indexOf("hw-diagram-edge")).split(`<g class="hw-diagram-node"`)[0];
  assert.doesNotMatch(edge, /hw-diagram-stroke/);
  assert.match(edge, /hw-diagram-label/);
  assert.doesNotMatch(item(renderDiagram(nodes({ stroke: "none" })), "a"), /hw-diagram-stroke/);
});

test("bad colors and numbers are ignored", () => {
  const bad = { fill: "url(//x)", stroke: "red;x:y", textColor: 7, strokeWidth: -1, fontSize: NaN, fillStyle: "dots", animate: "no" };
  const spec = nodes(bad, { strokeWidth: Infinity, fontSize: 0 });
  const svg = renderDiagram({ ...spec, style: { strokeWidth: 3 } });
  assert.doesNotMatch(svg, /\/\/x|x:y|hw-fill|NaN|Infinity/);
  assert.match(item(svg, "a"), /stroke-width="3"/);
  assert.deepEqual(planDiagram(spec), planDiagram(nodes()));
});

test("fontSize sizes node, label, table row, edge gap and group title", () => {
  const spec = { nodes: [{ id: "a", label: "hello there" }, { id: "b", label: "T", rows: ["a long enough row"] }], edges: [{ from: "a", to: "b", label: "next" }], groups: [{ id: "g", label: "a rather long title", nodes: ["b"] }] };
  const [small, big] = [planDiagram(spec), planDiagram({ ...spec, style: { fontSize: 48 } })];
  for (const id of ["a", "b"]) for (const side of ["w", "h"]) assert.ok(big.nodes.get(id)[side] > small.nodes.get(id)[side], `${id}.${side}`);
  assert.ok(big.edges[0].label.h === 48 && big.edges[0].label.w > small.edges[0].label.w);
  assert.ok(big.groups[0].h - big.nodes.get("b").h > small.groups[0].h - small.nodes.get("b").h);
  const gap = (p) => p.nodes.get("b").y - p.nodes.get("b").h / 2 - (p.nodes.get("a").y + p.nodes.get("a").h / 2);
  assert.ok(gap(big) > gap(small));
  assert.ok(scales(renderDiagram({ ...spec, style: { fontSize: 48 } })).every((s) => s === 2));
});

test("animate is per item, and static items do not hold up the others", () => {
  const svg = renderDiagram(nodes({ animate: false, fill: "red" }));
  assert.doesNotMatch(item(svg, "a"), /dashoffset/);
  assert.equal(Math.min(...delays(item(svg, "b"))), 0);
  const still = renderDiagram({ ...nodes({ animate: true }), animate: false });
  assert.match(item(still, "a"), /dashoffset/);
  assert.doesNotMatch(item(still, "b"), /dashoffset/);
});

test("a static diagram with one animated item is still attached", () => {
  let observed = 0;
  globalThis.IntersectionObserver = class {
    observe() { observed++; }
    disconnect() {}
  };
  const el = { innerHTML: "", setAttribute() {}, querySelectorAll: () => [] };
  drawDiagram(el, { ...nodes(), animate: false });
  assert.equal(observed, 0);
  drawDiagram(el, { ...nodes({ animate: true }), animate: false });
  assert.equal(observed, 1);
  delete globalThis.IntersectionObserver;
});

const people = [{ id: "a", label: "Ann" }, { id: "b", label: "Bo" }];

test("sequence items take styles", () => {
  const svg = renderSequence({
    participants: [{ ...people[0], fill: "pink", stroke: "blue" }, people[1]],
    steps: [
      { frame: "loop", label: "x", fill: "#eee", steps: [{ from: "a", to: "b", label: "hi", stroke: "none", textColor: "navy" }] },
      { note: "n", over: ["b"], fill: "yellow", animate: false },
    ],
    style: { strokeWidth: 4 },
  });
  assert.match(item(svg, "a"), /fill="pink"/);
  assert.match(svg.slice(svg.indexOf("hw-seq-lifeline")), /stroke="blue" fill="none" stroke-width="4"/);
  // Behind the lifelines, or the frame would paint over them.
  assert.ok(svg.indexOf('fill="#eee"') < svg.indexOf("hw-seq-lifeline"));
  const message = svg.slice(svg.indexOf("hw-seq-message"), svg.indexOf("hw-seq-note"));
  assert.doesNotMatch(message, /hw-seq-stroke/);
  assert.match(message, /--hw-color:navy/);
  const note = svg.slice(svg.indexOf("hw-seq-note"));
  assert.match(note, /fill="yellow"/);
  assert.doesNotMatch(note, /dashoffset/);
});

test("fontSize sizes the sequence", () => {
  const spec = { participants: people, steps: [{ from: "a", to: "b", label: "hello\nworld" }, { note: "note", over: ["a"] }, { frame: "opt", steps: [] }] };
  const size = (style) => renderSequence({ ...spec, style }).match(/width="([\d.]+)" height="([\d.]+)"/).slice(1).map(Number);
  const [[w, h], [bw, bh]] = [size(), size({ fontSize: 36 })];
  assert.ok(bw > w && bh > h + 50);
  assert.ok(scales(renderSequence({ ...spec, style: { fontSize: 36 } })).every((s) => s === 1.5));
});

/** Whether two label or node boxes overlap. */
const hits = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

test("large end and middle labels get room between the nodes", () => {
  for (const direction of ["down", "right"]) {
    const plan = planDiagram({ direction, style: { fontSize: 40 }, nodes: nodes().nodes, edges: [{ from: "a", to: "b", label: "owns", fromLabel: "one", toLabel: "many" }] });
    const [{ points, label, fromLabel, toLabel }] = plan.edges;
    const boxes = [label, fromLabel, toLabel, ...plan.nodes.values()];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) assert.ok(!hits(boxes[i], boxes[j]), `${direction}: ${i} on ${j}`);
    // The edge is straight here, so points along it stand for the line.
    const [[x1, y1], [x2, y2]] = [points[0], points[points.length - 1]];
    for (let t = 0; t <= 1; t += 0.02)
      for (const box of [label, fromLabel, toLabel]) assert.ok(!hits(box, { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, w: 0, h: 0 }), `${direction}: line through a label`);
  }
});

test("huge font sizes and widths are clamped", () => {
  const huge = { fontSize: 1e308, strokeWidth: 1e308 };
  const svg = renderDiagram({ ...nodes(huge), edges: [{ from: "a", to: "b", label: "x", fromLabel: "y", ...huge }], groups: [{ id: "g", label: "g", nodes: ["a"], ...huge }] });
  assert.doesNotMatch(svg, /NaN|Infinity/);
  assert.match(svg, /stroke-width="100"/);
  assert.ok(scales(svg).includes(20.83));
  assert.doesNotMatch(renderSequence({ participants: people, steps: [{ from: "a", to: "b", label: "x" }], style: huge }), /NaN|Infinity/);
});

test("style: null is no style", () => {
  assert.doesNotThrow(() => renderDiagram({ ...nodes(), style: null }));
  assert.doesNotThrow(() => renderSequence({ participants: people, steps: [], style: null }));
});

test("a color on an edge or message, which take none, keeps the default stroke", () => {
  const style = { stroke: "blue" };
  const svg = renderDiagram({ nodes: nodes().nodes, edges: [{ from: "a", to: "b", color: "red" }], style });
  assert.match(svg.slice(svg.indexOf("hw-diagram-edge")), /stroke="blue"/);
  const seq = renderSequence({ participants: people, steps: [{ from: "a", to: "b", color: "red" }], style });
  assert.match(seq.slice(seq.indexOf("hw-seq-message")), /stroke="blue"/);
});

test("a filled frame's two groups share a data-frame number", () => {
  const svg = renderSequence({ participants: people, steps: [{ frame: "opt", steps: [] }, { frame: "loop", fill: "#eee", steps: [] }] });
  assert.match(svg, /class="hw-seq-frame-fill" data-frame="1"/);
  assert.match(svg, /class="hw-seq-frame" data-frame="1"/);
});
