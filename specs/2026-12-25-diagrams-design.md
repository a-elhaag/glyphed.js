# Design: diagrams that can draw almost anything

Date: 2026-12-25. Status: waiting for approval.

## Why

Diagrams today are flowcharts only: box, ellipse or diamond, one line of text, one arrow style.
The user wants to draw any diagram, not only blocks and arrows.

## Goals

1. Free building blocks: any shape, tables, groups, arrow styles, free placing.
2. Better automatic layout: fewer bends, labels that do not sit on lines or nodes.
3. Sequence, ER and class diagrams.
4. Text input in Mermaid style.

## Not goals

- A drag-and-drop editor.
- All of Mermaid. No state, gantt, mindmap or other types yet.
- 3D. It gets its own design after this.

## Must not happen

- Old `renderDiagram` calls or tests break.
- Every render looks the same. Without `seed`, each one must differ.
- A new runtime dependency.
- Bad text input silently draws a wrong diagram.

## Approaches

| Way | Good | Bad |
|---|---|---|
| A. Better building blocks | One system covers most diagrams | Sequence diagrams need their own layout |
| B. One diagram type at a time | Each type looks very good | Anything not on the list is impossible |
| C. Mermaid text input | Easy to write | Can only draw what A and B can draw |

Picked by the user: **all three**. Built in this order: A, layout, B, C. Each stage works alone.

## Stage 1: building blocks

Nodes:

- `shape`: `box`, `ellipse`, `diamond` (as today), plus `database`, `cloud`, `person`, `none`
  (text only), or a custom `{ path, width, height }`. A custom path uses absolute M, L, C, Z only,
  which is what `sketch()` reads. Anything else throws.
- `label` may contain `\n`.
- `icon`: one of the library's icons, above the label.
- `rows: string[]`: the node becomes a table with `label` as its title (ER and class diagrams).
- `x`, `y`: center of the node. A node that has them stays there; the others are laid out
  automatically. Overlap between placed and automatic nodes is the caller's job.

Edges:

- `line`: `solid` (default), `dashed`, `dotted`. Dashes must be real path pieces, because
  `stroke-dasharray` is already used by the draw-in animation.
- `start`, `end`: `none`, `arrow`, `triangle`, `diamond`, `circle`. Default: `end: "arrow"`.
- `fromLabel`, `toLabel`: text near each end, such as `1` and `*`.

Groups:

- `groups: { id, label, nodes: string[] }[]`: a sketched frame with a title around its nodes.
- One level only. Automatic layout keeps the members of a group next to each other.

## Stage 2: layout

- Replace centering with Brandes-Köpf placement, so nodes line up with their neighbours.
- Place edge labels where they overlap no node, line or other label. If no free spot exists,
  take the one with the least overlap.
- `routing: "orthogonal"` option for right-angle edges. Default stays curved.

## Stage 3: sequence, ER and class

- New `renderSequence` / `drawSequence`: participants, messages (solid or dashed), self
  messages, activation bars, notes, and `loop` / `alt` frames.
- ER and class diagrams need no new function: they use `rows`, edge ends and end labels.

## Stage 4: Mermaid text

- New `renderMermaid(text)` / `drawMermaid(target, options)`.
- Reads a subset of `flowchart` (also `graph`), `sequenceDiagram`, `erDiagram`, `classDiagram`,
  limited to what stages 1 to 3 can draw.
- A line it does not understand throws an error with the line number.
- Text from the user is escaped, and colors are checked as today.

## Every stage

- Tests in `test/`, one README example, and a look at the result in a browser.
- `skills/glyphed/SKILL.md` is updated. The `npm` version it points to changes only after publish.
- React gets a component for each new draw function.
- No commit, push or publish without the user asking.

## Left to the builder

File layout inside `src/`, exact shape drawings, spacing numbers, and the label placement method.
