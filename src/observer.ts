import { animateWriting, controls, type PlayOptions } from "./renderer.js";
import { DRAW_CLASS, fitGrain } from "./engine/stroke.js";

export interface AttachOptions extends PlayOptions {
  root?: Element | null;
  rootMargin?: string;
  threshold?: number | number[];
  once?: boolean;
  /** Called with the container once everything in it has finished drawing. */
  onFinish?: (el: Element) => void;
}

/**
 * Wires an IntersectionObserver to a container so everything glyphed.js drew inside it (words, icons, annotations, charts)
 * animates in once scrolled into view. Returns a cleanup that disconnects the observer.
 */
export function attach(el: HTMLElement, options: AttachOptions = {}): () => void {
  const { once = true, speed, onFinish, ...observerOptions } = options;
  // On the container, so drawings swapped in later (annotation redraws) keep the speed.
  if (speed) el.setAttribute("data-hw-speed", String(speed));

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (entry.target.classList.contains(DRAW_CLASS)) animateWriting(entry.target);
      for (const drawing of entry.target.querySelectorAll(`.${DRAW_CLASS}`)) {
        animateWriting(drawing);
      }
      if (once) observer.unobserve(entry.target);
      if (onFinish) controls(entry.target).finished.then(() => onFinish(entry.target));
    }
  }, observerOptions);

  fitGrain(el);
  observer.observe(el);
  return () => observer.disconnect();
}
