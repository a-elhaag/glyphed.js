import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDiagram } from "../dist/diagram.js";

const node = (id, shape) => ({ id, label: id, shape });
const edge = (from, to, label) => ({ from, to, label });
const count = (svg, cls) => svg.split(`class="${cls}"`).length - 1;
/** Center of each node's label, from its transform. */
const at = (svg, id) => {
  const m = svg.match(new RegExp(`data-id="${id}".*?hw-diagram-label" transform="translate\\((\\S+) (\\S+)\\)`));
  return [+m[1], +m[2]];
};

test("layers by longest path, down or right", () => {
  const spec = { nodes: ["a", "b", "c"].map((id) => node(id)), edges: [edge("a", "b"), edge("b", "c"), edge("a", "c")], seed: 1 };
  const down = renderDiagram(spec);
  assert.ok(at(down, "a")[1] < at(down, "b")[1] && at(down, "b")[1] < at(down, "c")[1]);
  const right = renderDiagram({ ...spec, direction: "right" });
  assert.ok(at(right, "a")[0] < at(right, "b")[0] && at(right, "b")[0] < at(right, "c")[0]);
});

test("cycles and self-loops draw without hanging", () => {
  const svg = renderDiagram({
    nodes: [node("a"), node("b", "diamond"), node("c", "ellipse")],
    edges: [edge("a", "b"), edge("b", "c"), edge("c", "a"), edge("b", "a"), edge("c", "c", "again")],
  });
  assert.equal(count(svg, "hw-diagram-edge"), 5);
  assert.ok(!/NaN|Infinity/.test(svg));
});

test("unknown ids are ignored; summary names the connections", () => {
  const svg = renderDiagram({ nodes: [node("a"), node("b"), node("lone")], edges: [edge("a", "b", "yes"), edge("a", "nope")] });
  assert.equal(count(svg, "hw-diagram-edge"), 1);
  assert.match(svg, /role="img" aria-label="diagram: a to b \(yes\), lone"/);
  assert.match(renderDiagram({ nodes: [], edges: [], title: 'x"<' }), /aria-label="x&quot;&lt;"/);
});

test("an arrow starts only after its source node has drawn", () => {
  const svg = renderDiagram({ nodes: [node("a"), node("b")], edges: [edge("a", "b")] });
  const delays = (part) => [...part.matchAll(/stroke-dashoffset (\d+)ms ease (\d+)ms/g)].map((m) => [+m[2], +m[2] + +m[1]]);
  const [[, outlineDone]] = delays(svg.slice(svg.indexOf('data-id="a"')));
  const [[edgeStart]] = delays(svg.slice(svg.indexOf("hw-diagram-edge")));
  assert.ok(edgeStart >= outlineDone);
});

test("seed repeats, default differs, animate:false is static", () => {
  const spec = { nodes: [node("a"), node("b")], edges: [edge("a", "b")] };
  assert.equal(renderDiagram({ ...spec, seed: 3 }).match(/ d="[^"]*"/g)[0], renderDiagram({ ...spec, seed: 3 }).match(/ d="[^"]*"/g)[0]);
  assert.notEqual(renderDiagram(spec), renderDiagram(spec));
  assert.ok(!renderDiagram({ ...spec, animate: false }).includes("dashoffset"));
});

test("colors cannot add CSS declarations or load URLs", () => {
  for (const bad of ["red;background:url(//x)", "url(//x)", "red}a{", "u\\72l(//x)"]) {
    const svg = renderDiagram({ color: bad, nodes: [{ id: "a", label: "a", color: bad }], edges: [] });
    assert.doesNotMatch(svg, /\/\/x/);
  }
  assert.match(renderDiagram({ color: "rgb(1, 2, 3)", nodes: [{ id: "a", label: "a" }], edges: [] }), /--hw-color:rgb\(1, 2, 3\)/);
});
