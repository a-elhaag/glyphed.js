/** Our own handwriting fonts, made from the library's letters, for body text where drawing every letter live would be too much. */
export type BodyFont = "Inkling" | "Quillow" | "Scribbloo" | "Tiltwind" | "Lankytop" | "Plumpkin" | "Thudmark";

// each path is written out so that bundlers can find the file and copy it
const FILES: Record<BodyFont, () => URL> = {
  Inkling: () => new URL("../fonts/Inkling.woff2", import.meta.url),
  Quillow: () => new URL("../fonts/Quillow.woff2", import.meta.url),
  Scribbloo: () => new URL("../fonts/Scribbloo.woff2", import.meta.url),
  Tiltwind: () => new URL("../fonts/Tiltwind.woff2", import.meta.url),
  Lankytop: () => new URL("../fonts/Lankytop.woff2", import.meta.url),
  Plumpkin: () => new URL("../fonts/Plumpkin.woff2", import.meta.url),
  Thudmark: () => new URL("../fonts/Thudmark.woff2", import.meta.url),
};

export const bodyFonts = Object.keys(FILES) as BodyFont[];

/** Where a font file is. jsDelivr's `+esm` build sits at the package root, not in `dist/`. */
export function fontURL(name: BodyFont, from: string = import.meta.url): string {
  return from.endsWith("+esm") ? new URL(`fonts/${name}.woff2`, from).href : FILES[name]().href;
}

/**
 * Sets `target` in one of the handwriting fonts, loading its file the first time (opt-in: nothing is requested
 * until this is called). Latin, Cyrillic and Greek; other scripts keep the element's own font.
 * Returns a cleanup that puts the element's own font back.
 */
export function applyFont(target: HTMLElement | string, name: BodyFont = "Inkling"): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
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
