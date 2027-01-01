/* Règles de sécurité de la base (RLS), vérifiées directement dans PostgreSQL.
   Ces tests ne tournent que si une base de test est indiquée :
     NINI_TEST_DB  adresse d'une base où docs/supabase-nini-city.sql a été exécuté
                   (voir tools/cloud-local/start.sh). Jamais la base d'un vrai projet.
   On s'y connecte en administrateur, puis on prend le rôle « anon » : c'est le rôle
   qu'a le jeu quand il parle au serveur. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const db = process.env.NINI_TEST_DB || "";
const live = { skip: !db ? "pas de base de test (NINI_TEST_DB)" : false };
const hashOf = (code) => createHash("sha256").update(code, "utf8").digest("hex");

/* Exécute du SQL ; renvoie le texte affiché, ou lève l'erreur de PostgreSQL. */
function sql(query) {
  try {
    return execFileSync("psql", [db, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-c", query], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (err) {
    throw new Error((err.stderr || err.message).trim());
  }
}
/* La même chose, dans la peau du jeu (rôle anon). Le tout forme une seule transaction. */
const asAnon = (query, hash = null) =>
  sql(`begin; set local role anon; ${hash ? `select set_config('nini.code_hash', '${hash}', true);` : ""} ${query}; commit;`)
    .split("\n").filter((line) => line !== hash).join("\n");

const A = "NINI-AAAA-AAAA-AAAA-AAAA";
const B = "NINI-BBBB-BBBB-BBBB-BBBB";

test("RLS : la base est bien verrouillée (réglages)", live, () => {
  assert.equal(sql("select relrowsecurity from pg_class where oid = 'public.nini_saves'::regclass"), "t", "RLS activé");
  assert.equal(
    sql("select string_agg(policyname || ':' || cmd, ',' order by policyname) from pg_policies where schemaname = 'public' and tablename = 'nini_saves'"),
    "nini_saves_insert:INSERT,nini_saves_select:SELECT,nini_saves_update:UPDATE",
    "trois règles, aucune pour supprimer",
  );
  assert.equal(sql("select count(*) from pg_policies where tablename = 'nini_saves' and (coalesce(qual, '') || coalesce(with_check, '')) not like '%nini.code_hash%'"), "0", "chaque règle dépend du code");
  assert.equal(sql("select bool_or(prosecdef) from pg_proc where proname in ('nini_save', 'nini_load')"), "f", "les fonctions ne contournent pas RLS");
  for (const role of ["anon", "authenticated"]) {
    assert.equal(sql(`select has_table_privilege('${role}', 'public.nini_saves', 'DELETE')`), "f");
    assert.equal(sql(`select has_table_privilege('${role}', 'public.nini_saves', 'TRUNCATE')`), "f");
  }
});

test("RLS : chaque joueuse ne voit que sa ligne", live, () => {
  sql("delete from public.nini_saves where code_hash in ('" + hashOf(A) + "', '" + hashOf(B) + "')");
  assert.equal(asAnon(`select public.nini_save('${A}', '{"qui":"A"}', 10)`), "10");
  assert.equal(asAnon(`select public.nini_save('${B}', '{"qui":"B"}', 20)`), "20");
  assert.ok(Number(sql("select count(*) from public.nini_saves")) >= 2, "l'administrateur voit bien les deux lignes");

  // sans code : rien
  assert.equal(asAnon("select count(*) from public.nini_saves"), "0");
  // avec le code de A : seulement A, même en demandant toute la table
  assert.equal(asAnon("select data->>'qui' from public.nini_saves", hashOf(A)), "A");
  assert.equal(asAnon(`select count(*) from public.nini_saves where code_hash = '${hashOf(B)}'`, hashOf(A)), "0");
  // les fonctions du jeu rendent la bonne partie à chacune
  assert.equal(asAnon(`select public.nini_load('${A}')->'data'->>'qui'`), "A");
  assert.equal(asAnon(`select public.nini_load('${B}')->'data'->>'qui'`), "B");
  // après un appel de fonction, le code ne « reste » pas : la table redevient invisible
  assert.equal(asAnon(`select public.nini_load('${A}') is not null; select count(*) from public.nini_saves`), "t\n0");
});

test("RLS : impossible de modifier, créer ou supprimer la ligne d'une autre", live, () => {
  // A essaie d'écraser B : aucune ligne touchée
  assert.equal(asAnon(`with u as (update public.nini_saves set data = '{"qui":"pirate"}' where code_hash = '${hashOf(B)}' returning 1) select count(*) from u`, hashOf(A)), "0");
  // A essaie de déplacer sa ligne sur le code de B, ou d'en créer une sous un autre code : refusé
  assert.throws(() => asAnon(`update public.nini_saves set code_hash = '${hashOf("NINI-CCCC-CCCC-CCCC-CCCC")}'`, hashOf(A)), /row-level security/);
  assert.throws(() => asAnon(`insert into public.nini_saves (code_hash, data, stamp) values ('${hashOf("NINI-DDDD-DDDD-DDDD-DDDD")}', '{}', 1)`, hashOf(A)), /row-level security/);
  assert.throws(() => asAnon(`insert into public.nini_saves (code_hash, data, stamp) values ('${hashOf("NINI-DDDD-DDDD-DDDD-DDDD")}', '{}', 1)`), /row-level security/);
  // supprimer ou vider la table : interdit, même pour sa propre ligne
  assert.throws(() => asAnon("delete from public.nini_saves", hashOf(A)), /permission denied/);
  assert.throws(() => asAnon("truncate public.nini_saves", hashOf(A)), /permission denied/);
  // tout est resté en place
  assert.equal(sql(`select data->>'qui' from public.nini_saves where code_hash = '${hashOf(B)}'`), "B");
  assert.equal(sql(`select data->>'qui' from public.nini_saves where code_hash = '${hashOf(A)}'`), "A");
});

test("RLS : les garde-fous refusent les contenus anormaux", live, () => {
  assert.throws(() => asAnon(`select public.nini_save('NINI-0000', '{}', 1)`), /code invalide/);
  assert.throws(() => asAnon(`select public.nini_save('${A}', '[1,2]', 1)`), /sauvegarde invalide/);
  assert.throws(() => asAnon(`select public.nini_save('${A}', '{}', 0)`), /sauvegarde invalide/);
  assert.throws(() => sql("insert into public.nini_saves (code_hash, data, stamp) values ('pas-une-empreinte', '{}', 1)"), /nini_saves_hash_ok/);
  // une partie plus ancienne ne remplace pas la plus récente
  assert.equal(asAnon(`select public.nini_save('${A}', '{"qui":"vieux"}', 5)`), "10");
  assert.equal(asAnon(`select public.nini_load('${A}')->'data'->>'qui'`), "A");
});
