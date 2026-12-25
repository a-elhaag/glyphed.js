// The clean library letters as pen paths, for learn.py. Build the library first.
import { glyphs } from "../library/dist/glyphs/glyphs.js";
import { draw, shape } from "../library/dist/glyphs/arabic.js";

const latin = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"].map((c) => glyphs[c].d);
const letters = Array.from({ length: 0x064a - 0x0621 + 1 }, (_, i) => String.fromCharCode(0x0621 + i));
const arabic = letters.flatMap((c) => [c, c + c + c].flatMap((t) => shape(t).map((l) => draw(l)?.d).filter(Boolean)));
console.log(JSON.stringify({ latin, arabic }));
