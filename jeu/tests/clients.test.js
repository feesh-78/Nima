/* « Conseil cliente » : règles (js/systems/clients.js) et réglages (data/minigames.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeClient, judge, solutions, reaction, starsForSession } from "../js/systems/clients.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), "utf8"));
const { outfits } = read("outfits");
const cfg = read("minigames").clients;
const missions = read("missions");

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("chaque cliente a toujours au moins une tenue parfaite en réserve", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const client = makeClient(outfits, cfg, seeded(seed));
    assert.ok(cfg.occasions[client.style].includes(client.occasion));
    assert.ok(client.budget >= 50);
    assert.ok(solutions(client, outfits).length >= 1, `aucune solution : ${JSON.stringify(client)}`);
    seen.add(client.style);
  }
  assert.equal(seen.size, Object.keys(cfg.occasions).length, "tous les styles sont demandés");
});

test("l'avis de la cliente porte sur le style, la couleur et le budget", () => {
  const client = { style: "classe", occasion: "un entretien d'embauche", color: "rose", budget: 130 };
  const by = (id) => outfits.find((o) => o.id === id);
  assert.deepEqual(judge(client, by("classe-rose")), { style: true, color: true, budget: true, perfect: true });
  assert.equal(judge(client, by("classe")).color, false);
  assert.equal(judge(client, by("basique-rose")).style, false);
  assert.equal(judge({ ...client, budget: 60 }, by("classe-rose")).budget, false);
  assert.equal(judge({ ...client, color: null }, by("classe")).perfect, true, "sans couleur demandée, toute couleur convient");
});

test("chaque refus explique pourquoi", () => {
  const names = { styles: cfg.styleHints, colors: missions.colorNames };
  const client = { style: "soiree", occasion: "un gala", color: "rouge", budget: 100 };
  const text = reaction(client, { style: false, color: false, budget: false, perfect: false }, names);
  assert.match(text, /de soirée/);
  assert.match(text, /rouge/);
  assert.match(text, /100 pièces/);
  assert.match(reaction(client, { style: true, color: true, budget: false, perfect: false }, names), /^Le style est parfait et j'adore la couleur, mais/);
  assert.match(reaction(client, { style: true, color: true, budget: true, perfect: true }, names), /Je la prends/);
});

test("étoiles de la séance", () => {
  const t = cfg.stars;
  assert.equal(starsForSession(cfg.count, cfg.count, cfg.count, t), 3);
  assert.equal(starsForSession(cfg.count, cfg.count, t.three + 1, t), 2);
  assert.equal(starsForSession(cfg.count, cfg.count, t.two + 1, t), 1);
  assert.equal(starsForSession(cfg.count - 1, cfg.count, 9, t), 1);
  assert.equal(starsForSession(0, cfg.count, 9, t), 0);
});

test("réglages : un indice et des occasions pour chaque style du catalogue", () => {
  const tags = new Set(outfits.flatMap((o) => o.tags));
  for (const tag of tags) {
    assert.ok(cfg.occasions[tag]?.length >= 2, `occasions manquantes pour ${tag}`);
    assert.ok(cfg.styleHints[tag], `indice manquant pour ${tag}`);
  }
  for (const o of outfits) for (const c of o.colors) assert.ok(missions.colorNames[c], `${o.id} : couleur sans nom (${c})`);
});
