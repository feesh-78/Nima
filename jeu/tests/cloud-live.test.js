/* Sauvegarde en ligne, contre un vrai serveur (PostgreSQL + API comme Supabase).
   Ces tests ne tournent que si un serveur de test est indiqué :
     NINI_CLOUD_URL  adresse du projet (ex. passerelle locale de tools/cloud-local)
     NINI_CLOUD_KEY  clé publique (anon / publishable), jamais la clé secrète
   Sans ces réglages, ils sont simplement passés.
   Chaque lancement utilise des codes neufs tirés au sort : il ne touche à aucune partie existante. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createCloud, newCode, stampOf, decide } from "../js/systems/cloud.js";
import { createNewSave, migrateSave } from "../js/systems/save-format.js";

const url = (process.env.NINI_CLOUD_URL || "").replace(/\/$/, "");
const key = process.env.NINI_CLOUD_KEY || "";
const live = { skip: !url || !key ? "pas de serveur de test (NINI_CLOUD_URL / NINI_CLOUD_KEY)" : false };

const cloud = createCloud({ url, anonKey: key });
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
const hashOf = (code) => createHash("sha256").update(code, "utf8").digest("hex");

/* Une partie réaliste, avec un peu de progression. */
function someSave(name, coins, changedAt) {
  const save = createNewSave({ name });
  return { ...save, coins, changedAt };
}

/* Accès direct à la table, sans passer par les deux fonctions du jeu. */
const direct = (query, options = {}) => fetch(`${url}/rest/v1/nini_saves${query}`, { ...options, headers: { ...headers, ...options.headers } });

test("en ligne : une partie envoyée revient identique", live, async () => {
  const code = newCode();
  const save = someSave("Nima", 1234, 1_700_000_000_000);
  assert.equal(await cloud.pull(code), null, "code neuf : rien sur le serveur");
  assert.equal(await cloud.push(code, save), stampOf(save));
  const remote = await cloud.pull(code);
  assert.equal(remote.stamp, stampOf(save));
  assert.deepEqual(remote.data, save, "aucune donnée perdue ni modifiée");
  assert.deepEqual(migrateSave(remote.data), migrateSave(save), "la partie restaurée se charge comme l'originale");
  assert.equal(decide(save, remote), "same");
});

test("en ligne : une partie plus ancienne ne remplace jamais une plus récente", live, async () => {
  const code = newCode();
  const recent = someSave("Nima", 900, 2000);
  const old = someSave("Nima", 10, 1000);
  await cloud.push(code, recent);
  assert.equal(await cloud.push(code, old), 2000, "le serveur répond avec la date qu'il a gardée");
  assert.equal((await cloud.pull(code)).data.coins, 900);
  const newer = someSave("Nima", 950, 3000);
  assert.equal(await cloud.push(code, newer), 3000);
  assert.equal((await cloud.pull(code)).data.coins, 950);
});

test("en ligne : deux joueuses ne voient et ne touchent que leur propre partie", live, async () => {
  const codeA = newCode();
  const codeB = newCode();
  await cloud.push(codeA, someSave("Nima", 111, 5000));
  await cloud.push(codeB, someSave("Autre", 222, 5000));
  const a = await cloud.pull(codeA);
  const b = await cloud.pull(codeB);
  assert.equal(a.data.player.name, "Nima");
  assert.equal(a.data.coins, 111);
  assert.equal(b.data.player.name, "Autre");
  assert.equal(b.data.coins, 222);
  // B continue de jouer : la partie de A ne bouge pas
  await cloud.push(codeB, someSave("Autre", 999, 9000));
  assert.equal((await cloud.pull(codeA)).data.coins, 111);
  // un code inventé ne donne accès à rien
  assert.equal(await cloud.pull(newCode()), null);
});

test("en ligne : la table est invisible et intouchable sans passer par le code secret", live, async () => {
  const code = newCode();
  await cloud.push(code, someSave("Nima", 42, 7000));
  const hash = hashOf(code);

  // lecture directe : aucune ligne, même en connaissant l'empreinte du code
  const all = await direct("?select=*");
  assert.deepEqual(await all.json(), []);
  const byHash = await direct(`?select=*&code_hash=eq.${hash}`);
  assert.deepEqual(await byHash.json(), []);

  // modification directe : aucune ligne touchée
  const patch = await direct(`?code_hash=eq.${hash}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ data: { vole: true }, stamp: 9_999_999 }),
  });
  assert.deepEqual(await patch.json(), []);

  // création directe : refusée par les règles RLS
  const post = await direct("", { method: "POST", body: JSON.stringify({ code_hash: hashOf(newCode()), data: {}, stamp: 1 }) });
  assert.ok(post.status === 401 || post.status === 403, `création directe refusée (reçu ${post.status})`);

  // suppression : interdite
  const del = await direct(`?code_hash=eq.${hash}`, { method: "DELETE" });
  assert.ok(del.status === 401 || del.status === 403, `suppression refusée (reçu ${del.status})`);

  // après toutes ces tentatives, la partie est intacte
  const remote = await cloud.pull(code);
  assert.equal(remote.data.coins, 42);
  assert.equal(remote.stamp, 7000);
});

test("en ligne : les envois invalides sont refusés", live, async () => {
  const good = someSave("Nima", 1, 100);
  await assert.rejects(() => cloud.push("NINI-0000-0000-0000-0000", good), /erreur 400/, "code de mauvaise forme");
  await assert.rejects(() => cloud.push("", good), /erreur 400/, "code vide");
  const code = newCode();
  await assert.rejects(() => cloud.push(code, { ...good, big: "x".repeat(400_000) }), /erreur 400/, "partie trop grosse");
  await assert.rejects(() => cloud.push(code, { ...good, changedAt: 0, createdAt: 0 }), /erreur 400/, "date de changement manquante");
  assert.equal(await cloud.pull(code), null, "rien n'a été enregistré");
  assert.equal(await cloud.pull("pas-un-code"), null);
});

test("en ligne : sans la clé publique du projet, le serveur ne répond pas", live, async () => {
  const res = await fetch(`${url}/rest/v1/rpc/nini_load`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_code: newCode() }),
  });
  assert.equal(res.status, 401);
});
