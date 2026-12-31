/* Duel de style : règles (js/systems/duel.js) et thèmes (data/minigames.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bestScore, playableThemes, pickThemes, rivalScore, roundResult, duelStars } from "../js/systems/duel.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const { outfits } = read("outfits");
const cfg = read("minigames").duel;
const missions = read("missions");
const starter = outfits.filter((o) => o.starter);

test("dès le début, le dressing de départ permet de jouer un duel complet", () => {
  const playable = playableThemes(cfg.themes, starter);
  assert.ok(playable.length >= cfg.rounds, `seulement ${playable.length} thèmes jouables au départ`);
  const picked = pickThemes(cfg.themes, starter, cfg.rounds, () => 0.4);
  assert.equal(picked.length, cfg.rounds);
  assert.equal(new Set(picked.map((t) => t.id)).size, cfg.rounds, "thèmes différents");
  for (const t of picked) assert.ok(bestScore(t, starter) >= 2, `${t.id} : thème impossible avec le dressing de départ`);
});

test("chaque thème est réalisable avec le catalogue, et bien écrit", () => {
  const ids = cfg.themes.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of cfg.themes) {
    assert.ok(t.title && t.emoji);
    assert.equal(bestScore(t, outfits), 3, `${t.id} : aucune tenue du jeu ne vaut 3 étoiles`);
    if (t.color) assert.ok(missions.colorNames[t.color], `${t.id} : couleur inconnue`);
    for (const s of [...t.styles, ...(t.okStyles || [])]) assert.ok(missions.styleNames[s], `${t.id} : style inconnu ${s}`);
  }
});

test("note de la rivale et résultat d'une manche", () => {
  assert.ok(Math.abs(cfg.rivalOdds.reduce((a, b) => a + b, 0) - 1) < 1e-9, "les probabilités font 100 %");
  assert.equal(rivalScore(cfg.rivalOdds, () => 0), 1);
  assert.equal(rivalScore(cfg.rivalOdds, () => 0.5), 2);
  assert.equal(rivalScore(cfg.rivalOdds, () => 0.99), 3);
  assert.equal(roundResult(3, 2), "win");
  assert.equal(roundResult(2, 2), "draw");
  assert.equal(roundResult(1, 2), "lose");
});

test("étoiles du duel", () => {
  assert.equal(duelStars(["win", "win", "win"]), 3);
  assert.equal(duelStars(["win", "win", "draw"]), 3);
  assert.equal(duelStars(["win", "win", "lose"]), 2);
  assert.equal(duelStars(["win", "draw", "draw"]), 2);
  assert.equal(duelStars(["win", "draw", "lose"]), 1);
  assert.equal(duelStars(["win", "lose", "lose"]), 0);
  assert.equal(duelStars(["lose", "lose", "lose"]), 0);
});

test("répliques de la rivale pour chaque issue", () => {
  for (const key of ["win", "draw", "lose"]) assert.ok(cfg.rivalLines[key].length >= 2);
});
