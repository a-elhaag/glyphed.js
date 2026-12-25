# Free-Form Diagrams Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Diagrams with any shape, tables, groups, arrow styles, a better layout, sequence diagrams and Mermaid-style text input.

**Architecture:** Split `src/diagram.ts` into geometry (`diagram-layout.ts`, pure), node drawing and edge drawing. `planDiagram()` returns all positions so tests can check geometry without reading SVG. Sequence and Mermaid are separate files on top of the same engine.

**Tech Stack:** TypeScript ESM, `node:test`, no runtime dependencies.

**Spec:** `specs/2026-12-25-diagrams-design.md`

## Global Constraints

- **Never run `git commit`, `git push`, `git checkout`, `git restore`, `git reset`, `git stash`, `git clean` or `npm publish`.** The tree holds uncommitted work that must not be lost. This plan has no commit steps on purpose.
- Do not touch `model/` or `docs/`.
- No new runtime dependency.
- Without `seed` every render must differ. With `seed` it repeats. Never make output deterministic by default.
- Old `renderDiagram` calls keep working; tests in `test/diagram.test.mjs` are not edited, only added to.
- Rendering needs no DOM (SSR-safe).
- Every user string in markup goes through `escapeAttr`; every user color through `cssColor`.
- Sketched paths use absolute `M L C Z` only.
- Test command: `npm test`. It passes 60 tests before task 1.

## Review Focus

1. Group with unknown ids, an empty group, or a node in two groups: unknown ignored, empty draws nothing, first group wins.
2. Only one of `x`/`y`, or a non-finite value: the node is laid out automatically; no `NaN`.
3. Empty `label`, `rows: []`, empty `nodes`: draws without `NaN` or a crash.
4. Mermaid text with CRLF, `%%` comments, trailing `;`, quoted labels: parsed, not an error.
5. Custom `path` with `A`, `Q`, relative commands or zero `width`/`height`: throws an `Error`.

---

### Task 1: Split the file, new node shapes, multi-line labels, icons, free placing

**Files:**
- Create: `src/diagram-layout.ts` (sizing, ranking, ordering, coordinates, `planDiagram`), `src/diagram-nodes.ts` (outlines, `border`, node drawing)
- Modify: `src/diagram.ts` (keeps public API and re-exports the types), `src/index.ts`, `README.md`
- Test: `test/diagram.test.mjs`

**Interfaces (Produces):**
```ts
// DiagramNode additions
shape?: "box" | "ellipse" | "diamond" | "database" | "cloud" | "person" | "none" | CustomShape;
interface CustomShape { path: string; width: number; height: number } // path coords run 0..width, 0..height
icon?: Icon;          // drawn above the label
x?: number; y?: number; // node center; both finite, or both ignored
label: string;        // "\n" starts a new line
// diagram-layout.ts
interface Box { x: number; y: number; w: number; h: number } // x, y = center
interface DiagramPlan {
  nodes: Map<string, Box>;
  groups: (Box & { id: string })[];                       // [] until task 4
  edges: { from: string; to: string; points: Point[]; label?: Box }[];
}
export function planDiagram(options: DiagramOptions): DiagramPlan;
```

- [ ] **Step 1: Write the failing tests** (import `planDiagram` from `../dist/diagram-layout.js`)

```js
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
```

- [ ] **Step 2: Run `npm test`** — expected: the new tests fail (module `diagram-layout.js` missing).
- [ ] **Step 3: Implement.** Move code first and keep the old tests green, then add features. `border()` for database, cloud, person and custom may use the bounding box. `"none"` draws no outline.
- [ ] **Step 4: Run `npm test`** — expected: all pass.
- [ ] **Step 5:** Add the new node fields to the README "Diagrams" section.

### Task 2: Table nodes

**Files:** Modify `src/diagram-layout.ts`, `src/diagram-nodes.ts`, `README.md`; Test `test/diagram.test.mjs`

**Interfaces:** `DiagramNode.rows?: string[]`. A node with `rows` is a box: `label` as the title, a sketched line under it, rows left-aligned below. `shape` is ignored. `rows: []` draws title only.

- [ ] **Step 1: Failing test**

```js
test("rows make a table", () => {
  const spec = (rows) => ({ nodes: [{ id: "u", label: "Users", rows }], edges: [] });
  const two = planDiagram(spec(["id PK", "a much longer column name"])).nodes.get("u");
  const none = planDiagram(spec([])).nodes.get("u");
  assert.ok(two.h > none.h && two.w > none.w);
  assert.equal(count(renderDiagram(spec(["id", "name"])), "hw-diagram-label"), 3);
});
```

- [ ] **Step 2:** `npm test` — FAIL. **Step 3:** Implement. **Step 4:** `npm test` — PASS. **Step 5:** README ER example with two tables.

### Task 3: Edge styles, ends and end labels

**Files:** Create `src/diagram-edges.ts` (move edge drawing there); Modify `src/diagram.ts`, `README.md`; Test `test/diagram.test.mjs`

**Interfaces:**
```ts
// DiagramEdge additions
line?: "solid" | "dashed" | "dotted";                                  // default "solid"
start?: "none" | "arrow" | "triangle" | "diamond" | "circle";          // default "none"
end?:   "none" | "arrow" | "triangle" | "diamond" | "circle";          // default "arrow"
fromLabel?: string; toLabel?: string;
// diagram-edges.ts, also used by task 7
export function dashed(points: Point[], dash: number, gap: number): string; // "M..L.. M..L.." along the curve through points
export function endMark(kind: string, tip: Point, deg: number): string;     // "" for "none"
```
Dashes are real subpaths: the draw-in animation already owns `stroke-dasharray`.

- [ ] **Step 1: Failing test**

```js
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
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** README.

### Task 4: Groups

**Files:** Modify `src/diagram.ts`, `src/diagram-layout.ts`, `src/diagram-nodes.ts`, `README.md`; Test `test/diagram.test.mjs`

**Interfaces:** `DiagramOptions.groups?: { id: string; label: string; nodes: string[] }[]`. `planDiagram().groups` holds each non-empty group's frame. Markup class `hw-diagram-group`. One level only. Layout keeps members of a group adjacent within a layer, and no non-member box overlaps the frame.

- [ ] **Step 1: Failing test**

```js
const overlaps = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;
test("a group frames its members and nothing else", () => {
  const nodes = ["a", "b", "c", "d", "e"].map((id) => node(id));
  const edges = ["b", "c", "d"].map((to) => edge("a", to)).concat(edge("b", "e"), edge("d", "e"));
  for (const direction of ["down", "right"]) {
    const plan = planDiagram({ nodes, edges, direction, groups: [{ id: "g", label: "G", nodes: ["b", "d", "nope"] }, { id: "h", label: "H", nodes: ["b"] }, { id: "i", label: "I", nodes: [] }] });
    assert.equal(plan.groups.length, 1);
    for (const [id, box] of plan.nodes) assert.equal(overlaps(plan.groups[0], box), id === "b" || id === "d", `${direction} ${id}`);
  }
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** README.

### Task 5: Brandes-Köpf placement

**Files:** Modify `src/diagram-layout.ts` (a new file `src/diagram-position.ts` is fine); Test `test/diagram.test.mjs`

**Interfaces:** `planDiagram` unchanged. Cross-axis placement follows Brandes & Köpf, "Fast and Simple Horizontal Coordinate Assignment" (4 alignments, median of them), with per-slot widths. Keep group adjacency and pinned nodes from tasks 1 and 4.

- [ ] **Step 1: Failing test** (uses `overlaps` from task 4)

```js
test("chains run straight and nodes never overlap", () => {
  const ids = ["a", "b", "x", "c", "d"];
  const plan = planDiagram({ nodes: ids.map((id) => node(id)), edges: [edge("a", "b"), edge("a", "x"), edge("b", "c"), edge("c", "d")] });
  const x = (id) => plan.nodes.get(id).x;
  assert.ok(Math.abs(x("b") - x("c")) < 1 && Math.abs(x("c") - x("d")) < 1);
  const boxes = [...plan.nodes.values()];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b))));
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS, including all group tests.

### Task 6: Label placement and right-angle routing

**Files:** Modify `src/diagram-layout.ts`, `src/diagram-edges.ts`, `README.md`; Test `test/diagram.test.mjs`

**Interfaces:** `DiagramOptions.routing?: "curved" | "orthogonal"` (default `"curved"`). `planDiagram().edges[i].label` is the box where the label is drawn. Placement tries candidate spots along the edge and takes the first with no overlap with nodes, other labels or edge lines, else the least overlap.

- [ ] **Step 1: Failing tests**

```js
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
test("orthogonal edges only turn at right angles", () => {
  for (const direction of ["down", "right"]) {
    const plan = planDiagram({ direction, routing: "orthogonal", nodes: ["a", "b", "c"].map((id) => node(id)), edges: [edge("a", "b"), edge("a", "c")] });
    for (const { points } of plan.edges) points.slice(1).forEach((p, i) => assert.ok(Math.abs(p[0] - points[i][0]) < 0.01 || Math.abs(p[1] - points[i][1]) < 0.01));
  }
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement. Orthogonal edges are drawn with `poly`, not `curve`. **Step 4:** PASS. **Step 5:** README.

### Task 7: Sequence diagrams

**Files:** Create `src/sequence.ts`, `test/sequence.test.mjs`; Modify `src/index.ts`, `src/react.ts` (`GlyphedSequence`), `README.md`, `test/react.test.mjs`

**Interfaces:**
```ts
type SequenceStep =
  | { from: string; to: string; label?: string; line?: "solid" | "dashed"; activate?: boolean; deactivate?: boolean }
  | { note: string; over: string[] }
  | { frame: "loop" | "alt" | "opt"; label?: string; steps: SequenceStep[]; else?: SequenceStep[] };
interface SequenceOptions { participants: { id: string; label: string; color?: string }[]; steps: SequenceStep[];
  color?: string; title?: string; animate?: boolean; roughness?: number; seed?: number; pen?: Pen; dots?: boolean }
export function renderSequence(options: SequenceOptions): string;
export function drawSequence(target: HTMLElement | string, options: SequenceOptions & AttachOptions): () => void;
```
`activate` opens a bar on `to`; `deactivate` closes the latest bar on `from`; a bar left open ends at the bottom; a `deactivate` with no bar is ignored. A step naming an unknown participant is ignored. `from === to` is a self loop. Classes: `hw-seq-participant`, `hw-seq-message`, `hw-seq-note`, `hw-seq-frame`, `hw-seq-activation`. Reuse `dashed` and `endMark` from `diagram-edges.ts`.

- [ ] **Step 1: Failing test**

```js
import { renderSequence } from "../dist/sequence.js";
const count = (svg, cls) => svg.split(`class="${cls}"`).length - 1;
test("participants, messages, notes, frames and bars", () => {
  const svg = renderSequence({ participants: [{ id: "a", label: "Ann" }, { id: "b", label: "Bo" }], steps: [
    { from: "a", to: "b", label: "hi", activate: true },
    { note: "think", over: ["b"] },
    { frame: "alt", label: "ok?", steps: [{ from: "b", to: "a", label: "yes", line: "dashed", deactivate: true }], else: [{ from: "b", to: "b", label: "retry" }] },
    { from: "a", to: "nope" },
  ] });
  for (const [cls, n] of [["hw-seq-participant", 2], ["hw-seq-message", 3], ["hw-seq-note", 1], ["hw-seq-frame", 1], ["hw-seq-activation", 1]]) assert.equal(count(svg, cls), n, cls);
  assert.ok(!/NaN|Infinity/.test(svg));
  assert.match(svg, /role="img"/);
});
test("empty input and a stray deactivate do not crash; seeds behave", () => {
  assert.doesNotMatch(renderSequence({ participants: [], steps: [] }), /NaN|Infinity/);
  const spec = { participants: [{ id: "a", label: "A" }], steps: [{ from: "a", to: "a", deactivate: true }] };
  assert.notEqual(renderSequence(spec), renderSequence(spec));
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement; widen the space between lifelines to fit the longest message label. **Step 4:** PASS. **Step 5:** React component with one server-render assertion in `test/react.test.mjs`, README section.

### Task 8: Mermaid text

**Files:** Create `src/mermaid.ts`, `test/mermaid.test.mjs`; Modify `src/index.ts`, `src/react.ts` (`GlyphedMermaid`), `README.md`, `skills/glyphed/SKILL.md`, `test/react.test.mjs`

**Interfaces:**
```ts
export function parseMermaid(text: string): { type: "diagram"; options: DiagramOptions } | { type: "sequence"; options: SequenceOptions };
export function renderMermaid(text: string, options?: MermaidStyle): string;
export function drawMermaid(target: HTMLElement | string, options: { text: string } & MermaidStyle & AttachOptions): () => void;
type MermaidStyle = Pick<DiagramOptions, "color" | "title" | "animate" | "roughness" | "seed" | "pen" | "dots" | "shade">;
```
Supported, nothing else:
- `flowchart|graph TD|TB|LR`; nodes `id`, `id[text]`, `id(text)`, `id([text])`, `id{text}`, `id[(text)]`, quoted text, `<br/>`; links `-->`, `---`, `-.->`, `<-->`, `--x` is NOT supported; `|label|`; chains `a --> b --> c`; `subgraph id [title]` … `end` (one level).
- `sequenceDiagram`: `participant|actor X [as Name]`; `->>`, `-->>`, `->`, `-->`, each with `+`/`-` activation; `Note over A,B: text`; `loop|alt|else|opt … end`.
- `erDiagram`: `A ||--o{ B : label` (left/right cardinality becomes `fromLabel`/`toLabel`: `||` "1", `|o` or `o|` "0..1", `}o` or `o{` "0..*", `}|` or `|{` "1..*"; `..` is dashed); `A { type name PK }` becomes `rows`.
- `classDiagram`: `class A { line }`, `A : member`, relations `<|--` (triangle), `*--` (diamond), `o--` (diamond), `-->` (arrow), `..>` (arrow, dashed), `--`, `: label`.

`%%` comments, blank lines, CRLF and a trailing `;` are ignored. Any other line throws `Error("Mermaid line N: <line>")`, N counting from 1.

- [ ] **Step 1: Failing test**

```js
import { parseMermaid, renderMermaid } from "../dist/mermaid.js";
test("flowchart", () => {
  const { type, options } = parseMermaid('%% c\r\ngraph LR;\r\n a([Start]) -->|go| b{"Ok?"};\r\n subgraph s [Sys]\n  b -.-> c[(DB)]\n end');
  assert.equal(type, "diagram");
  assert.equal(options.direction, "right");
  assert.deepEqual(options.nodes.map((n) => [n.id, n.label, n.shape ?? "box"]), [["a", "Start", "ellipse"], ["b", "Ok?", "diamond"], ["c", "DB", "database"]]);
  assert.deepEqual([options.edges[0].label, options.edges[1].line], ["go", "dashed"]);
  assert.deepEqual(options.groups, [{ id: "s", label: "Sys", nodes: ["b", "c"] }]);
});
test("sequence, ER and class", () => {
  const seq = parseMermaid("sequenceDiagram\n participant A as Ann\n A->>+B: hi\n alt ok\n B-->>-A: yes\n else\n Note over A,B: no\n end");
  assert.equal(seq.options.participants.length, 2);
  assert.equal(seq.options.steps[1].else.length, 1);
  const er = parseMermaid("erDiagram\n USER ||--o{ ORDER : places\n USER {\n  int id PK\n }").options;
  assert.deepEqual([er.edges[0].fromLabel, er.edges[0].toLabel, er.nodes[0].rows], ["1", "0..*", ["int id PK"]]);
  const cls = parseMermaid("classDiagram\n Animal <|-- Dog\n Animal : +eat()").options;
  assert.equal(cls.edges[0].start, "triangle");
  assert.deepEqual(cls.nodes[0].rows, ["+eat()"]);
});
test("unknown lines throw with their number; markup is escaped", () => {
  assert.throws(() => parseMermaid("graph TD\n a --> b\n click a href"), /line 3/);
  assert.throws(() => parseMermaid("gantt\n x"), /line 1/);
  assert.throws(() => parseMermaid("graph TD\n subgraph s\n a"), /line/);
  assert.doesNotMatch(renderMermaid('graph TD\n a["<script>"] --> b'), /<script/);
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement as a line-by-line parser. **Step 4:** PASS. **Step 5:** React component, README section, `skills/glyphed/SKILL.md` (mark new calls as needing 3.2.0; leave the pinned CDN version).

---

After task 8: render one example of each kind to an HTML file in the scratchpad and look at it in a browser.
