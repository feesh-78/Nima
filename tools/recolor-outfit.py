#!/usr/bin/env python3
"""Crée des variantes de couleur d'une tenue, sans toucher au personnage.

L'héroïne doit garder exactement le même visage : plutôt que de régénérer
une image, on recolore seulement le vêtement (zone + plage de couleurs).

Les variantes sont décrites dans tools/recolor-variants.json :
  { "sortie": { "source": "soiree", "rules": [ { ...règle... } ] } }
Une règle sélectionne des pixels (box = [x1, y1, x2, y2] sur l'image
800 x 1200, h/s/v = plages de teinte 0-360, saturation et luminosité 0-1)
puis applique une opération :
  - "dark"  : colore un tissu noir (color = "#rrggbb")
  - "hue"   : change la teinte d'un tissu coloré (hue = 0-360, sat et val = multiplicateurs)
  - "tint"  : teinte un tissu blanc ou crème (color = "#rrggbb")
  - "black" : passe un tissu coloré en noir

Usage : python3 tools/recolor-outfit.py            (toutes les variantes)
        python3 tools/recolor-outfit.py soiree-rouge
"""
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUTFITS = os.path.join(ROOT, "jeu", "assets", "outfits")


def rgb_to_hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(axis=2), a.min(axis=2)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0)
    gc = np.where(m, (mx - g) / np.where(m, d, 1), 0)
    bc = np.where(m, (mx - b) / np.where(m, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2.0 + rc - bc, 4.0 + gc - rc))
    h = (h / 6.0) % 1.0
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    return h * 360, s, mx


def hsv_to_rgb(h, s, v):
    h = (h % 360) / 60.0
    i = np.floor(h).astype(int) % 6
    f = h - np.floor(h)
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    r = np.choose(i, [v, q, p, p, t, v])
    g = np.choose(i, [t, v, v, q, p, p])
    b = np.choose(i, [p, p, t, v, v, q])
    return np.dstack([r, g, b])


def hex_rgb(c):
    return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def in_range(x, lo_hi):
    lo, hi = lo_hi
    return (x >= lo) & (x <= hi) if lo <= hi else (x >= lo) | (x <= hi)  # plage qui passe par 0°


def apply_rule(a, rule):
    rgb, alpha = a[..., :3], a[..., 3]
    h, s, v = rgb_to_hsv(rgb)
    hgt, wid = alpha.shape
    yy, xx = np.mgrid[0:hgt, 0:wid]
    x1, y1, x2, y2 = rule.get("box", [0, 0, wid, hgt])
    mask = (xx >= x1) & (xx < x2) & (yy >= y1) & (yy < y2) & (alpha > 0.3)
    for key, chan in (("h", h), ("s", s), ("v", v)):
        if key in rule:
            mask &= in_range(chan, rule[key])
    for ex in rule.get("exclude", []):
        ex1, ey1, ex2, ey2 = ex
        mask &= ~((xx >= ex1) & (xx < ex2) & (yy >= ey1) & (yy < ey2))
    # bord adouci pour éviter les pixels isolés
    soft = np.asarray(
        Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    ).astype(np.float32) / 255
    soft = np.where(mask, np.maximum(soft, 0.85), soft * 0.0)[..., None]

    op = rule["op"]
    if op == "dark":
        c = hex_rgb(rule["color"])
        lum = np.clip(rule.get("lift", 0.22) + v * rule.get("gain", 1.9), 0, 1)[..., None]
        keep = np.clip((v - 0.04) / 0.10, 0, 1)[..., None]  # les contours restent foncés
        new = rgb * (1 - keep) + (c * lum + (1 - c) * np.clip(lum - 0.75, 0, 1) * 1.5) * keep
    elif op == "hue":
        new = hsv_to_rgb(
            np.full_like(h, rule["hue"]),
            np.clip(s * rule.get("sat", 1.0), 0, 1),
            np.clip(v * rule.get("val", 1.0), 0, 1),
        )
    elif op == "tint":
        c = hex_rgb(rule["color"])
        new = rgb * (c * rule.get("strength", 1.0) + (1 - rule.get("strength", 1.0)))
    elif op == "black":
        grey = v[..., None] * np.ones(3)
        new = np.clip(grey * rule.get("val", 0.32) + rule.get("lift", 0.02), 0, 1) * np.array([1.0, 0.98, 1.05])
    else:
        sys.exit(f"opération inconnue : {op}")
    a[..., :3] = rgb * (1 - soft) + np.clip(new, 0, 1) * soft
    return a


def build(name, spec):
    src = os.path.join(OUTFITS, spec["source"] + ".webp")
    a = np.asarray(Image.open(src).convert("RGBA")).astype(np.float32) / 255
    a = a.copy()
    for rule in spec["rules"]:
        a = apply_rule(a, rule)
    dst = os.path.join(OUTFITS, name + ".webp")
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), "RGBA").save(dst, "WEBP", quality=90, method=6)
    print(dst)


if __name__ == "__main__":
    with open(os.path.join(os.path.dirname(__file__), "recolor-variants.json"), encoding="utf-8") as f:
        variants = json.load(f)
    wanted = sys.argv[1:] or list(variants)
    for name in wanted:
        build(name, variants[name])
