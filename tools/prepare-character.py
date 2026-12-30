#!/usr/bin/env python3
"""Prépare une illustration de personnage pour le jeu.

Recadre l'image (PNG à fond transparent) sur le personnage, la place sur un
canevas commun 800 x 1200 (pieds en bas, centré) et l'enregistre en WebP.
Toutes les tenues ont ainsi la même taille : l'héroïne ne « saute » pas
quand on change de tenue.

Usage : python3 tools/prepare-character.py source.png jeu/assets/outfits/nom.webp
"""
import sys
from PIL import Image

W, H, MARGIN = 800, 1200, 16

def main(src, dst):
    im = Image.open(src).convert("RGBA")
    # ignore les pixels presque transparents (poussières du détourage)
    alpha = im.getchannel("A").point(lambda a: 255 if a > 24 else 0)
    box = alpha.getbbox()
    if not box:
        sys.exit(f"{src} : image vide")
    im = im.crop(box)
    scale = min((W - 2 * MARGIN) / im.width, (H - 2 * MARGIN) / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.paste(im, ((W - im.width) // 2, H - MARGIN - im.height), im)
    canvas.save(dst, "WEBP", quality=90, method=6)
    print(f"{dst} : {canvas.size}")

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
