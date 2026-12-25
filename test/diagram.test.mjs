import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDiagram } from "../dist/diagram.js";
import { planDiagram } from "../dist/diagram-layout.js";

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

test("new shapes and custom paths render", () => {
  const custom = { path: "M0 0 L40 0 L20 30 Z", width: 40, height: 30 };
  const nodes = ["database", "cloud", "person", "none", custom].map((shape, i) => ({ id: `n${i}`, label: "a", shape }));
  const svg = renderDiagram({ nodes, edges: [{ from: "n0", to: "n4" }] });
  assert.equal(count(svg, "hw-diagram-node"), 5);
  assert.ok(!/NaN|Infinity/.test(svg));
});

test("a bad custom path throws", () => {
  for (const shape of [{ path: "M0 0 A1 1 0 0 1 2 2", width: 2, height: 2 }, { path: "m0 0 l2 2", width: 2, height: 2 }, { path: "M0 0 L2 2", width: 0, height: 2 }])
    assert.throws(() => renderDiagram({ nodes: [{ id: "a", label: "a", shape }], edges: [] }), Error);
});

test("newlines and icons make a node bigger", () => {
  const size = (n) => planDiagram({ nodes: [{ id: "a", ...n }], edges: [] }).nodes.get("a");
  assert.ok(size({ label: "one\ntwo" }).h > size({ label: "one" }).h);
  assert.ok(size({ label: "one", icon: { name: "i", strokes: ["M2 2 L22 22"] } }).h > size({ label: "one" }).h);
});

test("x and y pin a node; a half or bad pair is ignored", () => {
  const plan = planDiagram({ nodes: [{ id: "a", label: "a", x: 300, y: 40 }, { id: "b", label: "b", x: 9 }, { id: "c", label: "", x: NaN, y: 1 }], edges: [] });
  assert.deepEqual([plan.nodes.get("a").x, plan.nodes.get("a").y], [300, 40]);
  for (const box of plan.nodes.values()) assert.ok(Object.values(box).every(Number.isFinite));
});

test("planDiagram gives the geometry that is drawn", () => {
  const spec = { nodes: [node("a b c"), node("d e"), node("f")], edges: [edge("a b c", "d e", "a long label"), edge("d e", "f"), edge("a b c", "f")] };
  const plan = planDiagram(spec);
  assert.deepEqual(planDiagram(spec), plan);
  assert.deepEqual(plan.groups, []);
  assert.ok(plan.edges[0].label.w > 0 && !plan.edges[1].label);
});

test("pinned nodes on the same spot, or joined twice, stay finite and apart", () => {
  const pin = (id, x, y) => ({ id, label: id, x, y });
  const same = renderDiagram({ nodes: [pin("a", 0, 0), pin("b", 0, 0)], edges: [edge("a", "b", "x")] });
  assert.ok(!/NaN|Infinity/.test(same));
  const [one, two] = planDiagram({ nodes: [pin("a", 0, 0), pin("b", 200, 0)], edges: [edge("a", "b"), edge("b", "a")] }).edges;
  assert.ok(one.points[1][1] * two.points[1][1] < 0);
});

test("shape: null draws a box", () => {
  assert.equal(count(renderDiagram({ nodes: [{ id: "a", label: "a", shape: null }], edges: [] }), "hw-diagram-node"), 1);
});

test("an empty label takes no line under an icon", () => {
  const icon = { name: "i", strokes: ["M2 2 L22 22"] };
  const spec = (label) => ({ nodes: [{ id: "a", label, icon }], edges: [] });
  assert.ok(planDiagram(spec("")).nodes.get("a").h < planDiagram(spec("a")).nodes.get("a").h - 14);
  const svg = renderDiagram(spec(""));
  assert.equal(count(svg, "hw-diagram-label"), 0);
  const top = +svg.match(/hw-diagram-icon" transform="translate\(\S+ (\S+)\)"/)[1];
  assert.ok(Math.abs(top + 12 - planDiagram(spec("")).nodes.get("a").y) < 0.01);
});

test("rows make a table", () => {
  const spec = (rows) => ({ nodes: [{ id: "u", label: "Users", rows }], edges: [] });
  const two = planDiagram(spec(["id PK", "a much longer column name"])).nodes.get("u");
  const none = planDiagram(spec([])).nodes.get("u");
  assert.ok(two.h > none.h && two.w > none.w);
  assert.equal(count(renderDiagram(spec(["id", "name"])), "hw-diagram-label"), 3);
});

test("a table ignores shape, starts its rows at the left, and takes blank or null rows", () => {
  const spec = (extra) => ({ nodes: [{ id: "u", label: "Users", ...extra }], edges: [], seed: 1 });
  const rows = ["id", "a much longer column name"];
  const box = planDiagram(spec({ rows })).nodes.get("u");
  assert.deepEqual(planDiagram(spec({ rows, shape: "diamond" })).nodes.get("u"), box);
  const svg = renderDiagram(spec({ rows }));
  const xs = [...svg.matchAll(/hw-diagram-label" transform="translate\((\S+) /g)].map((m) => +m[1]);
  assert.equal(xs[1], xs[2]);
  assert.match(svg, /aria-label="diagram: Users, Users: id, a much longer column name"/);

  const blank = renderDiagram(spec({ rows: ["", null, "x"] }));
  assert.equal(count(blank, "hw-diagram-label"), 2);
  assert.ok(!/NaN|Infinity|null|undefined/.test(blank));
  assert.deepEqual(planDiagram(spec({ rows: null })), planDiagram(spec({})));
});

test("dashed lines are real pieces; ends and end labels are drawn", () => {
  const spec = (edge) => ({ nodes: [node("a"), node("b")], edges: [{ from: "a", to: "b", ...edge }], seed: 1 });
  const line = (svg) => svg.match(/hw-diagram-edge".*?<path d="([^"]*)"/)[1];
  const moves = (svg) => line(svg).split("M").length - 1;
  assert.equal(moves(renderDiagram(spec({}))), 1);
  assert.ok(moves(renderDiagram(spec({ line: "dashed" }))) > 2);
  assert.ok(moves(renderDiagram(spec({ line: "dotted" }))) > moves(renderDiagram(spec({ line: "dashed" }))));
  const paths = (e) => renderDiagram(spec(e)).split("<path").length;
  assert.ok(paths({ start: "triangle" }) > paths({}) && paths({ end: "none" }) < paths({}));
  assert.equal(count(renderDiagram(spec({ fromLabel: "1", toLabel: "*" })), "hw-diagram-label"), 4);
  assert.match(renderDiagram(spec({ fromLabel: "1", label: "has", toLabel: "*" })), /aria-label="diagram: a \(1\) to b \(\*\) \(has\)"/);
});

test("unknown line and end values fall back; a zero-length edge still draws", () => {
  const spec = (edge) => ({ nodes: [node("a"), node("b")], edges: [{ from: "a", to: "b", ...edge }], seed: 1 });
  // Letters differ from render to render, so only the diagram's own strokes are compared.
  const strokes = (e) => renderDiagram(spec(e)).match(/<path d="[^>]*hw-diagram-stroke/g);
  assert.deepEqual(strokes({ line: "wiggly", start: "nope", end: "toString" }), strokes({}));
  const pinned = ["a", "b"].map((id) => ({ ...node(id), x: 0, y: 0 }));
  for (const line of ["solid", "dashed", "dotted"]) {
    const svg = renderDiagram({ nodes: pinned, edges: [{ from: "a", to: "b", line, start: "diamond", end: "circle", toLabel: "1" }] });
    assert.ok(!/NaN|Infinity|undefined/.test(svg));
  }
});

const overlaps = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
const holds = (a, b) => Math.abs(a.x - b.x) * 2 + b.w <= a.w + 0.01 && Math.abs(a.y - b.y) * 2 + b.h <= a.h + 0.01;

/** Members are inside their frame, everything else is outside it, and frames don't overlap. */
function checkGroups(spec, note) {
  const plan = planDiagram(spec);
  const taken = new Set();
  const members = new Map();
  for (const g of spec.groups) {
    const ids = (g.nodes ?? []).filter((id) => plan.nodes.has(id) && !taken.has(id));
    ids.forEach((id) => taken.add(id));
    if (ids.length) members.set(g.id, ids);
  }
  assert.deepEqual(plan.groups.map((g) => g.id), [...members.keys()], note);
  for (const [i, frame] of plan.groups.entries()) {
    for (const [id, box] of plan.nodes) {
      const inside = members.get(frame.id).includes(id);
      assert.ok(inside ? holds(frame, box) : !overlaps(frame, box), `${note}: ${frame.id} and ${id}`);
    }
    for (const other of plan.groups.slice(i + 1)) assert.ok(!overlaps(frame, other), `${note}: ${frame.id} and ${other.id}`);
  }
  return plan;
}

test("a group frames its members and nothing else", () => {
  const nodes = ["a", "b", "c", "d", "e"].map((id) => node(id));
  const edges = ["b", "c", "d"].map((to) => edge("a", to)).concat(edge("b", "e"), edge("d", "e"));
  for (const direction of ["down", "right"]) {
    const groups = [{ id: "g", label: "G", nodes: ["b", "d", "nope"] }, { id: "h", label: "H", nodes: ["b"] }, { id: "i", label: "I", nodes: [] }, { id: "j", label: "J" }];
    const plan = checkGroups({ nodes, edges, direction, groups }, direction);
    assert.equal(plan.groups.length, 1);
  }
});

test("side-by-side groups, members on several layers, a gap layer and long edges stay clean", () => {
  const nodes = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => node(id));
  const edges = [["a", "b"], ["b", "c"], ["c", "d"], ["a", "e"], ["e", "f"], ["f", "g"], ["a", "d"], ["a", "h"], ["h", "d"], ["c", "c"]].map(([a, b]) => edge(a, b));
  const groups = [
    { id: "one", label: "a rather long group title that is wider than its members", nodes: ["b", "d"] }, // c sits between them
    { id: "two", label: "two", nodes: ["e", "g"] },
    { id: "three", label: "", nodes: ["h"] },
  ];
  for (const direction of ["down", "right"]) checkGroups({ nodes, edges, direction, groups }, direction);
});

test("random graphs with random groups stay clean", () => {
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 600; run++) {
    const nodes = Array.from({ length: 2 + random(12) }, (_, i) => ({ id: `n${i}`, label: "x".repeat(1 + random(14)), shape: ["box", "diamond", "cloud", "person"][random(4)] }));
    const pick = () => nodes[random(nodes.length)].id;
    const edges = Array.from({ length: random(18) }, () => edge(pick(), pick(), random(3) ? undefined : "label"));
    const count = 1 + random(4);
    const groups = Array.from({ length: count }, (_, i) => ({ id: `g${i}`, label: "title ".repeat(random(6)).trim(), nodes: Array.from({ length: random(5) }, pick) }));
    checkGroups({ nodes, edges, groups, direction: run % 2 ? "right" : "down" }, `run ${run}`);
  }
});

test("a group is drawn with its title, inside the viewBox and named", () => {
  const spec = { nodes: [node("a"), node("b")], edges: [edge("a", "b")], groups: [{ id: 'g"<', label: "Team <x>", nodes: ["a"] }] };
  for (const direction of ["down", "right"]) {
    const svg = renderDiagram({ ...spec, direction });
    assert.equal(count(svg, "hw-diagram-group"), 1);
    assert.match(svg, /data-id="g&quot;&lt;"/);
    assert.match(svg, /Team &lt;x&gt;: a"/);
    const [x, y, w, h] = svg.match(/viewBox="([^"]*)"/)[1].split(" ").map(Number);
    const g = planDiagram({ ...spec, direction }).groups[0];
    assert.ok(g.x - g.w / 2 >= x && g.y - g.h / 2 >= y && g.x + g.w / 2 <= x + w && g.y + g.h / 2 <= y + h);
  }
  const pinned = planDiagram({ nodes: [{ id: "a", label: "a", x: 300, y: 200 }], edges: [], groups: [{ id: "g", label: "G", nodes: ["a"] }] });
  assert.ok(holds(pinned.groups[0], pinned.nodes.get("a")));
});

test("chains run straight and nodes never overlap", () => {
  const ids = ["a", "b", "x", "c", "d"];
  const plan = planDiagram({ nodes: ids.map((id) => node(id)), edges: [edge("a", "b"), edge("a", "x"), edge("b", "c"), edge("c", "d")] });
  const x = (id) => plan.nodes.get(id).x;
  assert.ok(Math.abs(x("b") - x("c")) < 1 && Math.abs(x("c") - x("d")) < 1);
  const boxes = [...plan.nodes.values()];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b))));
});

/** Does the segment p → q pass through the inside of the box? */
function crosses([x1, y1], [x2, y2], box) {
  let [enter, leave] = [0, 1];
  for (const [p, d, c, size] of [[x1, x2 - x1, box.x, box.w], [y1, y2 - y1, box.y, box.h]]) {
    const [low, high] = [c - size / 2 + 1 - p, c + size / 2 - 1 - p];
    if (!d) {
      if (low > 0 || high < 0) return false;
      continue;
    }
    enter = Math.max(enter, Math.min(low / d, high / d));
    leave = Math.min(leave, Math.max(low / d, high / d));
  }
  return enter < leave;
}

test("groups do not drag linked nodes apart so that edges run through others", () => {
  const cases = [
    [6, [["n4", "n3"]], ["n0", "n5"]],
    [5, [["n1", "n0"], ["n1", "n4"]], ["n3", "n0"]],
  ];
  for (const [count, links, members] of cases) {
    for (const direction of ["down", "right"]) {
      const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, label: "x" }));
      const spec = { nodes, direction, edges: links.map(([a, b]) => edge(a, b)), groups: [{ id: "g", label: "G", nodes: members }] };
      const plan = checkGroups(spec, direction);
      for (const e of plan.edges)
        for (const [id, box] of plan.nodes) {
          if (id === e.from || id === e.to) continue;
          e.points.slice(1).forEach((q, i) => assert.ok(!crosses(e.points[i], q, box), `${direction}: ${e.from}-${e.to} through ${id}`));
        }
    }
  }
});

test("a large graph with many long edges lays out without overflowing the stack", () => {
  const ids = Array.from({ length: 400 }, (_, i) => `n${i}`);
  const edges = ids.slice(1).map((id, i) => edge(ids[i], id)).concat(ids.slice(2).map((id) => edge("n0", id)));
  assert.equal(planDiagram({ nodes: ids.map((id) => node(id)), edges }).edges.length, edges.length);
});

test("an unlinked node stays out of the way of edges", () => {
  const nodes = Array.from({ length: 6 }, (_, i) => node(`n${i}`));
  const edges = ["42", "04", "43", "53", "52"].map(([a, b]) => edge(`n${a}`, `n${b}`));
  const plan = planDiagram({ nodes, edges, direction: "right" });
  for (const e of plan.edges) e.points.slice(1).forEach((q, i) => assert.ok(!crosses(e.points[i], q, plan.nodes.get("n1")), `${e.from}-${e.to}`));
});

test("labels stay off nodes and each other", () => {
  const nodes = ["a", "b", "c", "d"].map((id) => node(id));
  const edges = [edge("a", "b", "first label"), edge("a", "c", "second label"), edge("b", "d", "third"), edge("c", "d", "fourth"), edge("a", "d", "skip")];
  const plan = planDiagram({ nodes, edges });
  const labels = plan.edges.map((e) => e.label);
  labels.forEach((l, i) => {
    for (const box of plan.nodes.values()) assert.ok(!overlaps(l, box));
    for (const other of labels.slice(i + 1)) assert.ok(!overlaps(l, other));
  });
});

test("end labels are planned, clear of nodes and labels, and drawn where planned", () => {
  const nodes = ["a", "b", "c"].map((id) => node(id));
  const edges = ["b", "c"].map((to) => ({ from: "a", to, label: "has many", fromLabel: "1", toLabel: "0..*" }));
  for (const direction of ["down", "right"]) {
    const spec = { nodes, edges, direction };
    const plan = planDiagram(spec);
    const boxes = plan.edges.flatMap((e) => [e.fromLabel, e.label, e.toLabel]);
    boxes.forEach((l, i) => {
      for (const box of [...plan.nodes.values(), ...boxes.slice(i + 1)]) assert.ok(!overlaps(l, box), direction);
    });
    const svg = renderDiagram(spec);
    const drawn = [...svg.slice(svg.indexOf("hw-diagram-edge")).matchAll(/hw-diagram-label" transform="translate\((\S+) (\S+)\)/g)];
    for (const box of boxes) assert.ok(drawn.some((m) => Math.abs(+m[2] + box.h / 2 - box.y) < 0.02 && Math.abs(+m[1] + box.w / 2 - box.x) < 8));
    const [x, y, w, h] = svg.match(/viewBox="([^"]*)"/)[1].split(" ").map(Number);
    for (const l of boxes) assert.ok(l.x - l.w / 2 >= x && l.y - l.h / 2 >= y && l.x + l.w / 2 <= x + w && l.y + l.h / 2 <= y + h);
  }
});

test("a label on a sideways edge between pinned nodes sits beside the line", () => {
  const nodes = [{ id: "a", label: "a", x: 0, y: 0 }, { id: "b", label: "b", x: 300, y: 0 }];
  for (const direction of ["down", "right"]) {
    const [{ points, label }] = planDiagram({ nodes, direction, edges: [edge("a", "b", "sideways")] }).edges;
    assert.ok(!crosses(points[0], points[1], label), direction);
  }
});

test("labels stay off group titles", () => {
  const spec = { nodes: [node("a"), node("b")], edges: [edge("a", "b", "a fairly long edge label")], groups: [{ id: "g", label: "a fairly long group title", nodes: ["b"] }] };
  const plan = planDiagram(spec);
  const [g] = plan.groups;
  assert.ok(!overlaps(plan.edges[0].label, { x: g.x, y: g.y - g.h / 2 + 12, w: g.w - 24, h: 11 }));
});

test("orthogonal edges only turn at right angles", () => {
  for (const direction of ["down", "right"]) {
    const plan = planDiagram({ direction, routing: "orthogonal", nodes: ["a", "b", "c"].map((id) => node(id)), edges: [edge("a", "b"), edge("a", "c")] });
    for (const { points } of plan.edges) points.slice(1).forEach((p, i) => assert.ok(Math.abs(p[0] - points[i][0]) < 0.01 || Math.abs(p[1] - points[i][1]) < 0.01));
  }
});

test("orthogonal back, long, doubled, looped and pinned edges stay square, apart and off other nodes", () => {
  const nodes = [...["a", "b", "c", "d"].map((id) => node(id, "diamond")), node("e", "ellipse")];
  const edges = [["a", "b"], ["b", "c"], ["c", "d"], ["a", "d"], ["d", "a"], ["a", "b"], ["c", "c"], ["e", "e"], ["a", "e"]].map(([a, b]) => edge(a, b));
  const pinned = [{ ...node("p"), x: 500, y: 0 }, { ...node("q"), x: 800, y: 20 }, { ...node("r"), x: 650, y: 300 }];
  edges.push(edge("p", "q"), edge("q", "r"), edge("r", "p"), edge("q", "p"));
  for (const direction of ["down", "right"]) {
    const spec = { direction, routing: "orthogonal", nodes: [...nodes, ...pinned], edges };
    const plan = planDiagram(spec);
    for (const e of plan.edges) {
      assert.ok(e.points.length >= 2);
      e.points.slice(1).forEach((q, i) => {
        const p = e.points[i];
        assert.ok(Math.abs(q[0] - p[0]) < 0.01 || Math.abs(q[1] - p[1]) < 0.01, `${direction}: ${e.from}-${e.to}`);
        for (const [id, box] of plan.nodes) if (id !== e.from && id !== e.to) assert.ok(!crosses(p, q, box), `${direction}: ${e.from}-${e.to} through ${id}`);
      });
    }
    assert.equal(new Set(plan.edges.map((e) => JSON.stringify(e.points))).size, edges.length);
    assert.ok(!/NaN|Infinity|undefined/.test(renderDiagram(spec)));
  }
});

test("orthogonal edges are drawn straight", () => {
  const spec = { nodes: ["a", "b", "c"].map((id) => node(id)), edges: [edge("a", "b"), edge("a", "c")], routing: "orthogonal", roughness: 0, seed: 1 };
  const d = renderDiagram(spec).match(/hw-diagram-edge".*?<path d="([^"]*)"/)[1];
  const [{ points }] = planDiagram(spec).edges;
  // Every corner of the route is on the drawn path.
  for (const [x, y] of points.slice(1, -1)) assert.ok([...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].some((m) => Math.hypot(m[1] - x, m[2] - y) < 0.5));
});

test("an absurdly far pin lays out without running out of memory", () => {
  for (const x of [1e18, -1e300, Number.MAX_VALUE]) {
    const nodes = [{ id: "a", label: "a", x, y: 0 }, { id: "b", label: "b" }];
    assert.equal(planDiagram({ nodes, edges: [] }).nodes.size, 2);
    assert.equal(planDiagram({ nodes, edges: [edge("a", "b", "far")] }).edges.length, 1);
  }
});

/** Do two axis-parallel segments lie on top of each other for some length? */
const stacked = ([a, b], [c, d]) =>
  [0, 1].some((k) => {
    const o = 1 - k;
    return [b, c, d].every((p) => Math.abs(p[k] - a[k]) < 0.01) && Math.min(Math.max(a[o], b[o]), Math.max(c[o], d[o])) - Math.max(Math.min(a[o], b[o]), Math.min(c[o], d[o])) > 0.01;
  });

test("many orthogonal edges between two nodes stay apart", () => {
  for (const direction of ["down", "right"]) {
    for (const n of [5, 12]) {
      const plan = planDiagram({ direction, routing: "orthogonal", nodes: [node("a"), node("b")], edges: Array.from({ length: n }, () => edge("a", "b")) });
      const runs = plan.edges.map(({ points }) => points.slice(1).map((q, i) => [points[i], q]));
      runs.forEach((one, i) => runs.slice(i + 1).forEach((two) => assert.ok(!one.some((s) => two.some((t) => stacked(s, t))), `${direction} ${n}`)));
    }
  }
});

test("an orthogonal long edge with a parallel twin misses unrelated nodes", () => {
  const nodes = [{ id: "n0", label: "a" }, { id: "n1", label: "a", shape: "ellipse" }, { id: "n2", label: "long label here", shape: "diamond" }];
  const edges = ["01", "02", "12", "02", "10", "02"].map(([a, b]) => edge(`n${a}`, `n${b}`));
  const plan = planDiagram({ nodes, edges, direction: "down", routing: "orthogonal" });
  for (const e of plan.edges)
    for (const [id, box] of plan.nodes)
      if (id !== e.from && id !== e.to) e.points.slice(1).forEach((q, i) => assert.ok(!crosses(e.points[i], q, box), `${e.from}-${e.to} through ${id}`));
});

test("tabs in labels and rows draw as spaces", () => {
  const sized = (sep) => planDiagram({ nodes: [{ id: "a", label: `string${sep}name`, rows: [`string${sep}name`] }], edges: [] }).nodes.get("a");
  assert.ok(Math.abs(sized("\t").w - sized(" ").w) < 1.5);
});

test("orthogonal edges from different nodes reach a shared side apart", () => {
  for (const direction of ["down", "right"]) {
    const plan = planDiagram({ direction, routing: "orthogonal", nodes: ["a", "b", "c"].map((id) => node(id)), edges: [edge("a", "c"), edge("b", "c")] });
    const runs = plan.edges.map(({ points }) => points.slice(1).map((q, i) => [points[i], q]));
    assert.ok(!runs[0].some((s) => runs[1].some((t) => stacked(s, t))), direction);
    for (const one of runs) for (const [p, q] of one) assert.ok(Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01);
  }
});
