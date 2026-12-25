"""Label real handwriting word by word: see a word, type it, check the cuts, save.

Labels are kept in data/labels.json; the cut letters go to data/letters/<writer>/.
"""

import io
import json

import numpy as np
from PIL import Image, ImageDraw
from skimage.measure import label, regionprops
from skimage.morphology import dilation

import hand

DESCENDERS = set("gjpqyQ,;()[]{}|_")


def find_words(mask, rtl=False):
    """Word boxes (top, left, bottom, right) in reading order."""
    heights = [r.bbox[2] - r.bbox[0] for r in regionprops(label(mask)) if r.area > 40]
    if not heights:
        return []
    h = float(np.median(heights))
    near = dilation(mask, np.ones((int(h * 0.25) | 1, int(h * 0.45) | 1)))
    boxes = []
    for r in regionprops(label(near)):
        rows, cols = np.nonzero(mask[r.slice] & r.image)  # tight around the real ink
        if not len(rows):
            continue
        top, left = r.bbox[0] + rows.min(), r.bbox[1] + cols.min()
        bottom, right = r.bbox[0] + rows.max() + 1, r.bbox[1] + cols.max() + 1
        if h * 0.6 <= bottom - top <= h * 4 and right - left >= h * 0.3:  # not a speck, dash or whole block
            boxes.append((int(top), int(left), int(bottom), int(right)))
    rows = []
    for box in sorted(boxes, key=lambda b: b[0] + b[2]):
        middle = (box[0] + box[2]) / 2
        if rows and middle - rows[-1][0] < h:
            rows[-1][1].append(box)
        else:
            rows.append((middle, [box]))
    return [b for _, row in rows for b in sorted(row, key=lambda b: -b[1] if rtl else b[1])]


def keys_of(text):
    """Letter keys of one typed word, in the order they sit on paper, left to right."""
    if not hand.is_rtl(text):  # English print and cursive share one shape per letter; more examples each
        return [c for c in text if not c.isspace()]
    return [key for piece in hand.line_pieces(text) for key in piece[::-1]]


def split(word, cuts):
    """One mask per letter. A dot or mark that mostly lies in one letter goes there whole."""
    edges = [0, *cuts, word.shape[1]]
    parts = [np.zeros_like(word) for _ in edges[1:]]
    for r in regionprops(label(word)):
        rows, cols = r.coords[:, 0], r.coords[:, 1]
        share = [np.mean((cols >= a) & (cols < b)) for a, b in zip(edges, edges[1:])]
        if max(share) >= 0.75:
            parts[int(np.argmax(share))][rows, cols] = True
        else:  # a joining stroke: cut it
            for part, a, b in zip(parts, edges, edges[1:]):
                keep = (cols >= a) & (cols < b)
                part[rows[keep], cols[keep]] = True
    return parts


def save_word(word, keys, cuts, writer, name, scale, rtl, data=None):
    """Write one picture per letter. `scale` is the page's cap (or alef) height in pixels."""
    out = (data or hand.DATA) / "letters" / writer
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob(f"*_{name}_*.png"):  # labelled before: replace
        old.unlink()
    parts = split(word, cuts)
    boxes = []
    for part in parts:
        rows, cols = np.nonzero(part)
        boxes.append((rows.min(), cols.min(), rows.max() + 1, cols.max() + 1) if len(rows) else None)
    if rtl:  # Arabic sits on its joining stroke, the fullest row
        baseline = int(word.sum(axis=1).argmax()) + 1
    else:  # Latin rests on the line; letters with tails do not say where it is
        feet = [b[2] for b, k in zip(boxes, keys) if b and k[0] not in DESCENDERS]
        baseline = np.median(feet or [word.shape[0]])
    saved = 0
    for i, (part, box, key) in enumerate(zip(parts, boxes, keys)):
        if box is None:
            continue
        char, _, form = (key, "", "") if len(key) == 1 else key.partition(".")  # "." is a letter too
        stem = "u" + "+".join(f"{ord(c):04x}" for c in char) + (f"-{form}" if form else "")
        hand.to_canvas(part, box, baseline, scale).save(out / f"{stem}_{name}_{i}.png")
        saved += 1
    return saved


class Labeler:
    """The notebook tool. `Labeler("w01").show()`; Arabic writers need rtl=True."""

    def __init__(self, writer, rtl=False, data=None):
        import ipywidgets as w

        self.writer, self.rtl, self.data = writer, rtl, data or hand.DATA
        self.file = self.data / "labels.json"
        self.labels = json.loads(self.file.read_text("utf-8")) if self.file.exists() else {}
        self.words = []  # (page name, box, mask, scale)
        for page in sorted((self.data / "pages" / writer).glob("*.png")):
            mask = np.asarray(Image.open(page)) < 128
            boxes = find_words(mask, rtl)
            if boxes:
                scale = 0.75 * float(np.median([b[2] - b[0] for b in boxes]))
                self.words += [(page.stem, b, mask[b[0]:b[2], b[1]:b[3]], scale) for b in boxes]
        if not self.words:
            raise FileNotFoundError(f"No pages in {self.data / 'pages' / writer}")
        self.at = next((i for i in range(len(self.words)) if self.key(i) not in self.labels), 0)

        self.status, self.picture = w.HTML(), w.Image(format="png")
        self.text = w.Text(description="Word", placeholder="type it, then press Enter", continuous_update=False)
        self.cuts = w.Text(description="Cuts", continuous_update=False)
        self.save = w.Button(description="Save", button_style="success")
        skip, back = w.Button(description="Skip"), w.Button(description="Back")
        self.text.observe(lambda _: self.suggest(), names="value")
        self.cuts.observe(lambda _: self.draw(), names="value")
        self.save.on_click(lambda _: self.keep())
        skip.on_click(lambda _: self.skip())
        back.on_click(lambda _: self.go(self.at - 1))
        self.box = w.VBox([self.status, self.picture, self.text, self.cuts, w.HBox([self.save, skip, back])])
        self.go(self.at)

    def key(self, i):
        page, box = self.words[i][:2]
        return f"{self.writer}/{page}/{'-'.join(map(str, box))}"

    def go(self, i):
        self.at = max(0, min(i, len(self.words) - 1))
        old = self.labels.get(self.key(self.at)) or {}
        self.text.value = old.get("text", "")
        self.cuts.value = " ".join(map(str, old.get("cuts", [])))
        done = sum(1 for k, v in self.labels.items() if v and k.startswith(self.writer + "/"))
        self.status.value = f"<b>{self.writer}</b>: word {self.at + 1} of {len(self.words)} ({self.words[self.at][0]}). Labelled: {done}"
        self.draw()

    def numbers(self):
        width = self.words[self.at][2].shape[1]
        return sorted({int(n) for n in self.cuts.value.split() if n.isdigit() and 0 < int(n) < width})

    def suggest(self):
        keys = keys_of(self.text.value.strip())
        word = self.words[self.at][2]
        self.cuts.value = " ".join(map(str, hand.suggest_cuts(word, len(keys)))) if keys else ""
        self.draw()

    def draw(self):
        word = self.words[self.at][2]
        zoom = max(1, min(6, 160 // word.shape[0]))
        image = Image.fromarray(np.where(word, 0, 255).astype(np.uint8)).convert("RGB")
        image = image.resize((image.width * zoom, image.height * zoom), Image.NEAREST)
        pen = ImageDraw.Draw(image)
        for x in self.numbers():
            pen.line([(x * zoom, 0), (x * zoom, image.height)], fill=(220, 0, 0), width=2)
        buffer = io.BytesIO()
        image.save(buffer, "png")
        self.picture.value = buffer.getvalue()

    def keep(self):
        text = self.text.value.strip()
        keys, cuts = keys_of(text), self.numbers()
        if not keys or len(cuts) != len(keys) - 1:
            self.status.value = f"<b style='color:#c00'>{len(keys)} letters need {max(0, len(keys) - 1)} cuts, there are {len(cuts)}.</b>"
            return
        page, _, word, scale = self.words[self.at]
        box = self.key(self.at).rsplit("/", 1)[1]
        save_word(word, keys, cuts, self.writer, f"{page}-{box}", scale, self.rtl, self.data)
        self.remember({"text": text, "cuts": cuts})

    def skip(self):
        self.remember(None)

    def remember(self, value):
        self.labels[self.key(self.at)] = value
        self.file.write_text(json.dumps(self.labels, ensure_ascii=False, indent=1), "utf-8")
        self.go(self.at + 1)

    def show(self):
        from IPython.display import display

        display(self.box)
