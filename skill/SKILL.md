---
name: glyphed
description: Make hand-drawn diagrams, charts, lettering and 3D shapes that draw themselves, with the glyphed.js library. Use when the user asks for a hand-drawn, sketch or whiteboard style diagram, flowchart, chart or animation.
---

# glyphed

Make one self-contained HTML page (in Claude, publish it as an artifact; elsewhere save a `.html` file). Load the library from jsDelivr, which artifacts allow. Never draw the shapes yourself in SVG when a call below does it.

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Signup flow</title>
<style>
  body { margin: 0; padding: 24px; background: #f7f3ea; color: #2b2a28; --hw-color: #2b2a28; --hw-paper: #f7f3ea; }
  .box { max-width: 640px; margin: 0 auto 32px; }
  .box > svg { width: 100%; height: auto; }
  #flow { max-width: 320px; }
  .hw-word { height: 40px; width: auto; }
</style>
<div id="title" class="box"></div>
<div id="flow" class="box"></div>
<script type="module">
  import { write, drawDiagram } from "https://cdn.jsdelivr.net/npm/glyphed.js@4.1.0/+esm";

  write("#title", "How signup works");
  drawDiagram("#flow", {
    direction: "down",
    nodes: [{ id: "a", label: "Visit" }, { id: "b", label: "Sign up" }, { id: "c", label: "Paid?", shape: "diamond" }],
    edges: [{ from: "a", to: "b" }, { from: "b", to: "c", label: "email" }],
  });
</script>
```

## Calls

| Call | Options |
|---|---|
| `write(target, text, opts)` | `pen`, `speed` |
| `drawDiagram(target, opts)` | `nodes: {id, label, shape?: "box"\|"ellipse"\|"diamond"}[]`, `edges: {from, to, label?}[]`, `direction: "down"\|"right"`, `shade`. Needs 3.2.0: `shape` also `"database"`\|`"cloud"`\|`"person"`\|`"none"`; node `rows: string[]` (ER or class box), `x`, `y`; `groups: {id, label, nodes: string[]}[]`; edge `line: "solid"\|"dashed"\|"dotted"`, `start`, `end: "none"\|"arrow"\|"triangle"\|"diamond"\|"circle"`, `fromLabel`, `toLabel`; `routing: "orthogonal"`; `labelPosition: "on"` (in the options or on an edge) writes edge labels in the line itself, `── yes ──>` |
| `drawSequence(target, opts)` (needs 3.2.0) | `participants: {id, label}[]`, `steps`: `{from, to, label?, line?: "dashed", activate?, deactivate?}`, `{note, over: string[]}` or `{frame: "loop"\|"alt"\|"opt", label?, steps, else?, elseLabel?}` |
| Diagram and sequence styling (needs 3.2.0) | On a node, edge, group, participant, message, note or frame: `fill` (not edges or messages), `fillStyle: "solid"\|"hatch"\|"cross"`, `stroke` (`"none"` hides it), `strokeWidth`, `textColor`, `fontSize` (default about 14), `animate`. `style: {...}` in the options sets defaults for every item |
| `drawChart(target, opts)` | `type: "bar"\|"line"\|"area"\|"scatter"\|"pie"\|"donut"`, `data: {label, value, color?}[]`, `fill: "none"\|"hatch"\|"cross"\|"solid"`, `width`, `height` |
| `drawSolid(target, opts)` | `shape: "cube"\|"cuboid"\|"sphere"\|"cylinder"\|"cone"\|"pyramid"`, `spin` (degrees per second), `corners: "sharp"\|"round"\|"squircle"`, `shade`, `shadow`, `faceColor`, `size` |
| `drawMermaid(target, opts)` (needs 3.2.0) | `text`: Mermaid `graph TD\|LR`, `sequenceDiagram`, `erDiagram` or `classDiagram` (a subset: other lines throw), `shade` |

`target` is a CSS selector or element. All calls also take `pen` (`"pen"` or `"marker"`) and `speed`. Every render looks a little different; pass `seed` to a chart, diagram or solid only if the user wants it fixed.

## Rules

- Keep labels short: a few words each. Long labels make boxes crowd.
- Use `direction: "down"` for more than three nodes, so it fits a chat panel.
- On a dark background set `--hw-color` to a light ink and `--hw-paper` to the background color.
- Do not use `pen: "chalk"` or `"pencil"` with 3.0.0: the grain turns to blotches on large drawings.
