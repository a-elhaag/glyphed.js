"""Cut letters from copybook scans, learn writers' styles with MLX, make new handwriting.

Every letter lives on a HEIGHT x WIDTH canvas in library units: pixel = 2 * unit + 6
vertically, so cap top (unit 4) is row 14 and the baseline (unit 20) is row 46.
"""

import json
import os
import unicodedata
from pathlib import Path

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
from mlx.utils import tree_map
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from skimage.filters import threshold_local
from skimage.measure import find_contours, label, regionprops
from skimage.morphology import remove_small_objects, skeletonize

ROOT = Path(__file__).parent
DATA = Path(os.environ.get("HAND_DATA", ROOT / "data"))
OUT = Path(os.environ.get("HAND_OUT", ROOT / "out"))
HEIGHT, WIDTH, BASE, CAP = 64, 96, 46, 32  # canvas, baseline row, cap (or alef) height in pixels


# ---------- cutting letters out of a page ----------

def ink_mask(path):
    """True where there is ink. Local threshold copes with uneven, yellowed paper."""
    gray = np.asarray(Image.open(path).convert("L"), dtype=float)
    block = max(31, (min(gray.shape) // 20) | 1)
    mask = gray < threshold_local(gray, block, offset=12)
    return remove_small_objects(mask, max_size=11)


def _runs(profile):
    edges = np.flatnonzero(np.diff(np.r_[0, profile.astype(int), 0]))
    return list(zip(edges[::2], edges[1::2]))


# Arabic letters that join only to the letter before them. Hamza (U+0621) joins to nothing.
RIGHT_ONLY = set("آأؤإاةدذرزوٱژ")
TATWEEL = "ـ"


def is_rtl(text):
    return any("\u0621" <= c <= "\u064a" or "\u0671" <= c <= "\u06d3" for c in text)


def pieces(token):
    """Split one written word into connected pieces of ink, as lists of letter keys.

    A key is the letter, plus ".init", ".medi" or ".fina" when it is joined.
    Latin: letters written together are joined. Arabic: the joining rules decide.
    """
    units = []
    for c in token:
        if unicodedata.category(c) == "Mn":  # vowel marks are not letters of their own
            continue
        if units and units[-1] == "ل" and c in "اأإآ":
            units[-1] += c  # lam-alef is one shape
        else:
            units.append(c)
    if not units:
        return []
    if is_rtl(token):
        def links(u, v):
            joins_on = len(u) == 1 and u not in RIGHT_ONLY and (is_rtl(u) or u == TATWEEL)
            return joins_on and v[0] != "ء" and (is_rtl(v) or v == TATWEEL)
    else:
        def links(u, v):
            return True
    joined = [links(u, v) for u, v in zip(units, units[1:])]
    out, piece = [], []
    for i, unit in enumerate(units):
        before = i > 0 and joined[i - 1]
        after = i < len(joined) and joined[i]
        if unit != TATWEEL:  # a tatweel only says "this side is joined"
            form = {(False, True): ".init", (True, True): ".medi", (True, False): ".fina"}.get((before, after), "")
            piece.append(unit + form)
        if not after and piece:
            out.append(piece)
            piece = []
    return out


def line_pieces(line):
    """Pieces of a text line in the order they appear on paper, left to right."""
    rtl = is_rtl(line)
    out = []
    for token in line.split():
        # "نو+ر": letters that should not join but touch on this page, so cut them like one piece.
        found = []
        for part in (token.split("+") if len(token) > 1 else [token]):
            new = pieces(part)
            if found and new:
                new[0] = found.pop() + new[0]
            found += new
        # Numbers and Latin words inside an Arabic line still run left to right.
        out += found[::-1] if rtl and not is_rtl(token) else found
    return out[::-1] if rtl else out


def find_pieces(mask):
    """Boxes (top, left, bottom, right) of connected ink, grouped by text line, left to right."""
    lines = _runs(mask.any(axis=1))
    if not lines:
        return []
    tall = np.median([b - a for a, b in lines])
    merged = []
    for a, b in lines:  # a lone row of dots belongs to the line under it
        if merged and merged[-1][1] - merged[-1][0] < tall * 0.4 and a - merged[-1][1] < tall * 0.5:
            merged[-1] = (merged[-1][0], b)
        else:
            merged.append((a, b))
    result = []
    for top, bottom in merged:
        found = []
        # Biggest first. A dot is small, and a mark sits clear above or below its letter;
        # a letter tucked beside its neighbour is neither, so it stays separate.
        for r in sorted(regionprops(label(mask[top:bottom])), key=lambda r: -r.area):
            y0, x0, y1, x1 = r.bbox
            small = max(y1 - y0, x1 - x0) <= 0.3 * (bottom - top)
            y0, y1 = y0 + top, y1 + top
            for box in found:
                if (small or y1 <= box[0] or y0 >= box[2]) and min(box[3], x1) - max(box[1], x0) > 0.5 * (x1 - x0):
                    box[:] = [min(box[0], y0), min(box[1], x0), max(box[2], y1), max(box[3], x1)]
                    break
            else:
                found.append([y0, x0, y1, x1])
        result.append(sorted(found, key=lambda b: b[1]))
    return result


def suggest_cuts(piece, n):
    """n-1 columns to cut a joined piece: where the ink is thinnest, without very uneven letters."""
    if n < 2:
        return []
    width = piece.shape[1]
    ink = piece.sum(axis=0).astype(float)
    even, least = width / n, max(2, width // (n * 3))
    weight = np.median(ink[ink > 0])
    best = {0: (0.0, [])}
    for k in range(1, n + 1):
        step = {}
        for end in ([width] if k == n else range(k * least, width - (n - k) * least + 1)):
            options = [(cost + weight * ((end - start - even) / even) ** 2 + (ink[end] if end < width else 0),
                        cuts + [end]) for start, (cost, cuts) in best.items() if end - start >= least]
            if options:
                step[end] = min(options)
        best = step
    return best[width][1][:-1] if width in best else [round(even * i) for i in range(1, n)]


def to_canvas(mask, box, baseline, cap_height):
    """One letter scaled by the page's cap height and placed on the shared baseline."""
    top, left, bottom, right = box
    scale = CAP / cap_height
    w, h = max(1, round((right - left) * scale)), max(1, round((bottom - top) * scale))
    crop = Image.fromarray((mask[top:bottom, left:right] * 255).astype(np.uint8))
    canvas = Image.new("L", (WIDTH, HEIGHT))
    canvas.paste(crop.resize((w, h), Image.LANCZOS), ((WIDTH - w) // 2, BASE + round((top - baseline) * scale)))
    return canvas


def cuts_file(page):
    return Path(page).with_suffix(".cuts.json")


def set_cut(page, where, columns):
    """Fix a wrong cut: where is "line-piece" as shown in the notebook, then cut the page again."""
    path = cuts_file(page)
    cuts = json.loads(path.read_text("utf-8")) if path.exists() else {}
    cuts[where] = sorted(columns)
    path.write_text(json.dumps(cuts, indent=1), "utf-8")


def cut_page(page, writer, data=DATA):
    """Save every letter of `page`, naming them from the matching .txt file.

    The .txt file holds what is written on the page, one text line per written line.
    Returns (saved count, problems, joined pieces). Lines whose count differs are skipped.
    """
    page = Path(page)
    text = [line_pieces(line) for line in page.with_suffix(".txt").read_text("utf-8").splitlines()]
    rtl = [is_rtl("".join(k for piece in line for k in piece)) for line in text if line]
    text = [line for line in text if line]
    mask = ink_mask(page)
    lines = find_pieces(mask)
    if len(lines) != len(text):
        return 0, [f"{page.name}: found {len(lines)} lines, text has {len(text)}"], []
    out = Path(data) / "letters" / writer
    out.mkdir(parents=True, exist_ok=True)
    for stale in out.glob(f"*_{page.stem}_*.png"):
        stale.unlink()
    fixed = json.loads(cuts_file(page).read_text("utf-8")) if cuts_file(page).exists() else {}
    # Arabic sits on its joining stroke (the fullest row); Latin letters rest their feet on the line.
    baselines = []
    for boxes, right_to_left in zip(lines, rtl):
        top, bottom = min(b[0] for b in boxes), max(b[2] for b in boxes)
        baselines.append(top + int(mask[top:bottom].sum(axis=1).argmax()) + 1 if right_to_left
                         else np.median([b[2] for b in boxes]))
    heights = [base - b[0] for base, boxes in zip(baselines, lines) for b in boxes]
    cap_height = max(1.0, np.percentile(heights, 90))
    saved, problems, joined = 0, [], []
    for number, (boxes, wanted, baseline, right_to_left) in enumerate(zip(lines, text, baselines, rtl), 1):
        if len(boxes) != len(wanted):
            problems.append(f"{page.name} line {number}: found {len(boxes)} pieces of ink, text has {len(wanted)}")
            continue
        for index, (box, keys) in enumerate(zip(boxes, wanted), 1):
            top, left, bottom, right = box
            piece = mask[top:bottom, left:right]
            where = f"{number}-{index}"
            cuts = fixed.get(where, [])
            if len(cuts) != len(keys) - 1:
                cuts = suggest_cuts(piece, len(keys))
            if cuts:
                joined.append((where, piece, cuts, keys))
            edges = [0, *cuts, piece.shape[1]]
            for key, a, b in zip(keys[::-1] if right_to_left else keys, edges, edges[1:]):
                rows, cols = np.nonzero(piece[:, a:b])
                if not len(rows):
                    problems.append(f"{page.name} piece {where}: empty letter, check the cuts")
                    continue
                tight = (top + rows.min(), left + a + cols.min(), top + rows.max() + 1, left + a + cols.max() + 1)
                # Code points, not characters: macOS treats "a.png" and "A.png" as one file.
                char, _, form = (key, "", "") if len(key) == 1 else key.partition(".")  # "." is a letter too
                stem = "u" + "+".join(f"{ord(c):04x}" for c in char) + (f"-{form}" if form else "")
                to_canvas(mask, tight, baseline, cap_height).save(out / f"{stem}_{page.stem}_{number}_{saved}.png")
                saved += 1
    return saved, problems, joined


def key_of(path):
    codes, _, form = path.name.split("_")[0][1:].partition("-")
    return "".join(chr(int(c, 16)) for c in codes.split("+")) + (f".{form}" if form else "")


def load_letters(data=DATA):
    """(images, letter ids, writer ids, chars, writers) from data/letters/<writer>/*.png."""
    paths = sorted(Path(data, "letters").glob("*/*.png"))
    if not paths:
        raise FileNotFoundError(f"No letters in {Path(data, 'letters')}. Label some words first (see 'Label real pages' in hand.ipynb).")
    char_of = [key_of(p) for p in paths]
    chars = sorted(set(char_of))
    writers = sorted({p.parent.name for p in paths})
    images = np.stack([np.asarray(Image.open(p), dtype=np.float32) / 255 for p in paths])
    return (images, np.array([chars.index(c) for c in char_of]),
            np.array([writers.index(p.parent.name) for p in paths]), chars, writers)


# ---------- shapes as distance fields, and augmentation ----------

SPREAD = 6.0  # pixels of distance kept on each side of the ink edge


def to_sdf(ink):
    """Signed distance to the ink edge, in [-1, 1], positive inside.

    Averaging two distance fields gives an in-between shape; averaging two pictures gives a ghost.
    """
    inside = ink > 0.5
    signed = distance_transform_edt(inside) - distance_transform_edt(~inside)
    return np.clip(signed / SPREAD, -1, 1).astype(np.float32)


def warp(image, rng):
    """A believable second attempt at the same letter: slant, turn, size and elastic wobble."""
    angle, shear = rng.normal(0, 0.04), rng.normal(0, 0.08)
    matrix = np.array([[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle) + shear]])
    matrix *= rng.normal(1, 0.04, size=(2, 1))
    grid = np.indices((HEIGHT, WIDTH), dtype=float)
    origin = np.array([BASE, WIDTH / 2])[:, None, None]  # turn around the middle of the baseline
    where = np.einsum("ij,jhw->ihw", matrix, grid - origin) + origin
    for axis in range(2):
        noise = gaussian_filter(rng.standard_normal((HEIGHT, WIDTH)), 6)
        where[axis] += noise / noise.std() * 0.8 + rng.uniform(-1, 1)
    return map_coordinates(image, where, order=1)


# ---------- model ----------
# A style encoder reads a few letters of one writer; a decoder redraws any letter in that style.

class Block(nn.Module):
    """Upsample, convolve, then let the style rescale and shift every channel (FiLM)."""

    def __init__(self, inside, outside, style):
        super().__init__()
        self.up = nn.Upsample(scale_factor=2, mode="nearest")
        self.conv = nn.Conv2d(inside, outside, 3, padding=1)
        self.norm = nn.GroupNorm(8, outside, affine=False, pytorch_compatible=True)
        self.film = nn.Linear(style, outside * 2)

    def __call__(self, x, z):
        scale, shift = mx.split(self.film(z)[:, None, None, :], 2, axis=-1)
        return nn.silu(self.norm(self.conv(self.up(x))) * (1 + scale) + shift)


class Writer(nn.Module):
    def __init__(self, n_chars, style=32):
        super().__init__()
        sizes = [1, 32, 64, 128, 128]
        self.down = [nn.Conv2d(i, o, 3, stride=2, padding=1) for i, o in zip(sizes, sizes[1:])]
        self.norms = [nn.GroupNorm(8, o, pytorch_compatible=True) for o in sizes[1:]]
        self.seen = nn.Embedding(n_chars, style)  # which letter a reference is, so style ignores it
        self.to_style = nn.Linear(128 + style, style * 2)
        self.letter = nn.Embedding(n_chars, 256)
        self.start = nn.Linear(256 + style, 4 * 6 * 128)
        self.blocks = [Block(128, 128, style), Block(128, 64, style), Block(64, 32, style), Block(32, 16, style)]
        self.final = nn.Conv2d(16, 1, 3, padding=1)

    def encode(self, images, chars):
        """(batch, references, H, W) distance fields to the mean and log variance of a style."""
        batch, k = images.shape[:2]
        x = images.reshape(batch * k, HEIGHT, WIDTH, 1)
        for conv, norm in zip(self.down, self.norms):
            x = nn.silu(norm(conv(x)))
        x = mx.concatenate([x.mean(axis=(1, 2)), self.seen(chars.reshape(-1))], axis=-1)
        mean, logvar = mx.split(self.to_style(x).reshape(batch, k, -1).mean(axis=1), 2, axis=-1)
        return mean, mx.clip(logvar, -8, 4)

    def decode(self, chars, z):
        x = nn.silu(self.start(mx.concatenate([self.letter(chars), z], axis=-1))).reshape(-1, 4, 6, 128)
        for block in self.blocks:
            x = block(x, z)
        return mx.tanh(self.final(x))[..., 0]


def _edges(x):
    return x[:, 1:] - x[:, :-1], x[:, :, 1:] - x[:, :, :-1]


def _loss(model, refs, ref_chars, chars, target, beta):
    mean, logvar = model.encode(refs, ref_chars)
    z = mean + mx.exp(0.5 * logvar) * mx.random.normal(mean.shape)
    guess = model.decode(chars, z)
    weight = 1 + 3 * (mx.abs(target) < 0.5)  # the pixels near the outline decide the shape
    shape = (weight * mx.abs(guess - target)).mean()
    edge = sum(mx.abs(a - b).mean() for a, b in zip(_edges(guess), _edges(target)))
    kl = -0.5 * (1 + logvar - mean * mean - mx.exp(logvar)).mean()  # keeps in-between styles usable
    return shape + edge + beta * kl


def styles_of(model, images, chars, writers, n_writers):
    """One style vector per writer, read from up to 64 of their letters."""
    found = []
    for n in range(n_writers):
        pick = np.flatnonzero(writers == n)[:64]
        fields = np.stack([to_sdf(images[i]) for i in pick])
        found.append(np.array(model.encode(mx.array(fields[None]), mx.array(chars[pick][None]))[0])[0])
    return np.stack(found)


def train(images, chars, writers, n_chars, n_writers, steps=4000, batch=32, refs=6, lr=8e-4,
          beta=0.02, copies=6, held_out=0.05, log=200, seed=0):
    """Returns (model, history). Some letters are never shown, to measure real generalisation."""
    rng = np.random.default_rng(seed)
    mx.random.seed(seed)
    hidden = np.zeros(len(images), dtype=bool)
    for i in rng.permutation(len(images))[:int(len(images) * held_out)]:
        if ((chars == chars[i]) & ~hidden).sum() > 1:  # never hide the only example of a letter
            hidden[i] = True
    seen = np.flatnonzero(~hidden)
    pool = np.stack([[to_sdf(images[i] if c == 0 else warp(images[i], rng)) for c in range(copies)]
                     for i in range(len(images))])
    by_writer = [seen[writers[seen] == n] for n in range(n_writers)]

    model = Writer(n_chars)
    optimizer = optim.AdamW(learning_rate=optim.cosine_decay(lr, steps, end=lr / 10), weight_decay=0.01)
    step = nn.value_and_grad(model, _loss)
    average = tree_map(mx.array, model.parameters())  # exponential moving average: steadier shapes
    history = []
    for n in range(1, steps + 1):
        targets = rng.choice(seen, batch)
        # References are other letters by the same writer, so style cannot be copied from the answer.
        picks = np.stack([rng.choice(by_writer[writers[t]], refs) for t in targets])
        loss, grads = step(model, mx.array(pool[picks, rng.integers(0, copies, picks.shape)]),
                           mx.array(chars[picks]), mx.array(chars[targets]),
                           mx.array(pool[targets, rng.integers(0, copies, batch)]),
                           beta * min(1.0, 2 * n / steps))  # ease in the KL term
        grads, _ = optim.clip_grad_norm(grads, 1.0)
        optimizer.update(model, grads)
        keep = min(0.995, n / (n + 10))
        average = tree_map(lambda old, new: keep * old + (1 - keep) * new, average, model.parameters())
        mx.eval(model.parameters(), optimizer.state, average, loss)
        history.append(loss.item())
        if log and n % log == 0:
            print(f"step {n}: loss {np.mean(history[-log:]):.4f}")
    model.update(average)
    model.styles = styles_of(model, images[seen], chars[seen], writers[seen], n_writers)
    if hidden.any():
        guess = np.array(model.decode(mx.array(chars[hidden]), mx.array(model.styles[writers[hidden]]))) > 0
        truth = images[hidden] > 0.5
        overlap = (guess & truth).sum(axis=(1, 2)) / np.maximum(1, (guess | truth).sum(axis=(1, 2)))
        model.score = float(overlap.mean())
        if log:
            print(f"letters never seen in training: overlap {model.score:.2f} (1.00 is identical)")
    return model, history


def save(model, chars, writers, out=OUT):
    Path(out).mkdir(parents=True, exist_ok=True)
    model.save_weights(str(Path(out, "weights.npz")))
    meta = {"chars": chars, "writers": writers, "styles": model.styles.tolist()}
    Path(out, "meta.json").write_text(json.dumps(meta), "utf-8")


def load(out=OUT):
    meta = json.loads(Path(out, "meta.json").read_text("utf-8"))
    model = Writer(len(meta["chars"]))
    model.load_weights(str(Path(out, "weights.npz")))
    model.styles = np.array(meta["styles"], dtype=np.float32)
    return model, meta["chars"], meta["writers"]


def new_style(model, seed=None):
    """A writer who does not exist: a random blend of the real ones."""
    mix = np.random.default_rng(seed).dirichlet(np.ones(len(model.styles)))
    return (mix @ model.styles).astype(np.float32)


def draw(model, style, wobble=0.0, seed=None):
    """Every letter in one style, as (n_chars, HEIGHT, WIDTH) ink; above 0.5 is inside."""
    n = model.letter.weight.shape[0]
    z = np.repeat(style[None], n, axis=0)
    z = z + wobble * np.random.default_rng(seed).standard_normal(z.shape)
    return (np.array(model.decode(mx.arange(n), mx.array(z.astype(np.float32)))) + 1) / 2


# ---------- images back to pen strokes ----------

def trace(image, threshold=0.5):
    """Centre lines of the ink as lists of (x, y) pixels."""
    left = {(int(y), int(x)) for y, x in zip(*np.nonzero(skeletonize(image > threshold)))}

    def near(p):  # straight neighbours first, so corners are not cut
        steps = ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, -1), (-1, 1))
        return [q for q in ((p[0] + dy, p[1] + dx) for dy, dx in steps) if q in left]

    strokes = []
    while left:
        ends = [p for p in left if len(near(p)) == 1]
        point = min(ends or left, key=lambda p: (p[1], p[0]))
        path = [point]
        left.discard(point)
        while near(point):
            point = near(point)[0]
            path.append(point)
            left.discard(point)
        if len(path) < 3:
            y, x = path[0]
            path = [(y, x), (y, x + 1)]
        strokes.append([(x, y) for y, x in path])
    return strokes


def to_glyph(strokes):
    """Library glyph: drawn width plus smooth SVG paths starting at x = 1."""
    if not strokes:
        return None
    min_x = min(x for s in strokes for x, _ in s)
    paths, width = [], 0.0
    for s in strokes:
        points = s[::3] + ([] if (len(s) - 1) % 3 == 0 else [s[-1]])
        pts = [(round((x - min_x) / 2 + 1, 1), round((y - 6) / 2, 1)) for x, y in points]
        width = max(width, max(x for x, _ in pts))
        d = f"M{pts[0][0]} {pts[0][1]}"
        for (x, y), (nx, ny) in zip(pts[1:-1], pts[2:]):
            d += f" Q{x} {y} {round((x + nx) / 2, 2)} {round((y + ny) / 2, 2)}"
        paths.append(d + f" L{pts[-1][0]} {pts[-1][1]}")
    return {"width": round(width + 3.5, 1), "d": " ".join(paths)}


def export(model, chars, style, path, variants=3, wobble=0.25):
    """Write {char: {width, variantWidths, variants}} in the library's glyph shape."""
    drawn = [draw(model, style, wobble, seed=v) for v in range(variants)]
    glyphs = {}
    for i, char in enumerate(chars):
        made = [g for g in (to_glyph(trace(d[i])) for d in drawn) if g]
        if made:
            glyphs[char] = {"width": made[0]["width"], "variantWidths": [g["width"] for g in made],
                            "variants": [g["d"] for g in made]}
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(glyphs, ensure_ascii=False), "utf-8")
    return glyphs
