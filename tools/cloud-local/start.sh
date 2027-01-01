#!/usr/bin/env bash
# Monte une « mini Supabase » locale pour tester la sauvegarde en ligne sans
# toucher à un vrai projet : PostgreSQL + PostgREST (le même moteur d'API que
# Supabase) + une passerelle qui imite l'adresse /rest/v1.
#
# Prérequis : PostgreSQL 15+ déjà démarré, et le binaire PostgREST
# (https://github.com/PostgREST/postgrest/releases).
#   NINI_PG      adresse d'un super-utilisateur, ex. postgres://postgres@127.0.0.1:54329/postgres
#   POSTGREST    chemin du binaire postgrest
# Puis, dans jeu/ :  NINI_CLOUD_URL=… NINI_CLOUD_KEY=… NINI_TEST_DB=… npm test
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
: "${NINI_PG:?adresse PostgreSQL manquante}" "${POSTGREST:?chemin de postgrest manquant}"
REST_PORT="${REST_PORT:-54330}"
GATEWAY_PORT="${GATEWAY_PORT:-54331}"
SECRET="cle-de-signature-locale-pour-les-tests-seulement"

psql "$NINI_PG" -v ON_ERROR_STOP=1 -q -c "drop database if exists nini_test" -c "create database nini_test"
db="${NINI_PG%/*}/nini_test"
psql "$db" -v ON_ERROR_STOP=1 -q -f "$here/roles.sql" -f "$here/../../docs/supabase-nini-city.sql"

hostport="${NINI_PG#*@}"; hostport="${hostport%/*}"
PGRST_DB_URI="postgres://authenticator:local-test@${hostport}/nini_test" \
PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRET" \
PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$REST_PORT" "$POSTGREST" >"${TMPDIR:-/tmp}/nini-postgrest.log" 2>&1 &
node "$here/gateway.mjs" "$GATEWAY_PORT" "$REST_PORT" >/dev/null &

# Clé publique de test : un jeton « anon » signé avec la clé locale ci-dessus.
key="$(node -e '
const c = require("crypto"), b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const body = b({ alg: "HS256", typ: "JWT" }) + "." + b({ role: "anon", iss: "nini-local" });
console.log(body + "." + c.createHmac("sha256", process.argv[1]).update(body).digest("base64url"));' "$SECRET")"
sleep 1
echo "export NINI_CLOUD_URL=http://127.0.0.1:${GATEWAY_PORT}"
echo "export NINI_CLOUD_KEY=${key}"
echo "export NINI_TEST_DB=${db}"
