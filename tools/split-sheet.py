#!/usr/bin/env python3
"""Découpe une planche de sprites générée par IA (grille régulière) en fichiers WebP.

Chaque case de la grille est détourée et recadrée comme avec chroma-key.py.

Usage : python3 tools/split-sheet.py planche.png COLONNESxLIGNES taille_max sortie1.webp sortie2.webp …
(les sorties sont données ligne par ligne, de gauche à droite)
"""
import importlib.util
import os
import sys
import tempfile
from PIL import Image

spec = importlib.util.spec_from_file_location("ck", os.path.join(os.path.dirname(__file__), "chroma-key.py"))
ck = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ck)


def main(src, grid, max_size, outputs):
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
