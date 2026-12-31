/* Vérifie les données de la ville en 3D : chaque lieu a son modèle, chaque
   tenue son apparence 3D, chaque habitant qui se promène existe et a un trajet
   praticable. Ainsi un ajout (à la main ou par l'agent de nuit) ne casse pas la ville. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hasModel } from "../js/scenes/buildings3d.js";
import { buildGrid, cellOf, nearestFree, findPath } from "../js/systems/pathfinding.js";

const root = new URL("../", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, root), "utf8"));
const city = read("city");
const { outfits } = read("outfits");
const { characters } = read("characters");

const COLOR = /^#[0-9a-f]{6}$/i;
const TOPS = ["tee", "sweater", "blouse", "bustier", "jacket"];
const BOTTOMS = ["flare", "slim", "skirt", "gown"];
const SHOES = ["sneakers", "heels", "loafers"];
const HAIR = ["long", "bob", "ponytail", "beanie"];

function checkLook(look, who, { complete }) {
  if (complete || look.top) {
    assert.ok(TOPS.includes(look.top?.type), `${who} : type de haut inconnu`);
    assert.match(look.top.color, COLOR, `${who} : couleur du haut`);
  }
  if (complete || look.bottom) {
    assert.ok(BOTTOMS.includes(look.bottom?.type), `${who} : type de bas inconnu`);
    assert.match(look.bottom.color, COLOR, `${who} : couleur du bas`);
  }
  if (complete || look.shoes) {
    assert.ok(SHOES.includes(look.shoes?.type), `${who} : type de chaussures inconnu`);
    assert.match(look.shoes.color, COLOR, `${who} : couleur des chaussures`);
  }
  if (look.coat) assert.match(look.coat, COLOR, `${who} : couleur du manteau`);
  if (look.hairStyle) assert.ok(HAIR.includes(look.hairStyle), `${who} : coiffure inconnue`);
  for (const key of ["skin", "hair", "hair2", "eyes", "lips", "shadow", "socks"]) {
    if (look[key]) assert.match(look[key], COLOR, `${who} : couleur « ${key} »`);
  }
}

test("chaque lieu et chaque décor solide a son modèle 3D", () => {
  for (const place of city.places) assert.ok(hasModel(place.id), `modèle 3D manquant pour le lieu « ${place.id} »`);
  for (const d of city.decor) {
    const id = d.model || d.sprite.split("/").pop().split(".")[0];
    assert.ok(hasModel(id), `modèle 3D manquant pour le décor « ${id} »`);
  }
});

test("chaque tenue décrit son apparence 3D", () => {
  for (const o of outfits) {
    assert.ok(o.look, `${o.id} : apparence 3D (look) manquante`);
    checkLook(o.look, o.id, { complete: true });
  }
});

test("l'héroïne a une apparence de base (peau, cheveux)", () => {
  const look = characters.nima?.look;
  assert.ok(look, "apparence de l'héroïne manquante");
  assert.match(look.skin, COLOR);
  assert.match(look.hair, COLOR);
  checkLook(look, "nima", { complete: false });
});

test("les habitants qui se promènent existent et ont un trajet praticable", () => {
  const grid = buildGrid(city);
  const ids = (city.walkers || []).map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length, "habitant en double dans la ville");
  for (const w of city.walkers || []) {
    const who = characters[w.id];
    assert.ok(who?.look, `${w.id} : personnage ou apparence 3D introuvable`);
    checkLook(who.look, w.id, { complete: true });
    assert.ok(Array.isArray(who.lines) && who.lines.length > 0, `${w.id} : aucune réplique`);
    assert.ok(w.route.length >= 2, `${w.id} : trajet trop court`);
    const cells = w.route.map(([x, y]) => {
      assert.ok(x >= 0 && x <= city.world.width && y >= 0 && y <= city.world.height, `${w.id} : point hors de la ville`);
      const c = cellOf(grid, x, y);
      return nearestFree(grid, c.cx, c.cy);
    });
    cells.forEach((from, i) => {
      const to = cells[(i + 1) % cells.length];
      assert.ok(findPath(grid, from, to), `${w.id} : pas de chemin entre les étapes ${i} et ${(i + 1) % cells.length}`);
    });
  }
});

test("on peut toujours aller de l'apparition à la porte de chaque lieu", () => {
  const grid = buildGrid(city);
  const s = cellOf(grid, city.spawn.x, city.spawn.y);
  const start = nearestFree(grid, s.cx, s.cy);
  for (const place of city.places) {
    const d = cellOf(grid, place.x, place.y + 24);
    assert.ok(findPath(grid, start, nearestFree(grid, d.cx, d.cy)), `porte inaccessible : ${place.id}`);
  }
});
