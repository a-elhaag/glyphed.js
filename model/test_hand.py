"""Run: .venv/bin/python test_hand.py"""

import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import hand

assert hand.pieces("كتاب") == [["ك.init", "ت.medi", "ا.fina"], ["ب"]]
assert hand.pieces("ـبـ") == [["ب.medi"]] and hand.pieces("لا") == [["لا"]]
assert hand.pieces("cat") == [["c.init", "a.medi", "t.fina"]]
assert hand.line_pieces("بب ١ ٢") == [["٢"], ["١"], ["ب.init", "ب.fina"]]
assert hand.line_pieces("بب ١٢")[0] == ["١.init", "٢.fina"]

assert hand.line_pieces("نو+ر") == [["ن.init", "و.fina", "ر"]] and hand.line_pieces("+") == [["+"]]

with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    page = Image.new("L", (400, 200), 255)
    d = ImageDraw.Draw(page)
    d.line([(20, 40), (20, 90)], fill=0, width=5)  # l
    d.ellipse([60, 60, 90, 90], outline=0, width=5)  # o
    d.line([(120, 60), (120, 90)], fill=0, width=5)  # i ...
    d.ellipse([117, 45, 124, 52], fill=0)  # ... and its dot
    page.save(tmp / "p.png")
    (tmp / "p.txt").write_text("l o i", "utf-8")

    saved, problems, _ = hand.cut_page(tmp / "p.png", "w01", data=tmp)
    assert (saved, problems) == (3, []), (saved, problems)

    # two thick letters joined by a thin baseline stroke: cut in the thin part, right letter first
    joined = Image.new("L", (300, 140), 255)
    d = ImageDraw.Draw(joined)
    d.ellipse([60, 60, 100, 100], outline=0, width=6)
    d.line([(82, 97), (160, 97)], fill=0, width=4)
    d.line([(160, 40), (160, 99)], fill=0, width=8)
    joined.save(tmp / "j.png")
    (tmp / "j.txt").write_text("بب", "utf-8")
    saved, problems, found = hand.cut_page(tmp / "j.png", "w01", data=tmp / "arabic")
    assert (saved, problems) == (2, []) and 40 < found[0][2][0] < 98, (saved, problems, found[0][2])
    assert hand.load_letters(tmp / "arabic")[3] == ["ب.fina", "ب.init"]
    hand.set_cut(tmp / "j.png", "1-1", [50])
    assert hand.cut_page(tmp / "j.png", "w01", data=tmp / "arabic")[2][0][2] == [50]

    images, c, w, chars, writers = hand.load_letters(tmp)
    assert chars == ["i", "l", "o"] and writers == ["w01"] and images.shape == (3, 64, 96)

    glyph = hand.to_glyph(hand.trace(images[chars.index("l")]))
    assert glyph["d"].startswith("M") and 3 < glyph["width"] < 10, glyph

    assert len(hand.trace(images[chars.index("i")])) == 2, "stem and dot"

    field = hand.to_sdf(images[chars.index("o")])
    assert field.min() == -1 and field.max() > 0 and ((field > 0) == (images[chars.index("o")] > 0.5)).all()
    model, history = hand.train(images, c, w, len(chars), 1, steps=120, batch=8, refs=2, lr=2e-3, copies=2, log=0)
    assert np.mean(history[-10:]) < np.mean(history[:10]) / 2, (history[:3], history[-3:])
    assert model.styles.shape == (1, 32)
    hand.save(model, chars, writers, tmp / "out")
    model, chars, _ = hand.load(tmp / "out")
    glyphs = hand.export(model, chars, hand.new_style(model, 1), tmp / "out" / "h.json")
    assert set(glyphs) == set(chars), glyphs.keys()

print("ok")
