/** Browser-only export of a finished drawing: `toSVG()` for a standalone file, `toGIF()` for the draw-in. */
import { DRAW_CLASS, STROKE_CLASS, escapeAttr, fmt } from "./engine/stroke.js";

/** Air around the ink, in px. */
const PAD = 4;
/** How long a GIF rests on the finished drawing before looping. */
const HOLD_MS = 2000;
const DRAWINGS = `svg.${DRAW_CLASS}`;

export interface GifOptions {
  /** Frames per second (default 20; GIF viewers don't go much past 50). */
  fps?: number;
  /** Pixels per CSS pixel (default 1; 2 for sharp output). */
  scale?: number;
  /** Color behind the ink (default "#fff"). */
  background?: string;
}

interface Stroke {
  path: SVGPathElement;
  delay: number;
  /** 0 for a stroke that doesn't animate. */
  duration: number;
  /** Stays invisible until its delay (the `dots: false` default). */
  hides: boolean;
}

/** Where on screen the shape that clips `group` is; getBoundingClientRect() is empty inside a <clipPath>. */
function clipBounds(svg: Element, group: SVGGraphicsElement) {
  const id = /#([\w-]+)/.exec(group.getAttribute("clip-path") ?? "")?.[1];
  const box = svg.querySelector<SVGGraphicsElement>(`[id="${id}"] path`)?.getBBox();
  const m = group.getScreenCTM();
  if (!box || !m) return;
  const corners = [box.x, box.x + box.width].flatMap((x) => [box.y, box.y + box.height].map((y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]));
  const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

/** A stroke's draw-in times in ms, read from its inline transition. */
function timing(path: SVGPathElement) {
  const { style } = path;
  const properties = style.transitionProperty.split(", ");
  const at = style.strokeDasharray ? properties.indexOf("stroke-dashoffset") : -1;
  const ms = (list: string) => {
    const value = list.split(", ")[at] ?? "0s";
    return parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  };
  const speed = Number(path.closest("[data-hw-speed]")?.getAttribute("data-hw-speed")) || 1;
  return {
    delay: at < 0 ? 0 : ms(style.transitionDelay) / speed,
    duration: at < 0 ? 0 : ms(style.transitionDuration) / speed,
    hides: properties.includes("visibility"),
  };
}

/** One standalone <svg> holding every drawing inside `el`, placed as it sits on screen. */
function compose(el: Element) {
  const live = el.matches(DRAWINGS) ? [el] : [...el.querySelectorAll(DRAWINGS)];
  if (!live.length) throw new Error("glyphed.js: nothing drawn inside this element");
  // Highlights sit behind the words (z-index:-1), so they have to be painted first.
  const depth = (svg: Element) => Number((svg as SVGElement).style.zIndex) || 0;
  live.sort((a, b) => depth(a) - depth(b));

  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const fit = (r: Pick<DOMRect, "left" | "top" | "right" | "bottom">) => {
    [x0, y0, x1, y1] = [Math.min(x0, r.left), Math.min(y0, r.top), Math.max(x1, r.right), Math.max(y1, r.bottom)];
  };

  const strokes: Stroke[] = [];
  const parts = live.map((svg) => {
    const rect = svg.getBoundingClientRect();
    fit(rect);
    const copy = svg.cloneNode(true) as SVGSVGElement;
    for (const style of copy.querySelectorAll("style")) style.remove();
    const originals = svg.querySelectorAll("path");
    copy.querySelectorAll("path").forEach((path, i) => {
      const original = originals[i];
      if (!original.classList.contains(STROKE_CLASS)) {
        // The paper behind a solid's faces is a variable too.
        if (original.getAttribute("fill")?.includes("var(")) path.setAttribute("fill", getComputedStyle(original).fill);
        return;
      }
      // Ink can overflow its svg (diagrams, heavy pens, shadows). Hatching's own box is bigger than what shows,
      // so there the shape it is clipped to is measured instead.
      const clipped = original.closest<SVGGraphicsElement>("[clip-path]");
      fit(clipped ? clipBounds(svg, clipped) ?? rect : original.getBoundingClientRect());
      // Resolves var(--hw-color), currentColor and page CSS, none of which travel with the file.
      const computed = getComputedStyle(original);
      for (const name of ["fill", "stroke", "stroke-width", "stroke-opacity"]) path.setAttribute(name, computed.getPropertyValue(name));
      const times = timing(original);
      path.removeAttribute("style");
      strokes.push({ path, ...times });
    });
    return { copy, rect, blend: (svg as SVGElement).style.mixBlendMode };
  });

  const width = Math.ceil(x1 - x0) + PAD * 2;
  const height = Math.ceil(y1 - y0) + PAD * 2;
  for (const { copy, rect, blend } of parts) {
    copy.setAttribute("x", fmt(rect.left - x0 + PAD));
    copy.setAttribute("y", fmt(rect.top - y0 + PAD));
    copy.setAttribute("width", fmt(rect.width));
    copy.setAttribute("height", fmt(rect.height));
    copy.setAttribute("style", `overflow:visible${blend ? `;mix-blend-mode:${blend}` : ""}`);
  }

  const serializer = new XMLSerializer();
  const toString = (scale = 1, background?: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}">` +
    (background ? `<rect width="100%" height="100%" fill="${escapeAttr(background)}" />` : "") +
    `${parts.map((p) => serializer.serializeToString(p.copy)).join("")}</svg>`;

  return { width, height, strokes, toString };
}

/**
 * The finished drawing inside `el` as a standalone SVG file: words, icons, annotations, charts and
 * diagrams, with colors resolved. HTML around them (real text, the copy layer) is not included.
 */
export function toSVG(el: Element): string {
  return compose(el).toString();
}

/** CSS `ease`, i.e. cubic-bezier(.25, .1, .25, 1), solved for x by bisection. */
function ease(x: number): number {
  const at = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (at(mid, 0.25, 0.25) < x) low = mid;
    else high = mid;
  }
  return at(low, 0.1, 1);
}

/** Puts every copied stroke where the draw-in has it `t` ms after it starts. */
function pose(strokes: Stroke[], t: number): void {
  for (const { path, delay, duration, hides } of strokes) {
    if (t >= delay + duration) path.removeAttribute("style");
    else if (t < delay && hides) path.setAttribute("style", "visibility:hidden");
    else {
      const progress = Math.max(0, (t - delay) / duration);
      path.setAttribute("style", `stroke-dasharray:1;stroke-dashoffset:${(1 - ease(progress)).toFixed(4)}`);
    }
  }
}

/**
 * Holds the drawing inside `el` as it is `ms` after the draw-in starts, for scrubbing. Returns how long the
 * whole draw-in takes, in ms. `controls(el).replay()` plays it again from the start.
 */
export function seek(el: Element, ms: number): number {
  const strokes = [...el.querySelectorAll<SVGPathElement>(`.${STROKE_CLASS}`)]
    .filter((path) => path.style.strokeDasharray)
    .map((path) => ({ path, property: path.style.transitionProperty, ...timing(path) }));
  // With the property off, the new values apply at once; the timing stays for replay() and export.
  for (const { path, delay, duration, hides } of strokes) {
    path.style.transitionProperty = "none";
    const progress = ms >= delay + duration ? 1 : ms <= delay ? 0 : (ms - delay) / duration;
    path.style.strokeDashoffset = String(progress === 1 ? 0 : Number((1 - ease(progress)).toFixed(4)));
    path.style.visibility = hides && ms < delay ? "hidden" : "visible";
  }
  el.getBoundingClientRect(); // flush, so nothing transitions when the property returns
  for (const { path, property } of strokes) path.style.transitionProperty = property;
  return strokes.reduce((end, s) => Math.max(end, s.delay + s.duration), 0);
}

/** Records the draw-in of everything inside `el` as a looping GIF, without touching what's on screen. */
export async function toGIF(el: Element, options: GifOptions = {}): Promise<Blob> {
  const { fps = 20, scale = 1, background = "#fff" } = options;
  const drawing = compose(el);
  const canvas = document.createElement("canvas");
  const width = (canvas.width = Math.round(drawing.width * scale));
  const height = (canvas.height = Math.round(drawing.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const image = new Image();
  const raster = async (t: number) => {
    pose(drawing.strokes, t);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing.toString(scale, background))}`;
    await image.decode();
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  };

  const total = drawing.strokes.reduce((end, s) => Math.max(end, s.delay + s.duration), 0);
  // The finished drawing has every color the animation passes through, so it supplies the palette.
  const last = await raster(total);
  const { palette, index } = quantize(last);
  const frames: GifFrame[] = [];
  const step = 1000 / fps;
  for (let t = 0; t < total; t += step) frames.push({ pixels: index(await raster(t)), delay: step });
  frames.push({ pixels: index(last), delay: HOLD_MS });
  return new Blob([encodeGif(width, height, palette, frames) as BlobPart], { type: "image/gif" });
}

/**
 * Up to 256 colors from RGBA pixels: the commonest first, skipping near-duplicates so a small splash of
 * another ink isn't crowded out by the shades of the main one.
 */
function quantize(rgba: Uint8ClampedArray) {
  const key = (data: Uint8ClampedArray, i: number) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
  const counts = new Map<number, number>();
  for (let i = 0; i < rgba.length; i += 4) counts.set(key(rgba, i), (counts.get(key(rgba, i)) ?? 0) + 1);
  const colors = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);

  const palette: number[] = [];
  const nearest = (color: number) => {
    let best = 0;
    let distance = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i];
      const d = ((p >> 16) - (color >> 16)) ** 2 + (((p >> 8) & 255) - ((color >> 8) & 255)) ** 2 + ((p & 255) - (color & 255)) ** 2;
      if (d < distance) [best, distance] = [i, d];
    }
    return { best, distance };
  };
  for (const apart of [1024, 64, 0]) {
    for (const color of colors) {
      if (palette.length === 256) break;
      if (nearest(color).distance > apart) palette.push(color);
    }
  }

  const cache = new Map<number, number>();
  const index = (data: Uint8ClampedArray) => {
    const pixels = new Uint8Array(data.length / 4);
    for (let i = 0; i < pixels.length; i++) {
      const color = key(data, i * 4);
      let found = cache.get(color);
      if (found === undefined) cache.set(color, (found = nearest(color).best));
      pixels[i] = found;
    }
    return pixels;
  };
  return { palette, index };
}

export interface GifFrame {
  /** One palette index per pixel, row by row. */
  pixels: Uint8Array;
  /** ms on screen. */
  delay: number;
}

/**
 * A looping GIF89a from indexed frames; `palette` holds up to 256 0xRRGGBB colors. Each frame stores
 * only the rectangle that changed, and unchanged frames just lengthen the one before.
 */
export function encodeGif(width: number, height: number, palette: number[], frames: GifFrame[]): Uint8Array {
  const bytes: number[] = [];
  const word = (n: number) => bytes.push(n & 255, (n >> 8) & 255);
  const ascii = (s: string) => bytes.push(...[...s].map((c) => c.charCodeAt(0)));

  ascii("GIF89a");
  word(width);
  word(height);
  bytes.push(0xf7, 0, 0); // a 256-color global palette
  for (let i = 0; i < 256; i++) bytes.push(((palette[i] ?? 0) >> 16) & 255, ((palette[i] ?? 0) >> 8) & 255, (palette[i] ?? 0) & 255);
  bytes.push(0x21, 0xff, 11);
  ascii("NETSCAPE2.0");
  bytes.push(3, 1, 0, 0, 0); // loop forever

  let previous: Uint8Array | undefined;
  let delayAt = 0;
  // GIF counts in centiseconds; rounding the running total keeps the overall timing right.
  let elapsed = 0;
  let written = 0;
  let pending = 0;
  for (const { pixels, delay } of frames) {
    elapsed += delay;
    const centiseconds = Math.round(elapsed / 10) - written;
    written += centiseconds;

    let [left, top, right, bottom] = previous ? [width, height, -1, -1] : [0, 0, width - 1, height - 1];
    if (previous) {
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i++) {
          if (pixels[i] === previous[i]) continue;
          [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
        }
      }
    }
    previous = pixels;
    if (right < 0) {
      pending += centiseconds;
      bytes[delayAt] = pending & 255;
      bytes[delayAt + 1] = (pending >> 8) & 255;
      continue;
    }

    const w = right - left + 1;
    const h = bottom - top + 1;
    const patch = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) patch.set(pixels.subarray((top + y) * width + left, (top + y) * width + left + w), y * w);

    bytes.push(0x21, 0xf9, 4, 0x04); // keep the previous frame underneath
    delayAt = bytes.length;
    pending = centiseconds;
    word(centiseconds);
    bytes.push(0, 0, 0x2c);
    word(left);
    word(top);
    word(w);
    word(h);
    bytes.push(0, 8); // no local palette; LZW minimum code size
    const data = lzw(patch);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      bytes.push(block.length, ...block);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return Uint8Array.from(bytes);
}

/** GIF's variable-width LZW over 8-bit indices. */
function lzw(pixels: Uint8Array): number[] {
  const CLEAR = 256;
  const END = 257;
  const out: number[] = [];
  const table = new Map<number, number>();
  let size = 9;
  let next = END + 1;
  let buffer = 0;
  let bits = 0;
  const emit = (code: number) => {
    buffer |= code << bits;
    for (bits += size; bits >= 8; bits -= 8, buffer >>>= 8) out.push(buffer & 255);
  };

  emit(CLEAR);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = (prefix << 8) | pixels[i];
    const code = table.get(key);
    if (code !== undefined) {
      prefix = code;
      continue;
    }
    emit(prefix);
    if (next === 4096) {
      emit(CLEAR);
      table.clear();
      size = 9;
      next = END + 1;
    } else {
      if (next >= 1 << size) size++;
      table.set(key, next++);
    }
    prefix = pixels[i];
  }
  emit(prefix);
  emit(END);
  if (bits) out.push(buffer & 255);
  return out;
}
