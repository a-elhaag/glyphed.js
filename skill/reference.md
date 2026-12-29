# glyphed.js 5.x reference

CDN: `https://cdn.jsdelivr.net/npm/glyphed.js@5/+esm`, icons at `.../glyphed.js@5/icons/+esm`, React at `.../glyphed.js@5/react/+esm`. npm: `glyphed.js`, `glyphed.js/icons`, `glyphed.js/react`. Licence PolyForm Shield 1.0.0.

Snippets assume `import * as G from ".../+esm"` names and `icons` from the icons entry.

`?` = optional. `[x]` = default.

## Shared options

- **Attach** (every `write` / `draw*` / `annotate`, and `attach(el, o)`): `root` [viewport], `rootMargin` ["0px"], `threshold` [0], `once` [true], `speed` [1], `onFinish(el)`.
- **Draw** (icons, annotations, charts, diagrams, sequence, Mermaid, 3D): `pen` ["pen"], `animate` [true], `roughness` [1; 0 clean, 2 loose], `seed` [random], `dots` [false, show start dots; not on 3D].
- `write` and `draw*` return a cleanup function. A selector that matches nothing does nothing.

## Text

`write(target, text, o)`, `renderText(text, o)` + `attach(el, o)`, `animateWriting(el, { speed })` (draw now).

| Option | Default | Meaning |
|---|---|---|
| `animate` | true | draw in on scroll |
| `hand` | "natural" | name, "random", or a `Hand` object |
| `pen` | "pen" | pen, marker, pencil, chalk |
| `seed` | random | repeat the lettering |
| `strokeWidth` | hand's weight | glyph units; letters are 24 tall |
| `icons` | none | enables `:name:` |
| `dots` | false | start dots |
| `copyable` | true | invisible selectable text on top |

`\n` in text is a line break. Ink is the CSS variable `--hw-color` [#000]; `--hw-paper` [#fff] fills 3D faces. To resize set `.hw-word { height; width:auto }` and scale `.hw-copy` with `zoom` (height / 24).

`Hand` fields (natural value): `lean` 0.05, `wide` 1, `tall` 1, `wobble` 2, `round` 1 (corner softness), `bounce` 0.45, `weight` 2, `uneven` 1 (gap irregularity; 0 regular). Others, as changes from natural: clean lean 0, wobble .2, round .5, bounce 0, weight 1.8, uneven 0; Penlet lean 0, wobble .8, bounce .1, weight 1.8, uneven .3; Wispnib lean .14, wide .88, tall 1.32, wobble 2.4, round .5, weight 1.5; Muddlenib lean .08, wide 1.1, tall 1.05, wobble 2.4, bounce .6, uneven 1.5; Tiltwind lean .28, tall 1.08, weight 1.8; Lankytop wide .86, tall 1.28, round .3, weight 1.8; Puddlo wide 1.3, tall .82, wobble .9, round 3.2, weight 2.9; Thudmark wide 1.08, tall .95, weight 3. Abgadhoz (needs 5.4) has its own Arabic and English letters (`letters: "Abgadhoz"`) and a flat pen (`nib: [long, short, degrees]`); weight 2.5.

Pens (width, opacity): pen 1x/1, marker 1.8x/.75, pencil .75x/.85 (grain), chalk 1.6x/.95 (grain). If you insert rendered markup yourself without `attach`, call `fitGrain(el)`.

```js
write("#a", "Hello :heart:\nsecond line", { icons, hand: { ...G.hands.Penlet, lean: -0.1 }, pen: "marker", speed: 1.5, onFinish: () => {} });
```

Animation: `controls(el)` gives `pause()`, `resume()`, `replay()`, `finished` (promise). `seek(el, ms)` holds that moment and returns the total ms. Letters start 60ms apart, 400ms each. Reduced motion shows everything at once.

```js
write("#b", "watch");
const c = G.controls(document.querySelector("#b"));
c.pause(); c.resume(); c.replay();
```

## Icons

`drawIcon(target, icon, o)`, `renderIcon(icon, o)`. Shared draw options plus: `viewBox` [0,0,24,24; `[x, y, width, height]`, any size], `size` [longest viewBox side, 24; px of the longest side], `fill` [none; `string | true`, opaque fill under closed shapes, `true` = `var(--hw-paper, #fff)`], `color` [--hw-color], `strokeWidth` [2], `shade` [none, closed shapes only], `hover` [false, motion on hover], `label` [none; without it aria-hidden], `delay` [0 ms].

Make one: `icon(name, strokes)`, strokes are path strings on a 24x24 grid (or the `viewBox` you give). Paths take every SVG command `M L H V C S Q T A Z`, absolute or relative. Helpers in `shapes`, each returning a path: `line(x1,y1,x2,y2)`, `dot(x,y)`, `poly(points, closed)`, `curve(points, closed, tension=1)`, `arc(cx,cy,rx,ry,a0,a1)`, `arcTo(...)` (no leading M), `ellipse(cx,cy,rx,ry,start=-150)`, `circle(cx,cy,r,start)`, `rect(x,y,w,h,r=0)`, `head(x,y,deg,size=4.5)`, `star(cx,cy,outer,inner,points=5)`, `rays(cx,cy,r1,r2,count,start=0)` (returns string[]), `hatch(x,y,w,h,gap=5,deg=45)`; `polar(cx,cy,rx,ry,deg)` returns a point. `sketch(d, rng = Math.random, { roughness: 1, overshoot: true })` wobbles any such path (any SVG command, absolute or relative). `strokePath({ d, ... })` returns one drawn `<path>` string (options: `animate` [true], `delay`, `duration`, `color`, `width` [2], `opacity`, `pen`, `transform`, `linecap`, `linejoin`, `className`, `dots`). `shade(path, [x, y, width, height], "hatch" | "cross" | "solid", options?)` returns pen shading clipped to the path (options: `rng` [Math.random], `color`, `animate` [true], `delay`, `duration`, `roughness`, `pen`, `dots`, `deg` [45], `gap` [4.5], `opacity`). Types `StrokeOptions`, `ShadeOptions`.

```js
G.drawIcon("#c", icons.bell, { size: 48, hover: true, label: "Alerts" });
G.drawIcon("#d", G.icon("target", [G.shapes.circle(12, 12, 9), G.shapes.dot(12, 12)]), { size: 64 });
```

Names (in `icons`, kebab-case; named exports are camelCase, e.g. `arrowRight`):
activity alert anchor apple arrow-down arrow-left arrow-right arrow-up arrow-up-right bag balloon bar-chart battery bell bike bluetooth bolt book bookmark briefcase brush bug bulb cake calendar camera campfire car cart cat check chevron-down chevron-left chevron-right chevron-up clipboard clock cloud code coffee coin compass copy cpu credit-card crown database diamond dice disc download droplet earth edit external-link eye fast-forward file film fish flag flame flower folder gift git-branch glasses globe headphones heart help home hourglass image info key keyboard laptop leaf lifebuoy link lock mail map medal menu message mic minus monitor moon mountain mouse music paperclip pause paw pencil phone pie-chart pin pizza plane planet play plug plus podcast power printer puzzle qr-code radio rain record refresh repeat rewind rocket ruler save scissors search send server settings shield shuffle skip-back skip-forward sliders smile snow snowflake sparkle sprout star stop store storm sun sunrise tablet tag target terminal thermometer thumbs-up trash tree trending-down trending-up trophy truck tv umbrella unlock upload user video volume volume-off wallet watch wifi wind x

## Annotations

`annotate(target, o)` returns `{ redraw(), remove() }`; `renderAnnotation(width, height, o)` returns svg (`annotationBleed` = 12).

`type` (required): underline, circle, box, highlight, strike, cross, bracket, wavy, arrow, check, scribble. Draw options plus `color` [--hw-color; highlight #ffd54a], `strokeWidth` [2; highlight: element height + padding], `padding` [4], `passes` [1; scribble 2], `note` (arrow only), `side` ["right"; left, right, top, bottom; check honours left only], `delay` [0], `duration` [by size, max 900].

```js
document.querySelector("#e").innerHTML = "<p>The <span>price</span></p>";
G.annotate("#e span", { type: "arrow", note: "new!", side: "right", color: "#c84b2a", delay: 500 });
```

## Charts

`drawChart(target, o)`, `renderChart(o)`. Draw options plus:

| Option | Default | Meaning |
|---|---|---|
| `type` | required | bar, line, area, scatter, pie, donut |
| `data` | required | `{ label, value?, x?, values?, color? }[]` |
| `width`, `height` | 360, 220 | px |
| `fill` | "none" | hatch, cross, solid: inside bars/slices, under lines (area too: unshaded unless set) |
| `color` | --hw-color | single-series bar, line, area, scatter |
| `colors` | `chartPalette` | series and slices; 6 colors |
| `series` | none | bar only: names; each datum gives `values` |
| `stacked` | false | stack series |
| `format` | 2 decimals | value to label text; drawable characters only |
| `title` | data summary | accessible name, not drawn |

Negative values draw as 0 except in scatter (needs `x` and `value`, other points are dropped). Slices or series past the palette fold into "Other". Marks have hover tooltips.

`renderSparkline(values, { width: 64, color, label, delay, pen, animate, roughness, seed, dots })` returns a string 24px tall: insert, then `attach(el)`.

```js
G.drawChart("#f", { type: "bar", fill: "hatch", series: ["Web", "App"], stacked: true, data: [{ label: "Q1", values: [3, 5] }] });
G.drawChart("#g", { type: "scatter", data: [{ label: "Ada", x: 1, value: 3 }, { label: "Lin", x: 4, value: 9 }] });
G.drawChart("#h", { type: "donut", data: [{ label: "A", value: 2 }, { label: "B", value: 1 }], format: (v) => v + "%" });
const s = document.querySelector("#i");
s.innerHTML = G.renderSparkline([3, 5, 4, 8], { label: "Rising" });
G.attach(s);
```

## Diagrams

`drawDiagram(target, o)`, `renderDiagram(o)`, `planDiagram(o)` (layout only: `{ nodes: Map<id,{x,y,w,h}>, groups, edges:[{from,to,points,label?,fromLabel?,toLabel?,gap?}] }`, x/y are centers).

Options (draw options plus): `nodes`, `edges`, `groups?: {id,label,nodes:string[], ...style}[]` (no nesting; first group wins), `direction` ["down" | "right"], `routing` ["curved" | "orthogonal"], `labelPosition` ["beside" | "on": label inside a broken line], `style` (defaults for all items), `shade`, `color` (ink), `title`.

**Node**: `id`, `label` (`\n` = new line), `shape` ["box"; ellipse, diamond, database, cloud, person, none, or `{ path, width, height }` with any SVG path command (M L H V C S Q T A Z, absolute or relative) from 0 to width/height; malformed throws], `icon` (above label), `rows: string[]` (table box for ER/class, shape ignored), `x`+`y` (pin center), `width`/`height` (minimum, 20-4000), `color`, `seed`, plus style.

**Edge**: `from`, `to` (equal = loop; unknown ids ignored), `label`, `line` ["solid"; dashed, dotted], `start` ["none"], `end` ["arrow"] (each none, arrow, triangle, diamond, circle), `fromLabel`, `toLabel`, `labelPosition`, `routing`, `seed`, plus style without fill.

**Style** (node, edge, group, participant, message, note, frame): `fill`, `fillStyle` ["solid"; hatch, cross], `stroke` ("none" hides), `strokeWidth` [2], `textColor`, `fontSize` [about 14; edges 11], `opacity` 0-1, `roughness` 0-10, `animate`. Give a dark `fill` a light `textColor` and `stroke`.

```js
G.drawDiagram("#j", {
  labelPosition: "on", routing: "orthogonal", style: { fontSize: 16 },
  nodes: [
    { id: "a", label: "User", shape: "person" },
    { id: "b", label: "API", icon: icons.server, fill: "#fde68a" },
    { id: "c", label: "Users", rows: ["id PK", "email"] },
  ],
  edges: [{ from: "a", to: "b", label: "calls" }, { from: "b", to: "c", line: "dashed", end: "diamond", fromLabel: "1", toLabel: "*" }],
  groups: [{ id: "g", label: "Cloud", nodes: ["b", "c"] }],
});
```

## Sequence

`drawSequence(target, o)`, `renderSequence(o)`. Draw options plus `participants: {id,label,color?, ...style}[]`, `steps`, `style`, `color`, `title`. No `shade`. Steps:

- message `{ from, to, label?, line?: "solid"|"dashed", activate?, deactivate?, ...line style }` (activate opens a bar on `to`, deactivate closes one on `from`; from = to loops)
- note `{ note, over: string[], ...style }`
- frame `{ frame: "loop"|"alt"|"opt", label?, steps, else?, elseLabel?, ...style }` (frames nest)

```js
G.drawSequence("#k", {
  participants: [{ id: "w", label: "Web" }, { id: "a", label: "API" }],
  steps: [
    { from: "w", to: "a", label: "log in", activate: true },
    { note: "check", over: ["a"] },
    { frame: "alt", label: "ok", steps: [{ from: "a", to: "w", label: "token", line: "dashed", deactivate: true }], else: [{ from: "a", to: "a", label: "count" }], elseLabel: "bad" },
  ],
});
```

## Mermaid

`drawMermaid(target, { text, color, title, shade, ...draw, ...attach })`, `renderMermaid(text, o)`, `parseMermaid(text)` gives `{ type: "diagram"|"sequence", options }` to edit (direction, style, routing) before rendering.

Read: `flowchart`/`graph` `TD|TB|LR` with `id`, `id[t]`, `id(t)`, `id([t])`, `id{t}`, `id[(t)]`, `id@{ shape: cloud|person|none, label: "t" }`, quotes, `<br/>`; links `-->`, `---`, `-.->`, `<-->`, `|label|`, chains; one level of `subgraph id [title] ... end`. `sequenceDiagram`: participant/actor, `as`, `->> -->> -> -->` with `+`/`-`, `Note over A,B: t`, loop/alt/else/opt/end. `erDiagram`: `A ||--o{ B : label`, `..` dashed, `A { type name }` blocks. `classDiagram`: `class A { }`, `A : member`, `<|-- *-- o-- --> ..> --`. `%%` comments ignored. Anything else throws `Error("Mermaid line N: ...")`.

```js
G.drawMermaid("#l", { text: "graph LR\n  a([Start]) -->|go| b{Ok?}\n  subgraph s [System]\n    b -.-> c[(DB)]\n  end" });
```

## 3D

`drawSolid(target, o)`, `renderSolid(o)`, `drawBarChart3D(target, o)`, `renderBarChart3D(o)`.

Solid: `shape` (cube, cuboid, sphere, cylinder, cone, pyramid), `dimensions? {width,height,depth}` (cube and sphere keep proportions; cuboid width 1.6), `size` [200].
3D bars: `data: {label,value,color?}[]`, `width` [360], `height` [240].

Both: `turn` [35], `tilt` [25], `corners` ["sharp"; round, squircle; not sphere], `cornerRadius` [0.5, 0-1], `color`, `faceColor` [--hw-paper], `strokeWidth` [2], `edges` ["round"; square, pointed], `shade` [none], `shadeColor`, `light` [[-0.5,0.6,0.62] = right, up, towards viewer], `shadow` [false], `shadowDarkness` [0.3], `shadowSoftness` [0], `shadowColor`, `title`, `pen`, `animate`, `roughness`, `seed`.

Interaction (draw only): `spin` [0 deg/s], `drag` [true; drag or arrow keys], `follow` [false; light follows pointer], `lamp` (element or selector that becomes a draggable light), `onLight(vec)`.

```js
G.drawSolid("#m", { shape: "cube", corners: "squircle", shade: "hatch", shadow: true, spin: 20 });
document.querySelector("#sun").textContent = "sun";
G.drawSolid("#n", { shape: "sphere", shade: "solid", shadow: true, lamp: "#sun", onLight: () => {} });
G.drawBarChart3D("#o", { data: [{ label: "Mon", value: 3 }, { label: "Tue", value: 7 }], shade: "cross" });
```

## Themes, fonts, export

`applyTheme(target, name)` returns an undo. `themes[name]` = `{ pen, ink, paper, font, colors, lines: {color,gap,columns?} }`: chalkboard (chalk, Muddlenib), notebook (pen, Wispnib), blueprint (pen, Penlet).

`applyFont(target, name = "Penlet")`: `"Penlet" | "Wispnib" | "Muddlenib" | "Tiltwind" | "Lankytop" | "Puddlo" | "Thudmark" | "Abgadhoz"` (`bodyFonts`), shipped in the package, for long text, returns an undo. Latin, accented, Cyrillic, Greek and Arabic (Arabic needs 5.3.1); Abgadhoz is Arabic and English only and needs 5.4.

`toSVG(el)` string; `toGIF(el, { fps: 20, scale: 1, background: "#fff" })` Promise of a Blob. Browser only; drawings only, not HTML text; throws if nothing is drawn.

```js
G.applyTheme("#p", "chalkboard");
G.write("#p", "lesson", { pen: G.themes.chalkboard.pen });
G.applyFont("#q", "Wispnib");
G.write("#r", "save", { animate: false });
const el = document.querySelector("#r");
const svg = G.toSVG(el);
const gif = await G.toGIF(el, { scale: 2 });
```

## React (18+)

Components take their draw function's options as props plus `as`, `className`, `style` (`Glyphed` needs `text`, `GlyphedIcon` `icon`, `GlyphedMermaid` `text`, `GlyphedAnnotation` `type` and children, `GlyphedBody` `font?` and children). `as` defaults to span; div for charts, diagrams, sequence, Mermaid and body. Redraws only when a prop value changes (functions compared by source text; use `key` to force). `GlyphedMermaid` throws on bad text: use an error boundary. No 3D or sparkline components: call `drawSolid` in an effect and return its cleanup.

```tsx
import { useEffect, useRef } from "react";
import { drawSolid } from "glyphed.js";
import { icons } from "glyphed.js/icons";
import { Glyphed, GlyphedIcon, GlyphedChart, GlyphedDiagram, GlyphedSequence, GlyphedMermaid, GlyphedAnnotation, GlyphedBody } from "glyphed.js/react";

function Solid() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => drawSolid(ref.current!, { shape: "cube", spin: 20 }), []);
  return <div ref={ref} />;
}

export default function Page() {
  return (
    <>
      <Glyphed as="h1" text="Hello :heart:" icons={icons} pen="marker" />
      <GlyphedIcon icon={icons.rocket} size={48} />
      <GlyphedChart type="bar" data={[{ label: "Mon", value: 3 }]} />
      <GlyphedDiagram nodes={[{ id: "a", label: "Draft" }, { id: "b", label: "Ship" }]} edges={[{ from: "a", to: "b" }]} />
      <GlyphedSequence participants={[{ id: "a", label: "Ann" }, { id: "b", label: "Bo" }]} steps={[{ from: "a", to: "b", label: "hi" }]} />
      <GlyphedMermaid text={"graph LR\n  a --> b"} />
      <p>This is <GlyphedAnnotation type="circle">important</GlyphedAnnotation>.</p>
      <GlyphedBody font="Wispnib">Long text.</GlyphedBody>
      <Solid />
    </>
  );
}
```

## Classes

`hw-sentence`, `hw-token`, `hw-word`, `hw-letter`, `hw-copy`, `hw-draw` (every drawing), `hw-visible`, `hw-stroke`, `hw-icon`, `hw-inline-icon`, `hw-annotation`, `hw-note`, `hw-chart`, `hw-sparkline`, `hw-diagram`, `hw-diagram-node|edge|group`, `hw-sequence`, `hw-seq-participant|lifeline|message|note|frame|activation`, `hw-solid`, `hw-shade`, `hw-fill`. Keep `.hw-sentence` and `.hw-token` inline so copying text stays clean.
