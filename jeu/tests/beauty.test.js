/* Salon de beauté (js/systems/beauty.js) et succès (js/systems/achievements.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaults, currentBeauty, lookOf, cost, changes, setBeauty } from "../js/systems/beauty.js";
import { valueOf, progressOf, newlyDone, claim } from "../js/systems/achievements.js";
import { createNewSave, validateSave, migrateSave, applyReward, SAVE_VERSION } from "../js/systems/save-format.js";
import { collect } from "../js/systems/explore.js";

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const beauty = load("beauty");
const { achievements } = load("achievements");
const story = load("story");
const friends = load("friends");
const { characters } = load("characters");
const minigames = load("minigames");
const outfits = load("outfits");
const career = load("career");
const city = load("city");
const ctx = (rankId = 1) => ({ story, friends, beauty, rankId });
const HAIR_STYLES = ["long", "bob", "ponytail", "beanie"];

test("salon : chaque onglet a des choix valides et un prix", () => {
  assert.ok(beauty.tabs.length >= 4);
  for (const tab of beauty.tabs) {
    const options = beauty.options[tab.id];
    assert.ok(options?.length >= 4, `${tab.id} : au moins 4 choix`);
    assert.ok(beauty.prices[tab.id] > 0, `${tab.id} : prix`);
    assert.ok(["hair", "face", "full"].includes(tab.zoom));
    const ids = options.map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length, `${tab.id} : identifiants en double`);
    for (const o of options) {
      assert.ok(o.name && (o.swatch || o.emoji), `${tab.id}/${o.id} : nom et pastille`);
      for (const [key, value] of Object.entries(o.look)) {
        if (key === "hairStyle") assert.ok(HAIR_STYLES.includes(value));
        else if (key === "extras") assert.equal(typeof value, "object");
        else assert.match(value, /^#[0-9a-f]{6}$/i, `${tab.id}/${o.id} : couleur ${key}`);
      }
    }
  }
});

test("salon : sans rien changer, l'héroïne garde exactement son apparence d'origine", () => {
  const save = createNewSave({ name: "Nima" });
  const look = lookOf(currentBeauty(save, beauty), beauty);
  const base = characters.nima.look;
  for (const key of ["hairStyle", "hair", "hair2", "lips", "shadow", "eyes"]) {
    assert.equal(look[key], base[key], `${key} : le premier choix doit être l'apparence d'origine`);
  }
  assert.equal(changes(currentBeauty(save, beauty), beauty), 0);
});

test("salon : on ne paie que ce qui change, et le look est enregistré", () => {
  let save = createNewSave({ name: "Nima" });
  const mine = currentBeauty(save, beauty);
  assert.equal(cost(mine, mine, beauty), 0);
  const next = { ...mine, hairColor: "rose", lips: "rouge" };
  assert.equal(cost(mine, next, beauty), beauty.prices.hairColor + beauty.prices.lips);
  save = setBeauty(save, next);
  assert.deepEqual(validateSave(save), []);
  const look = lookOf(currentBeauty(save, beauty), beauty);
  assert.equal(look.hair, "#ff8fc0");
  assert.equal(look.lips, "#d11f3f");
  assert.equal(changes(currentBeauty(save, beauty), beauty), 2);
  // un choix inconnu (option retirée du jeu) retombe sur l'apparence d'origine, sans planter
  const odd = setBeauty(save, { ...next, hairColor: "inconnu" });
  assert.equal(currentBeauty(odd, beauty).hairColor, defaults(beauty).hairColor);
  // le carré sans frange passe bien l'information au modèle 3D
  assert.equal(lookOf({ ...mine, hairStyle: "bob-raie" }, beauty).extras.fringe, false);
});

test("succès : identifiants uniques, récompenses, et chacun peut être atteint", () => {
  const ids = achievements.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(achievements.length >= 20);
  const chapters = new Set(story.steps.map((s) => s.chapter)).size;
  const maxRank = Math.max(...career.ranks.map((r) => r.id));
  for (const a of achievements) {
    assert.ok(a.title && a.text && a.emoji, `${a.id} : titre, texte, emoji`);
    assert.ok((a.reward.coins || 0) + (a.reward.sparkles || 0) > 0, `${a.id} : récompense`);
    const c = a.check;
    assert.ok(c.goal > 0);
    if (c.type === "story") assert.ok(c.goal <= chapters, `${a.id} : chapitre ${c.goal} inexistant`);
    if (c.type === "rank") assert.ok(c.goal <= maxRank, `${a.id} : grade inexistant`);
    if (c.type === "outfits") assert.ok(c.goal <= outfits.outfits.length, `${a.id} : pas assez de tenues dans le jeu`);
    if (c.type === "gameStars") assert.ok(minigames[c.game] && c.goal <= 3, `${a.id} : mini-jeu inconnu`);
    if (c.type === "gameLevel") assert.ok(c.goal <= minigames[c.game].levels.length, `${a.id} : niveau inexistant`);
    if (c.type === "friends") assert.ok(c.goal <= Object.keys(friends.people).length && c.level < friends.levels.length, `${a.id}`);
    if (c.type === "found") assert.ok(c.goal <= city.landmarks.length, `${a.id} : pas assez de lieux`);
    if (c.type === "beauty") assert.ok(c.goal <= beauty.tabs.length, `${a.id}`);
  }
});

test("succès : une nouvelle partie n'en débloque aucun, puis ils arrivent avec la progression", () => {
  let save = createNewSave({ name: "Nima" });
  assert.deepEqual(newlyDone(achievements, save, ctx()), []);
  // fin du chapitre 1
  const firstOfChapter2 = story.steps.findIndex((s) => s.chapter !== story.steps[0].chapter);
  save = { ...save, story: { ...save.story, step: firstOfChapter2 } };
  assert.deepEqual(newlyDone(achievements, save, ctx()).map((a) => a.id), ["chapitre-1"]);
  assert.equal(valueOf({ type: "story" }, { ...save, story: { step: story.steps.length } }, ctx()), new Set(story.steps.map((s) => s.chapter)).size);
  // une fois débloqué, il ne revient plus
  save = applyReward(claim(save, "chapitre-1"), achievements.find((a) => a.id === "chapitre-1").reward);
  assert.deepEqual(newlyDone(achievements, save, ctx()), []);
  assert.equal(claim(save, "chapitre-1"), save);
  assert.ok(progressOf(achievements.find((a) => a.id === "chapitre-1"), save, ctx()).claimed);
  // trésors : le total s'accumule de jour en jour
  for (let i = 0; i < 30; i++) save = collect(save, i, "2027-01-01");
  for (let i = 0; i < 20; i++) save = collect(save, i, "2027-01-02");
  assert.equal(save.explore.total, 50);
  assert.ok(newlyDone(achievements, save, ctx()).some((a) => a.id === "tresors-50"));
  // look, grade
  save = setBeauty(save, { ...defaults(beauty), lips: "rouge" });
  assert.ok(newlyDone(achievements, save, ctx(3)).some((a) => a.id === "relooking"));
  assert.ok(newlyDone(achievements, save, ctx(3)).some((a) => a.id === "grade-3"));
  const p = progressOf(achievements.find((a) => a.id === "metamorphose"), save, ctx());
  assert.deepEqual([p.value, p.goal, p.done], [1, 5, false]);
  assert.deepEqual(validateSave(save), []);
});

test("une sauvegarde v6 gagne le look et les succès sans rien perdre", () => {
  const v6 = { ...createNewSave({ name: "Nima" }), version: 6, explore: { found: ["phare"], day: "2027-01-01", picked: [1, 2, 3] } };
  delete v6.beauty;
  delete v6.achievements;
  const m = migrateSave(v6);
  assert.equal(m.version, SAVE_VERSION);
  assert.deepEqual(m.beauty, {});
  assert.deepEqual(m.achievements, []);
  assert.deepEqual(m.explore, { found: ["phare"], day: "2027-01-01", picked: [1, 2, 3], total: 3 });
  assert.deepEqual(validateSave(m), []);
});
