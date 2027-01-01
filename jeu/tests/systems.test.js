/* Tests des règles du jeu : carrière, missions de style, histoire, atelier, déplacements. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rankFor, isUnlocked } from "../js/systems/career.js";
import { scoreOutfit, missionCoins, dailyMissions, missionHint } from "../js/systems/style.js";
import { currentStep, completedStep, advance, fillName } from "../js/systems/story.js";
import { starsForScore, starsForMoves, gameReward } from "../js/systems/rewards.js";
import * as merge from "../js/systems/merge.js";
import { buildGrid, cellOf, nearestFree, findPath, pathToPoints, isFree } from "../js/systems/pathfinding.js";
import {
  createNewSave, applyReward, recordGame, recordMission, missionBest, validateSave, migrateSave, SAVE_VERSION,
} from "../js/systems/save-format.js";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
const { outfits } = read("outfits.json");
const career = read("career.json");
const missionsData = read("missions.json");
const story = read("story.json");
const games = read("minigames.json");
const city = read("city.json");
const outfit = (id) => outfits.find((o) => o.id === id);
const mission = (id) => missionsData.missions.find((m) => m.id === id);

test("carrière : le grade suit les étoiles", () => {
  assert.equal(rankFor(0, career.ranks).rank.id, 1);
  assert.equal(rankFor(8, career.ranks).rank.id, 2);
  assert.equal(rankFor(21, career.ranks).rank.id, 2);
  const top = rankFor(9999, career.ranks);
  assert.equal(top.rank.id, 7);
  assert.equal(top.next, null);
  assert.equal(rankFor(15, career.ranks).progress, 0.5);
  assert.ok(isUnlocked({ minRank: 2 }, 2));
  assert.ok(!isUnlocked({ minRank: 3 }, 2));
});

test("missions : notation style + couleur", () => {
  assert.equal(scoreOutfit(mission("premier-jour"), outfit("classe")), 3);
  assert.equal(scoreOutfit(mission("premier-jour"), outfit("preppy")), 2);
  assert.equal(scoreOutfit(mission("premier-jour"), outfit("basique")), 0, "raté : on peut retenter");
  assert.equal(scoreOutfit(mission("rdv-client"), outfit("classe-rose")), 3);
  assert.equal(scoreOutfit(mission("rdv-client"), outfit("classe")), 2);
  assert.equal(scoreOutfit(mission("tapis-rouge"), outfit("soiree-bordeaux")), 3);
  assert.equal(scoreOutfit(mission("tapis-rouge"), outfit("soiree")), 2);
  assert.equal(missionCoins(mission("gala"), 3, missionsData.rewards), 90);
  assert.equal(missionCoins(mission("gala"), 0, missionsData.rewards), 0);
  assert.match(missionHint(mission("tapis-rouge"), missionsData), /rouge/);
});

test("missions : chacune peut être réussie à 3 étoiles avec une tenue du jeu", () => {
  for (const m of missionsData.missions) {
    const best = Math.max(...outfits.map((o) => scoreOutfit(m, o)));
    assert.equal(best, 3, `mission ${m.id} impossible à réussir parfaitement`);
  }
});

test("missions du jour : stables dans la journée, adaptées au grade", () => {
  const a = dailyMissions(missionsData.missions, "2026-12-30", 1);
  const b = dailyMissions(missionsData.missions, "2026-12-30", 1);
  assert.deepEqual(a.map((m) => m.id), b.map((m) => m.id));
  assert.equal(a.length, 3);
  assert.ok(a.every((m) => !m.story && m.minRank <= 1));
  const days = new Set();
  for (let d = 1; d <= 9; d++) days.add(dailyMissions(missionsData.missions, `2027-01-0${d}`, 3).map((m) => m.id).join());
  assert.ok(days.size > 1, "le tirage change d'un jour à l'autre");
});

test("histoire : les objectifs s'enchaînent", () => {
  let save = createNewSave({ name: "Nima" });
  const ctx = () => ({ save, outfits, rankId: rankFor(save.xp, career.ranks).rank.id });
  assert.equal(currentStep(save, story).id, "arrivee");
  assert.equal(completedStep(save, story, { type: "visit", place: "boutique" }, ctx()), null);
  assert.equal(completedStep(save, story, { type: "visit", place: "cafe" }, ctx()).id, "arrivee");
  save = advance(save);
  assert.equal(completedStep(save, story, { type: "minigame", game: "memory", stars: 0 }, ctx()), null);
  assert.ok(completedStep(save, story, { type: "minigame", game: "memory", stars: 2 }, ctx()));
  save = advance(advance(save)); // → tenue-classe
  assert.equal(currentStep(save, story).id, "tenue-classe");
  assert.equal(completedStep(save, story, { type: "buy" }, ctx()), null);
  save = { ...save, wardrobe: [...save.wardrobe, "classe"] };
  assert.ok(completedStep(save, story, { type: "buy" }, ctx()));
  assert.equal(fillName("Salut {name} !", "Nima"), "Salut Nima !");
  for (let i = 0; i < story.steps.length; i++) save = advance(save);
  assert.equal(currentStep(save, story), null, "histoire terminée");
});

test("histoire : toutes les références existent", () => {
  const places = city.places.map((p) => p.id);
  const characters = Object.keys(read("characters.json").characters);
  for (const step of story.steps) {
    const g = step.goal;
    if (g.type === "visit") assert.ok(places.includes(g.place), `${step.id} : lieu ${g.place}`);
    if (g.type === "minigame") assert.ok(games[g.game], `${step.id} : mini-jeu ${g.game}`);
    if (g.type === "mission") assert.ok(mission(g.mission), `${step.id} : mission ${g.mission}`);
    if (g.type === "rank") assert.ok(career.ranks.some((r) => r.id === g.rank));
    if (g.type === "talk") assert.ok(read("friends.json").people[g.who], `${step.id} : habitant ${g.who}`);
    if (g.type === "reach") assert.ok(city.landmarks.some((l) => l.id === g.landmark), `${step.id} : monument ${g.landmark}`);
    if (g.type === "found") assert.ok(g.count > 0 && g.count <= city.landmarks.length, `${step.id} : pas assez de lieux dans la ville`);
    for (const id of step.reward?.outfits || []) assert.ok(read("outfits.json").outfits.some((o) => o.id === id && o.gift), `${step.id} : tenue offerte ${id}`);
    if (g.type === "pickups") assert.ok(g.count > 0 && g.count <= 28, `${step.id} : on doit pouvoir les ramasser en une journée`);
    assert.ok(["visit", "minigame", "mission", "own_style", "deliver", "rank", "talk", "reach", "beauty", "pickups", "brand", "found"].includes(g.type), `${step.id} : type d'objectif inconnu`);
    assert.ok(story.chapters.some((c) => c.id === step.chapter), `${step.id} : chapitre inconnu`);
    for (const key of ["intro", "outro"]) {
      if (step[key]) assert.ok(story.dialogues[step[key]], `${step.id} : dialogue ${step[key]}`);
    }
  }
  const check = (lines) => lines.forEach((l) => {
    assert.ok(characters.includes(l.who), `personnage inconnu : ${l.who}`);
    assert.ok(l.text, "réplique vide");
    (l.choices || []).forEach((c) => check(c.reply || []));
  });
  Object.values(story.dialogues).forEach(check);
  for (const m of missionsData.missions) assert.ok(characters.includes(m.client), `${m.id} : client ${m.client}`);
});

test("mini-jeux : barèmes", () => {
  assert.equal(starsForScore(20, games.rush.stars), 3);
  assert.equal(starsForScore(13, games.rush.stars), 2);
  assert.equal(starsForScore(3, games.rush.stars), 0);
  assert.equal(starsForMoves(10, games.memory.stars), 3);
  assert.equal(starsForMoves(30, games.memory.stars), 0);
  assert.deepEqual(gameReward(3, games.rewards), { coins: 35, xp: 3 });
  assert.deepEqual(gameReward(0, games.rewards), { coins: 0, xp: 0 });
});

test("atelier : fournitures, fusion, commande, énergie", () => {
  const cfg = games.merge;
  const rnd = () => 0.3;
  let s = merge.createMerge(cfg, 1000, rnd);
  assert.equal(s.cells.length, 25);
  assert.ok(merge.isValidMerge(s, cfg));
  // fusion de deux bobines → aiguille, puis deux aiguilles → ciseaux
  let r = merge.moveItem(s, 6, 7, cfg);
  assert.equal(r.result, "merge");
  assert.equal(r.state.cells[7], 2);
  r = merge.moveItem(r.state, 7, 12, cfg);
  assert.equal(r.level, 3);
  s = r.state;
  // la première commande demande des ciseaux (niveau 3)
  assert.ok(merge.canDeliver(s, 0));
  const d = merge.deliver(s, 0, cfg, 1, rnd);
  assert.deepEqual(d.reward, { coins: cfg.orderCoins[3], xp: cfg.orderXp[3] });
  assert.equal(d.state.delivered, 1);
  assert.equal(d.state.orders.length, 2);
  assert.ok(!d.state.cells.includes(3));
  assert.equal(merge.deliver(d.state, 0, cfg, 1, rnd).error, "missing");
  // le panier consomme de l'énergie, qui revient avec le temps
  s = d.state;
  const sp = merge.spawn(s, cfg, rnd);
  assert.equal(sp.state.energy, cfg.maxEnergy - 1);
  assert.ok(sp.state.cells[sp.index] >= 1);
  let empty = { ...s, energy: 0, energyAt: 0 };
  assert.equal(merge.spawn(empty, cfg, rnd).error, "energy");
  empty = merge.regenEnergy(empty, cfg, cfg.energyEverySec * 1000 * 3 + 5);
  assert.equal(empty.energy, 3);
  assert.equal(merge.regenEnergy(empty, cfg, 1e12).energy, cfg.maxEnergy);
  // recharge complète (payée en paillettes dans le jeu)
  assert.equal(merge.refillEnergy({ ...s, energy: 0 }, cfg, 5).energy, cfg.maxEnergy);
  // plateau plein
  const full = { ...s, cells: s.cells.map(() => 1) };
  assert.equal(merge.spawn(full, cfg, rnd).error, "full");
  // échange de deux objets différents, pas de fusion au-delà du niveau maximum
  const sw = merge.moveItem({ ...s, cells: [1, 2, ...new Array(23).fill(0)] }, 0, 1, cfg);
  assert.equal(sw.result, "swap");
  const top = merge.moveItem({ ...s, cells: [7, 7, ...new Array(23).fill(0)] }, 0, 1, cfg);
  assert.equal(top.result, "swap");
});

test("ville : chaque lieu est accessible à pied depuis le point de départ", () => {
  const grid = buildGrid(city);
  const start = nearestFree(grid, ...Object.values(cellOf(grid, city.spawn.x, city.spawn.y)));
  assert.ok(isFree(grid, start.cx, start.cy));
  for (const place of city.places) {
    const door = cellOf(grid, place.x, place.y + 20);
    const target = nearestFree(grid, door.cx, door.cy);
    const path = findPath(grid, start, target);
    assert.ok(path, `aucun chemin vers ${place.id}`);
    const pts = pathToPoints(grid, path);
    assert.ok(pts.length >= 1);
    // la porte doit rester tout près du bâtiment
    assert.ok(Math.abs(target.cy - door.cy) <= 1 && Math.abs(target.cx - door.cx) <= 1, `porte de ${place.id} bloquée`);
  }
});

test("sauvegarde v3 : récompenses, mini-jeux, missions, migration", () => {
  let save = createNewSave();
  save = applyReward(save, { coins: 20, xp: 2 });
  assert.equal(save.wallet.coins, 120);
  assert.equal(save.xp, 2);
  save = recordGame(recordGame(save, "memory", 2), "memory", 1);
  assert.deepEqual(save.games.memory, { plays: 2, best: 2 });
  const daily = mission("brunch");
  save = recordMission(save, daily, 2, "2026-12-30");
  assert.equal(missionBest(save, daily, "2026-12-30"), 2);
  assert.equal(missionBest(save, daily, "2026-12-31"), 0, "nouveau jour, nouvelles missions");
  save = recordMission(save, mission("premier-jour"), 3, "2026-12-30");
  assert.equal(missionBest(save, mission("premier-jour"), "2027-05-01"), 3);
  assert.deepEqual(validateSave(save), []);
  const v2 = {
    version: 2, createdAt: 1, updatedAt: 2, revision: 4, player: { name: "Nima" },
    wallet: { coins: 40, sparkles: 5 }, stats: { playTimeSec: 300, sessions: 6 },
    wardrobe: ["basique", "classe"], outfit: "classe", lastGiftDay: "2026-12-29",
  };
  const migrated = migrateSave(v2);
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.outfit, "classe");
  assert.equal(migrated.xp, 0);
  assert.equal(migrated.story.step, 0);
});

test("déco : placer, déplacer, ranger, tapis sous les meubles", async () => {
  const home = await import("../js/systems/home.js");
  const cfg = read("home.json");
  let h = home.createHome(cfg);
  assert.ok(home.isValidHome(h, cfg));
  assert.deepEqual(home.stored(h), []);
  // le lit occupe (0,0)-(1,1) : on ne peut pas poser un meuble dessus
  assert.ok(!home.canPlace(h, cfg, "pouf", 1, 1));
  assert.ok(home.canPlace(h, cfg, "pouf", 2, 0));
  // un meuble peut aller sur un tapis, pas deux tapis l'un sur l'autre
  assert.ok(home.canPlace(h, cfg, "pouf", 2, 3));
  assert.ok(!home.canPlace(h, cfg, "tapis-zebre", 3, 4));
  // hors de la pièce
  assert.ok(!home.canPlace(h, cfg, "canape", 6, 0));
  assert.equal(home.placeItem(h, cfg, "canape").error, "not-owned");
  h = home.addFurniture(h, "canape");
  assert.deepEqual(home.stored(h), ["canape"]);
  const placed = home.placeItem(h, cfg, "canape");
  assert.deepEqual({ x: h.placed.length, spot: [placed.home.placed[3].x, placed.home.placed[3].y] }, { x: 3, spot: [2, 0] });
  h = placed.home;
  assert.equal(home.placeItem(h, cfg, "canape").error, "already");
  assert.equal(home.moveItem(h, cfg, 3, 0, 0).error, "blocked");
  h = home.moveItem(h, cfg, 3, 3, 5).home;
  assert.equal(h.placed[3].y, 5);
  h = home.flipItem(h, 3);
  assert.equal(h.placed[3].flip, true);
  h = home.storeItem(h, 3);
  assert.deepEqual(home.stored(h), ["canape"]);
  h = home.applyStyle(h, "wall", "lilas");
  assert.equal(h.wall, "lilas");
  assert.deepEqual(h.walls, ["rose", "lilas"]);
});

test("déco : chaque meuble du catalogue a son image et tient dans la pièce", async () => {
  const { existsSync } = await import("node:fs");
  const cfg = read("home.json");
  const ids = cfg.furniture.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of cfg.furniture) {
    assert.ok(existsSync(new URL(`../${f.image}`, import.meta.url)), `image manquante : ${f.image}`);
    assert.ok(f.w >= 1 && f.h >= 1 && f.w <= cfg.room.cols && f.h <= cfg.room.rows, f.id);
    assert.ok(Number.isInteger(f.price) && f.price >= 0, f.id);
  }
  for (const p of cfg.starter.placed) assert.ok(ids.includes(p.item));
});

test("histoire, chapitre 4 : aller à un monument, relooking, trésors comptés depuis l'étape", async () => {
  const { goalMet, advance, pickupsSince } = await import("../js/systems/story.js");
  const { collect } = await import("../js/systems/explore.js");
  const { createNewSave } = await import("../js/systems/save-format.js");
  let save = createNewSave({ name: "Nima" });
  const ctx = () => ({ save, outfits: [], rankId: 1, homes: {} });
  // monument : seul l'événement « près de ce monument » compte
  assert.ok(goalMet({ type: "reach", landmark: "phare" }, { type: "near", landmark: "phare" }, ctx()));
  assert.ok(!goalMet({ type: "reach", landmark: "phare" }, { type: "near", landmark: "musee" }, ctx()));
  assert.ok(!goalMet({ type: "reach", landmark: "phare" }, { type: "state" }, ctx()));
  // relooking : il faut valider un look au salon
  assert.ok(goalMet({ type: "beauty" }, { type: "beauty" }, ctx()));
  assert.ok(!goalMet({ type: "beauty" }, { type: "visit", place: "salon" }, ctx()));
  // trésors : ceux ramassés avant l'étape ne comptent pas
  for (let i = 0; i < 20; i++) save = collect(save, i, "2027-01-01");
  save = advance(save);
  assert.equal(pickupsSince(save), 0);
  assert.ok(!goalMet({ type: "pickups", count: 3 }, { type: "state" }, ctx()));
  for (let i = 0; i < 3; i++) save = collect(save, i, "2027-01-02");
  assert.equal(pickupsSince(save), 3);
  assert.ok(goalMet({ type: "pickups", count: 3 }, { type: "state" }, ctx()));
  // le chapitre 4 existe, avec un dialogue par étape
  const ch4 = story.steps.filter((s) => s.chapter === 4);
  assert.ok(ch4.length >= 10);
  for (const s of ch4) assert.ok(story.dialogues[s.outro]?.length >= 3, `${s.id} : dialogue ${s.outro}`);
  assert.ok(story.chapters.some((c) => c.id === 4));
});

test("chapitre 5 : la marque (nom nettoyé, choix valides), objectifs et tenues offertes", async () => {
  const { cleanBrandName, makeBrand, isValidBrand, suggestions, setBrand, brandColor, MAX_BRAND_NAME } = await import("../js/systems/brand.js");
  const { goalMet, fillBrand } = await import("../js/systems/story.js");
  const { createNewSave, validateSave, migrateSave, applyReward, SAVE_VERSION } = await import("../js/systems/save-format.js");
  const { discover } = await import("../js/systems/explore.js");
  const cfg = read("brand.json");
  assert.ok(cfg.emblems.length >= 6 && cfg.colors.length >= 6);
  for (const c of cfg.colors) assert.match(c.hex, /^#[0-9a-f]{6}$/i);
  // le nom : pas de balises ni de signes bizarres, longueur limitée, jamais vide
  assert.equal(cleanBrandName("  Maison   <b>Nima</b> "), "Maison bNimab");
  assert.equal(cleanBrandName("L'Atelier d'Élodie & Co."), "L'Atelier d'Élodie".slice(0, MAX_BRAND_NAME));
  assert.ok(cleanBrandName("x".repeat(60)).length <= MAX_BRAND_NAME);
  assert.equal(makeBrand(cfg, { name: "   ", emblem: "❌", color: "fluo" }, "Nima").name, "Maison Nima");
  assert.deepEqual(suggestions(cfg, "Nima").slice(0, 2), ["Maison Nima", "Nima Paris"]);
  const brand = makeBrand(cfg, { name: "Nini Couture", emblem: cfg.emblems[2], color: cfg.colors[1].id }, "Nima");
  assert.ok(isValidBrand(brand, cfg));
  assert.ok(isValidBrand(makeBrand(cfg, {}, "Nima"), cfg));
  assert.equal(brandColor(brand, cfg), cfg.colors[1].hex);
  // sauvegarde
  let save = createNewSave({ name: "Nima" });
  assert.equal(save.brand, null);
  const ctx = () => ({ save, outfits: [], rankId: 1, homes: {} });
  assert.ok(!goalMet({ type: "brand" }, { type: "state" }, ctx()));
  save = setBrand(save, brand);
  assert.ok(goalMet({ type: "brand" }, { type: "state" }, ctx()));
  assert.deepEqual(validateSave(save), []);
  const v7 = { ...createNewSave({ name: "Nima" }), version: 7 };
  delete v7.brand;
  assert.equal(migrateSave(v7).version, SAVE_VERSION);
  assert.equal(migrateSave(v7).brand, null);
  // lieux découverts
  assert.ok(!goalMet({ type: "found", count: 2 }, { type: "state" }, ctx()));
  save = discover(discover(save, "phare"), "musee");
  assert.ok(goalMet({ type: "found", count: 2 }, { type: "state" }, ctx()));
  // {brand} dans les dialogues
  assert.equal(fillBrand([{ who: "nima", text: "Voici {brand} !" }, { who: "ines", text: "Oh." }], "Nini Couture")[0].text, "Voici Nini Couture !");
  // tenues offertes : elles rejoignent le dressing une seule fois, et ne sont vendues nulle part
  const gifts = read("outfits.json").outfits.filter((o) => o.gift);
  assert.equal(gifts.length, 2);
  for (const o of gifts) assert.ok(!o.shop && o.look && o.image, `${o.id} : tenue offerte mal décrite`);
  const reward = story.steps.find((s) => s.id === "m-lancement").reward;
  save = applyReward(save, reward);
  assert.ok(gifts.every((o) => save.wardrobe.includes(o.id)));
  const again = applyReward(save, reward);
  assert.equal(again.wardrobe.length, save.wardrobe.length);
  // le chapitre 5 : un dialogue par étape
  const ch5 = story.steps.filter((s) => s.chapter === 5);
  assert.ok(ch5.length >= 10);
  for (const s of ch5) assert.ok(story.dialogues[s.outro]?.length >= 3, `${s.id} : dialogue ${s.outro}`);
});
