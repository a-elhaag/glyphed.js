/** Handwriting fonts for body text, where drawing every letter live would be too much. All SIL OFL, served by Google Fonts. */
export type BodyFont = "Patrick Hand" | "Kalam" | "Caveat";

export const bodyFonts: BodyFont[] = ["Patrick Hand", "Kalam", "Caveat"];

/**
 * Sets `target` in a handwriting font, loading it from Google Fonts the first time (opt-in: nothing is requested
 * until this is called). Scripts the font lacks (all three lack Greek and Arabic) keep the element's own font.
 * Returns a cleanup that puts the element's own font back.
 */
export function applyFont(target: HTMLElement | string, name: BodyFont = "Patrick Hand"): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el || !bodyFonts.includes(name)) return () => {};

  const id = `hw-font-${name.replace(" ", "-").toLowerCase()}`;
  if (!document.getElementById(id)) {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${name.replace(" ", "+")}&display=swap`;
    document.head.appendChild(link);
  }
  const before = el.style.fontFamily;
  // The browser picks a font per character, so the element's own font goes before the generic one.
  el.style.fontFamily = [`"${name}"`, getComputedStyle(el).fontFamily, "cursive"].filter(Boolean).join(", ");
  return () => void (el.style.fontFamily = before);
}
