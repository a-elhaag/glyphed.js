import test from "node:test";
import assert from "node:assert/strict";
import { encodeGif } from "../dist/export.js";

/** Minimal GIF reader: composites each frame and returns it with its delay. */
function decode(gif) {
  const word = (i) => gif[i] | (gif[i + 1] << 8);
  const width = word(6);
  const canvas = new Uint8Array(width * word(8));
  const frames = [];
  let i = 13 + 768;
  let delay = 0;
  const blocks = () => {
    const data = [];
    while (gif[i]) {
      data.push(...gif.subarray(i + 1, i + 1 + gif[i]));
      i += gif[i] + 1;
    }
    i++;
    return data;
  };
  while (gif[i] !== 0x3b) {
    if (gif[i] === 0x21) {
      if (gif[i + 1] === 0xf9) delay = word(i + 4) * 10;
      i += 2;
      blocks();
      continue;
    }
    assert.equal(gif[i], 0x2c);
    const [left, top, w] = [word(i + 1), word(i + 3), word(i + 5)];
    i += 11; // descriptor + minimum code size
    const data = blocks();
    let [at, size, table, previous, n] = [0, 9, [], null, 0];
    const read = () => {
      let code = 0;
      for (let b = 0; b < size; b++, at++) code |= ((data[at >> 3] >> (at & 7)) & 1) << b;
      return code;
    };
    for (let code = read(); code !== 257; code = read()) {
      if (code === 256) {
        table = Array.from({ length: 258 }, (_, c) => [c]);
        [size, previous] = [9, null];
        continue;
      }
      const entry = table[code] ?? [...previous, previous[0]];
      assert.ok(code <= table.length, "code from the future");
      if (previous && table.length < 4096) table.push([...previous, entry[0]]);
      if (table.length === 1 << size && size < 12) size++;
      for (const p of entry) {
        canvas[(top + Math.floor(n / w)) * width + left + (n % w)] = p;
        n++;
      }
      previous = entry;
    }
    frames.push({ pixels: canvas.slice(), delay });
  }
  return frames;
}

test("GIF frames survive encoding, including a full LZW table and unchanged frames", () => {
  let seed = 1;
  const noise = () => (seed = (seed * 48271) % 2147483647) % 256;
  const a = Uint8Array.from({ length: 120 * 100 }, noise); // enough to fill the table and reset it
  const b = a.slice();
  b[50 * 120 + 7] ^= 1;
  const flat = new Uint8Array(a.length);
  const gif = encodeGif(120, 100, [0xffffff, 0], [a, b, b, flat].map((pixels) => ({ pixels, delay: 50 })));
  const frames = decode(gif);
  assert.equal(frames.length, 3);
  assert.deepEqual(frames.map((f) => f.delay), [50, 100, 50]);
  assert.deepEqual([frames[0].pixels, frames[1].pixels, frames[2].pixels], [a, b, flat]);
});
