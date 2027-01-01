// Sauvegarde en ligne dans le vrai jeu (navigateur, iPhone simulé), contre la « mini Supabase » locale :
// PostgreSQL + PostgREST + règles RLS de docs/supabase-nini-city.sql. Aucun vrai projet Supabase touché.
// Usage (après tools/cloud-local/start.sh, et le jeu servi sur http://localhost:8765/jeu/) :
//   NINI_CLOUD_URL=… NINI_CLOUD_KEY=… NINI_TEST_DB=… node tools/cloud-local/e2e-cloud.cjs <dossier des captures>
// Playwright doit être installé (PLAYWRIGHT_PATH peut indiquer où).
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const out = process.argv[2] || require("node:os").tmpdir();
const GAME = process.env.NINI_GAME_URL || "http://localhost:8765/jeu/";
const GATEWAY = process.env.NINI_CLOUD_URL;
const KEY = process.env.NINI_CLOUD_KEY;
const DB = process.env.NINI_TEST_DB;
const FAKE = "https://ninilocal.supabase.co";
let down = false;
const results = [];
const check = (label, ok, detail = "") => { results.push(ok); console.log(`${ok ? "OK  " : "ÉCHEC"} ${label}${detail ? " — " + detail : ""}`); };

const sql = (q) => execFileSync("psql", [DB, "-X", "-q", "-At", "-c", q], { encoding: "utf8" }).trim();
const hashOf = (code) => createHash("sha256").update(code, "utf8").digest("hex");
const onServer = (code) => { const r = sql(`select data->'player'->>'name' || '|' || (data->'wallet'->>'coins') || '|' || stamp from public.nini_saves where code_hash = '${hashOf(code)}'`); return r ? r.split("|") : null; };
const mask = (code) => code.replace(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/, "****-****-****");

async function phone(browser) {
  const ctx = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("nini-city:a2hs-vu", "1"));
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route("**/jeu/data/cloud.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ url: FAKE, anonKey: KEY }) }));
  await p.route(FAKE + "/**", async (r) => {
    if (down) return r.abort();
    const res = await r.fetch({ url: GATEWAY + new URL(r.request().url()).pathname });
    return r.fulfill({ response: res });
  });
  await p.goto(GAME, { timeout: 90000 });
  await p.waitForTimeout(1500);
  await light(p);
  return { ctx, p, errors };
}
// ville 2D : plus légère pour faire tourner trois téléphones à la fois (la ville n'est pas le sujet de ce test)
const light = (p) => p.evaluate(() => { window.niniCity.use3d = false; });
const reload = async (p) => { await p.reload({ timeout: 90000 }); await p.waitForTimeout(1500); await light(p); };
const skip = async (p) => { for (let i = 0, quiet = 0; i < 60 && quiet < 3; i++) { await p.waitForTimeout(160); if (await p.isVisible("#dialogue")) { quiet = 0; const c = await p.$("#dialogue [data-choice]"); if (c) await c.click(); else await p.click(".dialogue-box"); } else if (await p.isVisible("#modal")) { quiet = 0; const b = await p.$$("#modal [data-modal]"); await b[b.length - 1].click(); } else quiet++; } };
const coins = (p) => p.evaluate(() => window.niniCity.save.wallet.coins);
const setCoins = (p, n) => p.evaluate((n) => window.niniCity.update((s) => ({ ...s, wallet: { ...s.wallet, coins: n } })), n);
const push = (p) => p.evaluate(async () => { const m = await import("./js/ui/cloud-sync.js"); const sm = await import("./js/systems/save-manager.js"); await sm.saveManager.flush(); return m.cloudSync.push(); });
const codeOf = (p) => p.evaluate(() => localStorage.getItem("nini-city:cloud-code"));
const oldCodes = (p) => p.evaluate(async () => (await import("./js/ui/cloud-sync.js")).cloudSync.oldCodes);
const backups = (p) => p.evaluate(async () => (await (await import("./js/systems/storage.js")).storage.loadBackups()).map((s) => ({ name: s.player.name, coins: s.wallet.coins })));
const local = (p) => p.evaluate(async () => { const s = await (await import("./js/systems/storage.js")).storage.loadCurrent(); return s && { name: s.player.name, coins: s.wallet.coins }; });
async function newGame(p, name) {
  await p.click("#btn-new"); await p.fill("#input-name", name); await p.click("#form-new button[type=submit]");
  await p.waitForSelector("#screen-city.is-active", { timeout: 30000 }); await p.waitForTimeout(1500); await skip(p);
}
async function restore(p, text, { confirm = false } = {}) {
  await p.click("#btn-restore"); await p.waitForTimeout(300);
  await p.fill("#cloud-input", text);
  await p.click('#modal [data-modal="0"]'); await p.waitForTimeout(500);
  if (confirm) {
    const title = (await p.textContent("#modal-card")).trim();
    check("   une confirmation est demandée avant de remplacer la partie du téléphone", /Remplacer la partie/.test(title));
    await p.screenshot({ path: `${out}/cloudreal-confirm.png` });
    await p.click('#modal [data-modal="0"]');
  }
  // on attend la réponse du serveur (le message change), au plus 8 secondes
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(200); if (/retrouvée|Aucune|Vérifie|connexion/.test(await p.textContent("#toast"))) break; }
  await p.waitForTimeout(300);
  return (await p.textContent("#toast")).trim();
}
async function continueGame(p) {
  await p.click("#btn-continue"); await p.waitForTimeout(800);
  const toast = (await p.textContent("#toast")).trim();
  await p.waitForSelector("#screen-city.is-active", { timeout: 30000 }); await p.waitForTimeout(1500); await skip(p);
  return toast;
}

(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const rowsBefore = Number(sql("select count(*) from public.nini_saves"));

  console.log("1. SAUVEGARDE — téléphone A, nouvelle partie « Nima »");
  const a = await phone(browser);
  check("   le lien « Retrouver ma partie » apparaît quand la sauvegarde en ligne est réglée", await a.p.isVisible("#btn-restore"));
  await newGame(a.p, "Nima");
  await setCoins(a.p, 777);
  check("   envoi au serveur", (await push(a.p)) === true);
  const codeA = await codeOf(a.p);
  console.log("   code de A :", mask(codeA));
  let row = onServer(codeA);
  check("   la base contient la partie de A", !!row && row[0] === "Nima" && row[1] === "777", row ? `nom ${row[0]}, ${row[1]} pièces` : "absente");
  check("   le code n'est pas stocké en clair dans la base", sql(`select count(*) from public.nini_saves where code_hash like '%NINI%' or data::text like '%${codeA}%'`) === "0");
  check("   la partie reste aussi sur le téléphone", (await local(a.p)).coins === 777);
  // l'écran du menu
  await a.p.click("#btn-menu"); await a.p.waitForTimeout(300);
  const labels = await a.p.$$eval("#modal [data-modal]", (els) => els.map((e) => e.textContent));
  await (await a.p.$$("#modal [data-modal]"))[labels.findIndex((l) => l.includes("Sauvegarde en ligne"))].click();
  await a.p.waitForTimeout(900);
  check("   le menu affiche le code et l'état", (await a.p.textContent("#cloud-code")) === codeA && /enregistrée en ligne/.test(await a.p.textContent("#modal-card")));
  await a.p.evaluate(() => { const el = document.querySelector("#cloud-code"); el.textContent = el.textContent.replace(/[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/, "****-****-****"); });
  await a.p.screenshot({ path: `${out}/cloudreal-code.png` });
  await a.p.click('#modal [data-modal="1"]');

  console.log("2. ISOLATION — téléphone C, une autre joueuse");
  const c = await phone(browser);
  await newGame(c.p, "Autre");
  await setCoins(c.p, 55);
  check("   envoi au serveur", (await push(c.p)) === true);
  const codeC = await codeOf(c.p);
  check("   C a son propre code, différent de celui de A", codeC !== codeA && /^NINI/.test(codeC));
  row = onServer(codeC);
  check("   la base contient deux parties séparées", Number(sql("select count(*) from public.nini_saves")) === rowsBefore + 2 && row[0] === "Autre" && row[1] === "55");
  // depuis le navigateur de C, avec la clé publique seule : la table est vide
  const seen = await c.p.evaluate(async ({ FAKE, KEY }) => {
    const h = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
    const all = await (await fetch(FAKE + "/rest/v1/nini_saves?select=*", { headers: h })).json();
    const del = await fetch(FAKE + "/rest/v1/nini_saves?stamp=gt.0", { method: "DELETE", headers: h });
    const patch = await (await fetch(FAKE + "/rest/v1/nini_saves?stamp=gt.0", { method: "PATCH", headers: { ...h, Prefer: "return=representation" }, body: JSON.stringify({ stamp: 1 }) })).json();
    return { all: all.length, del: del.status, patched: patch.length };
  }, { FAKE, KEY });
  check("   depuis le téléphone de C, lire toute la table ne renvoie rien", seen.all === 0);
  check("   supprimer est refusé, modifier ne touche aucune ligne", seen.del >= 401 && seen.del <= 403 && seen.patched === 0, `suppression → ${seen.del}`);
  // C joue : la partie de A ne bouge pas
  await setCoins(c.p, 66); await push(c.p);
  row = onServer(codeA);
  check("   C joue et enregistre : la partie de A est intacte", row[0] === "Nima" && row[1] === "777" && onServer(codeC)[1] === "66");

  console.log("3. RESTAURATION — téléphone B (neuf) retrouve la partie de A avec son code");
  const b = await phone(browser);
  check("   téléphone neuf : pas de bouton Continuer", await b.p.isHidden("#btn-continue"));
  const unknown = await b.p.evaluate(async () => (await import("./js/systems/cloud.js")).newCode());
  let toast = await restore(b.p, unknown);
  check("   code inconnu : message clair, rien de changé", /Aucune partie/.test(toast) && (await local(b.p)) == null, toast);
  await b.p.waitForTimeout(2600);
  toast = await restore(b.p, " " + codeA.toLowerCase().replace(/-/g, " ") + " ");
  check("   code de A tapé en minuscules avec des espaces : partie retrouvée", /Nima/.test(toast) && (await local(b.p)).coins === 777, toast.replace(/☁️ /, ""));
  await continueGame(b.p);
  check("   B joue avec la partie de A", (await coins(b.p)) === 777);
  await setCoins(b.p, 999);
  check("   B avance et enregistre", (await push(b.p)) === true && onServer(codeA)[1] === "999");
  // A est resté ouvert sans rien faire : il ne doit pas écraser la partie plus récente
  await a.p.evaluate(async () => { const m = await import("./js/systems/save-manager.js"); for (let i = 0; i < 6; i++) await m.saveManager.flush(); });
  await push(a.p);
  check("   A, resté ouvert sans jouer, n'écrase pas la partie plus récente", onServer(codeA)[1] === "999");
  await reload(a.p);
  toast = await continueGame(a.p);
  check("   A relance le jeu : il reprend la partie la plus récente", (await coins(a.p)) === 999, toast);
  let bk = await backups(a.p);
  check("   l'ancienne partie locale de A est gardée en copie de secours", bk.length >= 1 && bk[0].name === "Nima" && bk[0].coins === 777, JSON.stringify(bk[0]));

  console.log("4. SAUVEGARDES LOCALES PRÉSERVÉES — C retrouve la partie de A par-dessus la sienne");
  await c.p.evaluate(async () => { await (await import("./js/systems/save-manager.js")).saveManager.flush(); });
  await reload(c.p);
  toast = await restore(c.p, codeA, { confirm: true });
  check("   la partie de A est chargée sur le téléphone de C", /Nima/.test(toast) && (await local(c.p)).name === "Nima", toast + " | " + JSON.stringify(await local(c.p)));
  bk = await backups(c.p);
  check("   la partie locale de C est gardée en copie de secours", bk[0]?.name === "Autre" && bk[0]?.coins === 66, JSON.stringify(bk[0]));
  const olds = await oldCodes(c.p);
  check("   l'ancien code de C reste noté sur son téléphone", olds.length === 1 && olds[0] === codeC);
  check("   la partie de C est toujours en ligne sous son code", onServer(codeC)?.[1] === "66");
  await c.p.waitForTimeout(2600);
  toast = await restore(c.p, codeC, { confirm: true });
  check("   avec son ancien code, C retrouve sa propre partie", (await local(c.p)).name === "Autre" && (await local(c.p)).coins === 66, toast.replace(/☁️ /, ""));
  check("   la partie de A n'a pas bougé pendant ces échanges", onServer(codeA)[0] === "Nima" && onServer(codeA)[1] === "999");

  console.log("5. PANNE DU SERVEUR — le jeu continue, rien n'est perdu");
  down = true;
  await setCoins(a.p, 1234); await a.p.waitForTimeout(500);
  check("   serveur en panne : l'envoi échoue sans erreur dans le jeu", (await push(a.p)) === false);
  await reload(a.p);
  const t0 = Date.now();
  await a.p.click("#btn-continue"); await a.p.waitForSelector("#screen-city.is-active", { timeout: 30000 });
  const secs = Math.round((Date.now() - t0) / 100) / 10;
  await a.p.waitForTimeout(1500); await skip(a.p);
  check("   la ville s'ouvre quand même, avec la partie locale", (await coins(a.p)) === 1234, `${secs} s`);
  check("   le serveur n'a pas reçu la nouveauté", onServer(codeA)[1] === "999");
  down = false;
  check("   au retour du serveur, la partie locale est envoyée", (await push(a.p)) === true && onServer(codeA)[1] === "1234");
  // même code, partie locale plus avancée que le serveur : « Retrouver » ne doit pas revenir en arrière
  down = true; await setCoins(a.p, 1500); await a.p.evaluate(async () => { await (await import("./js/systems/save-manager.js")).saveManager.flush(); }); down = false;
  await reload(a.p);
  await restore(a.p, codeA, { confirm: true });
  check("   retaper son propre code ne fait pas revenir la partie en arrière", (await local(a.p)).coins === 1500);

  check("aucune erreur JavaScript dans le jeu", a.errors.length + b.errors.length + c.errors.length === 0, JSON.stringify([a.errors, b.errors, c.errors]));
  console.log(`\nBILAN : ${results.filter(Boolean).length} / ${results.length} vérifications réussies`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((err) => { console.error("ARRÊT :", err); process.exit(2); });
