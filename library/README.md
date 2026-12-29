# glyphed.js

Renders text, icons, annotations, and charts as animated hand-drawn SVG. Each letter is a real monoline glyph path (not a font), drawn in with a stroke animation as its word scrolls into view — bent anew each time in a way learned from real handwriting, so the same word never renders identically twice.

Website: https://js.glyphed.io. Docs: https://js.glyphed.io/docs.html.

- Zero dependencies, ESM, TypeScript strict, ~small
- Latin (with German, French, Spanish, Nordic and Czech accented letters), Russian Cyrillic, joined right-to-left Arabic, 0–9, and punctuation; full a–z, A–Z (`. , ! ? ' - & ( ) — " \` { } [ ] * = + @ : ; # $ % € / \ < > ^ _ | ~`) coverage
- Scroll-triggered draw-in animation via `IntersectionObserver`, or static fully-drawn output
- Styleable with one CSS custom property (`--hw-color`)
- 167 hand-drawn icons, text annotations (underline, circle, highlight…), and sketchy bar (grouped, stacked) / line / area / scatter / pie / donut charts, flowchart, sequence, entity-relationship and class diagrams, also from Mermaid text — all drawn by the same engine, so they match the lettering

## Install

```bash
npm install glyphed.js
```

## Hands

Every letter is bent a little differently each time, in every supported script, without turning or resizing it. Pick a way of writing with `hand`:

```js
write("#title", "Make it feel human", { hand: "Tiltwind" });
```

`natural` (default), `clean` (tidy, changes only a touch), `Penlet`, `Wispnib`, `Muddlenib`, `Tiltwind`, `Lankytop`, `Puddlo`, `Thudmark`, `Abgadhoz` (named like [our fonts](#body-fonts); Abgadhoz is Arabic first, with letters of its own and a flat reed pen), `random` (a hand that never existed), or your own: `{ lean, wide, tall, wobble, round, bounce, weight }` (see `hands`).

`uneven` sets how irregular the gaps between letters and words are, and how letters sit on the line: 0 is regular, "natural" uses 1. A line measured on its own keeps its width.

## Usage

### Quick start — `write()`

The simplest way to use the library: one call renders the text and wires up the animation.

```html
<div id="hello"></div>
<script type="module">
  import { write } from "glyphed.js";

  write("#hello", "Hello, world!");
</script>
```

`write()` accepts a CSS selector string or an `HTMLElement` directly:

```js
write(document.getElementById("hello"), "Hello, world!");
```

By default, letters draw themselves in when the target element scrolls into view. Pass `{ animate: false }` for static, fully-drawn output with no scroll observer:

```js
write("#hello", "Static text", { animate: false });
```

### Manual control — `renderText()` + `attach()`

For cases where you want the markup without the library touching the DOM directly (e.g. server-side rendering, or inserting the HTML yourself), use the two lower-level pieces `write()` is built from:

```js
import { renderText, attach } from "glyphed.js";

const el = document.getElementById("hello");
el.innerHTML = renderText("Hello, world!"); // animate: true by default
attach(el); // wires the scroll-triggered draw-in
```

`renderText()` returns a plain HTML string, so it also works outside the browser (no `document` access needed) — only `attach()` and `animateWriting()` touch the DOM.

### Triggering the animation manually

If you don't want scroll-triggering at all — e.g. you want the animation to start on a button click, a timer, or a route transition — skip `attach()` and call `animateWriting()` yourself on each rendered word:

```js
import { renderText, animateWriting } from "glyphed.js";

el.innerHTML = renderText("Hello, world!");
button.addEventListener("click", () => {
  for (const word of el.querySelectorAll(".hw-word")) {
    animateWriting(word);
  }
});
```

### Styling color

Stroke color is controlled entirely through the `--hw-color` CSS custom property (falls back to `#000`):

```css
#hello {
  --hw-color: #c0392b;
}
```

or per-render from JS:

```js
el.style.setProperty("--hw-color", "#c0392b");
```

### Icons

Icons are drawn on the same 24-unit grid as the letters, with the same 2-unit pen, and go through the same wobble and draw-in. Each render is a slightly different hand.

```js
import { drawIcon, renderIcon } from "glyphed.js";
import { rocket, heart } from "glyphed.js/icons"; // tree-shakable: import only what you use

drawIcon("#logo", rocket, { size: 48, label: "Launch" });
const svg = renderIcon(heart, { color: "#c63d24", animate: false }); // SSR-safe string
```

Icons can also sit inside handwritten text as `:name:` shortcodes:

```js
import { icons } from "glyphed.js/icons"; // the whole set, keyed by name

write("#hello", "Ship it :rocket: with :heart:", { icons });
```

Bundled: `activity` `alert` `anchor` `apple` `arrow-down` `arrow-left` `arrow-right` `arrow-up` `arrow-up-right` `bag` `balloon` `bar-chart` `battery` `bell` `bike` `bluetooth` `bolt` `book` `bookmark` `briefcase` `brush` `bug` `bulb` `cake` `calendar` `camera` `campfire` `car` `cart` `cat` `check` `chevron-down` `chevron-left` `chevron-right` `chevron-up` `clipboard` `clock` `cloud` `code` `coffee` `coin` `compass` `copy` `cpu` `credit-card` `crown` `database` `diamond` `dice` `disc` `download` `droplet` `earth` `edit` `external-link` `eye` `fast-forward` `file` `film` `fish` `flag` `flame` `flower` `folder` `gift` `git-branch` `glasses` `globe` `headphones` `heart` `help` `home` `hourglass` `image` `info` `key` `keyboard` `laptop` `leaf` `lifebuoy` `link` `lock` `mail` `map` `medal` `menu` `message` `mic` `minus` `monitor` `moon` `mountain` `mouse` `music` `paperclip` `pause` `paw` `pencil` `phone` `pie-chart` `pin` `pizza` `plane` `planet` `play` `plug` `plus` `podcast` `power` `printer` `puzzle` `qr-code` `radio` `rain` `record` `refresh` `repeat` `rewind` `rocket` `ruler` `save` `scissors` `search` `send` `server` `settings` `shield` `shuffle` `skip-back` `skip-forward` `sliders` `smile` `snow` `snowflake` `sparkle` `sprout` `star` `stop` `store` `storm` `sun` `sunrise` `tablet` `tag` `target` `terminal` `thermometer` `thumbs-up` `trash` `tree` `trending-down` `trending-up` `trophy` `truck` `tv` `umbrella` `unlock` `upload` `user` `video` `volume` `volume-off` `wallet` `watch` `wifi` `wind` `x`.

Make your own with `icon(name, strokes)` — strokes are path strings or built with the `shapes` helpers. Paths take every SVG path command (`M L H V C S Q T A Z`), absolute or relative:

```js
import { icon, shapes, renderIcon } from "glyphed.js";

const target = icon("target", [shapes.circle(12, 12, 9), shapes.circle(12, 12, 4), shapes.dot(12, 12)]);

// Custom art: any path command, on a canvas of any size, with a paper fill that hides what is behind
const scene = icon("scene", [
  "M10 60 h100 v12 h-100 z",
  "M30 60 V32 q15 -20 30 0 t30 0 v28 z",
  "M78 24 a12 12 0 1 1 24 0 a12 12 0 1 1 -24 0 z",
]);
const svg = renderIcon(scene, { viewBox: [0, 0, 120, 80], fill: true, size: 240 });
```

### Annotations

Hand-drawn marks on any element: `underline`, `circle`, `box`, `highlight`, `strike`, `cross`, `bracket`.

```js
import { annotate } from "glyphed.js";

const mark = annotate("#price", { type: "circle", color: "#c63d24", delay: 800 });
mark.redraw(); // after layout changes
mark.remove();
```

`renderAnnotation(width, height, options)` returns the SVG string without touching the DOM.

### Charts

Bar, line, pie, and donut charts with handwritten labels and optional shading. No charting dependency.

```js
import { drawChart, renderSparkline } from "glyphed.js";

drawChart("#stats", {
  type: "bar", // "line" | "pie" | "donut"
  data: [
    { label: "Mon", value: 12 },
    { label: "Tue", value: 19 },
  ],
  title: "Commits per weekday",
});

el.innerHTML = renderSparkline([3, 5, 4, 8, 12], { label: "Rising" }); // one text-line tall
```

Pie and donut slices take colors from `chartPalette` in order (colorblind-checked) and, when shaded, alternate hatch direction as a second cue; slices past the palette fold into "Other". Each mark carries a native hover tooltip.

## API

### `write(target, text, options?)`

One-call entry point: renders `text` into `target` and (unless `animate: false`) wires up the scroll-triggered draw-in animation.

| Param     | Type                    | Description                                                                                 |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| `target`  | `HTMLElement \| string` | Element to render into, or a CSS selector. No-ops silently if the selector matches nothing. |
| `text`    | `string`                | Text to render.                                                                             |
| `options` | `WriteOptions`          | See below.                                                                                  |

`WriteOptions` = `RenderTextOptions & AttachOptions` (all fields optional, documented below).

### `renderText(text, options?)`

Returns an HTML string: a `<span class="hw-sentence">` wrapping one `<svg class="hw-word">` per word. Pure string output — safe to call without a `document` (e.g. during SSR).

**`RenderTextOptions`**

| Option    | Type      | Default | Description                                                                                                                                                                                                                                         |
| --------- | --------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `animate` | `boolean` | `true`  | When `true`, each letter's path is rendered with `stroke-dasharray/dashoffset` primed for the draw-in transition (invisible until `animateWriting()` runs on it). When `false`, letters render fully drawn immediately, with no transition styling. |
| `icons`   | `Record<string, Icon>` | — | Icons available as `:name:` shortcodes (see [Icons](#icons)). |
| `dots`    | `boolean` | `false` | Show a dot where each stroke will start before the pen gets there (round caps paint one on every undrawn stroke). Off, each stroke stays hidden until its own turn, so the reader never sees what's coming. |
| `copyable` | `boolean` | `true` | Lay invisible real text over the handwriting so it can be selected and copied like normal text. Set `false` for purely decorative output. |

### `attach(el, options?)`

Wires an `IntersectionObserver` to `el` so that when it scrolls into view, every `.hw-draw` svg inside it (words, icons, annotations, charts) is passed to `animateWriting()`.

**`AttachOptions`** (a subset of standard `IntersectionObserverInit`, plus `once`)

| Option       | Type                 | Default           | Description                                                                                                                                                                                                                 |
| ------------ | -------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`       | `Element \| null`    | `null` (viewport) | Passed through to `IntersectionObserver`.                                                                                                                                                                                   |
| `rootMargin` | `string`             | `"0px"`           | Passed through to `IntersectionObserver`.                                                                                                                                                                                   |
| `threshold`  | `number \| number[]` | `0`               | Passed through to `IntersectionObserver`.                                                                                                                                                                                   |
| `once`       | `boolean`            | `true`            | If `true`, stops observing `el` after the first time it intersects (animation fires once). Set `false` to re-trigger every time it re-enters the viewport (combine with re-rendering if you want fresh writing each time). |

### `animateWriting(el)`

Starts the draw-in transition immediately on a rendered `.hw-word` element (or any element containing `.hw-stroke` paths — words, icons, annotations, charts): adds the `hw-visible` class and sets each stroke's `stroke-dashoffset` to `0`. This is what `attach()` calls automatically on intersection — call it directly if you're driving the animation from something other than scroll (see [Triggering the animation manually](#triggering-the-animation-manually)).

### `renderIcon(icon, options?)` / `drawIcon(target, icon, options?)`

| Option        | Type      | Default                   | Description                                                   |
| ------------- | --------- | ------------------------- | ------------------------------------------------------------- |
| `animate`     | `boolean` | `true`                    | Draw strokes in one after another.                            |
| `viewBox`     | `[x, y, width, height]` | `[0, 0, 24, 24]` | Canvas of any size and origin.                        |
| `size`        | `number`  | longest viewBox side (`24`) | Rendered px size of the longest side (24 = one line of text). |
| `fill`        | `string \| true` | none               | Opaque fill under each closed shape, so it hides what is behind. `true` uses `var(--hw-paper, #fff)`. Later strokes cover earlier ones. |
| `color`       | `string`  | `var(--hw-color, #000)`   | Stroke color.                                                 |
| `strokeWidth` | `number`  | `2`                       | Pen width in grid units, same as letters.                     |
| `roughness`   | `number`  | `1`                       | `0` clean, `1` default hand, `2` loose.                       |
| `seed`        | `number`  | —                         | Repeatable drawing (e.g. match SSR and client).               |
| `delay`       | `number`  | `0`                       | ms before the first stroke.                                   |
| `label`       | `string`  | —                         | Accessible name; without it the icon is `aria-hidden`.        |
| `dots`        | `boolean` | `false`                   | Show each stroke's start dot before it draws.                 |
| `hover`       | `boolean` | `false`                   | Icon moves while hovered (bell rings, sun spins, heart beats). |

`drawIcon` also takes the `AttachOptions`.

### `strokePath(options)` and `shade(path, [x, y, width, height], style, options?)`

Lower-level pieces for custom art. `strokePath` returns one drawn `<path>` as a string. `shade` returns pen shading clipped to the path. Style is `"hatch"`, `"cross"` or `"solid"`. Types: `StrokeOptions`, `ShadeOptions`.

- `strokePath` options: `d` (required), `animate` (`true`), `delay`, `duration`, `color`, `width` (`2`), `opacity`, `pen`, `transform`, `linecap`, `linejoin`, `className`, `dots`.
- `shade` options: `rng` (`Math.random`), `color`, `animate` (`true`), `delay`, `duration`, `roughness`, `pen`, `dots`, `deg` (`45`), `gap` (`4.5`), `opacity`.

### `annotate(target, options)` / `renderAnnotation(width, height, options)`

Options: `type` (required), `color`, `strokeWidth`, `padding` (px, default 4), `passes` (times the pen goes over, default 1), `roughness`, `seed`, `animate`, `delay`, `duration`, `dots`. `annotate` also takes the `AttachOptions` and returns `{ redraw(), remove() }`.

### `renderChart(options)` / `drawChart(target, options)`

Options: `type` (`"bar" | "line" | "pie" | "donut"`), `data` (`{ label, value, color? }[]`, non-negative values), `width` (360), `height` (220), `color` (bar/line), `colors` (pie/donut, default `chartPalette`), `fill` (`"none"` by default, or `"hatch"`, `"cross"`, `"solid"`), `format` (value → label string), `title`, `animate`, `roughness`, `seed`, `dots`.

### `renderSparkline(values, options?)`

Options: `width` (64), `color`, `animate`, `roughness`, `seed`, `delay`, `label`, `dots`.

### `renderText` option: `icons`

`renderText(text, { icons })` / `write(target, text, { icons })` turns `:name:` into that icon, drawn inline at text size. Unknown shortcodes render as plain text; the `aria-label` reads the icon's name.

## How the animation works

Each letter is an SVG `<path>` with `pathLength="1"`, `stroke-dasharray:1`, and `stroke-dashoffset:1` — the path is drawn but entirely hidden behind its own dash gap. A zero-length dash still gets its round cap painted, which would show as a dot at every undrawn stroke, so strokes also start `visibility:hidden` and flip visible (a `0s` transition) at the same moment their own draw begins — pass `dots: true` to keep the dots. `animateWriting()` sets `stroke-dashoffset` to `0`, and a CSS `transition` (declared inline per-path, staggered by letter index) animates the stroke drawing in left to right, letter by letter, word by word. Stagger and stroke duration are fixed internally (60ms per letter offset, 400ms draw per letter) — not currently configurable via options.

## Handwriting randomness

Each glyph is one pen drawing. Every time it is written, a [hand](#hands) moves its lines the way real writers stray from a clean letter: a few numbers learned from handwriting (`src/learned.ts`), mixed at random. Letters are never turned or resized, and joined Arabic stays joined.

By default every render differs, on purpose. Pass `seed` to repeat the same lettering, for example so server and client match.

## Styling & class names

| Class         | Applied to                  | Purpose                                                                                                                 |
| ------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `hw-sentence` | outer `<span>`              | Wraps all words for one `renderText()` call; carries `aria-label` with the original text.                               |
| `hw-word`     | one `<svg>` per word        | The unit `attach()`/`animateWriting()` operate on.                                                                      |
| `hw-letter`   | one `<path>` per letter     | Individual glyph stroke.                                                                                                |
| `hw-stroke`   | every drawn `<path>`        | Letters, icon strokes, annotation and chart strokes — what `animateWriting()` reveals.                                  |
| `hw-copy`     | one `<span>` per word       | Invisible selectable text over the drawn word (`copyable`).                                                             |
| `hw-draw`     | every drawn `<svg>`         | What `attach()` looks for. Also: `hw-icon`, `hw-annotation`, `hw-chart`, `hw-sparkline`.                                |
| `hw-visible`  | added to `hw-word` elements | Set by `animateWriting()` once triggered; useful as a CSS hook if you want to react to "this word has started drawing." |

Color is the one themeable value, via the `--hw-color` custom property (see [Styling color](#styling-color)). Stroke width (`2`) and letter height (`24` units, viewBox-relative) are currently fixed, not configurable.

## Arabic

Arabic text is shaped and joined automatically and draws right to left, including inside English sentences. A sentence whose first letter is Arabic gets `dir="rtl"`; set `dir="rtl"` on your container too if you want it right-aligned. Randomness is per letter shape, with join points held fixed, and each joined word tilts as one piece.

## Charts: area, scatter, grouped and stacked

```js
drawChart("#traffic", { type: "bar", series: ["Web", "Mobile"], stacked: true, // omit for side by side
  data: [{ label: "Q1", values: [12, 19] }, { label: "Q2", values: [15, 11] }] });
drawChart("#fit", { type: "scatter", data: [{ label: "Ada", x: 1, value: 3 }, { label: "Lin", x: 4, value: 9 }] });
drawChart("#growth", { type: "area", data: [{ label: "Mon", value: 12 }, { label: "Tue", value: 19 }] });
```

## Diagrams

Flowcharts with automatic layout. `renderDiagram(options)` returns a string, `drawDiagram(target, options)` draws it.

```js
drawDiagram("#flow", {
  direction: "down", // or "right"
  nodes: [
    { id: "start", label: "Start", shape: "ellipse" },
    { id: "check", label: "Valid?", shape: "diamond" },
    { id: "save", label: "Save" },
  ],
  edges: [{ from: "start", to: "check" }, { from: "check", to: "save", label: "yes" }],
});
```

Besides `id`, `label` and `color`, a node takes:

- `label`: `"\n"` starts a new line.
- `shape`: `"box"` (default), `"ellipse"`, `"diamond"`, `"database"`, `"cloud"`, `"person"`, `"none"`, or your own `{ path, width, height }`. The path takes every SVG path command (`M L H V C S Q T A Z`), absolute or relative, with coordinates from 0 to `width` and 0 to `height`; a malformed path throws.
- `icon`: an icon drawn above the label, e.g. `icons.rocket`.
- `rows`: turns the node into a table (ER or class box) with `label` as the title and one line per row. `shape` is ignored.
- `x`, `y`: put the node's center here instead of the automatic spot. Give both.

Besides `from`, `to` and `label`, an edge takes:

- `line`: `"solid"` (default), `"dashed"` or `"dotted"`.
- `start`, `end`: the mark at each end, `"none"`, `"arrow"`, `"triangle"`, `"diamond"` or `"circle"`. Defaults are `"none"` and `"arrow"`.
- `fromLabel`, `toLabel`: words beside each end, such as `"1"` and `"*"`.
- `labelPosition`: `"beside"` (default) or `"on"`. Set it in the options to apply to every edge.

With `"on"`, the label sits in the line, which is broken around the words (`──── yes ────▶`). Nothing is painted behind them, so it works on any background. The layout grows to make room; a label that still cannot fit, such as between two pinned nodes that are close together, goes beside the line. Edge labels may use `"\n"` for more lines. Sequence messages have no `labelPosition`.

```js
drawDiagram("#flow", {
  labelPosition: "on",
  nodes: [{ id: "a", label: "Valid?" }, { id: "b", label: "Save" }],
  edges: [{ from: "a", to: "b", label: "yes" }],
});
```

`groups` puts a titled frame around nodes:

```js
drawDiagram("#system", {
  nodes: [{ id: "web", label: "Web" }, { id: "api", label: "API" }, { id: "db", label: "DB" }],
  edges: [{ from: "web", to: "api" }, { from: "api", to: "db" }],
  groups: [{ id: "front", label: "Frontend", nodes: ["web", "api"] }],
});
```

Members are laid out together and no other node ends up inside the frame. Groups don't nest: a node belongs to the first group that names it. A pinned member stretches its frame to reach it, and then there is no promise about what else is inside.

`routing: "orthogonal"` makes edges turn only at right angles (default `"curved"`). Edges to different nodes attach at different points of a side, but their runs between layers can still share a line.

Edge labels are moved along or off their line to stay clear of nodes, group titles, lines and each other. In a crowded drawing with no free spot, a label takes the least overlapping one.

`planDiagram(options)` returns where everything goes (node boxes, group frames, edge points and label boxes, including `fromLabel` and `toLabel`) without drawing it. An edge whose label is on its line also has `gap`, the box cut out of the line.

An entity-relationship diagram:

```js
drawDiagram("#er", {
  direction: "right",
  nodes: [
    { id: "users", label: "Users", rows: ["id PK", "email", "name"] },
    { id: "orders", label: "Orders", rows: ["id PK", "user_id FK", "total"] },
  ],
  edges: [{ from: "users", to: "orders", label: "places" }],
});
```

## Sequence diagrams

`renderSequence(options)` returns a string, `drawSequence(target, options)` draws it.

```js
drawSequence("#login", {
  participants: [{ id: "web", label: "Web" }, { id: "api", label: "API", color: "#06c" }],
  steps: [
    { from: "web", to: "api", label: "log in", activate: true },
    { note: "check password", over: ["api"] },
    {
      frame: "alt",
      label: "ok",
      steps: [{ from: "api", to: "web", label: "token", line: "dashed", deactivate: true }],
      else: [{ from: "api", to: "api", label: "count the failure" }],
    },
  ],
});
```

A step is one of:

- A message: `from`, `to`, and optionally `label` (`"\n"` starts a new line), `line` (`"solid"` or `"dashed"`), `activate` (opens a bar on `to`) and `deactivate` (closes the latest bar on `from`). `from` equal to `to` draws a loop. A bar left open ends at the bottom.
- A note: `note` and `over`, a list of participant ids.
- A frame: `frame` (`"loop"`, `"alt"` or `"opt"`), `label`, `steps` and optionally `else` with `elseLabel`. Frames can nest.

A step that names an unknown participant is ignored. Lifelines move apart to fit the labels.

## Styling diagrams

Nodes, edges and groups, and sequence participants, messages, notes and frames, take these fields. `style` in the options sets them for every item, and an item's own field wins.

```js
drawDiagram("#flow", {
  style: { stroke: "#1d3557", fontSize: 16 },
  nodes: [
    { id: "a", label: "Idea", fill: "#fde68a" },
    { id: "b", label: "Draft", fill: "#2a9d8f", fillStyle: "hatch", textColor: "#06403a" },
    { id: "c", label: "Done", stroke: "#e63946", strokeWidth: 4, animate: false },
  ],
  edges: [{ from: "a", to: "b" }, { from: "b", to: "c", label: "ship", stroke: "#999" }],
});
```

| Field | Meaning |
|---|---|
| `fill` | Fill color. None by default. Not for edges and messages. |
| `fillStyle` | `"solid"` (default, a flat fill), `"hatch"` or `"cross"`. |
| `stroke` | Outline or line color; `"none"` hides it. |
| `strokeWidth` | Outline or line width. Default 2. |
| `textColor` | Label color. |
| `fontSize` | Letter height in drawing units. Boxes, labels and spacing grow with it. A custom shape keeps its own size. |
| `animate` | Draws this item in, or shows it at once, whatever the diagram's `animate` says. |

Ink is dark by default, so give a dark `fill` a light `textColor` and `stroke`.

The older `color` still sets outline and text together; `stroke` and `textColor` override it. A color holding `url(` or `;`, or a number that is not positive, is ignored. A participant's style also covers its lifeline and activation bars. Mermaid `style` lines are not read.

## Mermaid text

`renderMermaid(text, options?)` returns a string, `drawMermaid(target, { text, ...options })` draws it, and `parseMermaid(text)` returns `{ type: "diagram" | "sequence", options }` to edit before rendering.

```js
drawMermaid("#flow", {
  text: `graph LR
    a([Start]) -->|go| b{Ok?}
    subgraph sys [System]
      b -.-> c[(DB)]
    end`,
});
```

The options are `color`, `title`, `animate`, `roughness`, `seed`, `pen`, `dots` and `shade` (not used by sequences). Only this part of Mermaid is read:

- `flowchart` or `graph` with `TD`, `TB` or `LR`. Nodes `id`, `id[text]`, `id(text)`, `id([text])`, `id{text}`, `id[(text)]`, with quoted text and `<br/>`. Links `-->`, `---`, `-.->`, `<-->`, with `|label|`, also chained. `subgraph id [title]` … `end`, one level.
- `sequenceDiagram`: `participant` or `actor`, `as`; `->>`, `-->>`, `->`, `-->` with `+` / `-`; `Note over A,B: text`; `loop`, `alt`, `else`, `opt` … `end`. Every message has an arrowhead, and an actor is drawn as a box.
- `erDiagram`: `A ||--o{ B : label` (`..` is dashed) and `A {` … `}` blocks with one attribute per line.
- `classDiagram`: `class A {` … `}` blocks, `A : member`, and `<|--`, `*--`, `o--`, `-->`, `..>`, `--`, with `: label`. `*--` and `o--` get the same diamond.

`%%` comments, blank lines and a trailing `;` are ignored. Any other line throws `Error("Mermaid line N: <line>")`, and so does a `;` between two statements.

The message holds the input line as typed, so show it with `textContent`, never `innerHTML`. In React, `<GlyphedMermaid>` throws on bad input: wrap it in an error boundary if people type the text.

## More annotations

```js
annotate("#typo", { type: "wavy", color: "#d33" });
annotate("#price", { type: "arrow", note: "new!", side: "right" }); // or left, top, bottom
annotate("#task", { type: "check", color: "green" });
annotate("#old", { type: "scribble" });
```

Arrows, notes and checks sit outside the element and take no layout space, so leave room.

## Animation controls

```js
const stop = write("#hello", "Hello!", { speed: 1.5, onFinish: (el) => console.log("done", el) });
const drawing = controls(document.querySelector("#hello"));
drawing.pause();
drawing.resume();
drawing.replay();
await drawing.finished; // resolves at once if nothing is drawing yet
stop(); // disconnects the scroll observer
```

## Pen styles

`pen` is `"pen"` (default), `"marker"`, `"pencil"` or `"chalk"`, on text, icons, charts, diagrams and annotations.

```js
renderText("Chalk talk", { pen: "chalk", strokeWidth: 2.5 });
```

## 3D

Hand-drawn solids (`cube`, `sphere`, `cylinder`, `cone`, `pyramid`) and 3D bar charts. Drag to turn, or use the arrow keys.

```js
import { drawSolid, drawBarChart3D } from "glyphed.js";

const stop = drawSolid("#shape", { shape: "cube", spin: 30 }); // degrees per second
drawBarChart3D("#sales", { data: [{ label: "Mon", value: 12 }, { label: "Tue", value: 19 }] });
```

`renderSolid()` and `renderBarChart3D()` return SVG strings. Options: `turn`, `tilt`, `size` (or `width` and `height` for the chart), `color`, `pen`, `roughness`, `seed`, `animate`. Hidden faces are filled with `--hw-paper` (default white), so set it to your background color.

## Shading

`shade: "hatch" | "cross" | "solid"` colors in icons, 3D shapes, 3D bar charts and diagram nodes. On 3D shapes, sides turned from the light are shaded darker. Charts use `fill` for the same three styles. Shading is off unless you ask for it.

```js
drawSolid("#ball", { shape: "sphere", shade: "hatch" });
drawIcon("#love", heart, { shade: "solid", color: "#c63d24" });
drawChart("#stats", { type: "bar", data, fill: "cross" });
```

## Light and shadow

On 3D shapes and 3D bar charts the shading follows the light: a face gets darker the further it turns away (Lambert's cosine law), and `shadow: true` casts its shadow on the ground.

```js
drawSolid("#ball", { shape: "sphere", shade: "solid", shadow: true, follow: true }); // light follows the pointer
renderSolid({ shape: "cube", shade: "hatch", shadow: true, light: [1, 1, 0.5] });   // [right, up, towards you]
```

To let people choose where the light comes from, give any element as a `lamp`. It becomes draggable, stays where it is dropped, and can be shared:

```js
drawSolid("#ball", { shape: "sphere", shade: "solid", shadow: true, lamp: "#sun" });
```

Control the cast shadow with `shadowDarkness` (0 to 1, default 0.3), `shadowSoftness` (0 hard, default, to 1) and `shadowColor`.

The lamp is only a design tool if you want it to be: read the position with `onLight`, then pass it as `light` and remove the lamp. To keep a lamp working but unseen, use `opacity: 0` with `pointer-events: none` (not `display: none`, and `visibility: hidden` will not hide a glyphed drawing).

```js
drawSolid("#ball", { shape: "sphere", shade: "solid", shadow: true, lamp: "#sun", onLight: console.log });
drawSolid("#ball", { shape: "sphere", shade: "solid", shadow: true, light: [-1.2, 0.8, 0.6], shadowDarkness: 0.6, shadowSoftness: 0.5 });
```

Flat drawings (icons, 2D charts, diagrams) are not lit.

## Editing a shape

`dimensions: { width, height, depth }` stretches a solid; `cube` and `sphere` ignore it and keep their proportions (change `size`), so use `cuboid` for unequal sides. `color`, `faceColor`, `shadeColor` and `shadowColor` set its colors, `strokeWidth` the line thickness, and `edges: "round" | "square" | "pointed"` how lines end and turn corners.

`corners: "round" | "squircle"` with `cornerRadius` (0 to 1) rounds every solid (a sphere has no corners) and 3D bars. The squircle eases into the curve, like an app icon.

## Export

Save a drawing as a standalone SVG or an animated GIF (browser only).

```js
import { toSVG, toGIF } from "glyphed.js";

const el = document.querySelector("#note");
const svg = new Blob([toSVG(el)], { type: "image/svg+xml" });
const gif = await toGIF(el, { scale: 2 }); // fps 20, white background by default
```

Only glyphed.js drawings are exported, not ordinary HTML text or CSS around them.

## React

```bash
npm install glyphed.js react
```

```tsx
import { Glyphed, GlyphedAnnotation, GlyphedChart, GlyphedDiagram, GlyphedIcon, GlyphedMermaid, GlyphedSequence } from "glyphed.js/react";
import { icons } from "glyphed.js/icons";

<Glyphed as="h1" text="Hello :heart:" icons={icons} pen="marker" speed={2} />
<GlyphedIcon icon={icons.rocket} size={48} />
<GlyphedChart type="bar" data={[{ label: "Mon", value: 3 }]} />
<GlyphedDiagram nodes={[{ id: "a", label: "Draft" }, { id: "b", label: "Ship" }]} edges={[{ from: "a", to: "b" }]} />
<GlyphedSequence participants={[{ id: "a", label: "Ann" }, { id: "b", label: "Bo" }]} steps={[{ from: "a", to: "b", label: "hi" }]} />
<GlyphedMermaid text={"graph LR\n  a --> b"} />
<p>This is <GlyphedAnnotation type="circle">important</GlyphedAnnotation>.</p>
```

A drawing is redrawn only when a prop's value changes. React 18 and 19.

## Copying text

With `copyable` on (the default), each word carries a transparent `<span class="hw-copy">` holding the real characters, stretched over the drawn word. Selecting the handwriting highlights it like text, and copying gives the original string, spaces and line breaks included. Each copyable render also includes one small `<style>` rule so selected copy text stays invisible under a translucent highlight; override it with your own `.hw-copy::selection` rule.

The copy layer is sized for words at their natural 24px height. If your CSS scales the word svgs (e.g. `height: 1em`), scale the copy layer by the same factor so the highlight lines up:

```css
.big .hw-word { height: 1em; width: auto; }
.big .hw-copy { zoom: 2.667; } /* 64px font-size ÷ 24px word height */
```

Keep `.hw-sentence` and `.hw-token` inline (not flex or grid): browsers add line breaks between flex items when copying.

## Accessibility

- With `prefers-reduced-motion: reduce`, drawings appear at once instead of drawing in.
- The outer `hw-sentence` span carries `aria-label="<original text>"` (HTML-escaped), so screen readers announce the real text rather than trying to parse decorative SVG paths.
- Every `hw-word` SVG has `aria-hidden="true"`, removing the decorative glyph paths from the accessibility tree.

## Glyph coverage

| Set         | Characters              |
| ----------- | ----------------------- |
| Lowercase   | `a`–`z`                 |
| Uppercase   | `A`–`Z`                 |
| Digits      | `0`–`9`                 |
| Punctuation | `.` `,` `!` `?` `'` `-` `&` `(` `)` `—` `"` `` ` `` `{` `}` `[` `]` `*` `=` `+` `@` `:` `;` `#` `$` `%` `€` `/` `\` `<` `>` `^` `_` `\|` `~` |
| European    | `ß` `ẞ` `ø` `Ø` `æ` `œ` `¿` `¡` `«` `»` `„` `“` `”` `‘` `’` `–` `…`, plus accented letters such as `ä` `é` `ñ` `ç` `å` `č` |
| Greek       | modern alphabet including `ς`, tonos and dialytika (no polytonic) |
| Polish      | `ą` `ć` `ę` `ł` `ń` `ó` `ś` `ź` `ż` and capitals |
| Digits      | Arabic-Indic `٠`–`٩`, Persian `۰`–`۹`, `٪` |
| Cyrillic    | `а`–`я`, `А`–`Я`, `ё`, `Ё` |
| Arabic      | all letters with their joined shapes, lam-alef, short vowels, `،` `؛` `؟` |

Characters outside this set (other punctuation, whitespace beyond the plain space used to split words, other scripts such as Hebrew, emoji) are silently skipped — they contribute no path and no width. Unsupported _uppercase_ input falls back to the lowercase glyph if one exists (e.g. an accidental extra capital); punctuation is matched exactly, with no case folding.

## Project structure

```
src/
  index.ts                     — write(), public exports
  renderer.ts                  — renderText(), animateWriting(), inline icons
  observer.ts                  — attach(), IntersectionObserver wiring
  icon.ts                      — renderIcon(), drawIcon()
  annotate.ts                  — annotate(), renderAnnotation()
  chart.ts                     — renderChart(), drawChart(), renderSparkline()
  engine/
    stroke.ts                  — the one stroke markup builder, jitter, animation timing
    shapes.ts                  — clean geometry (line, curve, arc, ellipse, rect, star, hatch…)
    sketch.ts                  — turns clean geometry into a hand-drawn stroke
    random.ts                  — Math.random or a seeded generator
  icons/
    index.ts                   — named exports + `icons` map (the `glyphed.js/icons` entry)
    arrows.ts, interface.ts, objects.ts,
    media.ts, tech.ts, nature.ts, things.ts — icon definitions
  glyphs/
    types.ts                   — GlyphEntry / GlyphDatabase types
    glyphs.ts                  — aggregates every glyph table into one lookup
    rounded.ts                 — a–z, A–Z, 0–9
    punctuation.ts, latin-extra.ts, cyrillic.ts, greek.ts, arabic.ts, arabic-digits.ts
    accents.ts                 — builds é, ü, ł … from the letters
  hands.ts, learned.ts         — how a pen strays from the clean drawing
```

Each table row is `"char": [width, path]`: one monoline SVG path drawn within a 24-unit-tall box, using `M`, `L` and `C` with absolute "x y" pairs.

## Development

```bash
npm run build      # tsc — compiles src/ to dist/ (ESM + .d.ts)
npm run typecheck  # tsc --noEmit
npm test
```

`npm test` builds and runs the checks in `test/`. There is no lint script yet.

## Themes

`chalkboard`, `notebook` and `blueprint` set the paper, ink and ruled lines of an element. Pass the theme's pen to whatever you draw inside it.

```js
import { applyTheme, themes, write, drawChart } from "glyphed.js";

const undo = applyTheme("#board", "chalkboard");
const { pen, colors } = themes.chalkboard;

write("#title", "Today's lesson", { pen });
drawChart("#marks", { type: "bar", pen, data: [{ label: "Mon", value: 9, color: colors[0] }] });
```

## Body fonts

For long text, use one of our own handwriting fonts instead of drawn letters: `"Penlet"` (neat, the default), `"Wispnib"`, `"Muddlenib"`, `"Tiltwind"`, `"Lankytop"`, `"Puddlo"`, `"Thudmark"` or `"Abgadhoz"` (Arabic first). The fonts ship with the package, made from the library's own letters, and load only when you first call it. No outside font service is used.

```js
import { applyFont } from "glyphed.js";

applyFont("article", "Penlet");
```

In React, `<GlyphedBody font="Wispnib">…</GlyphedBody>` (from `glyphed.js/react`) does the same and undoes it on unmount. Each theme suggests one as `themes[name].font`; `applyTheme` does not load it.

The fonts cover Latin (with accents), Russian Cyrillic, Greek, joined Arabic with vowel marks, and Latin, Arabic and Persian digits. Abgadhoz covers Arabic and English only.

## License

[PolyForm Shield 1.0.0](LICENSE). Source-available, not open source. You may use glyphed.js for any purpose, including commercial websites and apps, except to provide a product that competes with glyphed.js or with a product its author provides using it.

Versions up to 2.0.1 were released under the ISC license and stay under it.
