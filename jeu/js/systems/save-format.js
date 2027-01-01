/* =======================================================================
   Format de la sauvegarde de Nini City (logique pure, sans navigateur).
   -----------------------------------------------------------------------
   ⚠️ Règle d'or : une mise à jour du jeu ne doit JAMAIS casser une partie.
   Si le format change :
     1) augmenter SAVE_VERSION,
     2) ajouter une fonction dans MIGRATIONS qui transforme l'ancienne
        version en la nouvelle,
     3) ajouter un test dans tests/save-format.test.js.
   ======================================================================= */

export const SAVE_VERSION = 9;

/* Une entrée par version : MIGRATIONS[n] transforme une sauvegarde v(n) en v(n+1). */
const MIGRATIONS = {
  // v1 → v2 : arrivée du dressing, de la tenue portée et du cadeau du jour.
  1: (s) => ({ ...s, version: 2, ...startingStyle() }),
  // v2 → v3 : arrivée de la ville, de la carrière, de l'histoire et des mini-jeux.
  2: (s) => ({ ...s, version: 3, ...startingCareer() }),
  // v3 → v4 : arrivée de la déco de l'appartement (créée à la première visite).
  3: (s) => ({ ...s, version: 4, home: null }),
  // v4 → v5 : arrivée des relations avec les habitants.
  4: (s) => ({ ...s, version: 5, friends: {} }),
  // v5 → v6 : arrivée de la grande ville (monuments découverts, trésors du jour).
  // L'ancienne position ne correspond plus au nouveau plan : on repart de chez soi.
  5: (s) => ({ ...s, version: 6, pos: null, explore: { found: [], day: null, picked: [] } }),
  // v6 → v7 : arrivée du salon de beauté et des succès.
  6: (s) => ({ ...s, version: 7, beauty: {}, achievements: [], explore: { ...s.explore, total: s.explore?.picked?.length || 0 } }),
  // v7 → v8 : arrivée de la marque de la joueuse (chapitre 5).
  7: (s) => ({ ...s, version: 8, brand: null }),
  // v8 → v9 : arrivée de l'immobilier (logements achetés, locataires, loyers).
  8: (s) => ({ ...s, version: 9, estate: { units: {}, tenants: 0, rent: 0 } }),
};

export const STARTING_WALLET = { coins: 100, sparkles: 5 };
export const STARTER_OUTFIT = "basique";
export const DAILY_GIFT_COINS = 30;

function startingStyle() {
  return { wardrobe: [STARTER_OUTFIT], outfit: STARTER_OUTFIT, lastGiftDay: null };
}

function startingCareer() {
  return {
    xp: 0, // étoiles de style gagnées (font monter en grade)
    story: { step: 0, introSeen: false },
    games: {}, // { memory: { plays, best } }
    merge: null, // plateau de l'atelier, créé à la première visite
    daily: { day: null, missions: {} }, // missions du jour : meilleures étoiles
    missionsDone: {}, // missions de l'histoire : meilleures étoiles
    pos: null, // position dans la ville
    home: null, // déco de l'appartement, créée à la première visite
    friends: {}, // relations avec les habitants : { ines: { pts, day } }
    explore: { found: [], day: null, picked: [], total: 0 }, // monuments découverts, trésors du jour, total ramassé
    beauty: {}, // coiffure et maquillage choisis au salon (vide = apparence d'origine)
    achievements: [], // succès déjà débloqués
    brand: null, // sa marque : { name, emblem, color } (créée au chapitre 5)
    estate: { units: {}, tenants: 0, rent: 0 }, // immobilier : logements achetés, locataires, loyers (voir estate.js)
  };
}

export function sanitizeName(name) {
  const clean = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 20);
  return clean || "Nima";
}

export function createNewSave({ name, now = Date.now() } = {}) {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    revision: 1, // augmente à chaque sauvegarde (servira à la synchro cloud)
    player: { name: sanitizeName(name) },
    wallet: { ...STARTING_WALLET },
    stats: { playTimeSec: 0, sessions: 1 },
    ...startingStyle(),
    ...startingCareer(),
  };
}

/* Renvoie la liste des problèmes trouvés (liste vide = sauvegarde valide). */
export function validateSave(save) {
  const errors = [];
  const isNum = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (!save || typeof save !== "object") return ["la sauvegarde n'est pas un objet"];
  if (save.version !== SAVE_VERSION) errors.push(`version ${save.version} au lieu de ${SAVE_VERSION}`);
  if (!isNum(save.createdAt)) errors.push("createdAt invalide");
  if (!isNum(save.updatedAt)) errors.push("updatedAt invalide");
  if (!Number.isInteger(save.revision) || save.revision < 1) errors.push("revision invalide");
  if (typeof save.player?.name !== "string" || !save.player.name) errors.push("prénom manquant");
  if (!isNum(save.wallet?.coins)) errors.push("pièces invalides");
  if (!isNum(save.wallet?.sparkles)) errors.push("paillettes invalides");
  if (!isNum(save.stats?.playTimeSec)) errors.push("temps de jeu invalide");
  if (!Number.isInteger(save.stats?.sessions) || save.stats.sessions < 1) errors.push("sessions invalides");
  if (!Array.isArray(save.wardrobe) || !save.wardrobe.length || !save.wardrobe.every((id) => typeof id === "string")) {
    errors.push("dressing invalide");
  }
  if (!save.wardrobe?.includes(save.outfit)) errors.push("tenue portée absente du dressing");
  if (save.lastGiftDay !== null && typeof save.lastGiftDay !== "string") errors.push("cadeau du jour invalide");
  if (!isNum(save.xp)) errors.push("étoiles invalides");
  if (!Number.isInteger(save.story?.step) || save.story.step < 0) errors.push("histoire invalide");
  if (!save.games || typeof save.games !== "object") errors.push("mini-jeux invalides");
  if (!save.daily || typeof save.daily.missions !== "object") errors.push("missions du jour invalides");
  if (!save.missionsDone || typeof save.missionsDone !== "object") errors.push("missions invalides");
  if (!save.friends || typeof save.friends !== "object") errors.push("relations invalides");
  if (!Array.isArray(save.explore?.found) || !Array.isArray(save.explore?.picked)) errors.push("exploration invalide");
  if (!save.beauty || typeof save.beauty !== "object") errors.push("look invalide");
  if (!Array.isArray(save.achievements)) errors.push("succès invalides");
  if (save.brand !== null && (typeof save.brand !== "object" || typeof save.brand.name !== "string")) errors.push("marque invalide");
  if (!save.estate || typeof save.estate.units !== "object" || !save.estate.units) errors.push("immobilier invalide");
  return errors;
}

/* Amène une sauvegarde (éventuellement ancienne) à la version actuelle. */
export function migrateSave(raw) {
  if (!raw || typeof raw !== "object" || !Number.isInteger(raw.version)) {
    throw new Error("Sauvegarde illisible");
  }
  if (raw.version > SAVE_VERSION) {
    throw new Error("Sauvegarde créée par une version plus récente du jeu");
  }
  let save = structuredClone(raw);
  while (save.version < SAVE_VERSION) {
    const step = MIGRATIONS[save.version];
    if (!step) throw new Error(`Migration manquante depuis la version ${save.version}`);
    save = step(save);
  }
  const errors = validateSave(save);
  if (errors.length) throw new Error("Sauvegarde invalide : " + errors.join(", "));
  return save;
}

/* Prépare une sauvegarde pour l'écriture : nouvelle révision + date. */
export function touchSave(save, now = Date.now()) {
  return { ...save, revision: save.revision + 1, updatedAt: now };
}

export function addPlayTime(save, seconds) {
  const add = Math.max(0, Math.round(seconds));
  return { ...save, stats: { ...save.stats, playTimeSec: save.stats.playTimeSec + add } };
}

export function startSession(save) {
  return { ...save, stats: { ...save.stats, sessions: save.stats.sessions + 1 } };
}

/* ---------- Dressing et boutique ---------- */

export function canAfford(save, outfit) {
  return save.wallet.coins >= outfit.price;
}

/* Retire des pièces (achat de meuble, de papier peint…). */
export function spendCoins(save, amount) {
  if (save.wallet.coins < amount) throw new Error("pas encore assez de pièces");
  return { ...save, wallet: { ...save.wallet, coins: save.wallet.coins - amount } };
}

export function spendSparkles(save, amount) {
  if (save.wallet.sparkles < amount) throw new Error("pas encore assez de paillettes");
  return { ...save, wallet: { ...save.wallet, sparkles: save.wallet.sparkles - amount } };
}

/* Achète une tenue (objet de data/outfits.json). Lève une erreur claire sinon. */
export function buyOutfit(save, outfit) {
  if (save.wardrobe.includes(outfit.id)) throw new Error("tu as déjà cette tenue");
  if (!canAfford(save, outfit)) throw new Error("pas encore assez de pièces");
  return {
    ...save,
    wallet: { ...save.wallet, coins: save.wallet.coins - outfit.price },
    wardrobe: [...save.wardrobe, outfit.id],
  };
}

export function wearOutfit(save, outfitId) {
  if (!save.wardrobe.includes(outfitId)) throw new Error("cette tenue n'est pas dans ton dressing");
  return { ...save, outfit: outfitId };
}

/* Jour local au format AAAA-MM-JJ (le cadeau revient chaque jour à minuit). */
export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function giftAvailable(save, today = dayKey()) {
  return save.lastGiftDay !== today;
}

export function claimDailyGift(save, today = dayKey()) {
  if (!giftAvailable(save, today)) throw new Error("cadeau déjà ouvert aujourd'hui, reviens demain");
  return {
    ...save,
    lastGiftDay: today,
    wallet: { ...save.wallet, coins: save.wallet.coins + DAILY_GIFT_COINS },
  };
}

/* ---------- Récompenses, mini-jeux et missions ---------- */

/* Ajoute une récompense { coins, sparkles, xp } (chaque champ est optionnel). */
/* reward : { coins, sparkles, xp, outfits: ["id", ...] } (les tenues offertes rejoignent le dressing) */
export function applyReward(save, reward = {}) {
  const gifts = (reward.outfits || []).filter((id) => !save.wardrobe.includes(id));
  return {
    ...save,
    wardrobe: gifts.length ? [...save.wardrobe, ...gifts] : save.wardrobe,
    xp: save.xp + (reward.xp || 0),
    wallet: {
      coins: save.wallet.coins + (reward.coins || 0),
      sparkles: save.wallet.sparkles + (reward.sparkles || 0),
    },
  };
}

/* Note une partie de mini-jeu (nombre de parties et meilleur résultat). */
export function recordGame(save, gameId, stars) {
  const prev = save.games[gameId] || { plays: 0, best: 0 };
  return {
    ...save,
    games: { ...save.games, [gameId]: { ...prev, plays: (prev.plays || 0) + 1, best: Math.max(prev.best || 0, stars) } },
  };
}

/* Garde une information propre à un mini-jeu (par exemple le niveau atteint). */
export function setGameField(save, gameId, fields) {
  const prev = save.games[gameId] || { plays: 0, best: 0 };
  return { ...save, games: { ...save.games, [gameId]: { ...prev, ...fields } } };
}

/* Meilleures étoiles d'une mission : aujourd'hui (missions du jour) ou pour toujours (histoire). */
export function missionBest(save, mission, today = dayKey()) {
  if (mission.story) return save.missionsDone[mission.id] || 0;
  return save.daily.day === today ? save.daily.missions[mission.id] || 0 : 0;
}

export function recordMission(save, mission, stars, today = dayKey()) {
  if (mission.story) {
    const best = Math.max(save.missionsDone[mission.id] || 0, stars);
    return { ...save, missionsDone: { ...save.missionsDone, [mission.id]: best } };
  }
  const todays = save.daily.day === today ? save.daily.missions : {};
  const best = Math.max(todays[mission.id] || 0, stars);
  return { ...save, daily: { day: today, missions: { ...todays, [mission.id]: best } } };
}

/* 45 → "moins d'une minute", 754 → "12 min", 3900 → "1 h 05" */
export function formatPlayTime(totalSec) {
  const min = Math.floor(totalSec / 60);
  if (min < 1) return "moins d'une minute";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
