import { test } from "node:test";
import assert from "node:assert/strict";
import { renderText, renderIcon, attach, controls, animateWriting } from "../dist/index.js";
import { icons } from "../dist/icons/index.js";

const widths = (html) => [...html.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
const ids = (html) => [...html.matchAll(/<filter id="([^"]+)"/g)].map((m) => m[1]);

test("strokeWidth and pen change the ink, default stays 2", () => {
  assert.deepEqual([...new Set(widths(renderText("hi")))], [2]);
  assert.deepEqual([...new Set(widths(renderText("hi", { strokeWidth: 3 })))], [3]);
  assert.deepEqual([...new Set(widths(renderText("hi مرحبا", { pen: "marker" })))], [3.6]);
  assert.ok(widths(renderIcon(icons.heart, { pen: "chalk" }))[0] > 2);
});

test("grain filters exist only for pencil and chalk, with unique referenced ids", () => {
  for (const pen of ["pen", "marker"]) assert.equal(ids(renderText("a b", { pen })).length, 0);
  for (const pen of ["pencil", "chalk"]) {
    const html = renderText("a b", { pen }) + renderText("a b", { pen }) + renderIcon(icons.heart, { pen });
    const found = ids(html);
    assert.equal(found.length, 5);
    assert.equal(new Set(found).size, 5);
    for (const id of found) assert.ok(html.includes(`url(#${id})`));
  }
});

test("attach returns a cleanup that disconnects, and reports finish", async () => {
  let callback;
  let disconnected = false;
  globalThis.IntersectionObserver = class {
    constructor(cb) { callback = cb; }
    observe() {}
    unobserve() {}
    disconnect() { disconnected = true; }
  };
  const el = { setAttribute() {}, classList: { contains: () => false }, querySelectorAll: () => [] };
  let done;
  const finished = new Promise((resolve) => (done = resolve));
  const cleanup = attach(el, { onFinish: done });
  callback([{ isIntersecting: true, target: el }]);
  assert.equal(await finished, el);
  cleanup();
  assert.ok(disconnected);
  delete globalThis.IntersectionObserver;
});

test("speed and pause apply to stroke animations only", () => {
  const attrs = {};
  const fake = (cls) => ({
    effect: { target: { classList: { contains: (c) => c === cls } } },
    paused: false,
    pause() { this.paused = true; },
    play() { this.paused = false; },
  });
  const [stroke, other] = [fake("hw-stroke"), fake("page-thing")];
  const el = {
    classList: { add() {} },
    querySelectorAll: () => [],
    getAnimations: () => [stroke, other],
    setAttribute: (k, v) => (attrs[k] = v),
    removeAttribute: (k) => delete attrs[k],
    getAttribute: (k) => attrs[k],
    closest: (s) => (s.slice(1, -1) in attrs ? el : null),
  };
  controls(el).pause();
  animateWriting(el, { speed: 3 });
  assert.deepEqual([stroke.playbackRate, stroke.paused], [3, true]);
  controls(el).resume();
  assert.equal(stroke.paused, false);
  assert.equal(other.playbackRate, undefined);
});
