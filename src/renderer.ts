import { glyphs, type GlyphEntry } from "./glyphs/glyphs.js";
import { ARABIC_CHARS, draw, shape } from "./glyphs/arabic.js";
import type { Icon } from "./icons/types.js";
import { seeded, type Rng } from "./engine/random.js";
import { sketch } from "./engine/sketch.js";
import {
  DRAW_CLASS,
  STAGGER_MS,
  STROKE_CLASS,
  applyPen,
  type Pen,
  escapeAttr,
  escapeText,
  fmt,
  jitterTransform,
  randomJitter,
  strokePath,
} from "./engine/stroke.js";

const PUNCTUATION = new Set([".", ",", "!", "?", "'", "-"]);
export const LETTER_HEIGHT = 24;

/** Icons sit inside a line of text a touch taller than cap height: 24-unit grid scaled to ~20 units, 1 unit of side bearing. */
const INLINE_ICON_SCALE = 0.85;
const INLINE_ICON_BEARING = 1;
const INLINE_ICON_ADVANCE = 24 * INLINE_ICON_SCALE + INLINE_ICON_BEARING * 2;
const ICON_STROKE_STAGGER_MS = 45;
const SHORTCODE = /^:([a-z0-9-]+):/;
const HAS_ARABIC = new RegExp(`[${ARABIC_CHARS}]`);
/** A run of Arabic, including the spaces inside it, so several words keep their right-to-left order. */
const ARABIC_RUN = new RegExp(`([${ARABIC_CHARS}]+(?: +[${ARABIC_CHARS}]+)*)`);
const MIRRORED: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };

type Direction = "ltr" | "rtl";

/** Direction of the first letter, the same rule browsers use for `dir="auto"`. */
function direction(text: string, fallback: Direction): Direction {
  const letter = /\p{L}/u.exec(text)?.[0];
  return letter ? (/\p{Script=Arabic}/u.test(letter) ? "rtl" : "ltr") : fallback;
}

/** Tracks the last variant index picked per character so the same glyph never repeats back-to-back. */
const lastVariant = new Map<string, number>();

/** A repeatable hand for lettering: its own random numbers and its own memory of variants. */
export interface Hand {
  rng: Rng;
  last: Map<string, number>;
}

export const seededHand = (seed: number): Hand => ({ rng: seeded(seed), last: new Map() });

function pickVariant(char: string, entry: GlyphEntry, hand?: Hand): number {
  const rng = hand?.rng ?? Math.random;
  const last = hand?.last ?? lastVariant;
  const prev = last.get(char);
  if (entry.variants.length === 1) return 0;
  let index = Math.floor(rng() * entry.variants.length);
  while (index === prev) {
    index = Math.floor(rng() * entry.variants.length);
  }
  last.set(char, index);
  return index;
}

/** Own names only: `:constructor:` in someone's text is not an icon. */
const iconNamed = (icons: Record<string, Icon>, name: string) => (Object.prototype.hasOwnProperty.call(icons, name) ? icons[name] : undefined);

function splitText(text: string): string[] {
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

export interface LineLayout {
  /** Stroke <path> markup, positioned from x = 0. */
  paths: string;
  width: number;
  /** Number of marks (letters + icons) laid out; drives the stagger of whatever follows. */
  count: number;
}

export interface LineOptions {
  /** Stagger slot the first mark starts at (each slot is one letter's delay). */
  delayOffset?: number;
  animate?: boolean;
  icons?: Record<string, Icon>;
  dots?: boolean;
  /** Pen style (default "pen"). For "pencil" / "chalk", wrap the returned paths in `applyPen()`. */
  pen?: Pen;
  /** Pen width in glyph units (default 2). */
  strokeWidth?: number;
  /** Makes the letters repeatable. Default: a new hand every time. */
  hand?: Hand;
}

/**
 * Lays out a run of characters (spaces included) as positioned stroke paths.
 * `:name:` shortcodes become inline icons when `icons` has that name.
 */
export function layoutLine(text: string, options: LineOptions = {}): LineLayout {
  if (HAS_ARABIC.test(text)) return layoutMixed(text, options);
  const { delayOffset = 0, animate = true, icons, dots = false, pen, strokeWidth = 2 } = options;
  let x = 0;
  const paths: string[] = [];
  let index = 0;
  // NFC so a letter typed as base + combining accent still finds its glyph.
  const chars = [...text.normalize("NFC")];

  for (let i = 0; i < chars.length; i++) {
    const rawChar = chars[i];
    const delay = (delayOffset + index) * STAGGER_MS;

    if (rawChar === ":" && icons) {
      const match = SHORTCODE.exec(chars.slice(i, i + 40).join(""));
      const icon = match && iconNamed(icons, match[1]);
      if (icon) {
        paths.push(inlineIcon(icon, x, delay, options));
        x += INLINE_ICON_ADVANCE;
        index++;
        i += match[0].length - 1;
        continue;
      }
    }

    const char = PUNCTUATION.has(rawChar)
      ? rawChar
      : glyphs[rawChar]
        ? rawChar
        : rawChar.toLowerCase();
    const entry = glyphs[char];
    if (!entry) continue;

    const variantIndex = pickVariant(char, entry, options.hand);
    const d = entry.variants[variantIndex];
    const width = entry.variantWidths?.[variantIndex] ?? entry.width;

    if (d) {
      const transform = jitterTransform(x, 0, width / 2, LETTER_HEIGHT / 2, randomJitter(options.hand?.rng, 0.35));
      paths.push(strokePath({ d, transform, animate, delay, dots, pen, width: strokeWidth, className: "hw-letter" }));
    }

    x += width;
    index++;
  }

  return { paths: paths.join(""), width: x, count: index };
}

/** Arabic words are joined, so they wobble as one piece instead of letter by letter. */
function layoutArabic(text: string, options: LineOptions): LineLayout {
  const { delayOffset = 0, animate = true, dots = false, pen, strokeWidth: ink = 2 } = options;
  const letters = shape(text).map((l) => (l.char === " " ? { d: "", width: 7 } : draw(l, options.hand?.rng)));
  const width = letters.reduce((sum, l) => sum + (l?.width ?? 0), 0);
  let x = width;
  let count = 0;
  const paths: string[] = [];
  for (const letter of letters) {
    if (!letter) continue;
    x -= letter.width; // first letter sits furthest right
    if (letter.d) {
      const delay = (delayOffset + count) * STAGGER_MS;
      paths.push(strokePath({ d: letter.d, transform: `translate(${fmt(x)} 0)`, animate, delay, dots, pen, width: ink, className: "hw-letter" }));
    }
    count++;
  }
  const jitter = jitterTransform(0, 0, width / 2, LETTER_HEIGHT / 2, randomJitter(options.hand?.rng, 0.25));
  return { paths: `<g transform="${jitter}">${paths.join("")}</g>`, width, count };
}

/** Lays out each script run on its own, then places the runs in the line's reading direction. */
function layoutMixed(text: string, options: LineOptions): LineLayout {
  const rtl = direction(text, "ltr") === "rtl";
  let count = 0;
  const runs = text.split(ARABIC_RUN).filter(Boolean).map((run) => {
    const delayOffset = (options.delayOffset ?? 0) + count;
    const layout = HAS_ARABIC.test(run)
      ? layoutArabic(run, { ...options, delayOffset })
      : layoutLine(rtl ? [...run].map((c) => MIRRORED[c] ?? c).join("") : run, { ...options, delayOffset });
    count += layout.count;
    return layout;
  });
  let x = 0;
  const paths = (rtl ? [...runs].reverse() : runs).map((run) => {
    const placed = `<g transform="translate(${fmt(x)} 0)">${run.paths}</g>`;
    x += run.width;
    return placed;
  });
  return { paths: paths.join(""), width: x, count };
}

function inlineIcon(icon: Icon, x: number, delay: number, options: LineOptions): string {
  const { animate = true, dots = false, pen, strokeWidth = 2 } = options;
  const transform = jitterTransform(
    x + INLINE_ICON_BEARING,
    (LETTER_HEIGHT - 24 * INLINE_ICON_SCALE) / 2,
    12,
    12,
    randomJitter(options.hand?.rng, 0.5),
    INLINE_ICON_SCALE,
  );
  const strokes = icon.strokes
    .map((d, i) =>
      strokePath({
        d: sketch(d, options.hand?.rng),
        animate,
        dots,
        delay: delay + i * ICON_STROKE_STAGGER_MS,
        // Compensate for the scale so icon ink matches letter ink.
        width: strokeWidth / INLINE_ICON_SCALE,
        pen,
        className: "hw-icon-stroke",
      }),
    )
    .join("");
  return `<g transform="${transform}" class="hw-inline-icon">${strokes}</g>`;
}

interface WordOptions extends LineOptions {
  copyable: boolean;
  seed?: number;
  /** Direction of the box the word sits in; decides which side the copy layer is pulled back from. */
  dir?: Direction;
}

/** Monospace advance at the copy layer's 20px size; used to stretch the text across the drawn word. */
const COPY_FONT_PX = 20;
const COPY_CHAR_PX = COPY_FONT_PX * 0.6;

/**
 * Invisible real text laid over the drawn word (pulled back over the svg with a negative margin), so
 * selecting the handwriting highlights roughly the right area and copying gives the original characters.
 * Kept in normal inline flow on purpose: absolutely positioned, flex, or in-SVG text makes browsers
 * insert line breaks between words when copying. `overflow:hidden` puts its baseline at its bottom
 * edge, the same place an inline svg sits, so the two line up without extra rules.
 */
function copyLayer(text: string, width: number, dir: Direction = "ltr"): string {
  const length = [...text].length;
  if (!length || width <= 0) return "";
  const spacing = (width - length * COPY_CHAR_PX) / length;
  return (
    `<span class="hw-copy" aria-hidden="true" style="display:inline-block;width:${fmt(width)}px;height:${LETTER_HEIGHT}px;` +
    `margin-${dir === "rtl" ? "right" : "left"}:${fmt(-width)}px;overflow:hidden;color:transparent;white-space:pre;` +
    `font:${COPY_FONT_PX}px/${LETTER_HEIGHT}px monospace;letter-spacing:${fmt(spacing)}px">${escapeText(text)}</span>`
  );
}

function renderWord(word: string, options: WordOptions): { svg: string; letterCount: number } {
  const { paths, width, count } = layoutLine(word, options);
  // Heavier ink than the default can reach past the glyph box; don't clip it.
  const heavy = (options.pen && options.pen !== "pen") || (options.strokeWidth ?? 2) > 2;
  const svg =
    `<svg class="hw-word ${DRAW_CLASS}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${LETTER_HEIGHT}" ` +
    `viewBox="0 0 ${width} ${LETTER_HEIGHT}"${heavy ? ' style="overflow:visible"' : ""} aria-hidden="true">${applyPen(options.pen, paths, options.seed)}</svg>` +
    (options.copyable ? copyLayer(word, width, options.dir) : "");

  return { svg, letterCount: count };
}

function renderWhitespace(
  whitespace: string,
  options: WordOptions,
): { markup: string; letterCount: number } {
  const delayOffset = options.delayOffset ?? 0;
  let letterCount = 0;
  const markup: string[] = [];

  for (const chunk of whitespace.split(/(\r\n|\r|\n)/)) {
    if (!chunk) continue;
    if (/^(\r\n|\r|\n)$/.test(chunk)) {
      markup.push("<br />");
      continue;
    }

    const { svg, letterCount: count } = renderWord(chunk.replace(/\s/g, " "), {
      ...options,
      icons: undefined,
      delayOffset: delayOffset + letterCount,
    });
    markup.push(svg);
    letterCount += count;
  }

  return { markup: markup.join(""), letterCount };
}

/**
 * Browsers paint selected text in the selection color even when it's transparent, which would reveal
 * the plain copy text over the handwriting; a translucent highlight keeps the ink visible beneath.
 * `::selection` can't be set inline, so each copyable render
 * carries this one rule (low specificity via :where, so page CSS can override it).
 */
const COPY_STYLE = `<style>:where(.hw-copy)::selection{color:transparent;-webkit-text-fill-color:transparent;background:rgba(66,133,244,.3)}</style>`;

/** A word and the whitespace before it never wrap apart. Plain inline (not flex) so copied text has no stray line breaks. */
const TOKEN_OPEN = `<span class="hw-token" style="white-space:nowrap">`;

export interface RenderTextOptions {
  /** Draw letters in via stroke-dashoffset when the word scrolls into view (default true). Set false for static, fully-drawn output. */
  animate?: boolean;
  /**
   * Icons available as `:name:` shortcodes inside the text, e.g. `{ icons }` from `glyphed.js/icons`
   * or just the ones you use: `{ icons: { rocket, heart } }`. Unknown shortcodes render as plain text.
   */
  icons?: Record<string, Icon>;
  /**
   * Show a dot where each stroke will start before the pen reaches it (default false). Round pen
   * caps paint that dot on an undrawn stroke; off, every stroke stays hidden until its own turn.
   */
  dots?: boolean;
  /**
   * Put invisible real text over the handwriting so it can be selected and copied like normal
   * text (default true). Set false for purely decorative output.
   */
  copyable?: boolean;
  /** Pen style: "pen" (default), "marker", "pencil" or "chalk". */
  pen?: Pen;
  /** Line thickness in glyph units (default 2); pen styles scale it further. */
  strokeWidth?: number;
  /** Repeats the exact same lettering (e.g. to match server and client). Default: new every time. */
  seed?: number;
}

/**
 * Renders text as a sentence wrapper containing one <svg> per word.
 * When animate (default), each word's letters draw in via stroke-dashoffset once `.hw-visible`
 * is toggled on it — pass the result to observer.ts's `attach()` to trigger that on scroll.
 */
export function renderText(
  text: string,
  options: RenderTextOptions = {},
): string {
  const { animate = true, icons, dots = false, copyable = true, pen, strokeWidth, seed } = options;
  const parts = splitText(text);
  let delayOffset = 0;
  const markup: string[] = [];
  let pendingWhitespace = "";
  const base = direction(text, "ltr");
  /** Direction of the isolate we're inside: words that read the other way are grouped in their own. */
  let current = base;
  const shared = { animate, dots, copyable, pen, strokeWidth, seed, hand: seed === undefined ? undefined : seededHand(seed) };

  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      pendingWhitespace += part;
      continue;
    }

    const dir = direction(part, base);
    if (current !== base && dir === base) {
      markup.push("</span>");
      current = base;
    }
    const { markup: space, letterCount: spaceCount } = renderWhitespace(pendingWhitespace, { ...shared, delayOffset, dir: current });
    delayOffset += spaceCount;
    const opening = current === base && dir !== base;
    // The space before a group belongs outside it, or it would land on the group's far side.
    if (opening) {
      if (space) markup.push(`${TOKEN_OPEN}${space}</span>`);
      markup.push(`<span dir="${dir}">`);
      current = dir;
    }
    const { svg, letterCount } = renderWord(part, { ...shared, delayOffset, icons, dir: current });
    markup.push(`${TOKEN_OPEN}${opening ? "" : space}${svg}</span>`);
    pendingWhitespace = "";
    delayOffset += letterCount;
  }

  if (current !== base) markup.push("</span>");
  if (pendingWhitespace) {
    const { markup: space } = renderWhitespace(pendingWhitespace, { ...shared, delayOffset, dir: base });
    markup.push(`${TOKEN_OPEN}${space}</span>`);
  }

  const label = icons
    ? text.replace(/:([a-z0-9-]+):/g, (code, name: string) => (iconNamed(icons, name) ? name : code))
    : text;
  return `<span class="hw-sentence"${base === "rtl" ? ' dir="rtl"' : ""} aria-label="${escapeAttr(label)}">${copyable ? COPY_STYLE : ""}${markup.join("")}</span>`;
}

export interface PlayOptions {
  /** Playback speed multiplier for delays and strokes (default 1; 2 is twice as fast). */
  speed?: number;
}

export interface DrawingControls {
  /** Freezes the drawing; also holds anything inside `el` that hasn't started yet. */
  pause(): void;
  resume(): void;
  /** Draws everything inside `el` again from the start. */
  replay(): void;
  /** Resolves once the strokes drawing now have finished (immediately if none are). */
  readonly finished: Promise<void>;
}

/** The draw-in transitions currently in flight inside `el`, as Web Animations. */
function strokeAnimations(el: Element): Animation[] {
  return (el.getAnimations?.({ subtree: true }) ?? []).filter((a) =>
    (a.effect as KeyframeEffect | null)?.target?.classList.contains(STROKE_CLASS),
  );
}

/** Applies the speed and paused marks on `el` or an ancestor, so later draws and redraws keep them. */
function sync(el: Element): void {
  const speed = Number(el.closest?.("[data-hw-speed]")?.getAttribute("data-hw-speed")) || 1;
  const paused = el.closest?.("[data-hw-paused]");
  for (const animation of strokeAnimations(el)) {
    animation.playbackRate = speed;
    if (paused) animation.pause();
    else animation.play();
  }
}

async function settled(el: Element): Promise<void> {
  // Loop: replay() cancels the old animations and starts new ones.
  let running: Animation[];
  while ((running = strokeAnimations(el)).length) await Promise.allSettled(running.map((a) => a.finished));
}

/** Pause, resume, replay and await whatever glyphed.js drew inside `el`, without starting it. */
export function controls(el: Element): DrawingControls {
  return {
    pause() {
      el.setAttribute("data-hw-paused", "");
      sync(el);
    },
    resume() {
      el.removeAttribute("data-hw-paused");
      sync(el);
    },
    replay() {
      el.removeAttribute("data-hw-paused");
      const strokes = [...el.querySelectorAll<SVGPathElement>(`.${STROKE_CLASS}`)].filter((p) => p.style.strokeDasharray);
      // Toggle the property longhand only: the browser serializes the `transition` shorthand lossily
      // (it drops a 0s duration, so re-assigning it would turn the delay into the duration).
      const properties = strokes.map((p) => p.style.transitionProperty);
      strokes.forEach((path, i) => {
        path.style.transitionProperty = "none";
        path.style.strokeDashoffset = "1";
        if (properties[i].includes("visibility")) path.style.visibility = "hidden";
      });
      el.getBoundingClientRect(); // flush, so the reset doesn't transition
      strokes.forEach((path, i) => (path.style.transitionProperty = properties[i]));
      animateWriting(el);
    },
    get finished() {
      return settled(el);
    },
  };
}

/**
 * Starts the draw-in transition for everything glyphed.js drew inside `el` — words, icons,
 * annotations, charts: adds `hw-visible` and sets each stroke's `stroke-dashoffset` to `0`.
 * Returns controls for the drawing.
 */
export function animateWriting(el: Element, options: PlayOptions = {}): DrawingControls {
  if (options.speed) el.setAttribute("data-hw-speed", String(options.speed));
  el.classList.add("hw-visible");
  el.getBoundingClientRect?.(); // flush, so markup inserted this tick still transitions
  const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  for (const path of el.querySelectorAll<SVGPathElement>(`.${STROKE_CLASS}`)) {
    // Reduced motion: drop the inline transition (and its delay) so the drawing just appears.
    if (still) path.style.transition = "none";
    path.style.strokeDashoffset = "0";
    // Hidden strokes (dots: false) become visible exactly when their own delay starts.
    path.style.visibility = "visible";
  }
  sync(el);
  return controls(el);
}
