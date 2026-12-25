"""Learn how pens stray from a clean letter, and write library/src/learned.ts.

Pages of real handwriting go in data/pages/<latin|arabic>/<writer>/*.png (see pages.py). No typing or letter
cutting is needed: the pen lines inside whole words are followed and cut into short pieces. The library gets
no one's pen lines, only the main ways in which they move a clean letter (principal components).

Build the library first, then: python learn.py
"""
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from skimage.measure import label, regionprops
from skimage.morphology import dilation, skeletonize

HERE = Path(__file__).parent
OUT = HERE.parent / "library" / "src" / "learned.ts"
PIECE, STEP = 28, 0.04  # points in one piece; spacing in units of one small letter
GLYPH_UNITS = 8.4  # one such unit in the library's 24-high letters


def find_words(mask):
    """Each word as (its mask, the height of small writing on the page)."""
    heights = [r.bbox[2] - r.bbox[0] for r in regionprops(label(mask)) if r.area > 40]
    if not heights:
        return []
    h = float(np.median(heights))
    boxes = []
    for r in regionprops(label(dilation(mask, np.ones((int(h * 0.25) | 1, int(h * 0.45) | 1))))):
        rows, cols = np.nonzero(mask[r.slice] & r.image)
        if len(rows) and h * 0.6 <= np.ptp(rows) + 1 <= h * 4 and np.ptp(cols) + 1 >= h * 0.3:
            top, left = r.bbox[0] + rows.min(), r.bbox[1] + cols.min()
            boxes.append(mask[top : r.bbox[0] + rows.max() + 1, left : r.bbox[1] + cols.max() + 1])
    unit = 0.75 * float(np.median([b.shape[0] for b in boxes])) if boxes else 1.0
    return [(b, unit) for b in boxes if 0.08 < b.mean() < 0.5 and b.shape[0] > 0.8 * unit]


def trace(mask):
    """Centre lines of the ink as arrays of (x, y) pixels."""
    left = {(int(y), int(x)) for y, x in zip(*np.nonzero(skeletonize(mask)))}

    def near(p):  # straight neighbours first, so corners are not cut
        steps = ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, -1), (-1, 1))
        return [q for q in ((p[0] + dy, p[1] + dx) for dy, dx in steps) if q in left]

    lines = []
    while left:
        ends = [p for p in left if len(near(p)) == 1]
        point = min(ends or left, key=lambda p: (p[1], p[0]))
        path = [point]
        left.discard(point)
        while near(point):
            point = near(point)[0]
            path.append(point)
            left.discard(point)
        lines.append(np.array([(x, y) for y, x in path], float))
    return lines


def resample(points):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]
    t = np.linspace(0, d[-1], max(2, int(d[-1] / STEP) + 1))
    return np.stack([np.interp(t, d, points[:, 0]), np.interp(t, d, points[:, 1])], axis=1)


def split(piece):
    """A piece of line as (broad bend, small shake), both centred."""
    bend = gaussian_filter1d(piece, 5, axis=0, mode="nearest")
    return bend - bend.mean(0), piece - bend


def pieces_of(writer):
    bends, shakes = [], []
    for page in sorted(writer.glob("*.png")):
        for mask, unit in find_words(np.asarray(Image.open(page)) < 128):
            for stroke in trace(np.pad(mask, 2)):
                if len(stroke) < 3:
                    continue
                line = resample(stroke / unit)
                if len(line) < PIECE:
                    continue
                line = gaussian_filter1d(line, 1.2, axis=0, mode="nearest")  # pixel stairs are not handwriting
                for i in range(0, len(line) - PIECE + 1, 7):
                    for piece in (line[i : i + PIECE], line[i : i + PIECE][::-1]):  # direction is unknown in a photo
                        bend, shake = split(piece)
                        bends.append(bend.ravel())
                        shakes.append(shake.ravel())
    return np.array(bends, np.float32), np.array(shakes, np.float32)


def path_lines(d):
    """A library path ("M … C … L …") as one array of points per pen stroke."""
    for stroke in filter(str.strip, re.split(r"(?=M)", d)):
        points = []
        for command, args in re.findall(r"([MCL])([^MCL]*)", stroke):
            n = np.array(re.findall(r"-?[\d.]+", args), float)
            if command != "C":
                points += list(n.reshape(-1, 2))
                continue
            for c in n.reshape(-1, 6):
                p = np.array([points[-1], c[:2], c[2:4], c[4:]])
                for t in np.linspace(0, 1, 17)[1:]:
                    points.append(((1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t**2, t**3) @ p)
        yield np.array(points)


def changes(letters, writers, rng):
    """How real pieces of a similar shape differ from each piece of the clean letters, in glyph units."""
    trees = [cKDTree(bends) for bends, _ in writers]
    out = []
    for d in letters:
        for line in path_lines(d):
            line = resample(line / GLYPH_UNITS)
            for i in range(0, len(line) - PIECE + 1, PIECE // 2):
                own = split(line[i : i + PIECE])[0].ravel()
                for (bends, shakes), tree in zip(writers, trees):
                    for j in rng.choice(tree.query(own, k=12)[1], 3):
                        move = 0.45 * (bends[j] - own) + 0.2 * shakes[j]
                        out.append(gaussian_filter1d(move.reshape(PIECE, 2), 1.5, axis=0, mode="nearest").ravel())
    return np.array(out) * GLYPH_UNITS


def main():
    rng = np.random.default_rng(1)
    letters = json.loads(subprocess.run(["node", str(HERE / "glyphs.mjs")], check=True, capture_output=True).stdout)
    out = [
        "// Made by model/learn.py from real handwriting. Do not edit by hand.",
        f"export const PIECE = {PIECE};",
        f"export const STEP = {STEP * GLYPH_UNITS:.3f};",
    ]
    for script in ("latin", "arabic"):
        folders = sorted(p for p in (HERE / "data" / "pages" / script).glob("*") if p.is_dir())
        writers = [w for w in map(pieces_of, folders) if len(w[0])]
        if not writers:
            raise SystemExit(f"No handwriting in data/pages/{script}/<writer>/. See pages.py.")
        moves = changes(letters[script], writers, rng)
        _, spread, directions = np.linalg.svd(moves - moves.mean(0), full_matrices=False)
        basis = directions[:8] * (spread[:8] / np.sqrt(len(moves)))[:, None]
        print(f"{script}: {len(writers)} writers, {len(moves)} changes, {(spread[:8] ** 2).sum() / (spread**2).sum():.0%} kept")
        out.append(f"/** {len(writers)} writers: 8 ways a pen strays, each x,y for {PIECE} points, in glyph units. */")
        rows = [[round(float(v), 2) for v in row] for row in basis]
        out.append(f"export const {script.upper()}: number[][] = {json.dumps(rows, separators=(',', ':'))};")
    OUT.write_text("\n".join(out) + "\n")


if __name__ == "__main__":
    main()
