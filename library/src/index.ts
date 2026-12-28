export {
  renderText,
  animateWriting,
  controls,
  type RenderTextOptions,
  type PlayOptions,
  type DrawingControls,
} from "./renderer.js";
export { hands, type Hand, type HandChoice } from "./hands.js";
export { fitGrain, strokePath, type Pen, type StrokeOptions } from "./engine/stroke.js";
export { attach, type AttachOptions } from "./observer.js";
export { applyFont, bodyFonts, type BodyFont } from "./fonts.js";
export { applyTheme, themes, type Theme, type ThemeName } from "./themes.js";
export { renderIcon, drawIcon, type RenderIconOptions, type DrawIconOptions } from "./icon.js";
export { icon, type Icon } from "./icons/types.js";
export {
  annotate,
  renderAnnotation,
  annotationBleed,
  type Annotation,
  type AnnotationType,
  type AnnotationOptions,
  type AnnotateOptions,
} from "./annotate.js";
export {
  renderChart,
  drawChart,
  renderSparkline,
  chartPalette,
  type ChartDatum,
  type ChartOptions,
  type DrawChartOptions,
  type SparklineOptions,
} from "./chart.js";
export {
  renderDiagram,
  drawDiagram,
  planDiagram,
  type Box,
  type CustomShape,
  type DiagramPlan,
  type DiagramNode,
  type DiagramEdge,
  type DiagramOptions,
  type DrawDiagramOptions,
  type ItemStyle,
  type LineStyle,
} from "./diagram.js";
export {
  parseMermaid,
  renderMermaid,
  drawMermaid,
  type MermaidStyle,
  type DrawMermaidOptions,
} from "./mermaid.js";
export {
  renderSequence,
  drawSequence,
  type SequenceStep,
  type SequenceOptions,
  type DrawSequenceOptions,
} from "./sequence.js";
export {
  renderSolid,
  drawSolid,
  renderBarChart3D,
  drawBarChart3D,
  type SolidShape,
  type SolidOptions,
  type BarChart3DOptions,
  type ViewOptions,
  type InteractiveOptions,
  type Vec,
} from "./solids.js";
export { shade, type Shade, type ShadeOptions } from "./engine/shade.js";
export { sketch, type SketchOptions } from "./engine/sketch.js";
export * as shapes from "./engine/shapes.js";

import { renderText, type RenderTextOptions } from "./renderer.js";
import { fitGrain } from "./engine/stroke.js";
import { attach, type AttachOptions } from "./observer.js";

export interface WriteOptions extends RenderTextOptions, AttachOptions {}

/**
 * One-call entry point: renders `text` into `target` and wires up the scroll-triggered
 * draw-in animation. Pass `{ animate: false }` for static, fully-drawn output (no observer).
 * Returns a cleanup that disconnects the observer.
 */
export function write(
  target: HTMLElement | string,
  text: string,
  options: WriteOptions = {}
): () => void {
  const el = typeof target === "string" ? document.querySelector<HTMLElement>(target) : target;
  if (!el) return () => {};

  el.innerHTML = renderText(text, options);
  if (options.animate !== false) return attach(el, options);
  fitGrain(el);
  return () => {};
}
export { toSVG, toGIF, seek, type GifOptions } from "./export.js";
