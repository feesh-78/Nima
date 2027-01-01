/* Immobilier : achat, déco, confort, candidats, bail, loyers, fin de bail. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import * as est from "../js/systems/estate.js";
import * as homeSys from "../js/systems/home.js";
import { createNewSave, migrateSave, validateSave, SAVE_VERSION } from "../js/systems/save-format.js";
import { valueOf } from "../js/systems/achievements.js";
import { hasModel } from "../js/scenes/buildings3d.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const cfg = read("estate");
const homeCfg = read("home");
const city = read("city");
const achievements = read("achievements").achievements;

const rich = (coins = 100000) => ({ ...createNewSave({ name: "Nima" }), wallet: { coins, sparkles: 0 } });
const D1 = "2027-03-01";
const day = (n) => `2027-03-${String(n).padStart(2, "0")}`;

/* Achète un meuble pour un logement et le pose (comme le fait l'écran de déco). */
function furnish(save, unitId, items) {
  const unit = est.unitDef(cfg, unitId);
  const unitCfg = est.unitHomeCfg(homeCfg, cfg, unit);
  let home = est.unitState(save, unitId).home;
  for (const id of items) {
    const r = homeSys.placeItem(homeSys.addFurniture(home, id), unitCfg, id);
    assert.ok(!r.error, `${id} ne rentre pas dans ${unitId} : ${r.error}`);
    home = r.home;
  }
  return est.setUnitHome(save, unitId, home);
}

test("immobilier : le contenu est cohérent (résidences, logements, locataires)", () => {
  const places = city.places.map((p) => p.id);
  const furniture = homeCfg.furniture.map((f) => f.id);
  const units = est.allUnits(cfg);
  assert.equal(units.length, 10);
  assert.equal(new Set(units.map((u) => u.id)).size, units.length, "identifiants uniques");
  for (const b of cfg.buildings) {
    assert.ok(places.includes(b.place), `${b.place} : lieu absent de la ville`);
    assert.ok(hasModel(b.place), `${b.place} : modèle 3D manquant`);
    assert.ok(b.name && b.blurb && b.kind && b.units.length >= 1);
    const sprite = city.places.find((p) => p.id === b.place).sprite;
    assert.ok(existsSync(new URL(`../${sprite}`, import.meta.url)), `${b.place} : image 2D manquante`);
  }
  assert.ok(furniture.includes(cfg.requiredItem));
  const unitCfgMax = (unit) => est.unitHomeCfg(homeCfg, cfg, unit);
  for (const u of units) {
    assert.ok(u.name && u.floor && u.price > 0 && u.rent > 0 && u.comfort > 0, u.id);
    assert.ok(u.room.cols >= 5 && u.room.cols <= 7 && u.room.rows >= 5 && u.room.rows <= 7, `${u.id} : taille de pièce`);
    // le loyer normal rembourse l'achat en 10 à 16 jours : ni cadeau, ni arnaque
    const payback = u.price / u.rent;
    assert.ok(payback >= 10 && payback <= 16, `${u.id} : remboursé en ${payback.toFixed(1)} jours`);
    assert.ok(unitCfgMax(u).furniture.every((f) => f.price > 0), "aucun meuble gratuit dans un logement à louer");
  }
  // dans une résidence, plus on monte, plus c'est cher ; et il y a un premier achat abordable
  for (const b of cfg.buildings) {
    const prices = b.units.map((u) => u.price);
    assert.deepEqual(prices, [...prices].sort((x, y) => x - y), b.place);
  }
  assert.ok(Math.min(...units.map((u) => u.price)) <= 400);
  assert.ok(cfg.tenants.length >= cfg.candidates + units.length - 1, "assez de locataires pour remplir toute la ville");
  for (const t of cfg.tenants) {
    assert.ok(t.name && t.emoji && t.job && t.line && t.thanks && t.wish.label, t.id);
    assert.ok(t.days >= 3 && t.days <= 8 && t.generosity >= 0.9 && t.generosity <= 1.2, t.id);
    assert.ok(t.wish.items.length && t.wish.items.every((id) => furniture.includes(id)), `${t.id} : souhait inconnu`);
  }
  assert.equal(new Set(cfg.tenants.map((t) => t.id)).size, cfg.tenants.length);
});

test("immobilier : chaque logement peut atteindre 3 étoiles avec les meubles du catalogue", () => {
  for (const unit of est.allUnits(cfg)) {
    const unitCfg = est.unitHomeCfg(homeCfg, cfg, unit);
    let home = homeSys.createHome(unitCfg);
    assert.equal(home.placed.length, 0, "livré vide");
    // on pose les meubles les plus confortables d'abord, tant qu'il y a de la place
    const best = [...unitCfg.furniture].sort((a, b) => est.itemComfort(b) / (b.w * b.h) - est.itemComfort(a) / (a.w * a.h));
    for (const item of best) {
      const r = homeSys.placeItem(homeSys.addFurniture(home, item.id), unitCfg, item.id);
      if (!r.error) home = r.home;
    }
    const points = est.comfort(home, unitCfg);
    assert.equal(est.comfortStars(points, unit.comfort), 3, `${unit.id} : ${points} points pour un objectif de ${unit.comfort}`);
  }
});

test("immobilier : acheter un logement", () => {
  const unit = est.unitDef(cfg, "lilas-1");
  assert.throws(() => est.buyUnit(rich(unit.price - 1), cfg, homeCfg, "lilas-1"), /pas assez/);
  assert.throws(() => est.buyUnit(rich(), cfg, homeCfg, "inconnu"), /inconnu/);
  const save = est.buyUnit(rich(1000), cfg, homeCfg, "lilas-1");
  assert.equal(save.wallet.coins, 1000 - unit.price);
  assert.ok(est.isOwned(save, "lilas-1") && !est.isOwned(save, "lilas-2"));
  assert.deepEqual(est.unitState(save, "lilas-1").home.placed, []);
  assert.equal(est.unitState(save, "lilas-1").tenant, null);
  assert.throws(() => est.buyUnit(save, cfg, homeCfg, "lilas-1"), /déjà à toi/);
  assert.deepEqual(validateSave(save), []);
  // la déco de « chez toi » n'est pas touchée
  assert.equal(save.home, null);
  assert.throws(() => est.setUnitHome(save, "lilas-2", {}), /pas à toi/);
});

test("immobilier : confort, étoiles, et conditions pour louer", () => {
  const unit = est.unitDef(cfg, "lilas-1");
  const unitCfg = est.unitHomeCfg(homeCfg, cfg, unit);
  let save = est.buyUnit(rich(), cfg, homeCfg, "lilas-1");
  let check = est.rentable(est.unitState(save, "lilas-1").home, unit, unitCfg, cfg);
  assert.deepEqual([check.ok, check.reason, check.stars], [false, "bed", 0]);
  save = furnish(save, "lilas-1", ["lit"]);
  check = est.rentable(est.unitState(save, "lilas-1").home, unit, unitCfg, cfg);
  assert.deepEqual([check.ok, check.reason], [false, "comfort"], "un lit seul ne suffit pas");
  save = furnish(save, "lilas-1", ["plante", "pouf"]);
  check = est.rentable(est.unitState(save, "lilas-1").home, unit, unitCfg, cfg);
  assert.deepEqual([check.ok, check.stars, check.points], [true, 1, 5]);
  // sans lit, même très confortable, on ne loue pas
  const noBed = furnish(est.buyUnit(rich(), cfg, homeCfg, "lilas-1"), "lilas-1", ["canape", "tele", "bureau"]);
  assert.equal(est.rentable(est.unitState(noBed, "lilas-1").home, unit, unitCfg, cfg).reason, "bed");
  assert.deepEqual([0, 3, 4, 8, 11, 12].map((p) => est.comfortStars(p, 8)), [0, 0, 1, 2, 2, 3]);
  // un mur ou un sol choisi compte aussi
  const styled = homeSys.applyStyle(est.unitState(save, "lilas-1").home, "wall", "nuit");
  assert.equal(est.comfort(styled, unitCfg), 6);
});

test("immobilier : candidats du jour, souhait comblé, signature du bail", () => {
  let save = furnish(est.buyUnit(rich(5000), cfg, homeCfg, "lilas-1"), "lilas-1", ["lit", "plante", "pouf", "canape"]);
  const unit = est.unitDef(cfg, "lilas-1");
  const unitCfg = est.unitHomeCfg(homeCfg, cfg, unit);
  const list = est.candidates(save, cfg, "lilas-1", D1);
  assert.equal(list.length, cfg.candidates);
  assert.deepEqual(est.candidates(save, cfg, "lilas-1", D1), list, "les mêmes toute la journée");
  const other = [2, 3, 4, 5, 6, 7].some((n) => est.candidates(save, cfg, "lilas-1", day(n)).map((t) => t.id).join() !== list.map((t) => t.id).join());
  assert.ok(other, "d'autres candidats les jours suivants");

  // Oscar aime les canapés : son souhait est comblé, son loyer monte
  const oscar = est.tenantDef(cfg, "oscar");
  const lou = est.tenantDef(cfg, "lou");
  const home = est.unitState(save, "lilas-1").home;
  assert.ok(est.wishMet(home, oscar) && !est.wishMet(home, lou));
  const stars = est.rentable(home, unit, unitCfg, cfg).stars;
  assert.equal(stars, 2);
  assert.equal(est.offer(unit, home, unitCfg, cfg, lou).rent, Math.round(unit.rent * lou.generosity));
  assert.equal(est.offer(unit, home, unitCfg, cfg, oscar).rent, Math.round(unit.rent * 1.2 * oscar.generosity));

  const chosen = list[0];
  const deal = est.offer(unit, home, unitCfg, cfg, chosen);
  const before = save.wallet.coins;
  const signed = est.signLease(save, cfg, homeCfg, "lilas-1", chosen.id, D1);
  assert.equal(signed.deposit, deal.rent);
  assert.equal(signed.save.wallet.coins, before + deal.rent, "premier loyer versé tout de suite");
  assert.deepEqual(est.unitState(signed.save, "lilas-1").tenant, { id: chosen.id, start: D1, days: chosen.days, rent: deal.rent, wish: deal.wish });
  assert.throws(() => est.signLease(signed.save, cfg, homeCfg, "lilas-1", list[1].id, D1), /déjà loué/);
  // quelqu'un qui n'est pas candidat aujourd'hui ne peut pas signer
  const absent = cfg.tenants.find((t) => !list.includes(t));
  assert.throws(() => est.signLease(save, cfg, homeCfg, "lilas-1", absent.id, D1), /plus disponible/);
  // logement pas prêt : refus clair
  const bare = est.buyUnit(rich(), cfg, homeCfg, "lilas-2");
  assert.throws(() => est.signLease(bare, cfg, homeCfg, "lilas-2", est.candidates(bare, cfg, "lilas-2", D1)[0].id, D1), /lit/);
  // un locataire déjà logé ne se présente pas pour un autre logement
  let two = furnish(est.buyUnit(signed.save, cfg, homeCfg, "lilas-2"), "lilas-2", ["lit", "canape", "tele"]);
  for (let n = 1; n <= 28; n++) assert.ok(!est.candidates(two, cfg, "lilas-2", day(n)).some((t) => t.id === chosen.id));
});

test("immobilier : loyers jour après jour, plafond, fin de bail et au revoir", () => {
  let save = furnish(est.buyUnit(rich(5000), cfg, homeCfg, "lilas-1"), "lilas-1", ["lit", "plante", "pouf", "canape"]);
  const tenant = est.candidates(save, cfg, "lilas-1", D1)[0];
  save = est.signLease(save, cfg, homeCfg, "lilas-1", tenant.id, D1).save;
  const rent = est.unitState(save, "lilas-1").tenant.rent;
  const paid = save.estate.rent;
  assert.equal(paid, rent);

  assert.deepEqual(est.due(save, cfg, "lilas-1", D1), { days: 0, coins: 0, ended: false, left: tenant.days });
  assert.equal(est.collect(save, cfg, "lilas-1", D1).save, save, "rien à encaisser le jour même");
  assert.equal(est.due(save, cfg, "lilas-1", day(2)).coins, rent);

  // jour 2 : un loyer
  let r = est.collect(save, cfg, "lilas-1", day(2));
  assert.deepEqual([r.coins, r.days, r.farewell], [rent, 1, null]);
  assert.equal(r.save.wallet.coins, save.wallet.coins + rent);
  assert.equal(est.collect(r.save, cfg, "lilas-1", day(2)).coins, 0, "pas deux fois le même jour");
  save = r.save;

  // absente longtemps : les loyers s'accumulent, mais pas plus que le plafond
  const away = est.due(save, cfg, "lilas-1", day(2 + 10));
  assert.ok(away.days <= cfg.maxRentDays && away.ended);

  // fin du bail : dernier loyer, le locataire part et laisse un cadeau, le logement reste à elle
  const endDay = day(1 + tenant.days);
  const last = est.due(save, cfg, "lilas-1", endDay);
  assert.ok(last.ended && last.left === 0);
  assert.equal(last.days, Math.min(cfg.maxRentDays, tenant.days - 1));
  const sparkles = save.wallet.sparkles;
  r = est.collect(save, cfg, "lilas-1", endDay);
  assert.equal(r.farewell.tenant, tenant.id);
  assert.equal(r.save.wallet.sparkles, sparkles + r.farewell.sparkles);
  assert.ok(r.farewell.sparkles >= 1);
  const state = est.unitState(r.save, "lilas-1");
  assert.deepEqual([state.tenant, state.lastRent, state.served], [null, null, 1]);
  assert.ok(est.isOwned(r.save, "lilas-1") && state.home.placed.length === 4, "le logement et ses meubles restent");
  assert.equal(r.save.estate.tenants, 1);
  assert.equal(r.save.estate.rent, paid + rent + last.coins);
  assert.deepEqual(validateSave(r.save), []);
  // de nouveaux candidats se présentent, et on peut relouer tout de suite
  const next = est.candidates(r.save, cfg, "lilas-1", endDay);
  assert.equal(next.length, cfg.candidates);
  assert.ok(est.signLease(r.save, cfg, homeCfg, "lilas-1", next[0].id, endDay).deposit > 0);
});

test("immobilier : vue d'ensemble, tout encaisser, succès", () => {
  let save = rich(20000);
  for (const id of ["lilas-1", "lilas-2", "voiles-1"]) save = furnish(est.buyUnit(save, cfg, homeCfg, id), id, ["lit", "canape", "tele", "bureau"]);
  save = est.signLease(save, cfg, homeCfg, "lilas-1", est.candidates(save, cfg, "lilas-1", D1)[0].id, D1).save;
  save = est.signLease(save, cfg, homeCfg, "lilas-2", est.candidates(save, cfg, "lilas-2", D1)[0].id, D1).save;
  const tenants = ["lilas-1", "lilas-2"].map((id) => est.unitState(save, id).tenant);
  assert.notEqual(tenants[0].id, tenants[1].id, "deux locataires différents");
  assert.deepEqual(est.summary(save, cfg), { owned: 3, rented: 2, perDay: tenants[0].rent + tenants[1].rent });
  assert.deepEqual(est.pending(save, cfg, D1), { coins: 0, ended: 0 });
  assert.equal(est.pending(save, cfg, day(2)).coins, tenants[0].rent + tenants[1].rent);
  const all = est.collectAll(save, cfg, day(2));
  assert.equal(all.coins, tenants[0].rent + tenants[1].rent);
  assert.equal(all.save.wallet.coins, save.wallet.coins + all.coins);
  assert.deepEqual(all.farewells, []);
  // très longtemps après : tous les baux sont finis, chacun dit au revoir
  const late = est.collectAll(save, cfg, day(25));
  assert.equal(late.farewells.length, 2);
  assert.deepEqual(est.summary(late.save, cfg), { owned: 3, rented: 0, perDay: 0 });

  // succès
  const ctx = {};
  assert.equal(valueOf({ type: "estates" }, save, ctx), 3);
  assert.equal(valueOf({ type: "tenants" }, save, ctx), 2);
  assert.equal(valueOf({ type: "tenants" }, late.save, ctx), 2, "un locataire parti compte toujours");
  assert.equal(valueOf({ type: "rent" }, all.save, ctx), all.save.estate.rent);
  assert.equal(valueOf({ type: "estates" }, createNewSave({ name: "Nima" }), ctx), 0);
  const goals = achievements.filter((a) => ["estates", "tenants", "rent"].includes(a.check.type));
  assert.equal(goals.length, 7);
  assert.ok(goals.filter((a) => a.check.type === "estates").every((a) => a.check.goal <= est.allUnits(cfg).length));
});

test("immobilier : une ancienne partie (v8) reçoit l'immobilier sans rien perdre", () => {
  const old = { ...createNewSave({ name: "Nima" }), version: 8, wallet: { coins: 777, sparkles: 9 }, xp: 40 };
  delete old.estate;
  const save = migrateSave(old);
  assert.equal(save.version, SAVE_VERSION);
  assert.deepEqual(save.estate, { units: {}, tenants: 0, rent: 0 });
  assert.equal(save.wallet.coins, 777);
  assert.equal(save.xp, 40);
  assert.deepEqual(validateSave(save), []);
  assert.deepEqual(est.ownedUnits(save, cfg), []);
  // une partie abîmée (immobilier manquant) ne fait pas planter les calculs
  assert.deepEqual(est.pending({ ...save, estate: undefined }, cfg, D1), { coins: 0, ended: 0 });
});
