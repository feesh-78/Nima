#!/usr/bin/env python3
"""Découpe une planche de sprites générée par IA (grille régulière) en fichiers WebP.

Chaque case de la grille est détourée et recadrée comme avec chroma-key.py.

Usage : python3 tools/split-sheet.py planche.png COLONNESxLIGNES taille_max sortie1.webp sortie2.webp …
        python3 tools/split-sheet.py planche.png auto taille_max sortie1.webp …
(les sorties sont données ligne par ligne, de gauche à droite ; « auto » repère
 les sprites d'après le vide qui les sépare, pour les planches irrégulières)
"""
import importlib.util
import os
import sys
import tempfile
from PIL import Image

spec = importlib.util.spec_from_file_location("ck", os.path.join(os.path.dirname(__file__), "chroma-key.py"))
ck = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ck)


def bands(profile, min_gap=6, min_size=24):
    """Regroupe les indices « occupés » d'un profil (lignes ou colonnes) en bandes séparées par du vide."""
    out, start, gap = [], None, 0
    for i, used in enumerate(profile):
        if used:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                if i - gap - start >= min_size:
                    out.append((start, i - gap + 1))
                start, gap = None, 0
    if start is not None and len(profile) - start >= min_size:
        out.append((start, len(profile)))
    return out


def auto_cells(rgba, min_area=0.004):
    """Trouve les sprites d'une planche : chaque « île » de pixels opaques est un sprite.
    Les îles sont rendues dans l'ordre de lecture (ligne par ligne, de gauche à droite)."""
    import numpy as np
    from PIL import ImageDraw, ImageFilter
    k = 4  # on travaille sur une version réduite, c'est bien assez précis
    small = rgba.getchannel("A").resize((rgba.width // k, rgba.height // k), Image.BILINEAR)
    mask = small.point(lambda v: 255 if v > 40 else 0).filter(ImageFilter.MaxFilter(3)).copy()
    boxes = []
    label = 1
    px = mask.load()
    for y in range(mask.height):
        for x in range(mask.width):
            if px[x, y] != 255:
                continue
            ImageDraw.floodfill(mask, (x, y), label)
            ys, xs = np.nonzero(np.asarray(mask) == label)
            if len(xs) >= min_area * mask.width * mask.height:
                boxes.append((xs.min() * k, ys.min() * k, (xs.max() + 1) * k, (ys.max() + 1) * k))
            label = label % 250 + 1
            px = mask.load()
    # ordre de lecture : on regroupe par lignes d'après le centre vertical
    boxes.sort(key=lambda b: (b[1] + b[3]) / 2)
    rows, current = [], []
    for b in boxes:
        cy = (b[1] + b[3]) / 2
        if current and cy > current[-1][3] - (current[-1][3] - current[-1][1]) * 0.25:
            rows.append(current)
            current = []
        current.append(b)
    if current:
        rows.append(current)
    return [b for row in rows for b in sorted(row, key=lambda b: b[0])]


def save_cell(cell, dst, max_size):
    scale = min(1.0, max_size / max(cell.size))
    if scale < 1.0:
        cell = cell.resize((round(cell.width * scale), round(cell.height * scale)), Image.LANCZOS)
    cell.save(dst, "WEBP", quality=90, method=6)
    print(f"{dst} : {cell.size}")


def main(src, grid, max_size, outputs):
    if grid == "auto":
        im = Image.open(src)
        rgba = im.convert("RGBA") if ck.has_transparency(im) else ck.key_green(im)
        cells = auto_cells(rgba)
        if len(cells) != len(outputs):
            sys.exit(f"{len(cells)} sprites trouvés, {len(outputs)} fichiers de sortie donnés")
        for box, dst in zip(cells, outputs):
            cell = rgba.crop(box)
            inner = cell.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
            save_cell(cell.crop(inner), dst, max_size)
        return
    cols, rows = (int(v) for v in grid.lower().split("x"))
    if len(outputs) != cols * rows:
        sys.exit(f"il faut {cols * rows} fichiers de sortie")
    im = Image.open(src)
    w, h = im.width // cols, im.height // rows
    for i, dst in enumerate(outputs):
        cell = im.crop(((i % cols) * w, (i // cols) * h, (i % cols + 1) * w, (i // cols + 1) * h))
        with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
            cell.save(tmp.name)
            ck.prepare(tmp.name, dst, max_size)


if __name__ == "__main__":
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:])
