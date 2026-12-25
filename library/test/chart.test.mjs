import { test } from "node:test";
import assert from "node:assert/strict";
import { renderChart, renderSparkline, chartPalette } from "../dist/chart.js";

const clean = (svg) => assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
const types = ["bar", "line", "area", "scatter", "pie", "donut"];

test("empty, all-zero and non-finite data never leak NaN", () => {
  const sets = [[], [{ label: "a", value: 0, x: 0 }], [{ label: "a", value: NaN, x: 1 }, { label: "b", value: Infinity, x: NaN }, { label: "c", value: 2, x: -3 }]];
  for (const type of types) for (const data of sets) clean(renderChart({ type, data }));
  for (const stacked of [false, true]) {
    clean(renderChart({ type: "bar", series: ["x", "y"], stacked, data: [] }));
    clean(renderChart({ type: "bar", series: ["x", "y"], stacked, data: [{ label: "a", values: [0, 0] }, { label: "b", values: [NaN] }, { label: "c" }] }));
  }
  clean(renderSparkline([1, NaN, 3]));
  clean(renderSparkline([]));
});

test("area and scatter render with titles and tooltips", () => {
  const area = renderChart({ type: "area", data: [{ label: "a", value: 1 }, { label: "b", value: 3 }] });
  assert.match(area, /data-chart="area"/);
  assert.match(area, /<title>b: 3<\/title>/);
  const scatter = renderChart({ type: "scatter", data: [{ label: "p", x: -2, value: 5 }, { label: "", x: 4, value: -1 }, { label: "skip", value: 1 }] });
  assert.match(scatter, /<title>p: \(-2, 5\)<\/title>/);
  assert.match(scatter, /<title>\(4, -1\)<\/title>/);
  assert.doesNotMatch(scatter, /skip/);
});

test("grouped and stacked bars: one mark per non-zero value, palette order, overflow folds into Other", () => {
  const series = ["a", "b", "c", "d", "e", "f", "g", "h"];
  for (const stacked of [false, true]) {
    const svg = renderChart({ type: "bar", series, stacked, data: [{ label: "Q1", values: [1, 1, 1, 1, 1, 1, 2, 3] }] });
    assert.equal(svg.match(/class="hw-chart-mark"/g).length, chartPalette.length);
    assert.match(svg, /<title>Q1, Other: 6<\/title>/);
    assert.match(svg, new RegExp(`aria-label="${stacked ? "stacked" : "grouped"} bar chart`));
    for (const color of chartPalette.slice(0, -1)) assert.ok(svg.includes(color));
    assert.ok(!svg.includes(chartPalette.at(-1)));
  }
});

test("every render differs unless seeded", () => {
  const options = { type: "area", data: [{ label: "a", value: 1 }, { label: "b", value: 3 }] };
  assert.notEqual(renderChart(options), renderChart(options));
});
