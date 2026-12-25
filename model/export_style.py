"""Turn what was learned from real pen lines into a few numbers for the library (src/learned.ts).

The library gets no one's pen lines, only the main directions in which they move a clean letter
(principal components of the change), so new movements can be made from random numbers.
Run after curves.py has data/base.json: python export_style.py
"""
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

import curves
import hand

GLYPH_UNITS = 24 * 0.35  # curves.py measures in 0.35 of a line; the library draws a line 24 units high
rng = np.random.default_rng(1)
base = json.loads((hand.DATA / "base.json").read_text())
out = ["// Made by model/export_style.py from real handwriting. Do not edit by hand.",
       f"export const PIECE = {curves.N};", f"export const STEP = {curves.STEP * GLYPH_UNITS:.3f};"]
for name, lang, writers in (("LATIN", "en", curves.ENGLISH), ("ARABIC", "ar", curves.ARABIC)):
    library = {w: curves.learn(w) for w in writers}
    trees = {w: cKDTree(v["bends"]) for w, v in library.items()}
    changes = []
    for line in base[lang]:
        for stroke in line["strokes"]:
            pts = curves.resample(np.array(stroke) / (line["height"] * 0.35), curves.STEP)
            for i in range(0, len(pts) - curves.N + 1, curves.N // 2):
                own = curves.split(pts[i:i + curves.N])[0].ravel()
                for w in writers:
                    for j in rng.choice(trees[w].query(own, k=12)[1], 3):
                        move = 0.45 * (library[w]["bends"][j] - own) + 0.2 * library[w]["shakes"][j]
                        changes.append(gaussian_filter1d(move.reshape(curves.N, 2), 1.5, axis=0, mode="nearest").ravel())
    changes = np.array(changes) * GLYPH_UNITS
    _, spread, directions = np.linalg.svd(changes - changes.mean(0), full_matrices=False)
    basis = directions[:8] * (spread[:8] / np.sqrt(len(changes)))[:, None]
    kept = (spread[:8] ** 2).sum() / (spread ** 2).sum()
    print(name, len(changes), "changes,", f"{kept:.0%} kept")
    out.append(f"/** {len(writers)} writers: 8 ways a pen strays, each x,y for {curves.N} points, in glyph units. */")
    out.append(f"export const {name}: number[][] = {json.dumps([[round(float(v), 2) for v in row] for row in basis], separators=(',', ':'))};")

open(Path(__file__).parent.parent / "src" / "learned.ts", "w").write("\n".join(out) + "\n")
