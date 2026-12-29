---
name: glyphed
description: Make hand-drawn diagrams (flowchart, sequence, ER, class, Mermaid), charts, lettering, icons, annotations and 3D shapes that draw themselves, with the glyphed.js library. Use when the user asks for a hand-drawn, sketch or whiteboard style diagram, flowchart, chart or animation.
---

# glyphed

Make one self-contained HTML page (in Claude, publish it as an artifact; elsewhere save a `.html` file). Load the library from jsDelivr, which artifacts allow. Never draw the shapes yourself in SVG when a call below does it.

Every option, type and default is in [reference.md](reference.md). Read it before using an option that is not on this page. Never invent one: unknown options are silently ignored.

## Page

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Signup flow</title>
<style>
  body { margin: 0; padding: 24px; background: #f7f3ea; color: #2b2a28; --hw-color: #2b2a28; --hw-paper: #f7f3ea; }
  .box { max-width: 640px; margin: 0 auto 32px; }
  .box > svg { max-width: 100%; height: auto; }
  .hw-word { height: 40px; width: auto; max-width: 100%; }
  .hw-copy { zoom: 1.667; }
</style>
<div id="title" class="box"></div>
<div id="flow" class="box"></div>
<script type="module">
  import { write, drawDiagram } from "https://cdn.jsdelivr.net/npm/glyphed.js@5/+esm";

  write("#title", "How signup works");
  drawDiagram("#flow", {
    direction: "down",
    nodes: [{ id: "a", label: "Visit" }, { id: "b", label: "Sign up" }, { id: "c", label: "Paid?", shape: "diamond" }],
    edges: [{ from: "a", to: "b" }, { from: "b", to: "c", label: "email" }],
  });
</script>
```

Icons are a second import: `import { icons } from "https://cdn.jsdelivr.net/npm/glyphed.js@5/icons/+esm";`

## What it can draw

`target` is a CSS selector or element. Each `draw*` call has a `render*` twin that returns a string without a DOM.

| Want | Call |
|---|---|
| Handwriting | `write(target, text, { hand, pen, speed, icons })`. Hands: `natural`, `clean`, `Penlet`, `Wispnib`, `Muddlenib`, `Tiltwind`, `Lankytop`, `Puddlo`, `Thudmark`, `Abgadhoz` (Arabic first, reed pen), `random`, or your own |
| Icons (167) | `drawIcon(target, icons.rocket, { size, shade, hover, label })`, or `:rocket:` inside text |
| Marks on page text | `annotate(target, { type })`: `underline`, `circle`, `box`, `highlight`, `strike`, `cross`, `bracket`, `wavy`, `arrow` (with `note`), `check`, `scribble` |
| Charts | `drawChart(target, { type, data })`: `bar` (also grouped, stacked), `line`, `area`, `scatter`, `pie`, `donut`; `renderSparkline(values)` |
| Flowchart, ER, class | `drawDiagram(target, { nodes, edges, groups })` |
| Sequence | `drawSequence(target, { participants, steps })` |
| Mermaid text | `drawMermaid(target, { text })` (a subset; other lines throw) |
| 3D | `drawSolid(target, { shape })`: `cube`, `cuboid`, `sphere`, `cylinder`, `cone`, `pyramid`; `drawBarChart3D(target, { data })` |
| Themed sheet, body font | `applyTheme(target, "chalkboard" \| "notebook" \| "blueprint")`, `applyFont(target, "Penlet" \| "Wispnib" \| "Muddlenib" \| "Tiltwind" \| "Lankytop" \| "Puddlo" \| "Thudmark" \| "Abgadhoz")` |
| Playback, export | `controls(el).pause() / resume() / replay()`, `seek(el, ms)`, `toSVG(el)`, `await toGIF(el)` |
| React | `glyphed.js/react`: `Glyphed`, `GlyphedIcon`, `GlyphedChart`, `GlyphedDiagram`, `GlyphedSequence`, `GlyphedMermaid`, `GlyphedAnnotation`, `GlyphedBody` |

Pens on all drawings: `pen: "pen" | "marker" | "pencil" | "chalk"`. Shading: `"hatch" | "cross" | "solid"` (`fill` on charts, `shade` elsewhere). Writing covers Latin with accents, Russian, Greek, digits and joined right-to-left Arabic; other characters (emoji, Hebrew) are skipped.

Every render looks a little different, on purpose; pass `seed` only if the user wants it fixed.

## Rules

- Keep labels short: a few words each. Long labels make boxes crowd.
- Use `direction: "down"` for more than three nodes, so it fits a chat panel.
- On a dark background set `--hw-color` to a light ink and `--hw-paper` to the background color.
- A theme sets colors, not the pen: pass `themes[name].pen` to what you draw inside.
- Annotation arrows, notes and checks sit outside the element: leave room for them.
- Give each draggable 3D shape its own small box; drag takes over touch scrolling there (or pass `drag: false`).
- Text typed by users: catch Mermaid errors and show them with `textContent`.
