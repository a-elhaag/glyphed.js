/** Ready-made sheets to draw on: paper, ink, ruled lines, a pen and matching colours. */
import type { Pen } from "./engine/stroke.js";
import type { BodyFont } from "./fonts.js";

export type ThemeName = "chalkboard" | "notebook" | "blueprint";

export interface Theme {
  /** Pass to `write()` and the `draw*` functions: a pen is drawn, not styled, so CSS can't set it. */
  pen: Pen;
  ink: string;
  paper: string;
  /** Suggested body font. Not applied or loaded for you: pass it to `applyFont()`. */
  font: BodyFont;
  /** Series colours that read well on this paper, for charts and annotations. */
  colors: string[];
  lines: { color: string; gap: number; columns?: boolean };
}

export const themes: Record<ThemeName, Theme> = {
  chalkboard: { pen: "chalk", ink: "#efece2", paper: "#24362f", font: "Kalam", colors: ["#a6caf2", "#f4a595", "#b7dba6", "#f2d27a"], lines: { color: "rgba(255,255,255,0.07)", gap: 48 } },
  notebook: { pen: "pen", ink: "#2b2a28", paper: "#f7f3ea", font: "Caveat", colors: ["#3f66a8", "#b4493a", "#4f7d45", "#a8760a"], lines: { color: "rgba(63,102,168,0.28)", gap: 32 } },
  blueprint: { pen: "pen", ink: "#eef3ff", paper: "#2f4a73", font: "Patrick Hand", colors: ["#ffd166", "#9ee6ff", "#c3f0b0", "#ffb3a7"], lines: { color: "rgba(255,255,255,0.16)", gap: 32, columns: true } },
};

/** One square of the paper. Lines bow a little, differently each time, and meet themselves at the edges. */
function tile({ color, gap, columns }: Theme["lines"]): string {
  const bow = () => (gap / 2 + (Math.random() - 0.5) * 2).toFixed(1);
  const middle = gap / 2;
  const d = `M0 ${middle}Q${middle} ${bow()} ${gap} ${middle}` + (columns ? `M${middle} 0Q${bow()} ${middle} ${middle} ${gap}` : "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${gap}" height="${gap}"><path d="${d}" fill="none" stroke="${color}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Turns `target` into a themed sheet: everything drawn inside takes its ink and paper.
 * Returns a cleanup that puts the element's own style back.
 */
export function applyTheme(target: HTMLElement | string, name: ThemeName): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  const theme = themes[name];
  if (!el || !theme) return () => {};

  const before = el.getAttribute("style");
  el.style.setProperty("--hw-color", theme.ink);
  el.style.setProperty("--hw-paper", theme.paper);
  el.style.color = theme.ink;
  el.style.backgroundColor = theme.paper;
  el.style.backgroundImage = tile(theme.lines);
  return () => (before === null ? el.removeAttribute("style") : el.setAttribute("style", before));
}
