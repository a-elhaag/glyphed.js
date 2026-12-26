"""Turn phone photos and scans (HEIC, JPEG, PNG, PDF) into flat black-on-white pages."""

import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pypdfium2
from PIL import Image, ImageOps
from scipy.ndimage import binary_fill_holes, label as run_label, uniform_filter
from skimage.filters import threshold_otsu
from skimage.measure import label, regionprops
from skimage.morphology import closing, dilation, opening, remove_small_objects
from skimage.transform import rotate


def open_pages(path):
    """Every page of one file as a grey PIL image. HEIC goes through macOS `sips`."""
    path = Path(path)
    kind = path.suffix.lower()
    if kind == ".pdf":
        return [page.render(scale=2.5).to_pil().convert("L") for page in pypdfium2.PdfDocument(path)]
    if kind == ".heic":
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "page.png"
            subprocess.run(["sips", "-s", "format", "png", str(path), "--out", str(out)], check=True, capture_output=True)
            return [ImageOps.exif_transpose(Image.open(out)).convert("L")]
    return [ImageOps.exif_transpose(Image.open(path)).convert("L")]


def crop_paper(gray):
    """Keep the biggest bright area (the sheet), dropping table, rug and spiral around it."""
    small = gray[::8, ::8]
    bright = opening(small > threshold_otsu(small), np.ones((5, 5)))
    regions = regionprops(label(binary_fill_holes(bright)))
    if not regions:
        return gray, np.ones(gray.shape, dtype=bool)
    sheet = max(regions, key=lambda r: r.area)
    y0, x0, y1, x1 = (8 * v for v in sheet.bbox)
    inside = np.zeros(small.shape, dtype=bool)
    inside[sheet.slice] = sheet.image_filled
    inside = np.kron(inside, np.ones((8, 8), dtype=bool))[: gray.shape[0], : gray.shape[1]]
    inside = np.pad(inside, [(0, gray.shape[i] - inside.shape[i]) for i in (0, 1)])
    return gray[y0:y1, x0:x1], inside[y0:y1, x0:x1]


def ink_of(gray, inside):
    """Ink where a pixel is clearly darker than the paper around it, whatever the lighting."""
    block = max(31, min(gray.shape) // 30) | 1
    paper = uniform_filter(gray.astype(float), block)
    mask = (gray < paper * 0.89) & inside
    mask &= ~dilation(~inside, np.ones((15, 15)))  # the sheet's own edge is not ink
    return remove_small_objects(mask, max_size=5)


def skew_angle(mask):
    """The turn that makes text rows sharpest."""
    small = mask[::4, ::4].astype(float)
    return max(np.arange(-7, 7.5, 0.5), key=lambda a: rotate(small, a, order=0).sum(axis=1).var())


def remove_rules(mask):
    """Take out ruled notebook lines: thin, flat marks that run far across the page.

    Only the reach decides, because Arabic joining strokes are also thin and flat, but short.
    """
    width = mask.shape[1]
    flat = opening(closing(mask, np.ones((1, 9))), np.ones((1, max(15, width // 70))))
    pieces = label(closing(flat, np.ones((3, width // 40))))
    long = [r.label for r in regionprops(pieces) if r.bbox[3] - r.bbox[1] > width * 0.25]
    rules = dilation(flat & np.isin(pieces, long), np.ones((3, 1)))
    # Where a letter crosses or rests on a line, the ink there is taller than the line itself: keep it.
    runs = run_label(mask, structure=[[0, 1, 0]] * 3)[0]
    tall = np.bincount(runs.ravel())[runs]
    if not (rules & mask).any():
        return mask
    cleaned = mask & ~(rules & (tall <= np.median(tall[rules & mask]) + 1))
    return remove_small_objects(cleaned, max_size=5)


def clean_scan(image):
    """For flat scans (CamScanner PDFs): keep the grey detail and lift the ruled lines out of it."""
    image = image.resize((1600, round(image.height * 1600 / image.width)), Image.LANCZOS)
    gray = np.asarray(image, dtype=float)
    ink = gray < 180
    angle = skew_angle(ink)
    gray = rotate(gray, angle, order=1, cval=255, preserve_range=True)
    ink = gray < 180
    ruled = ink[:, 200:-100].mean(axis=1) > 0.4  # rows that are dark most of the way across
    ruled = dilation(ruled, np.ones(5))
    out = ink.copy()
    for top, bottom in np.flatnonzero(np.diff(np.r_[0, ruled, 0])).reshape(-1, 2):
        band = gray[top:bottom]
        level = np.median(band.min(axis=0)[band.min(axis=0) < 200]) if (band.min(axis=0) < 200).any() else 255
        above = ink[max(0, top - 3):top].any(axis=0)
        below = ink[bottom:bottom + 3].any(axis=0)
        through = dilation(above, np.ones(3)) & dilation(below, np.ones(3))
        out[top:bottom] = (band < level - 35) | ((band < 180) & (through | above & (band < level - 10)))
    out[:, :150] = False  # the spiral binding
    out = remove_small_objects(out, max_size=6)
    return Image.fromarray(np.where(out, 0, 255).astype(np.uint8))


def clean_flat(image, turn=0):
    """For flat, evenly lit scans of lined paper: level the page, then take out only long straight lines."""
    image = image.rotate(turn, expand=True)
    image = image.resize((1600, round(image.height * 1600 / image.width)), Image.LANCZOS)
    gray = np.asarray(image, dtype=float)
    paper = uniform_filter(gray, 51)
    mask = (gray < paper * 0.9) & (gray < 215)
    angle = skew_angle(mask)
    mask = rotate(mask.astype(float), angle, order=1) > 0.35
    straight = opening(closing(mask, np.ones((1, 7))), np.ones((1, 110)))
    if (straight & mask).any():
        runs = run_label(mask, structure=[[0, 1, 0]] * 3)[0]  # vertical runs: a letter crossing a line is taller
        tall = np.bincount(runs.ravel())[runs]
        rules = dilation(straight, np.ones((3, 1)))
        mask &= ~(rules & (tall <= np.median(tall[straight & mask]) + 2))
    mask = remove_small_objects(mask, max_size=8)
    return Image.fromarray(np.where(mask, 0, 255).astype(np.uint8))


def clean_page(image, turn=0):
    """Upright, cropped, level page without ruled lines. `turn` is degrees anticlockwise."""
    gray = np.asarray(image.rotate(turn, expand=True))
    if gray.shape[1] > 2400:
        image = Image.fromarray(gray)
        gray = np.asarray(image.resize((2400, round(image.height * 2400 / image.width)), Image.LANCZOS))
    gray, inside = crop_paper(gray)
    mask = ink_of(gray, inside)
    angle = skew_angle(mask)
    mask = rotate(mask.astype(float), angle, order=1) > 0.3  # low, so thin strokes and dots survive
    return Image.fromarray(np.where(remove_rules(mask), 0, 255).astype(np.uint8))


if __name__ == "__main__":
    import sys

    if len(sys.argv) != 3:
        sys.exit("python pages.py <folder of photos or scans> <latin|arabic>/<writer>")
    source, writer = Path(sys.argv[1]), Path(__file__).parent / "data" / "pages" / sys.argv[2]
    writer.mkdir(parents=True, exist_ok=True)
    number = 0
    for file in sorted(source.iterdir()):
        if file.suffix.lower() not in (".png", ".jpg", ".jpeg", ".heic", ".pdf"):
            continue
        clean = clean_flat if file.suffix.lower() == ".pdf" else clean_page
        for page in open_pages(file):
            number += 1
            clean(page).save(writer / f"p{number:03}.png")
    print(number, "pages in", writer)
