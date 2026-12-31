/* Relations avec les habitants : règles (js/systems/friends.js) et données (data/friends.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { affinity, levelFor, chat, chattedToday, addAffinity, progress } from "../js/systems/friends.js";
import { createNewSave, migrateSave, validateSave, SAVE_VERSION } from "../js/systems/save-format.js";
import { completedStep } from "../js/systems/story.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const friends = read("friends");
const { characters } = read("characters");
const city = read("city");
const story = read("story");

test("discuter rapporte un point, une seule fois par jour et par personne", () => {
  let save = createNewSave({ name: "Nima" });
  assert.equal(affinity(save, "ines"), 0);
  let r = chat(save, "ines", "2027-01-02");
  assert.ok(r.gained);
  save = r.save;
  assert.equal(affinity(save, "ines"), 1);
  assert.ok(chattedToday(save, "ines", "2027-01-02"));
  r = chat(save, "ines", "2027-01-02");
  assert.ok(!r.gained, "pas deux fois le même jour");
  assert.equal(affinity(r.save, "ines"), 1);
  assert.ok(chat(save, "sacha", "2027-01-02").gained, "chaque personne a son propre compteur");
  assert.ok(chat(save, "ines", "2027-01-03").gained, "le lendemain, on peut de nouveau");
  assert.deepEqual(validateSave(save), []);
});

test("les paliers suivent les points, et rien ne se perd", () => {
  const levels = friends.levels;
  assert.equal(levelFor(0, levels), 0);
  assert.equal(levelFor(levels[1] - 1, levels), 0);
  assert.equal(levelFor(levels[1], levels), 1);
  assert.equal(levelFor(999, levels), levels.length - 1);
  let save = addAffinity(createNewSave({ name: "Nima" }), "colette", levels[1]);
  const p = progress(save, "colette", levels);
  assert.equal(p.level, 1);
  assert.equal(p.next, levels[2]);
  assert.equal(p.ratio, 0);
  save = addAffinity(save, "colette", 999);
  assert.equal(progress(save, "colette", levels).next, null);
  assert.equal(progress(save, "colette", levels).ratio, 1);
});

test("chaque habitant a ses titres, ses scènes et un lieu où le trouver", () => {
  assert.equal(friends.levels[0], 0);
  assert.ok(friends.levels.every((v, i) => i === 0 || v > friends.levels[i - 1]), "paliers croissants");
  const places = city.places.map((p) => p.id);
  const speakers = Object.keys(characters);
  for (const [id, person] of Object.entries(friends.people)) {
    assert.ok(characters[id], `${id} : personnage inconnu`);
    assert.ok(characters[id].lines?.length, `${id} : aucune réplique en ville`);
    assert.ok(places.includes(person.home), `${id} : lieu inconnu`);
    assert.equal(person.titles.length, friends.levels.length, `${id} : un titre par palier`);
    assert.equal(person.scenes.length, friends.levels.length, `${id} : une scène par palier`);
    person.scenes.slice(1).forEach((scene, i) => {
      assert.ok(friends.dialogues[scene.dialogue], `${id} palier ${i + 1} : dialogue manquant`);
      assert.ok(scene.reward, `${id} palier ${i + 1} : cadeau manquant`);
    });
  }
  for (const lines of Object.values(friends.dialogues)) {
    for (const l of lines) {
      assert.ok(speakers.includes(l.who), `personnage inconnu : ${l.who}`);
      assert.ok(l.text);
    }
  }
  for (const id of Object.keys(friends.dialogues)) assert.ok(!story.dialogues[id], `dialogue en double : ${id}`);
});

test("les habitants qui se promènent en ville sont ceux du carnet", () => {
  const walkers = city.walkers.map((w) => w.id).sort();
  assert.deepEqual(walkers, Object.keys(friends.people).sort());
});

test("objectif « parler à » : en ville, ou en entrant dans le lieu de la personne", () => {
  const index = story.steps.findIndex((s) => s.goal.type === "talk" && s.goal.who === "sacha");
  assert.ok(index >= 0);
  const save = { ...createNewSave({ name: "Nima" }), story: { step: index, introSeen: true } };
  const homes = Object.fromEntries(Object.entries(friends.people).map(([id, f]) => [id, f.home]));
  const ctx = { save, outfits: [], rankId: 2, homes };
  assert.equal(completedStep(save, story, { type: "talk", who: "ines" }, ctx), null);
  assert.ok(completedStep(save, story, { type: "talk", who: "sacha" }, ctx));
  assert.ok(completedStep(save, story, { type: "visit", place: "studio" }, ctx));
  assert.equal(completedStep(save, story, { type: "visit", place: "cafe" }, ctx), null);
});

test("une ancienne sauvegarde reçoit un carnet de relations vide", () => {
  const v4 = { ...createNewSave({ name: "Nima" }), version: 4 };
  delete v4.friends;
  const migrated = migrateSave(v4);
  assert.equal(migrated.version, SAVE_VERSION);
  assert.deepEqual(migrated.friends, {});
});
