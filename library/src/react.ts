"use client";

import {
  createElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactElement,
  type ReactNode,
} from "react";
import { write, type WriteOptions } from "./index.js";
import { drawIcon, type DrawIconOptions } from "./icon.js";
import { drawChart, type DrawChartOptions } from "./chart.js";
import { drawDiagram, type DrawDiagramOptions } from "./diagram.js";
import { drawSequence, type DrawSequenceOptions } from "./sequence.js";
import { drawMermaid, type DrawMermaidOptions } from "./mermaid.js";
import { annotate, type AnnotateOptions } from "./annotate.js";
import { applyFont, type BodyFont } from "./fonts.js";
import type { Icon } from "./icons/types.js";

export interface WrapperProps {
  /** Element to render (default "span"; "div" for charts and diagrams of every kind). */
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
}

export type GlyphedProps = WrapperProps & WriteOptions & { text: string };
export type GlyphedIconProps = WrapperProps & DrawIconOptions & { icon: Icon };
export type GlyphedChartProps = WrapperProps & DrawChartOptions;
export type GlyphedDiagramProps = WrapperProps & DrawDiagramOptions;
export type GlyphedSequenceProps = WrapperProps & DrawSequenceOptions;
export type GlyphedMermaidProps = WrapperProps & DrawMermaidOptions;
export type GlyphedAnnotationProps = WrapperProps & AnnotateOptions & { children?: ReactNode };

export type GlyphedBodyProps = WrapperProps & { font?: BodyFont; children?: ReactNode };

// React 18 warns about useLayoutEffect during server rendering.
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Options = { root?: Element | null; onFinish?: (el: Element) => void };

/**
 * Draws into the returned ref, and again only when an option's value changes: inline objects, arrays
 * and callbacks are new on every render, so they are compared by content, not identity.
 */
function useDrawing<O extends Options>(draw: (el: HTMLElement, options: O) => () => void, options: O, content = "") {
  const ref = useRef<HTMLElement>(null);
  const finish = useRef(options.onFinish);
  const { root, onFinish, ...rest } = options;
  // ponytail: functions compare by source text, so a `format` that only changes what it closes over
  // won't redraw; remount with a `key` for that.
  const key = JSON.stringify(rest, (_, v) => (typeof v === "function" ? String(v) : v));

  useClientLayoutEffect(() => {
    finish.current = onFinish;
  });
  useClientLayoutEffect(() => {
    let alive = true;
    const cleanup = draw(ref.current!, {
      ...options,
      onFinish: (el: Element) => alive && finish.current?.(el),
    });
    return () => {
      alive = false;
      cleanup();
    };
  }, [key, root, content]);

  return ref;
}

/** Handwritten text. The server renders it as plain text; the client draws it over after mount. */
export function Glyphed({ text, as = "span", className, style, ...options }: GlyphedProps): ReactElement {
  const fallback = useRef<HTMLSpanElement>(null);
  const ref = useDrawing(
    (el, { text, ...o }) => {
      // Hidden by hand rather than by state: the drawing is then in place before any parent's
      // effects run, so a surrounding <GlyphedAnnotation> measures the final size.
      const plain = fallback.current!;
      plain.hidden = true;
      const detach = write(el, text, o);
      return () => {
        detach();
        el.innerHTML = "";
        el.removeAttribute("data-hw-speed");
        plain.hidden = false;
      };
    },
    { ...options, text },
  );
  return createElement(as, { className, style }, createElement("span", { ref }), createElement("span", { ref: fallback }, text));
}

/** A drawing React never renders children into; empty on the server. */
function useHost<O extends Options>(draw: (el: HTMLElement, options: O) => () => void, { as, className, style, ...options }: O & WrapperProps, tag: string) {
  const ref = useDrawing<O>((el, o) => {
    const detach = draw(el, o);
    return () => {
      detach();
      el.innerHTML = "";
      el.removeAttribute("data-hw-speed");
    };
  }, options as unknown as O);
  return createElement(as ?? tag, { ref, className, style });
}

export function GlyphedIcon(props: GlyphedIconProps): ReactElement {
  return useHost<DrawIconOptions & { icon: Icon }>((el, { icon, ...o }) => drawIcon(el, icon, o), props, "span");
}

export function GlyphedChart(props: GlyphedChartProps): ReactElement {
  return useHost<DrawChartOptions>(drawChart, props, "div");
}

export function GlyphedDiagram(props: GlyphedDiagramProps): ReactElement {
  return useHost<DrawDiagramOptions>(drawDiagram, props, "div");
}

export function GlyphedSequence(props: GlyphedSequenceProps): ReactElement {
  return useHost<DrawSequenceOptions>(drawSequence, props, "div");
}

/** A diagram from Mermaid text. Text it cannot read throws, so wrap it in an error boundary if people type it. */
export function GlyphedMermaid(props: GlyphedMermaidProps): ReactElement {
  return useHost<DrawMermaidOptions>(drawMermaid, props, "div");
}

/** A hand-drawn mark around `children`. Redraws when the options, or the children's text or size, change. */
export function GlyphedAnnotation({ children, as = "span", className, style, ...options }: GlyphedAnnotationProps): ReactElement {
  const [content, setContent] = useState("");
  const ref = useDrawing<AnnotateOptions>((el, o) => annotate(el, o).remove, options, content);
  // Runs after every render; React ignores the update unless the signature changed.
  useClientLayoutEffect(() => {
    const el = ref.current!;
    setContent(`${el.offsetWidth}x${el.offsetHeight}:${el.textContent}`);
  });
  return createElement(as, { ref, className, style }, children);
}

/** `children` as ordinary text in a handwriting body font (see `applyFont`). The server renders them in the page's font. */
export function GlyphedBody({ font, children, as = "div", className, style }: GlyphedBodyProps): ReactElement {
  const ref = useRef<HTMLElement>(null);
  useClientLayoutEffect(() => applyFont(ref.current!, font), [font, as]);
  return createElement(as, { ref, className, style }, children);
}
