/* =======================================================================
   Sauvegarde en ligne (Supabase). Réglages dans data/cloud.json :
     { "url": "https://xxxx.supabase.co", "anonKey": "clé publique" }
   Tant que ces deux champs sont vides, la sauvegarde en ligne est éteinte
   et le jeu fonctionne comme avant, sur le téléphone seulement.

   Principe : pas de compte ni de mot de passe. Chaque partie reçoit un
   « code de sauvegarde » secret (NINI-XXXX-XXXX-XXXX-XXXX). Le jeu envoie
   la partie au serveur sous ce code ; sur un autre téléphone, on tape le
   code pour la retrouver. Côté serveur, deux fonctions seulement sont
   accessibles (voir docs/supabase-nini-city.sql) : nini_save et nini_load.
   ======================================================================= */

/* Sans caractères ambigus (pas de O/0, I/1/L). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^NINI(-[A-HJ-NP-Z2-9]{4}){4}$/;

/* Nouveau code secret : 16 caractères tirés au sort (environ 79 bits). */
export function newCode(randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const out = [];
  // tirage sans biais : on rejette les octets au-delà du plus grand multiple de la taille de l'alphabet
  const limit = 256 - (256 % CODE_ALPHABET.length);
  while (out.length < 16) {
    for (const b of randomBytes(32)) {
      if (b < limit && out.length < 16) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
    }
  }
  const s = out.join("");
  return `NINI-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}

/* Remet en forme un code tapé à la main (minuscules, espaces, tirets oubliés). Renvoie null s'il est invalide. */
export function normalizeCode(text) {
  const raw = String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("NINI") ? raw.slice(4) : raw;
  if (body.length !== 16) return null;
  const code = `NINI-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}`;
  return CODE_PATTERN.test(code) ? code : null;
}

export function isEnabled(cfg) {
  return !!cfg && /^https:\/\/.+/.test(cfg.url || "") && !!cfg.anonKey;
}

/* Date du dernier vrai changement d'une partie (achat, récompense, histoire…).
   Le compteur d'enregistrements ne convient pas : un téléphone laissé ouvert enregistre
   le temps de jeu sans que rien n'avance, et passerait à tort pour le plus récent. */
export function stampOf(save) {
  return save?.changedAt ?? save?.createdAt ?? 0;
}

/* Que faire entre la partie du téléphone et celle du serveur ?
   "pull" = prendre celle du serveur, "push" = envoyer celle du téléphone, "same" = rien.
   remote : { data, stamp } renvoyé par le serveur, ou null. */
export function decide(local, remote) {
  if (!remote) return local ? "push" : "same";
  if (!local) return "pull";
  if (remote.stamp > stampOf(local)) return "pull";
  if (remote.stamp < stampOf(local)) return "push";
  return "same";
}

/* Accès au serveur. fetchFn est remplaçable pour les tests. */
export function createCloud(cfg, fetchFn = (...args) => fetch(...args)) {
  async function rpc(name, params, { keepalive = false } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetchFn(`${cfg.url.replace(/\/$/, "")}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` },
        body: JSON.stringify(params),
        signal: controller.signal,
        keepalive,
      });
      if (!res.ok) throw new Error(`serveur de sauvegarde : erreur ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    /* Envoie la partie. Renvoie la date de changement gardée par le serveur (la plus récente des deux). */
    push: (code, save, options) => rpc("nini_save", { p_code: code, p_data: save, p_stamp: stampOf(save) }, options),
    /* Récupère { data, stamp, updated_at } ou null si ce code n'existe pas. */
    pull: (code) => rpc("nini_load", { p_code: code }),
  };
}
