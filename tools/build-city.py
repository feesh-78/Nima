#!/usr/bin/env python3
"""Fabrique le plan de la grande ville de Nini City : jeu/data/city.json.

La ville est une grille de pâtés de maisons (7 colonnes x 8 rangées) séparés
par des rues, avec au sud la promenade, la plage, la jetée et la mer.
Ce script place les quartiers, les lieux où l'on entre, les monuments à
découvrir, les immeubles du décor, les arbres, les lampadaires, la
circulation, les habitants et les trésors à ramasser.

Pour modifier la ville : changer les listes ci-dessous puis relancer
    python3 tools/build-city.py
Les tests (cd jeu && npm test) vérifient que tout reste accessible à pied.

Unités : « pixels » du plan ; 100 pixels = 1 unité 3D. x vers l'est, y vers le sud.
Un bâtiment est repéré par le milieu de sa façade sud (x, y) : c'est là qu'est la porte.
"""
import json
import os
import random

rnd = random.Random(7)  # toujours la même ville

BW, BH, S = 360, 400, 80  # largeur et hauteur d'un pâté de maisons, largeur d'une rue
COLS, ROWS = 7, 8
bx = lambda c: c * (BW + S)
by = lambda r: r * (BH + S)
W = bx(COLS - 1) + BW  # 3000
CITY_H = by(ROWS - 1) + BH  # 3760 : fin des pâtés de maisons
SAND_Y0, SAND_Y1 = CITY_H + S, CITY_H + S + 240  # la plage, après la promenade
H = SAND_Y1 + 340  # la mer, que l'on parcourt seulement sur la jetée et le ponton
door_y = lambda r: by(r) + BH - 20
mid_x = lambda c: bx(c) + BW // 2

# ---------- quartiers ----------
DISTRICTS = [
    {"id": "campus", "name": "Le Campus", "emoji": "🎓", "color": "#c98f6b", "rects": [[0, 0, 800, 880]]},
    {"id": "hauteurs", "name": "Les Hauteurs", "emoji": "👑", "color": "#b79be8", "rects": [[880, 0, 1240, 880]]},
    {"id": "affaires", "name": "Quartier d'affaires", "emoji": "🏙️", "color": "#7fb4e8", "rects": [[2200, 0, 800, 880]]},
    {"id": "parc", "name": "Parc des Cerisiers", "emoji": "🌸", "color": "#7fd9b0", "rects": [[0, 960, 800, 880]]},
    {"id": "centre", "name": "Centre-ville", "emoji": "💖", "color": "#ff9fd0", "rects": [[880, 960, 1240, 1360]]},
    {"id": "arts", "name": "Quartier des Arts", "emoji": "🎭", "color": "#ffb36b", "rects": [[2200, 960, 800, 1360]]},
    {"id": "lilas", "name": "Les Lilas", "emoji": "🏡", "color": "#c9a6f2", "rects": [[0, 1920, 800, 1360], [880, 2400, 2120, 880]]},
    {"id": "plage", "name": "La Plage", "emoji": "🏖️", "color": "#ffd9a8", "rects": [[0, 3360, 3000, H - 3360]]},
]


def district_of(x, y):
    for d in DISTRICTS:
        for rx, ry, rw, rh in d["rects"]:
            if rx <= x < rx + rw and ry <= y < ry + rh:
                return d["id"]
    return "centre"


# ---------- rues ----------
streets = []
for r in range(ROWS - 1):
    y = by(r) + BH
    x0 = 800 if r == 2 else 0  # le parc interrompt la rue entre ses deux moitiés
    streets.append({"x": x0, "y": y, "w": W - x0, "h": S})
streets.append({"x": 0, "y": CITY_H, "w": W, "h": S, "name": "promenade"})
for c in range(COLS - 1):
    x = bx(c) + BW
    if c == 0:  # le parc interrompt aussi la première avenue
        streets.append({"x": x, "y": 400, "w": S, "h": 560})
        streets.append({"x": x, "y": 1840, "w": S, "h": CITY_H + S - 1840})
    else:
        streets.append({"x": x, "y": 400, "w": S, "h": CITY_H + S - 400})

# ---------- pâtés de maisons (dalles de trottoir) ----------
PARK = [0, 960, 800, 880]
in_park = lambda c, r: c in (0, 1) and r in (2, 3)
blocks = [{"x": 0, "y": 0, "w": W, "h": BH}, {"x": PARK[0], "y": PARK[1], "w": PARK[2], "h": PARK[3]}]
for r in range(1, ROWS):
    for c in range(COLS):
        if not in_park(c, r):
            blocks.append({"x": bx(c), "y": by(r), "w": BW, "h": BH})

# ---------- lieux où l'on entre ----------
places = [
    {"id": "defile", "name": "Palais des Défilés", "emoji": "👑", "c": 3, "r": 0, "width": 330, "minRank": 3},
    {"id": "luxe", "name": "Maison Étoile", "emoji": "💎", "c": 2, "r": 2, "width": 250, "minRank": 3},
    {"id": "agence", "name": "Agence Étoile", "emoji": "⭐", "c": 3, "r": 2, "width": 190, "minRank": 1, "footprintHeight": 110},
    {"id": "studio", "name": "Studio Flash", "emoji": "📸", "c": 4, "r": 2, "width": 240, "minRank": 2},
    {"id": "boutique", "name": "Glam & Co", "emoji": "🛍️", "c": 2, "r": 3, "width": 270, "minRank": 1},
    {"id": "atelier", "name": "L'Atelier", "emoji": "✂️", "c": 4, "r": 3, "width": 250, "minRank": 1},
    {"id": "appart", "name": "Chez toi", "emoji": "🏠", "c": 2, "r": 4, "width": 200, "minRank": 1, "footprintHeight": 100},
    {"id": "cafe", "name": "Café Paillettes", "emoji": "☕", "c": 3, "r": 4, "width": 260, "minRank": 1},
    {"id": "friperie", "name": "Vintage Mania", "emoji": "🕶️", "c": 4, "r": 4, "width": 230, "minRank": 1},
    # la ville 2D de secours n'a pas d'image du salon : elle réutilise celle de la boutique
    {"id": "salon", "name": "Salon Bulle", "emoji": "💇‍♀️", "c": 6, "r": 2, "width": 250, "minRank": 1, "sprite": "assets/city/boutique.webp"},
    # résidences où l'on achète des logements (data/estate.json) ; en 2D elles reprennent l'image de l'immeuble « Chez toi »
    {"id": "res-lilas", "name": "Résidence des Lilas", "emoji": "🏢", "c": 1, "r": 4, "width": 260, "minRank": 1, "sprite": "assets/city/appart.webp"},
    {"id": "res-voiles", "name": "Les Voiles", "emoji": "🏢", "c": 2, "r": 7, "width": 290, "minRank": 1, "sprite": "assets/city/appart.webp"},
    {"id": "tour-azur", "name": "Tour Azur", "emoji": "🏢", "c": 6, "r": 1, "width": 240, "minRank": 1, "sprite": "assets/city/appart.webp"},
    {"id": "villa", "name": "Villa des Hauteurs", "emoji": "🏡", "c": 2, "r": 1, "width": 300, "minRank": 1, "sprite": "assets/city/appart.webp"},
]
for p in places:
    p.setdefault("sprite", f"assets/city/{p['id']}.webp")
    p["x"], p["y"] = mid_x(p["c"]), door_y(p["r"])
place_blocks = {(p["c"], p["r"]) for p in places}
estate_blocks = {(p["c"], p["r"]) for p in places if p["id"] in ("res-lilas", "res-voiles", "tour-azur", "villa")}

# ---------- monuments à découvrir en se promenant ----------
# solid = on ne passe pas à travers ; text = ce que l'on apprend en le découvrant
landmarks = [
    {"id": "observatoire", "name": "L'Observatoire", "emoji": "🔭", "x": 180, "y": 360, "width": 240,
     "text": "On y voit les étoiles… et tous les toits de Nini City."},
    {"id": "universite", "name": "L'Université de la Mode", "emoji": "🎓", "x": 620, "y": 378, "width": 320,
     "text": "Madame Colette y a donné un seul cours. Les élèves en parlent encore."},
    {"id": "tour-miroir", "name": "La Tour Miroir", "emoji": "🏙️", "x": 2820, "y": 378, "width": 200,
     "text": "La plus haute tour de la ville. Les magazines de mode y ont leurs bureaux."},
    {"id": "musee", "name": "Le Musée de la Mode", "emoji": "🏛️", "x": mid_x(5), "y": door_y(2), "width": 320,
     "text": "Une salle entière est consacrée aux robes de soirée des années 2000."},
    {"id": "cinema", "name": "Le Cinéma Étoile", "emoji": "🎬", "x": mid_x(5), "y": door_y(3), "width": 300,
     "text": "Ce soir : « Le Diable s'habille en paillettes ». Séance à 20 h."},
    {"id": "theatre", "name": "Le Théâtre des Lumières", "emoji": "🎭", "x": mid_x(6), "y": door_y(3), "width": 320,
     "text": "Victoire y a joué une fois. Elle n'en parle jamais."},
    {"id": "marche", "name": "Le Marché aux fleurs", "emoji": "💐", "x": mid_x(5), "y": door_y(4) - 10, "width": 300, "footprintHeight": 150,
     "text": "Des pivoines, des tissus, et les meilleurs potins après le café d'Inès."},
    {"id": "carrousel", "name": "Le Carrousel", "emoji": "🎠", "x": mid_x(3), "y": by(5) + 300, "width": 220, "footprintHeight": 200,
     "text": "Il tourne depuis cent ans. Sacha y a pris sa toute première photo."},
    {"id": "kiosque", "name": "Le Kiosque à musique", "emoji": "🎶", "x": 250, "y": 1260, "width": 200, "footprintHeight": 170,
     "text": "Le dimanche, un orchestre y joue pour les promeneurs du parc."},
    {"id": "lac", "name": "Le Lac des Cygnes", "emoji": "🦢", "x": 520, "y": 1745, "width": 420, "solid": False,
     "text": "Deux cygnes y vivent. On dit qu'ils portent bonheur aux stylistes."},
    {"id": "grande-roue", "name": "La Grande Roue", "emoji": "🎡", "x": mid_x(5), "y": door_y(7) - 20, "width": 300, "footprintHeight": 120,
     "text": "De tout là-haut, on voit le Palais des Défilés et la mer en même temps."},
    {"id": "marina", "name": "La Marina", "emoji": "⛵", "x": 340, "y": SAND_Y1 + 20, "width": 300, "solid": False,
     "text": "Les voiliers partent à l'aube. Le ponton est le coin préféré d'Inès pour rêver."},
    {"id": "phare", "name": "Le Phare", "emoji": "🗼", "x": 1500, "y": H - 10, "width": 120, "footprintHeight": 80,
     "text": "Au bout de la jetée, il guide les bateaux… et les stylistes perdues."},
]
for l in landmarks:
    l["model"] = l["id"]
landmark_blocks = {(5, 2), (5, 3), (6, 3), (5, 4), (3, 5), (5, 7)}

# ---------- pelouses, place, eau ----------
lawns = [
    {"x": 30, "y": 990, "w": 740, "h": 820, "park": True},
    {"x": 900, "y": 40, "w": 320, "h": 320},
    {"x": 1780, "y": 40, "w": 320, "h": 320},
    {"x": 1390, "y": 1490, "w": 220, "h": 320, "plaza": True},
    {"x": bx(3) + 40, "y": by(5) + 60, "w": 280, "h": 280, "plaza": True},
]
lake = {"x": 520, "y": 1560, "rx": 215, "ry": 150}
waters = [lake]
blocked = [
    {"x": lake["x"] - 180, "y": lake["y"] - 125, "w": 360, "h": 250},  # le lac
    {"x": 0, "y": SAND_Y1, "w": W, "h": H - SAND_Y1},  # la mer
]
walkways = [
    {"x": 1440, "y": SAND_Y1, "w": 120, "h": H - SAND_Y1, "name": "jetée"},
    {"x": 280, "y": SAND_Y1, "w": 120, "h": 240, "name": "ponton"},
]

# ---------- immeubles du décor ----------
# Ils sont alignés au sud de chaque pâté de maisons : leur façade donne sur la rue,
# et ils ne cachent pas la rue qui passe derrière eux. Seules les tours du nord sont hautes.
STYLE = {  # hauteurs en unités 3D
    "campus": ("campus", 1.5, 2.0), "hauteurs": ("chic", 1.9, 2.4), "affaires": ("office", 2.0, 2.4),
    "centre": ("centre", 1.6, 2.1), "arts": ("arts", 1.5, 2.1), "lilas": ("house", 1.0, 1.4), "plage": ("beach", 1.1, 1.5),
}
buildings = []


def row_of_buildings(x0, x1, y, district, count=3, tall=None):
    style, lo, hi = STYLE[district]
    gap = 10
    width = (x1 - x0 - gap * (count + 1)) / count
    for i in range(count):
        w = round(width - rnd.randint(0, 14))
        buildings.append({
            "x": round(x0 + gap + width * (i + 0.5) + gap * i), "y": y, "w": w,
            "d": rnd.randint(105, 135), "h": round(tall or rnd.uniform(lo, hi), 2),
            "style": "tower" if tall else style, "tint": rnd.randint(0, 5),
        })


for r in range(1, ROWS):
    for c in range(COLS):
        if in_park(c, r) or (c, r) in landmark_blocks or ((c, r) in place_blocks and (c, r) not in estate_blocks):
            continue
        if (c, r) in estate_blocks:
            # une résidence a remplacé les immeubles de ce pâté de maisons : on tire quand même
            # les mêmes nombres au hasard, pour que le reste de la ville ne change pas
            n = len(buildings)
            row_of_buildings(bx(c), bx(c) + BW, by(r) + BH - 22, district_of(bx(c) + 10, by(r) + 10))
            del buildings[n:]
            continue
        row_of_buildings(bx(c), bx(c) + BW, by(r) + BH - 22, district_of(bx(c) + 10, by(r) + 10))
# rangée du nord : le quartier d'affaires et ses tours
for i, x in enumerate([2250, 2380, 2510]):
    buildings.append({"x": x, "y": 378, "w": 104, "d": 120, "h": [3.6, 4.6, 3.2][i], "style": "tower", "tint": i})
for i, x in enumerate([2690, 2950]):
    buildings.append({"x": x, "y": 378, "w": 84, "d": 110, "h": [3.4, 4.0][i], "style": "tower", "tint": i + 3})

# ---------- décor (modèles déjà présents : fontaine, palmier, banc) ----------
def deco(kind, x, y, width, **extra):
    return {"sprite": f"assets/city/{kind}.webp", "x": x, "y": y, "width": width, "solid": True, **extra}


decor = [
    deco("fontaine", 1500, 1720, 190, footprintHeight=170),
    deco("palmier", 1420, 1580, 90), deco("palmier", 1580, 1580, 90), deco("banc", 1420, 1800, 90),
    deco("palmier", 970, 330, 110), deco("palmier", 1110, 250, 100), deco("palmier", 1890, 250, 100), deco("palmier", 2030, 330, 110),
    deco("banc", 1040, 200, 100), deco("banc", 1960, 200, 100),
    deco("banc", 620, 1300, 90), deco("banc", 180, 1700, 90), deco("banc", 700, 1090, 90),
    deco("banc", bx(3) + 90, by(5) + 330, 90), deco("banc", bx(3) + 270, by(5) + 330, 90),
]
for i in range(11):  # palmiers de la plage
    decor.append(deco("palmier", 120 + i * 270 + rnd.randint(-30, 30), SAND_Y0 + 60 + (i % 2) * 70, 95 + (i % 3) * 12))
decor = [d for d in decor if not (1400 < d["x"] < 1600 and d["y"] > SAND_Y0) and not (240 < d["x"] < 440 and d["y"] > SAND_Y0)]

# ---------- arbres ----------
TREE = {
    "campus": ["#e0a060", "#7ee0c0"], "hauteurs": ["#c9a6f2", "#ff8fd0"], "affaires": ["#8fe3d0", "#9fc4f2"],
    "centre": ["#ff8fd0", "#7ee0c0", "#c9a6f2"], "arts": ["#ffb36b", "#7ee0c0"], "lilas": ["#c9a6f2", "#b58ee8", "#ff9fd0"],
    "plage": ["#8fe3d0", "#7ee0c0"], "parc": ["#ff9fd0", "#ffb8dc", "#ff7fc0"],
}
trees = []
for r in range(1, ROWS):
    for c in range(COLS):
        if in_park(c, r):
            continue
        d = district_of(bx(c) + 10, by(r) + 10)
        spots = [(bx(c) + 40, by(r) + 40), (bx(c) + BW - 40, by(r) + 40)]
        if (c, r) not in landmark_blocks:
            spots += [(bx(c) + 130, by(r) + 110), (bx(c) + 250, by(r) + 70)]
        if (c, r) in place_blocks:
            spots = [(bx(c) + 40, by(r) + 40), (bx(c) + BW - 40, by(r) + 40), (bx(c) + 40, by(r) + 220), (bx(c) + BW - 40, by(r) + 220)]
        if (c, r) == (3, 3):  # la place de la fontaine a déjà ses palmiers
            spots = spots[:2]
        for x, y in spots:
            trees.append({"x": x + rnd.randint(-10, 10), "y": y + rnd.randint(-8, 8), "color": rnd.choice(TREE[d]), "size": round(rnd.uniform(0.95, 1.25), 2)})
# cerisiers du parc (pas dans le lac, ni sur le kiosque)
tries = 0
while sum(1 for t in trees if t.get("park")) < 34 and tries < 2000:
    tries += 1
    x, y = rnd.randint(50, 760), rnd.randint(1000, 1800)
    in_lake = ((x - lake["x"]) / (lake["rx"] + 40)) ** 2 + ((y - lake["y"]) / (lake["ry"] + 40)) ** 2 < 1
    near_kiosk = abs(x - 250) < 150 and 1060 < y < 1300
    crowded = any(abs(t["x"] - x) < 70 and abs(t["y"] - y) < 70 for t in trees)
    if not (in_lake or near_kiosk or crowded):
        trees.append({"x": x, "y": y, "color": rnd.choice(TREE["parc"]), "size": round(rnd.uniform(1.0, 1.4), 2), "park": True})
# campus et jardins du nord
for x in (60, 330, 440, 800, 1260, 1300, 1700, 1740, 2160):
    trees.append({"x": x, "y": rnd.randint(90, 300), "color": rnd.choice(TREE["campus" if x < 850 else "hauteurs"]), "size": 1.15})

# ---------- lampadaires : un par carrefour ----------
lamps = []
for hs in [s for s in streets if s["w"] >= s["h"]]:
    for vs in [s for s in streets if s["w"] < s["h"]]:
        crosses = vs["y"] <= hs["y"] and vs["y"] + vs["h"] >= hs["y"] + hs["h"] and hs["x"] <= vs["x"] and hs["x"] + hs["w"] >= vs["x"] + vs["w"]
        if crosses:
            lamps.append({"x": vs["x"] - 18, "y": hs["y"] - 18})
            lamps.append({"x": vs["x"] + vs["w"] + 18, "y": hs["y"] + hs["h"] + 18})
lamps += [{"x": x, "y": SAND_Y0 + 14} for x in range(180, W, 520)]
lamps += [{"x": 1452, "y": y} for y in (SAND_Y1 + 100, SAND_Y1 + 230)]
lamps += [{"x": x, "y": y} for x, y in ((120, 1400), (420, 1150), (700, 1400), (180, 1790), (700, 1790))]

# ---------- circulation : seulement sur les rues qui traversent toute la ville ----------
CAR = ["#ff5fae", "#7af3ff", "#ffe066", "#ffffff", "#c9a6f2", "#ffb3da", "#8fe6bd", "#ff8f7d"]
traffic = []
for i, hs in enumerate([s for s in streets if s["w"] == W]):
    traffic.append({"axis": "x", "at": hs["y"] + 22, "dir": 1, "speed": 130 + (i * 17) % 40, "color": CAR[(2 * i) % len(CAR)]})
    traffic.append({"axis": "x", "at": hs["y"] + 58, "dir": -1, "speed": 125 + (i * 23) % 45, "color": CAR[(2 * i + 1) % len(CAR)]})

# ---------- habitants qui se promènent ----------
walkers = [
    {"id": "ines", "route": [[1390, 2130], [1610, 2000], [1540, 1815], [1620, 2180]]},
    {"id": "colette", "route": [[1390, 1350], [1610, 1350], [1610, 1180], [1390, 1120]]},
    {"id": "sacha", "route": [[1830, 1350], [2050, 1350], [2050, 1100], [1830, 1060]]},
    {"id": "victoire", "route": [[940, 1350], [1200, 1350], [1210, 1480], [1180, 1825], [940, 1825], [920, 1580]]},
]

# ---------- trésors à ramasser : chaque jour, le jeu en fait apparaître une partie ----------
pickups = []
for r in range(1, ROWS):
    for c in range(COLS):
        if in_park(c, r):
            continue
        pickups.append([bx(c) + rnd.randint(70, BW - 70), by(r) + rnd.randint(150, 215)])
for _ in range(14):
    for _ in range(50):
        x, y = rnd.randint(60, 750), rnd.randint(1010, 1790)
        in_lake = ((x - lake["x"]) / (lake["rx"] + 50)) ** 2 + ((y - lake["y"]) / (lake["ry"] + 50)) ** 2 < 1
        if not in_lake and not (abs(x - 250) < 140 and 1060 < y < 1290):
            pickups.append([x, y])
            break
pickups += [[rnd.randint(60, W - 60), SAND_Y0 + rnd.randint(150, 215)] for _ in range(12)]
pickups += [[1500, SAND_Y1 + 90], [1500, SAND_Y1 + 200], [340, SAND_Y1 + 120], [340, SAND_Y1 + 200]]
pickups += [[x, rnd.randint(110, 300)] for x in (300, 480, 1000, 1180, 1300, 1700, 1820, 2000, 2180, 2600)]

city = {
    "world": {"width": W, "height": H, "tile": 40},
    "spawn": {"x": mid_x(2), "y": door_y(4) + 50},
    "beach": {"y0": SAND_Y0, "y1": SAND_Y1},
    "districts": DISTRICTS,
    "streets": streets,
    "blocks": blocks,
    "lawns": lawns,
    "waters": waters,
    "blocked": blocked,
    "walkways": walkways,
    "places": [{k: v for k, v in p.items() if k not in ("c", "r")} for p in places],
    "landmarks": landmarks,
    "buildings": buildings,
    "decor": decor,
    "trees": [{k: v for k, v in t.items() if k != "park"} for t in trees],
    "lamps": lamps,
    "traffic": traffic,
    "cars": [],  # voitures dessinées de la ville 2D de secours (aucune)
    "walkers": walkers,
    "pickups": pickups,
}
out = os.path.join(os.path.dirname(__file__), "..", "jeu", "data", "city.json")
json.dump(city, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"ville {W} x {H} : {len(blocks)} pâtés de maisons, {len(buildings)} immeubles, {len(landmarks)} monuments, "
      f"{len(trees)} arbres, {len(lamps)} lampadaires, {len(traffic)} voies, {len(pickups)} trésors possibles")
