"""Run: .venv/bin/python test_label.py"""

import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

import hand
import label

with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)
    page = Image.new("L", (400, 120), 255)
    d = ImageDraw.Draw(page)
    for x in (20, 50, 250, 280):  # two words of two bars each
        d.rectangle([x, 30, x + 8, 80], fill=0)
    (tmp / "pages" / "w01").mkdir(parents=True)
    page.save(tmp / "pages" / "w01" / "p1.png")

    tool = label.Labeler("w01", data=tmp)
    assert len(tool.words) == 2, tool.words
    tool.text.value = "ll"
    assert len(tool.numbers()) == 1 and 9 <= tool.numbers()[0] <= 30, tool.cuts.value
    tool.keep()
    assert tool.at == 1 and len(list((tmp / "letters" / "w01").glob("u006c_*.png"))) == 2
    tool.skip()
    tool.go(0)
    assert tool.text.value == "ll"
    tool.keep()  # saving again replaces, does not add
    assert len(list((tmp / "letters" / "w01").glob("*.png"))) == 2
    assert hand.load_letters(tmp)[3] == ["l"]
    assert label.Labeler("w01", data=tmp).at == 0  # everything already handled

assert label.keys_of("بب") == ["ب.fina", "ب.init"]
print("ok")

# a full stop is a letter, not a form separator
import numpy as np, tempfile, pathlib
d = pathlib.Path(tempfile.mkdtemp())
label.save_word(np.ones((20, 10), bool), ["."], [], "t", "p", 20, False, data=d)
assert hand.key_of(next((d / "letters" / "t").glob("*.png"))) == "."
