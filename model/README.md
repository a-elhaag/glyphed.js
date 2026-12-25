# Handwriting model

Learns letter shapes from copybooks written by several people, then blends their styles
into new handwriting and exports it as pen strokes. Runs on Apple Silicon with MLX.

## Setup

```bash
cd model
uv venv --python 3.12 .venv
uv pip install -p .venv -r requirements.txt
.venv/bin/jupyter lab
```

## Data (never committed)

```
data/consent/            each writer's written permission
data/raw/w01/page1.jpg   a scanned page
data/raw/w01/page1.txt   what is written on it, one text line per written line
```

Scan flat, in good light, at 300 dpi or more, on plain paper. Use codes (`w01`), not names.

In the `.txt`, write letters together when they touch on paper and with a space when they
do not. Arabic words are written normally, without harakat; a tatweel marks a form shown
alone (`بـ ـبـ ـب`). If two letters that should not join touch on paper anyway, put `+`
between them (`نو+ر`). Use one script per line.

Joined letters are cut at the thinnest point. The notebook shows every cut; fix wrong ones
with `hand.set_cut`. Cuts are remembered in `page.cuts.json` next to the scan.

Permission should name: commercial use, training a model, and publishing the generated letters.

## Real pages

`pages.py` turns photos, scans and PDFs into clean pages in `data/pages/<writer>/`. The
labeling cells in the notebook then show one word at a time: type it, check the cuts, save.
Labels are kept in `data/labels.json`.

## Notebook

`hand.ipynb` does everything: cut pages into letters, train (`out/weights.npz`), then show
new writers and export `out/hand_<seed>.json`. Joined letters are exported as separate
shapes such as `ب.init` and `a.medi`.

Clear notebook outputs before committing: they contain people's handwriting.

## How the model works

- Letters are learned as distance fields, so a blend of two writers is a shape, not a double image.
- A style encoder reads a few letters by one writer; a decoder redraws any letter in that style.
  A new person can give some letters and get the rest without retraining.
- Slant, size and elastic warps multiply the data; weights are averaged over training.
- A few letters are held back from training, and the printed overlap shows how well they are guessed.

## What to expect

- With one writer it only copies that writer. Blending starts at two; 20 or more gives real variety.
- Blends of very different shapes (two kinds of "a") look blurry.
- Stroke order is guessed from the picture, so the draw-in animation may not follow how a person writes.
- The JSON is not wired into the library yet.
- Generated joined letters are not guaranteed to meet each other yet.
