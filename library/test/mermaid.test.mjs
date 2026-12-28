import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMermaid, renderMermaid } from "../dist/mermaid.js";

test("flowchart", () => {
  const { type, options } = parseMermaid('%% c\r\ngraph LR;\r\n a([Start]) -->|go| b{"Ok?"};\r\n subgraph s [Sys]\n  b -.-> c[(DB)]\n end');
  assert.equal(type, "diagram");
  assert.equal(options.direction, "right");
  assert.deepEqual(options.nodes.map((n) => [n.id, n.label, n.shape ?? "box"]), [["a", "Start", "ellipse"], ["b", "Ok?", "diamond"], ["c", "DB", "database"]]);
  assert.deepEqual([options.edges[0].label, options.edges[1].line], ["go", "dashed"]);
  assert.deepEqual(options.groups, [{ id: "s", label: "Sys", nodes: ["b", "c"] }]);
});

test("flowchart chains, link kinds, <br/> and prototype ids", () => {
  const { options } = parseMermaid('flowchart TB\n __proto__(a<br/>b) --- constructor["x [1]<br>y"] <--> toString');
  assert.deepEqual(options.nodes.map((n) => [n.id, n.label]), [["__proto__", "a\nb"], ["constructor", "x [1]\ny"], ["toString", "toString"]]);
  assert.deepEqual(options.edges.map((e) => [e.start, e.end]), [["none", "none"], ["arrow", "arrow"]]);
  assert.match(renderMermaid("graph TD\n __proto__ --> constructor"), /data-id="__proto__"/);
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

test("an else label is kept and drawn", () => {
  const { options } = parseMermaid("sequenceDiagram\n alt ok\n A->>B: y\n else bad token\n A->>B: n\n end");
  assert.equal(options.steps[0].elseLabel, "bad token");
  assert.match(renderMermaid("sequenceDiagram\n alt ok\n A->>B: y\n else bad\n A->>B: n\n end"), /else \[bad\]/);
});

test("unknown lines throw with their number; markup is escaped", () => {
  assert.throws(() => parseMermaid("graph TD\n a --> b\n click a href"), /line 3/);
  assert.throws(() => parseMermaid("gantt\n x"), /line 1/);
  assert.throws(() => parseMermaid("graph TD\n subgraph s\n a"), /line/);
  assert.doesNotMatch(renderMermaid('graph TD\n a["<script>"] --> b'), /<script/);
});

test("nothing is half-read", () => {
  const bad = {
    "graph TD": ["a --x b", "a---ob", "a ---> b", "a[/x/]", "a((x))", "a & b --> c", "a --> b; c", "end", "subgraph s\n end", "subgraph s\n a\n end\n b --> s", "subgraph s\n subgraph t"],
    sequenceDiagram: ["end", "else", "loop x\n else", "alt\n else\n else", "alt\n else\n end", "loop x", "A-xB: no", "Note left of A: x", "autonumber"],
    erDiagram: ["A {", "}", "A o{--|| B : x", "A {\n oops\n }"],
    classDiagram: ["}", "class A {", "class A {\n class B {", "A --o B", "A--oB", 'A "1" --> B'],
  };
  for (const [head, lines] of Object.entries(bad)) {
    for (const body of lines) assert.throws(() => parseMermaid(`${head}\n ${body}`), /Mermaid line \d+: /, `${head}: ${body}`);
  }
});

test("long hostile lines are rejected quickly", () => {
  const long = (s) => s.repeat(100000);
  const start = Date.now();
  for (const text of [
    `graph TD\n a${long(" ")}!`,
    `graph TD\n a[${long("x")}`,
    `graph TD\n subgraph s${long(" ")}!`,
    `sequenceDiagram\n participant A${long(" ")}!`,
    `sequenceDiagram\n A${long(" ")}!`,
    `erDiagram\n A {\n ${long("a ")}{`,
    `erDiagram\n ${long("a-")}!`,
    `erDiagram\n A {\n t n PK${long(" ,PK")} !`,
    `classDiagram\n A${long(" ")}!`,
  ]) assert.throws(() => parseMermaid(text), /Mermaid line/);
  assert.ok(Date.now() - start < 2000);
});

test("a ';' between statements throws; inside quotes or at the end it is fine", () => {
  for (const text of [
    "sequenceDiagram\n loop x; A->>B: y\n end",
    "sequenceDiagram\n A->>B: x; B->>A: y",
    "sequenceDiagram\n participant A as Ann; participant B",
    "erDiagram\n A ||--|| B : x; B ||--|| C : y",
    "classDiagram\n A --> B : x; B --> C",
    "classDiagram\n A : x; B : y",
  ]) assert.throws(() => parseMermaid(text), /Mermaid line 2: /, text);
  assert.equal(parseMermaid('erDiagram\n A ||--|| B : "x; y";').options.edges[0].label, "x; y");
  assert.equal(parseMermaid("sequenceDiagram\n A->>B: x;").options.steps[0].label, "x");
});

test("tabs and runs of spaces become one space", () => {
  assert.deepEqual(parseMermaid("classDiagram\n class A {\n string\t\tname\n }").options.nodes[0].rows, ["string name"]);
  assert.equal(parseMermaid("graph\tTD\n a[x\t y]").options.nodes[0].label, "x y");
});

test("a subgraph with only nodes of an earlier one throws at its end", () => {
  assert.throws(() => parseMermaid("graph TD\n subgraph s\n a\n end\n subgraph t\n a\n end"), /Mermaid line 7: /);
  assert.equal(parseMermaid("graph TD\n subgraph s\n a\n end\n subgraph t\n a --> b\n end").options.groups.length, 2);
});

test("reads a label written inside the link", () => {
  const { options } = parseMermaid('flowchart LR\n A -. maybe .-> B\n B -.no.-> C\n C -- "yes, v1.2" --> D');
  assert.deepEqual(
    options.edges.map((e) => [e.label, e.line, e.end]),
    [["maybe", "dashed", "arrow"], ["no", "dashed", "arrow"], ["yes, v1.2", undefined, "arrow"]],
  );
  // Another link inside the words would silently lose a node.
  assert.throws(() => parseMermaid("flowchart LR\n A -- x --- B --> C"), /Mermaid line 2/);
});

test("reads dotted links with and without an arrow head", () => {
  const { options } = parseMermaid("flowchart LR\n A -. yes .-> B\n B -. no .- C\n C -.-> D\n D -.- E");
  assert.deepEqual(
    options.edges.map((e) => [e.label, e.line, e.end]),
    [["yes", "dashed", "arrow"], ["no", "dashed", "none"], [undefined, "dashed", "arrow"], [undefined, "dashed", "none"]],
  );
});
