/* =======================================================================
   L'immobilier : acheter des logements, les décorer, y installer des
   locataires et toucher des loyers. Logique pure, testée.
   Les résidences, les logements et les locataires sont dans data/estate.json.

   État (dans la sauvegarde) :
     estate: {
       units: {
         "lilas-1": {
           home: { wall, floor, walls, floors, owned, placed },  déco du logement (voir home.js)
           tenant: null | { id, start, days, rent, wish },      bail en cours
           lastRent: null | "2027-01-01",                       dernier jour de loyer encaissé
           served: 0,                                           locataires déjà passés ici
         }
       },
       tenants: 0,   locataires logés en tout (baux terminés)
       rent: 0,      loyers encaissés en tout
     }

   Règles :
   - un logement se loue s'il a un lit posé et au moins 1 étoile de confort ;
   - le loyer dépend des étoiles de confort et du souhait du locataire ;
   - à la signature, le locataire verse tout de suite un jour de loyer ;
   - ensuite un loyer par jour réel, qui s'accumule (jusqu'à maxRentDays jours) ;
   - à la fin du bail, le locataire part en laissant un petit cadeau :
     rien n'est jamais perdu, on choisit simplement quelqu'un d'autre.
   ======================================================================= */

import * as homeSys from "./home.js";
import { spendCoins } from "./save-format.js";

const DAY_MS = 86_400_000;

export const emptyEstate = () => ({ units: {}, tenants: 0, rent: 0 });

export function isValidEstate(estate) {
  return !!estate && typeof estate === "object" && !!estate.units && typeof estate.units === "object" &&
    Number.isFinite(estate.tenants) && Number.isFinite(estate.rent);
}

/* ---------- Catalogue ---------- */

export function buildingOf(cfg, placeId) {
  return cfg.buildings.find((b) => b.place === placeId) || null;
}

export function allUnits(cfg) {
  return cfg.buildings.flatMap((b) => b.units.map((u) => ({ ...u, building: b.place })));
}

export function unitDef(cfg, unitId) {
  return allUnits(cfg).find((u) => u.id === unitId) || null;
}

export function tenantDef(cfg, tenantId) {
  return cfg.tenants.find((t) => t.id === tenantId) || null;
}

/* Réglages de déco d'un logement : même catalogue que l'appartement, pièce à la taille
   du logement, livrée vide. Les meubles offerts « chez toi » ont ici un petit prix. */
export function unitHomeCfg(homeCfg, cfg, unit) {
  return {
    ...homeCfg,
    room: unit.room,
    starter: { wall: homeCfg.starter.wall, floor: homeCfg.starter.floor, placed: [] },
    furniture: homeCfg.furniture.map((f) => ({ ...f, price: f.price || cfg.basePrices[f.id] || cfg.basePrices.default })),
  };
}

/* ---------- État ---------- */

export const estateOf = (save) => (isValidEstate(save.estate) ? save.estate : emptyEstate());
export const unitState = (save, unitId) => estateOf(save).units[unitId] || null;
export const isOwned = (save, unitId) => !!unitState(save, unitId);
export const ownedUnits = (save, cfg) => allUnits(cfg).filter((u) => isOwned(save, u.id));

function withUnit(save, unitId, fields) {
  const estate = estateOf(save);
  return { ...save, estate: { ...estate, units: { ...estate.units, [unitId]: { ...estate.units[unitId], ...fields } } } };
}

/* Achète un logement. Renvoie la nouvelle sauvegarde, ou lève une erreur claire. */
export function buyUnit(save, cfg, homeCfg, unitId) {
  const unit = unitDef(cfg, unitId);
  if (!unit) throw new Error("logement inconnu");
  if (isOwned(save, unitId)) throw new Error("ce logement est déjà à toi");
  if (save.wallet.coins < unit.price) throw new Error("pas assez de pièces");
  const home = homeSys.createHome(unitHomeCfg(homeCfg, cfg, unit));
  return withUnit(spendCoins(save, unit.price), unitId, { home, tenant: null, lastRent: null, served: 0 });
}

export function setUnitHome(save, unitId, home) {
  if (!isOwned(save, unitId)) throw new Error("ce logement n'est pas à toi");
  return withUnit(save, unitId, { home });
}

/* ---------- Confort ---------- */

/* Points de confort d'un meuble : un tapis vaut 1, un meuble vaut plus s'il est plus cher. */
export function itemComfort(item) {
  return item.flat ? 1 : 1 + Math.round(item.price / 40);
}

export function comfort(home, unitCfg) {
  const items = home.placed.map((p) => homeSys.furnitureDef(unitCfg, p.item)).filter(Boolean);
  const style = (home.wall !== unitCfg.starter.wall ? 1 : 0) + (home.floor !== unitCfg.starter.floor ? 1 : 0);
  return items.reduce((sum, item) => sum + itemComfort(item), 0) + style;
}

/* 0 à 3 étoiles, selon l'objectif de confort du logement. */
export function comfortStars(points, goal) {
  if (points >= goal * 1.5) return 3;
  if (points >= goal) return 2;
  if (points >= goal * 0.5) return 1;
  return 0;
}

export const hasBed = (home, cfg) => home.placed.some((p) => p.item === cfg.requiredItem);

/* Peut-on louer ce logement ? { ok, reason: "bed" | "comfort" | null, points, stars } */
export function rentable(home, unit, unitCfg, cfg) {
  const points = comfort(home, unitCfg);
  const stars = comfortStars(points, unit.comfort);
  const reason = !hasBed(home, cfg) ? "bed" : stars < 1 ? "comfort" : null;
  return { ok: !reason, reason, points, stars };
}

/* ---------- Jours ---------- */

/* Numéro du jour d'une date « AAAA-MM-JJ » (pour compter les jours écoulés). */
export function dayNumber(key) {
  const [y, m, d] = String(key).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/* ---------- Candidats locataires ---------- */

function seeded(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/* Les candidats du jour pour un logement : toujours les mêmes dans la journée,
   jamais quelqu'un qui habite déjà un autre de tes logements. */
export function candidates(save, cfg, unitId, today) {
  const housed = new Set(Object.values(estateOf(save).units).map((u) => u.tenant?.id).filter(Boolean));
  const pool = cfg.tenants.filter((t) => !housed.has(t.id));
  const rnd = seeded(`${unitId}|${today}|${unitState(save, unitId)?.served || 0}`);
  const list = [...pool];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, cfg.candidates);
}

export const wishMet = (home, tenant) => home.placed.some((p) => tenant.wish.items.includes(p.item));

/* Ce que propose un candidat pour ce logement : { rent, days, wish } */
export function offer(unit, home, unitCfg, cfg, tenant) {
  const { stars } = rentable(home, unit, unitCfg, cfg);
  const wish = wishMet(home, tenant);
  const rent = Math.round(unit.rent * (cfg.starFactor[stars] || 0) * (wish ? 1 + cfg.wishBonus : 1) * (tenant.generosity || 1));
  return { rent, days: tenant.days, wish };
}

/* Signe un bail. Le locataire verse tout de suite un jour de loyer.
   Renvoie { save, deposit }. */
export function signLease(save, cfg, homeCfg, unitId, tenantId, today) {
  const unit = unitDef(cfg, unitId);
  const state = unitState(save, unitId);
  if (!unit || !state) throw new Error("ce logement n'est pas à toi");
  if (state.tenant) throw new Error("ce logement est déjà loué");
  const tenant = candidates(save, cfg, unitId, today).find((t) => t.id === tenantId);
  if (!tenant) throw new Error("ce candidat n'est plus disponible");
  const unitCfg = unitHomeCfg(homeCfg, cfg, unit);
  const check = rentable(state.home, unit, unitCfg, cfg);
  if (!check.ok) throw new Error(check.reason === "bed" ? "il faut un lit pour louer" : "le logement n'est pas assez confortable");
  const deal = offer(unit, state.home, unitCfg, cfg, tenant);
  const next = withUnit(save, unitId, { tenant: { id: tenant.id, start: today, days: deal.days, rent: deal.rent, wish: deal.wish }, lastRent: today });
  return {
    save: { ...next, wallet: { ...next.wallet, coins: next.wallet.coins + deal.rent }, estate: { ...next.estate, rent: next.estate.rent + deal.rent } },
    deposit: deal.rent,
  };
}

/* ---------- Loyers ---------- */

/* Ce qu'un logement doit aujourd'hui : { days, coins, ended, left }
   ended = le bail est arrivé à son terme ; left = jours de bail restants. */
export function due(save, cfg, unitId, today) {
  const state = unitState(save, unitId);
  if (!state?.tenant) return { days: 0, coins: 0, ended: false, left: 0 };
  const end = dayNumber(state.tenant.start) + state.tenant.days;
  const now = dayNumber(today);
  const upTo = Math.min(now, end);
  const days = Math.max(0, Math.min(cfg.maxRentDays, upTo - dayNumber(state.lastRent || state.tenant.start)));
  return { days, coins: days * state.tenant.rent, ended: now >= end, left: Math.max(0, end - now) };
}

/* Encaisse les loyers d'un logement. Si le bail est fini, le locataire s'en va
   et laisse un cadeau (farewell). Renvoie { save, coins, days, farewell }. */
export function collect(save, cfg, unitId, today) {
  const d = due(save, cfg, unitId, today);
  const state = unitState(save, unitId);
  if (!state?.tenant || (!d.days && !d.ended)) return { save, coins: 0, days: 0, farewell: null };
  const estate = estateOf(save);
  let farewell = null;
  let fields = { lastRent: today };
  let sparkles = 0;
  if (d.ended) {
    sparkles = state.tenant.wish ? cfg.farewell.happy : cfg.farewell.normal;
    farewell = { tenant: state.tenant.id, sparkles, happy: !!state.tenant.wish };
    fields = { tenant: null, lastRent: null, served: (state.served || 0) + 1 };
  }
  const next = withUnit(save, unitId, fields);
  return {
    save: {
      ...next,
      wallet: { ...next.wallet, coins: next.wallet.coins + d.coins, sparkles: next.wallet.sparkles + sparkles },
      estate: { ...next.estate, rent: estate.rent + d.coins, tenants: estate.tenants + (d.ended ? 1 : 0) },
    },
    coins: d.coins,
    days: d.days,
    farewell,
  };
}

/* Encaisse tous les logements. Renvoie { save, coins, farewells: [{ unit, tenant, sparkles, happy }] }. */
export function collectAll(save, cfg, today) {
  let coins = 0;
  const farewells = [];
  for (const unit of ownedUnits(save, cfg)) {
    const r = collect(save, cfg, unit.id, today);
    save = r.save;
    coins += r.coins;
    if (r.farewell) farewells.push({ unit: unit.id, ...r.farewell });
  }
  return { save, coins, farewells };
}

/* Y a-t-il quelque chose à encaisser ou un bail terminé ? */
export function pending(save, cfg, today) {
  return ownedUnits(save, cfg).reduce((acc, unit) => {
    const d = due(save, cfg, unit.id, today);
    return { coins: acc.coins + d.coins, ended: acc.ended + (d.ended ? 1 : 0) };
  }, { coins: 0, ended: 0 });
}

/* Vue d'ensemble : { owned, rented, perDay } */
export function summary(save, cfg) {
  const units = ownedUnits(save, cfg).map((u) => unitState(save, u.id));
  return {
    owned: units.length,
    rented: units.filter((u) => u.tenant).length,
    perDay: units.reduce((sum, u) => sum + (u.tenant?.rent || 0), 0),
  };
}
