/* La grande ville : plan (data/city.json), exploration (js/systems/explore.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGrid, cellOf, nearestFree, findPath, isFree, footprint } from "../js/systems/pathfinding.js";
import { validPickups, dailyPickups, pickupsLeft, collect, discover, isFound, reachableCells, PICKUPS_PER_DAY, REWARDS } from "../js/systems/explore.js";
import { hasModel } from "../js/scenes/buildings3d.js";
import { createNewSave, migrateSave, validateSave, SAVE_VERSION } from "../js/systems/save-format.js";

const city = JSON.parse(readFileSync(new URL("../data/city.json", import.meta.url), "utf8"));
const grid = buildGrid(city);
const cell = (x, y) => { const c = cellOf(grid, x, y); return nearestFree(grid, c.cx, c.cy); };
const start = cell(city.spawn.x, city.spawn.y);
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

test("la ville est grande et découpée en quartiers", () => {
  assert.ok(city.world.width >= 2500 && city.world.height >= 3500, "très grande ville");
  assert.ok(city.districts.length >= 6);
  const ids = city.districts.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const d of city.districts) {
    assert.ok(d.name && d.emoji && /^#[0-9a-f]{6}$/i.test(d.color), `${d.id} : nom, emoji et couleur`);
    assert.ok(d.rects.length >= 1);
  }
  // chaque lieu et chaque monument se trouve dans un quartier
  const districtAt = (x, y) => city.districts.find((d) => d.rects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh));
  for (const item of [...city.places, ...city.landmarks]) assert.ok(districtAt(item.x, item.y - 30), `${item.id} : hors de tout quartier`);
});

test("on peut rejoindre à pied chaque lieu et chaque monument, jusqu'au phare", () => {
  for (const p of city.places) assert.ok(findPath(grid, start, cell(p.x, p.y + 24)), `lieu inaccessible : ${p.id}`);
  for (const l of city.landmarks) assert.ok(findPath(grid, start, cell(l.x, l.y + 30)), `monument inaccessible : ${l.id}`);
});

test("chaque monument a un modèle 3D, un texte, et se découvre en s'approchant", () => {
  const ids = city.landmarks.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 10);
  const reach = reachableCells(grid, start);
  for (const l of city.landmarks) {
    assert.ok(hasModel(l.model), `${l.id} : modèle 3D manquant`);
    assert.ok(l.name && l.emoji && l.text, `${l.id} : nom, emoji ou texte manquant`);
    // même rayon que dans la ville 3D : il existe une case libre et accessible assez près pour le découvrir
    const f = footprint(l);
    const radius = (Math.max(f.w, f.h) * 0.5 + 110);
    let ok = false;
    for (let cy = 0; cy < grid.rows && !ok; cy++) {
      for (let cx = 0; cx < grid.cols && !ok; cx++) {
        if (!reach[cy * grid.cols + cx]) continue;
        const x = (cx + 0.5) * grid.tile;
        const y = (cy + 0.5) * grid.tile;
        if (Math.hypot(x - l.x, y - (l.y - radius * 0.3)) < radius - 30) ok = true;
      }
    }
    assert.ok(ok, `${l.id} : impossible de s'en approcher assez pour le découvrir`);
  }
});

test("les immeubles du décor tiennent dans leur pâté de maisons, sans gêner les lieux", () => {
  assert.ok(city.buildings.length >= 60);
  for (const b of city.buildings) {
    const block = city.blocks.find((k) => inside(k, b.x - b.w / 2, b.y - b.d) && inside(k, b.x + b.w / 2, b.y));
    assert.ok(block, `immeuble hors d'un pâté de maisons (${b.x}, ${b.y})`);
    assert.ok(b.h > 0.5 && b.h < 7 && b.style, "hauteur et style");
    for (const p of city.places) {
      const f = footprint(p);
      const overlap = b.x - b.w / 2 < f.x + f.w && b.x + b.w / 2 > f.x && b.y - b.d < f.y + f.h && b.y > f.y;
      assert.ok(!overlap, `immeuble sur le lieu ${p.id}`);
    }
  }
  // les immeubles hauts cacheraient la rue derrière eux : seules les tours du nord dépassent
  for (const b of city.buildings) if (b.h > 2.5) assert.ok(b.y < 400, "tour ailleurs qu'au nord de la ville");
});

test("la mer et le lac ne se traversent pas, mais la jetée et le ponton se parcourent", () => {
  const sea = cellOf(grid, 800, city.beach.y1 + 150);
  assert.ok(!isFree(grid, sea.cx, sea.cy), "on ne marche pas sur la mer");
  const lake = city.waters[0];
  const mid = cellOf(grid, lake.x, lake.y);
  assert.ok(!isFree(grid, mid.cx, mid.cy), "on ne marche pas sur le lac");
  for (const w of city.walkways) {
    const end = cellOf(grid, w.x + w.w / 2, w.y + w.h - 60);
    assert.ok(isFree(grid, end.cx, end.cy), `${w.name} : le bout n'est pas praticable`);
    assert.ok(findPath(grid, start, end), `${w.name} : inaccessible`);
  }
});

test("la circulation ne passe que par des rues qui traversent toute la ville", () => {
  for (const lane of city.traffic) {
    assert.equal(lane.axis, "x");
    const street = city.streets.find((s) => s.w >= s.h && lane.at > s.y && lane.at < s.y + s.h);
    assert.ok(street, "voie hors d'une rue");
    assert.equal(street.x, 0);
    assert.equal(street.w, city.world.width);
  }
});

test("trésors : assez d'emplacements atteignables, un tirage par jour", () => {
  const spots = validPickups(city, grid);
  assert.ok(spots.length >= PICKUPS_PER_DAY + 10, `seulement ${spots.length} emplacements utilisables`);
  for (const s of spots) assert.ok(findPath(grid, start, cellOf(grid, s.x, s.y)), `trésor inaccessible (${s.x}, ${s.y})`);
  const a = dailyPickups(spots, "2027-03-01");
  const b = dailyPickups(spots, "2027-03-01");
  const c = dailyPickups(spots, "2027-03-02");
  assert.equal(a.length, PICKUPS_PER_DAY);
  assert.deepEqual(a, b, "même jour, mêmes trésors");
  assert.notDeepEqual(a.map((p) => p.id), c.map((p) => p.id), "le lendemain, ils changent");
  assert.equal(new Set(a.map((p) => p.id)).size, a.length);
  assert.ok(a.some((p) => p.kind === "coin"));
});

test("ramasser un trésor et découvrir un monument ne comptent qu'une fois", () => {
  const spots = validPickups(city, grid);
  let save = createNewSave({ name: "Nima" });
  const day = "2027-03-01";
  const first = pickupsLeft(save, spots, day)[0];
  save = collect(save, first.id, day);
  assert.equal(pickupsLeft(save, spots, day).length, PICKUPS_PER_DAY - 1);
  assert.equal(collect(save, first.id, day), save, "déjà ramassé : rien ne change");
  assert.equal(pickupsLeft(save, spots, "2027-03-02").length, PICKUPS_PER_DAY, "le lendemain, tout est de nouveau là");
  save = discover(save, "phare");
  assert.ok(isFound(save, "phare"));
  assert.equal(discover(save, "phare"), save);
  save = collect(save, 3, "2027-03-02");
  assert.ok(isFound(save, "phare"), "ramasser un trésor n'efface pas les découvertes");
  assert.deepEqual(validateSave(save), []);
  assert.ok(REWARDS.landmark.coins > 0 && REWARDS.coin.coins > 0);
});

test("une ancienne sauvegarde arrive dans la grande ville, de retour chez soi", () => {
  const v5 = { ...createNewSave({ name: "Nima" }), version: 5, pos: { x: 580, y: 1880 } };
  delete v5.explore;
  const migrated = migrateSave(v5);
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.pos, null, "l'ancienne position n'a plus de sens sur le nouveau plan");
  assert.deepEqual(migrated.explore, { found: [], day: null, picked: [], total: 0 });
  assert.deepEqual(migrated.beauty, {});
  assert.deepEqual(migrated.achievements, []);
});
