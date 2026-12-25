"""Learn how people's pens move from whole words (no letter cutting, no labels),
then redraw the library letters that way. Run: python curves.py

1. Follow the pen lines inside every word on every page.
2. Keep short pieces of those lines, per writer: their bend and their small shakes.
3. For each piece of a clean letter, find real pieces of a similar shape and draw it like one of them.
"""
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter1d
from scipy.spatial import cKDTree
from skimage.morphology import skeletonize

import hand
import label

ENGLISH, ARABIC = ("w01", "w02", "w06"), ("w03", "w04", "w05", "w07")
STEP, N = 0.04, 28  # point spacing in letter units; points in one piece


def resample(pts, step):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    t = np.linspace(0, d[-1], max(2, int(d[-1] / step) + 1))
    return np.stack([np.interp(t, d, pts[:, 0]), np.interp(t, d, pts[:, 1])], axis=1)


def split(window):
    """A piece of line as (broad bend, small shake), both centred."""
    bend = gaussian_filter1d(window, 5, axis=0, mode="nearest")
    return bend - bend.mean(0), window - bend


def learn(writer):
    words = [w for w in label.Labeler(writer).words if 0.08 < w[2].mean() < 0.5 and w[2].shape[0] > 0.8 * w[3]]
    bends, shakes, slants, widths, sizes = [], [], [], [], []
    shears = np.linspace(-0.7, 0.7, 57)
    for _, _, mask, unit in words:
        rows, cols = np.nonzero(mask)
        slants.append(shears[np.argmax([(np.bincount((cols + s * rows - (cols + s * rows).min()).astype(int)) ** 2).sum()
                                        for s in shears])])
        widths.append(2 * np.median(distance_transform_edt(mask)[skeletonize(mask)]) / unit)
        sizes.append(mask.shape[0] / unit)
        for stroke in hand.trace(np.pad(mask, 2).astype(float)):
            line = resample(np.array(stroke, float) / unit, STEP)
            if len(line) < N:
                continue
            line = gaussian_filter1d(line, 1.2, axis=0, mode="nearest")  # pixel stairs are not handwriting
            for i in range(0, len(line) - N + 1, 7):
                for piece in (line[i:i + N], line[i:i + N][::-1]):  # pen direction is unknown in a photo
                    bend, shake = split(piece)
                    bends.append(bend.ravel())
                    shakes.append(shake.ravel())
    return dict(bends=np.array(bends, np.float32), shakes=np.array(shakes, np.float32), words=len(words),
                slant=float(np.median(slants)), width=float(np.median(widths)),
                size=float(np.std(sizes) / np.mean(sizes)))


def new_writer(library, rng):
    """A writer who never existed: a random mix of the real ones."""
    names = list(library)
    mix = rng.dirichlet(np.ones(len(names)) * 0.7)
    blend = {k: float(sum(m * library[n][k] for m, n in zip(mix, names))) for k in ("slant", "width", "size")}
    return dict(names=names, mix=mix, **blend)


# What makes one hand look unlike another: (lowest, highest)
TRAITS = dict(lean=(-0.08, 0.34), wide=(0.82, 1.2), tall=(0.75, 1.3), round=(0.0, 3.2),
              heavy=(5.5, 9.0), bounce=(0.0, 0.05))


def new_hands(library, rng, count):
    """Writers who never existed. Each trait is spread over its range, so no two hands come out alike."""
    levels = {k: rng.permutation(np.linspace(lo, hi, count)) for k, (lo, hi) in TRAITS.items()}
    return [dict(new_writer(library, rng), **{k: float(v[i]) for k, v in levels.items()}) for i in range(count)]


def shape(strokes, height, hand_, rng):
    """Give the whole line this hand's lean, letter width, tall strokes and bouncing baseline."""
    base, middle = height * 0.65, height * 0.36  # baseline and top of small letters
    phase = rng.uniform(0, 7)
    for s in strokes:
        above = s[:, 1] < middle
        s[above, 1] = middle + (s[above, 1] - middle) * hand_["tall"]
        s[:, 0] = s[:, 0] * hand_["wide"] + hand_["lean"] * (base - s[:, 1])
        s[:, 1] += np.sin(s[:, 0] / height * 2.3 + phase) * hand_["bounce"] * height
    left = min(s[:, 0].min() for s in strokes)
    top = min(s[:, 1].min() for s in strokes)
    return [s - (min(left, 0), min(top, 0)) for s in strokes]


def redraw(line, unit, writer, library, trees, rng, bend=0.45, shake=0.2):
    """Move one clean pen line (points in pixels) the way the mixed writer would."""
    pts = resample(line / unit, STEP)
    if len(pts) < 8:  # dots
        return (pts + rng.normal(0, 0.02, 2)) * unit
    if writer["round"]:  # a round hand softens corners, a sharp one keeps them
        soft = gaussian_filter1d(pts, writer["round"], axis=0, mode="nearest")
        soft[[0, -1]] = pts[[0, -1]]
        pts = soft
    padded = np.pad(pts, ((N // 2, N), (0, 0)), mode="reflect", reflect_type="odd")
    move, weight = np.zeros_like(padded), np.zeros(len(padded))
    hann = np.hanning(N + 2)[1:-1]
    for i in range(0, len(pts) + N // 2, N // 2):
        piece = padded[i:i + N]
        if len(piece) < N:
            break
        own, _ = split(piece)
        name = writer["names"][rng.choice(len(writer["mix"]), p=writer["mix"])]
        _, near = trees[name].query(own.ravel(), k=12)
        j = rng.choice(near)
        human = library[name]["bends"][j].reshape(N, 2)
        delta = bend * (human - own) + shake * library[name]["shakes"][j].reshape(N, 2)
        move[i:i + N] += delta * hann[:, None]
        weight[i:i + N] += hann
    move = (move / np.maximum(weight, 1e-6)[:, None])[N // 2:N // 2 + len(pts)]
    ends = np.minimum(np.arange(len(pts)), np.arange(len(pts))[::-1]) / 10  # keep joins close
    out = pts + move * np.clip(ends, 0.35, 1)[:, None]
    calm = gaussian_filter1d(out, 1.5, axis=0, mode="nearest")  # no trembling
    calm[[0, -1]] = out[[0, -1]]
    return calm * unit


def page(lines, writer, library, trees, rng, thin=1.0):
    scale = 3  # draw big, then shrink, for smooth edges
    rows = []
    for line in lines:
        height = line["height"]
        unit = height * 0.35
        strokes = [np.array(s) for s in line["strokes"]]
        if writer:
            strokes = [redraw(s, unit, writer, library, trees, rng) for s in strokes]
            strokes = shape(strokes, height, writer, rng)
        right = max(s[:, 0].max() for s in strokes)
        image = Image.new("L", (int((right + 80) * scale), int((max(s[:, 1].max() for s in strokes) + 40) * scale)), 255)
        draw = ImageDraw.Draw(image)
        width = (writer["heavy"] if writer else 6.0) * thin
        for s in strokes:
            points = [tuple((p + (30, 15)) * scale) for p in s]
            draw.line(points, fill=30, width=int(width * scale), joint="curve")
            for x, y in (points[0], points[-1]):
                r = width * scale / 2
                draw.ellipse([x - r, y - r, x + r, y + r], fill=30)
        rows.append(image.resize((image.width // scale, image.height // scale), Image.LANCZOS))
    return rows


def make(seed=None, hands=4):
    rng = np.random.default_rng(seed)
    base = json.loads((hand.DATA / "base.json").read_text())
    sheet = []
    for lang, writers in (("en", ENGLISH), ("ar", ARABIC)):
        library = {w: learn(w) for w in writers}
        for w, v in library.items():
            print(f"{w}: {v['words']} words, {len(v['bends'])} curve pieces, lean {v['slant']:+.2f}")
        trees = {w: cKDTree(v["bends"]) for w, v in library.items()}
        for k, writer in enumerate([None] + new_hands(library, rng, hands)):
            name = "clean library letters" if not k else f"new hand {k}: " + ", ".join(
                f"{n} {m:.0%}" for n, m in zip(writer["names"], writer["mix"]))
            title = Image.new("L", (600, 26), 255)
            ImageDraw.Draw(title).text((10, 8), f"{lang}  {name}", fill=110)
            sheet += [title] + page(base[lang], writer, library, trees, rng, 0.75 if lang == "ar" else 1.0)  # Arabic has small loops
    out = Image.new("L", (max(i.width for i in sheet), sum(i.height for i in sheet)), 255)
    y = 0
    for image in sheet:
        out.paste(image, (0, y))
        y += image.height
    out.save(hand.DATA / "new_hands.png")
    return out


if __name__ == "__main__":
    make()
