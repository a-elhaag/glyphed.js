/** Our own handwriting fonts, made from the library's letters, for body text where drawing every letter live would be too much. */
export type BodyFont = "Penlet" | "Wispnib" | "Muddlenib" | "Tiltwind" | "Lankytop" | "Puddlo" | "Thudmark" | "Abgadhoz";

// each path is written out so that bundlers can find the file and copy it
const FILES: Record<BodyFont, () => URL> = {
  Penlet: () => new URL("../fonts/Penlet.woff2", import.meta.url),
  Wispnib: () => new URL("../fonts/Wispnib.woff2", import.meta.url),
  Muddlenib: () => new URL("../fonts/Muddlenib.woff2", import.meta.url),
  Tiltwind: () => new URL("../fonts/Tiltwind.woff2", import.meta.url),
  Lankytop: () => new URL("../fonts/Lankytop.woff2", import.meta.url),
  Puddlo: () => new URL("../fonts/Puddlo.woff2", import.meta.url),
  Thudmark: () => new URL("../fonts/Thudmark.woff2", import.meta.url),
  Abgadhoz: () => new URL("../fonts/Abgadhoz.woff2", import.meta.url),
};

export const bodyFonts = Object.keys(FILES) as BodyFont[];

// names these fonts had in 5.0 and 5.1; they still work
const RENAMED: Record<string, BodyFont> = { Inkling: "Penlet", Quillow: "Wispnib", Scribbloo: "Muddlenib", Plumpkin: "Puddlo" };

/** Where a font file is. jsDelivr's `+esm` build sits at the package root, not in `dist/`. */
export function fontURL(name: BodyFont, from: string = import.meta.url): string {
  return from.endsWith("+esm") ? new URL(`fonts/${name}.woff2`, from).href : FILES[name]().href;
}

/**
 * Sets `target` in one of the handwriting fonts, loading its file the first time (opt-in: nothing is requested
 * until this is called). Latin, Cyrillic, Greek and Arabic (Abgadhoz: Arabic and English); other scripts keep the element's own font.
 * Returns a cleanup that puts the element's own font back.
 */
export function applyFont(target: HTMLElement | string, name: BodyFont = "Penlet"): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  name = RENAMED[name] ?? name;
  if (!el || !bodyFonts.includes(name)) return () => {};

  const id = `hw-font-${name.toLowerCase()}`;
  if (!document.getElementById(id)) {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `@font-face{font-family:"${name}";src:url("${fontURL(name)}") format("woff2");font-display:swap}`;
    document.head.appendChild(style);
  }
  const before = el.style.fontFamily;
  // The browser picks a font per character, so the element's own font goes before the generic one.
  el.style.fontFamily = [`"${name}"`, getComputedStyle(el).fontFamily, "cursive"].filter(Boolean).join(", ");
  return () => void (el.style.fontFamily = before);
}
