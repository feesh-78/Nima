/* Sauvegarde en ligne : codes, choix entre deux parties, appels au serveur, réglages. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newCode, normalizeCode, isEnabled, decide, stampOf, createCloud, CODE_ALPHABET } from "../js/systems/cloud.js";

const cfg = JSON.parse(readFileSync(new URL("../data/cloud.json", import.meta.url), "utf8"));
const sql = readFileSync(new URL("../../docs/supabase-nini-city.sql", import.meta.url), "utf8");

test("les codes de sauvegarde ont la bonne forme et ne se répètent pas", () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const code = newCode();
    assert.match(code, /^NINI(-[A-HJ-NP-Z2-9]{4}){4}$/);
    assert.equal(normalizeCode(code), code);
    seen.add(code);
  }
  assert.equal(seen.size, 300);
  assert.ok(!/[OIL01]/.test(CODE_ALPHABET), "pas de caractères ambigus");
  // tirage : les octets trop grands sont rejetés, pas repliés (sinon certaines lettres sortiraient plus souvent)
  const code = newCode(() => new Uint8Array(32).fill(255).map((v, i) => (i % 2 ? 0 : 255)));
  assert.equal(code, "NINI-AAAA-AAAA-AAAA-AAAA");
});

test("un code tapé à la main est remis en forme, un code faux est refusé", () => {
  assert.equal(normalizeCode(" nini-abcd efgh-jkmn pqrs "), "NINI-ABCD-EFGH-JKMN-PQRS");
  assert.equal(normalizeCode("ABCDEFGHJKMNPQRS"), "NINI-ABCD-EFGH-JKMN-PQRS");
  assert.equal(normalizeCode("NINI-ABCD-EFGH-JKMN"), null, "trop court");
  assert.equal(normalizeCode("NINI-ABCD-EFGH-JKMN-PQR0"), null, "le zéro n'existe pas dans les codes");
  assert.equal(normalizeCode(""), null);
  assert.equal(normalizeCode(null), null);
});

test("entre deux parties, on garde celle dont le dernier vrai changement est le plus récent", () => {
  assert.equal(decide({ changedAt: 500 }, null), "push");
  assert.equal(decide(null, { stamp: 500 }), "pull");
  assert.equal(decide(null, null), "same");
  assert.equal(decide({ changedAt: 500 }, { stamp: 900 }), "pull");
  assert.equal(decide({ changedAt: 900 }, { stamp: 500 }), "push");
  assert.equal(decide({ changedAt: 900 }, { stamp: 900 }), "same");
  // un téléphone laissé ouvert a beaucoup d'enregistrements automatiques (revision, updatedAt)
  // mais rien n'y a avancé : il ne doit pas écraser la partie jouée ailleurs
  const idlePhone = { revision: 400, updatedAt: 9000, changedAt: 500 };
  assert.equal(decide(idlePhone, { stamp: 800 }), "pull");
  assert.equal(stampOf({ createdAt: 42 }), 42, "ancienne partie sans date de changement : sa date de création");
});

test("les appels au serveur ont la bonne adresse, la clé et le bon contenu", async () => {
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => (url.endsWith("nini_load") ? { data: { changedAt: 7 }, stamp: 7 } : 7) };
  };
  const cloud = createCloud({ url: "https://exemple.supabase.co/", anonKey: "cle-publique" }, fakeFetch);
  const save = { revision: 3, changedAt: 7, player: { name: "Nima" } };
  assert.equal(await cloud.push("NINI-ABCD-EFGH-JKMN-PQRS", save), 7);
  assert.equal(calls[0].url, "https://exemple.supabase.co/rest/v1/rpc/nini_save");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers.apikey, "cle-publique");
  assert.equal(calls[0].options.headers.Authorization, "Bearer cle-publique");
  assert.deepEqual(JSON.parse(calls[0].options.body), { p_code: "NINI-ABCD-EFGH-JKMN-PQRS", p_data: save, p_stamp: 7 });
  const remote = await cloud.pull("NINI-ABCD-EFGH-JKMN-PQRS");
  assert.equal(remote.stamp, 7);
  assert.equal(calls[1].url, "https://exemple.supabase.co/rest/v1/rpc/nini_load");
  const failing = createCloud({ url: "https://exemple.supabase.co", anonKey: "x" }, async () => ({ ok: false, status: 500 }));
  await assert.rejects(() => failing.pull("NINI-ABCD-EFGH-JKMN-PQRS"), /erreur 500/);
});

test("réglages : éteinte tant que l'adresse et la clé ne sont pas renseignées", () => {
  assert.ok(!isEnabled({ url: "", anonKey: "" }));
  assert.ok(!isEnabled({ url: "https://x.supabase.co", anonKey: "" }));
  assert.ok(!isEnabled({ url: "http://x.supabase.co", anonKey: "k" }), "https obligatoire");
  assert.ok(isEnabled({ url: "https://x.supabase.co", anonKey: "k" }));
  assert.deepEqual(Object.keys(cfg).sort(), ["anonKey", "url"]);
  if (cfg.url) assert.match(cfg.url, /^https:\/\/[a-z0-9]+\.supabase\.co$/, "adresse Supabase attendue");
  // la clé « service_role » donne tous les droits : elle ne doit jamais se retrouver dans le jeu
  if (cfg.anonKey.startsWith("eyJ")) {
    const payload = JSON.parse(Buffer.from(cfg.anonKey.split(".")[1], "base64url").toString("utf8"));
    assert.equal(payload.role, "anon", "seule la clé publique (anon) est permise dans le jeu");
  }
  assert.ok(!cfg.anonKey.startsWith("sb_secret_"), "clé secrète interdite dans le jeu");
});

test("le script de la base isole chaque partie par RLS et n'ouvre que deux fonctions", () => {
  assert.match(sql, /enable row level security/);
  // trois règles (lire, créer, mettre à jour), toutes liées au code de la requête ; aucune pour supprimer
  const policies = sql.match(/create policy [\s\S]*?;/g) || [];
  assert.equal(policies.length, 3);
  for (const policy of policies) assert.match(policy, /code_hash = current_setting\('nini\.code_hash', true\)/);
  assert.ok(!/for (delete|all)\b/i.test(sql), "aucune règle ne permet de supprimer");
  assert.match(sql, /revoke all on table public\.nini_saves from public, anon, authenticated/);
  assert.match(sql, /grant select, insert, update on table public\.nini_saves to anon, authenticated/);
  // les fonctions s'exécutent avec les droits du jeu : elles ne contournent pas RLS
  assert.equal((sql.match(/^security invoker$/gm) || []).length, 2);
  assert.ok(!/^security definer$/m.test(sql), "aucune fonction ne contourne RLS");
  assert.equal((sql.match(/^set search_path = ''$/gm) || []).length, 2);
  assert.match(sql, /grant execute on function public\.nini_save\(text, jsonb, bigint\) to anon/);
  assert.match(sql, /grant execute on function public\.nini_load\(text\) to anon/);
  // relançable sans rien perdre
  assert.ok(!/drop table|truncate|delete from/i.test(sql), "le script ne supprime aucune partie");
});
