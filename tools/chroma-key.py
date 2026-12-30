#!/usr/bin/env python3
"""Prépare un sprite généré par IA (bâtiment, meuble, portrait…) pour le jeu.

- Si l'image a déjà un fond transparent : elle est gardée telle quelle.
- Sinon elle doit être sur fond vert uni (#00FF00) : le vert relié aux bords
  de l'image est supprimé (les plantes vertes à l'intérieur du dessin sont
  conservées), et le reflet vert des contours est retiré.
Dans les deux cas : recadrage sur le sujet, réduction à la taille demandée,
enregistrement en WebP.

Usage : python3 tools/chroma-key.py source.png destination.webp [taille_max]
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def has_transparency(im):
    return im.mode == "RGBA" and im.getchannel("A").getextrema()[0] < 16


def key_green(im):
    rgb = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = g - np.maximum(r, b)  # « verdeur » de chaque pixel

    # Zone « peut-être du fond » : assez verte et assez claire.
    maybe = ((green > 45) & (g > 120)).astype(np.uint8) * 255
    mask = Image.fromarray(maybe).copy()  # copie : l'image doit être modifiable
    w, h = mask.size
    # On ne garde que le vert relié aux bords (remplissage depuis le pourtour).
    for x in range(0, w, 8):
        for y in (0, h - 1):
            if mask.getpixel((x, y)) == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    for y in range(0, h, 8):
        for x in (0, w - 1):
            if mask.getpixel((x, y)) == 255:
                ImageDraw.floodfill(mask, (x, y), 128)
    background = np.asarray(mask) == 128
    # Vert très pur enfermé dans le dessin (trou d'une paire de ciseaux…) : du fond aussi.
    background |= (green > 150) & (g > 200)

    soft = 1.0 - np.clip((green - 45.0) / 75.0, 0, 1)  # bord adouci
    alpha = np.where(background, soft, 1.0)
    # Retire le reflet vert sur les pixels du bord.
    edge = np.asarray(
        Image.fromarray((background * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    ) > 0
    g = np.where(edge, np.minimum(g, np.maximum(r, b)), g)
    # Halos lumineux qui ont pris la couleur du fond : on leur retire le vert.
    g = np.where((green > 40) & (g > 140), np.maximum(r, b), g)

    out = np.dstack([r, g, b, alpha * 255]).astype(np.uint8)
    res = Image.fromarray(out, "RGBA")
    a = res.getchannel("A").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    res.putalpha(a)
    return res


def prepare(src, dst, max_size=512):
    im = Image.open(src)
    res = im.convert("RGBA") if has_transparency(im) else key_green(im)
    box = res.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
    if not box:
        sys.exit(f"{src} : rien à garder")
    res = res.crop(box)
    scale = min(1.0, max_size / max(res.size))
    if scale < 1.0:
        res = res.resize((round(res.width * scale), round(res.height * scale)), Image.LANCZOS)
    res.save(dst, "WEBP", quality=90, method=6)
    print(f"{dst} : {res.size}")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    prepare(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 512)
