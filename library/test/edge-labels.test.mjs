import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDiagram } from "../dist/diagram.js";
import { flatten } from "../dist/diagram-edges.js";
import { planDiagram } from "../dist/diagram-layout.js";

const nodes = (...ids) => ids.map((id) => ({ id, label: id }));
const inBox = ([x, y], b, by = 0) => Math.abs(x - b.x) < b.w / 2 + by && Math.abs(y - b.y) < b.h / 2 + by;
const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

/** Points along every line and end mark of every edge (letters are not edge strokes). */
function ink(svg) {
  const out = [];
  for (const [, d] of svg.matchAll(/<path d="([^"]*)"[^>]*hw-diagram-stroke/g)) {
    let at;
    for (const [, command, args] of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
      const n = args.trim().split(/\s+/).map(Number);
      if (command === "M") at = n;
      else {
        const p = command === "L" ? [...at, ...n, ...n] : n;
        for (let i = 0; i <= 100; i++) {
          const t = i / 100;
          const u = 1 - t;
          out.push([0, 1].map((k) => u ** 3 * at[k] + 3 * u * u * t * p[k] + 3 * u * t * t * p[k + 2] + t ** 3 * p[k + 4]));
        }
        at = n.slice(-2);
      }
    }
  }
  return out;
}
const edgesOnly = (svg) => [...svg.matchAll(/<g class="hw-diagram-edge".*?(?=<g class="hw-diagram-(?:edge|node|group)"|<\/svg>)/g)].map((m) => m[0]).join("");

/** Distance from a point to a polyline. */
const distance = ([x, y], path) =>
  Math.min(
    ...path.slice(1).map((b, i) => {
      const a = path[i];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }),
  );

function check(spec, name) {
  const plan = planDiagram(spec);
  const svg = renderDiagram(spec);
  assert.ok(!/NaN|Infinity/.test(svg), name);
  const points = ink(edgesOnly(svg));
  const labels = plan.edges.filter((e) => e.label);
  labels.forEach((e, i) => {
    assert.ok(e.gap, `${name}: on the line`);
    const route = spec.routing === "orthogonal" ? e.points : flatten(e.points);
    assert.ok(distance([e.label.x, e.label.y], route) < 0.5, `${name}: centred on the line`);
    assert.ok(!points.some((p) => inBox(p, e.label, 0.5)), `${name}: ink crosses the text`);
    for (const box of plan.nodes.values()) assert.ok(!overlaps(e.label, box), `${name}: covers a node`);
    for (const other of labels.slice(i + 1)) assert.ok(!overlaps(e.label, other.label), `${name}: covers a label`);
  });
  return { plan, svg };
}

test("on-line labels break solid, dashed and dotted lines, however they are routed", () => {
  for (const line of ["solid", "dashed", "dotted"])
    for (const routing of ["curved", "orthogonal"])
      for (const direction of ["down", "right"])
        for (const fontSize of [undefined, 8, 36])
          for (const label of ["yes", "two\nlines of words"])
            check(
              {
                nodes: nodes("a", "b", "c"),
                edges: ["b", "c"].map((to) => ({ from: "a", to, label, line, fontSize })),
                labelPosition: "on",
                routing,
                direction,
              },
              `${line} ${routing} ${direction} ${fontSize} ${label}`,
            );
});

test("on-line labels work on self-loops, back edges, twins, long edges and every end mark", () => {
  for (const routing of ["curved", "orthogonal"])
    for (const direction of ["down", "right"])
      for (const label of ["again", "a longer one\nsecond line"]) {
        check({ nodes: nodes("a"), edges: [{ from: "a", to: "a", label }], labelPosition: "on", routing, direction }, `self ${routing} ${direction} ${label}`);
      }
  for (const direction of ["down", "right"]) {
    check({ nodes: nodes("a", "b"), edges: [{ from: "a", to: "b", label: "go" }, { from: "b", to: "a", label: "back" }], labelPosition: "on", direction }, "twins");
    check({ nodes: nodes("a", "b", "c"), edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "a", to: "c", label: "skip" }], labelPosition: "on", direction }, "long");
    for (const mark of ["none", "arrow", "triangle", "diamond", "circle"])
      check({ nodes: nodes("a", "b"), edges: [{ from: "a", to: "b", label: "is a", start: mark, end: mark, fromLabel: "1", toLabel: "*" }], labelPosition: "on", direction }, `${mark} ${direction}`);
  }
});

test("an on-line label draws the pieces one after the other, and an edge's own field wins", () => {
  const spec = { nodes: nodes("a", "b"), edges: [{ from: "a", to: "b", label: "yes", labelPosition: "on" }], seed: 1 };
  const { svg } = check(spec, "own field");
  const times = [...edgesOnly(svg).matchAll(/stroke-dashoffset (\d+)ms ease (\d+)ms[^>]*hw-diagram-stroke/g)].map((m) => [+m[2], +m[1]]);
  assert.equal(times.length, 3); // two pieces, one arrowhead
  assert.ok(Math.abs(times[0][0] + times[0][1] - times[1][0]) <= 1);
  assert.ok(!planDiagram({ ...spec, labelPosition: "on", edges: [{ ...spec.edges[0], labelPosition: "beside" }] }).edges[0].gap);
});

test("labels sit beside by default", () => {
  const spec = { nodes: nodes("a", "b"), edges: [{ from: "a", to: "b", label: "yes" }] };
  assert.deepEqual(planDiagram(spec), planDiagram({ ...spec, labelPosition: "beside" }));
  assert.equal(planDiagram(spec).edges[0].gap, undefined);
});

test("a label that cannot fit on its line goes beside it", () => {
  const pinned = [{ id: "a", label: "a", x: 0, y: 0 }, { id: "b", label: "b", x: 90, y: 0 }];
  const spec = { nodes: pinned, edges: [{ from: "a", to: "b", label: "far too long to sit between them" }] };
  const on = planDiagram({ ...spec, labelPosition: "on" }).edges[0];
  assert.equal(on.gap, undefined);
  assert.deepEqual(on.label, planDiagram(spec).edges[0].label);
});

test("a multi-line label is written line by line", () => {
  const svg = renderDiagram({ nodes: nodes("a", "b"), edges: [{ from: "a", to: "b", label: "one\ntwo" }] });
  assert.equal(edgesOnly(svg).split('class="hw-diagram-label"').length - 1, 2);
});

test("an orthogonal label doesn't swallow a corner of its line", () => {
  for (const direction of ["down", "right"])
    for (const label of ["yes", "two\nlines of words"]) {
      const { plan } = check({ nodes: nodes("a", "b", "c"), edges: ["b", "c"].map((to) => ({ from: "a", to, label })), labelPosition: "on", routing: "orthogonal", direction }, "fan");
      for (const e of plan.edges) assert.ok(!e.points.slice(1, -1).some((p) => inBox(p, e.gap)), `${direction} ${label}`);
    }
});
