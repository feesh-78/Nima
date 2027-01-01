/* L'immobilier : on entre dans une résidence, on choisit un logement à acheter,
   on le décore, on y installe un locataire et on encaisse les loyers.
   Les règles sont dans js/systems/estate.js, le contenu dans data/estate.json. */

import { game } from "../../game.js";
import * as est from "../../systems/estate.js";
import { dayKey } from "../../systems/save-format.js";
import { delegate, buzz, escapeHtml, stars as starText } from "../dom.js";
import { toast } from "../toast.js";
import { showModal, showReward } from "../overlays.js";
import { openDeco } from "./deco.js";

const cfg = () => game.content.estate;
const homeCfg = () => game.content.home;
const unitCfgOf = (unit) => est.unitHomeCfg(homeCfg(), cfg(), unit);
const sizeLabel = (room) => {
  const cells = room.cols * room.rows;
  return cells <= 25 ? "Petit" : cells <= 36 ? "Moyen" : cells <= 42 ? "Grand" : "Très grand";
};
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

/* Confort d'un logement : « ★★☆ · 9 / 10 » */
function comfortLine(home, unit) {
  const check = est.rentable(home, unit, unitCfgOf(unit), cfg());
  return { ...check, html: `<b class="estate-stars">${starText(check.stars)}</b> Confort ${check.points} / ${unit.comfort}` };
}

const missingText = (check, unit) =>
  check.reason === "bed"
    ? "Il manque un lit : personne ne peut s'installer sans lit."
    : `Pas encore assez confortable : il faut au moins ${Math.ceil(unit.comfort / 2)} points de confort.`;

/* Message d'au revoir d'un locataire en fin de bail. */
async function sayFarewell(farewell) {
  const tenant = est.tenantDef(cfg(), farewell.tenant);
  await showReward({
    emoji: tenant.emoji,
    title: `${tenant.name} déménage`,
    text: `« ${tenant.thanks} » Le logement est libre : tu peux choisir quelqu'un d'autre.`,
    reward: { sparkles: farewell.sparkles },
  });
}

/* Encaisse un logement, avec les messages qui vont avec. */
async function collectUnit(unitId) {
  const r = est.collect(game.save, cfg(), unitId, dayKey());
  if (!r.coins && !r.farewell) return false;
  game.update(() => r.save);
  buzz(25);
  if (r.coins) toast(`💰 +${r.coins} de loyer (${plural(r.days, "jour")})`);
  if (r.farewell) await sayFarewell(r.farewell);
  game.checkAchievements();
  return true;
}

/* ---------- La résidence : liste des logements ---------- */

function unitCard(unit) {
  const save = game.save;
  const state = est.unitState(save, unit.id);
  if (!state) {
    const can = save.wallet.coins >= unit.price;
    return `
      <button class="estate-card" data-action="unit" data-unit="${unit.id}">
        <span class="estate-card-icon">🏷️</span>
        <span class="estate-card-main">
          <b>${escapeHtml(unit.name)}</b>
          <small>${escapeHtml(unit.floor)} · ${sizeLabel(unit.room)}</small>
          <small>Loyer possible : jusqu'à 💰 ${Math.round(unit.rent * cfg().starFactor[3] * (1 + cfg().wishBonus))} / jour</small>
        </span>
        <span class="estate-card-price${can ? "" : " is-locked"}">💰 ${unit.price}</span>
      </button>`;
  }
  const d = est.due(save, cfg(), unit.id, dayKey());
  const tenant = state.tenant && est.tenantDef(cfg(), state.tenant.id);
  const status = tenant
    ? `${tenant.emoji} ${escapeHtml(tenant.name)} · 💰 ${state.tenant.rent} / jour`
    : "Libre : décore-le puis choisis un locataire";
  const badge = d.coins ? `<span class="estate-card-price is-due">💰 +${d.coins}</span>` : d.ended ? `<span class="estate-card-price is-due">📦 Fin du bail</span>` : `<span class="estate-card-price is-owned">🔑 À toi</span>`;
  return `
    <button class="estate-card is-owned" data-action="unit" data-unit="${unit.id}">
      <span class="estate-card-icon">${tenant ? tenant.emoji : "🛋️"}</span>
      <span class="estate-card-main">
        <b>${escapeHtml(unit.name)}</b>
        <small>${escapeHtml(unit.floor)} · ${comfortLine(state.home, unit).html}</small>
        <small>${status}</small>
      </span>
      ${badge}
    </button>`;
}

function renderBuilding(view) {
  const building = est.buildingOf(cfg(), view.place.id);
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.classList.add("place-body--scroll");
  const owned = building.units.filter((u) => est.isOwned(game.save, u.id)).length;
  view.body.innerHTML = `
    <p class="place-intro">${escapeHtml(building.blurb)}</p>
    <p class="estate-count">${escapeHtml(building.kind)} · ${owned} / ${plural(building.units.length, "logement")} à toi</p>
    <div class="estate-list">${[...building.units].reverse().map(unitCard).join("")}</div>
    <p class="place-note">Achète un logement, décore-le, puis installe un locataire : il te verse un loyer chaque jour.</p>`;
}

/* ---------- Un logement ---------- */

function renderUnit(view, unitId) {
  const unit = est.unitDef(cfg(), unitId);
  const save = game.save;
  const state = est.unitState(save, unitId);
  view.body.dataset.unit = unitId;
  view.setTitle(`${state ? "🔑" : "🏷️"} ${unit.name}`);
  view.setBack(() => renderBuilding(view));
  view.body.classList.add("place-body--scroll");

  if (!state) {
    const missing = unit.price - save.wallet.coins;
    view.body.innerHTML = `
      <div class="estate-hero">
        <span class="estate-hero-icon">🏷️</span>
        <h3>${escapeHtml(unit.name)}</h3>
        <p>${escapeHtml(unit.floor)} · ${sizeLabel(unit.room)} (${unit.room.cols} × ${unit.room.rows} cases)</p>
      </div>
      <ul class="estate-facts">
        <li>💰 Prix : <b>${unit.price}</b> pièces</li>
        <li>🧾 Loyer : de <b>${Math.round(unit.rent * cfg().starFactor[1])}</b> à <b>${Math.round(unit.rent * cfg().starFactor[3] * (1 + cfg().wishBonus))}</b> pièces par jour, selon ta déco</li>
        <li>🛋️ Livré vide : à toi de le meubler</li>
      </ul>
      <button class="btn ${missing > 0 ? "btn--locked" : "btn--primary"}" data-action="buy">${missing > 0 ? `Il te manque ${missing} pièces` : `Acheter pour 💰 ${unit.price}`}</button>`;
    return;
  }

  const check = comfortLine(state.home, unit);
  const d = est.due(save, cfg(), unitId, dayKey());
  const tenant = state.tenant && est.tenantDef(cfg(), state.tenant.id);
  const tenantBox = tenant
    ? `<div class="estate-tenant">
        <span class="estate-tenant-face">${tenant.emoji}</span>
        <div>
          <b>${escapeHtml(tenant.name)}</b> · ${escapeHtml(tenant.job)}
          <small>💰 ${state.tenant.rent} par jour · ${d.ended ? "bail terminé" : `encore ${plural(d.left, "jour")}`}</small>
          <small>${state.tenant.wish ? "💖 Son souhait est comblé" : `Souhaitait : ${escapeHtml(tenant.wish.label)}`}</small>
        </div>
      </div>`
    : `<div class="estate-tenant is-empty"><span class="estate-tenant-face">🚪</span><div><b>Personne n'habite ici</b><small>${check.ok ? "Le logement est prêt à louer." : missingText(check, unit)}</small></div></div>`;
  const action = tenant
    ? d.coins || d.ended
      ? `<button class="btn btn--primary" data-action="collect">${d.coins ? `Encaisser 💰 ${d.coins}` : "Dire au revoir"}</button>`
      : `<button class="btn btn--ghost" disabled>Prochain loyer demain 🌙</button>`
    : `<button class="btn ${check.ok ? "btn--primary" : "btn--locked"}" data-action="tenants">🧑‍🤝‍🧑 Trouver un locataire</button>`;
  view.body.innerHTML = `
    <div class="estate-hero is-owned">
      <span class="estate-hero-icon">🔑</span>
      <h3>${escapeHtml(unit.name)}</h3>
      <p>${escapeHtml(unit.floor)} · ${check.html}</p>
    </div>
    ${tenantBox}
    ${action}
    <button class="btn btn--ghost" data-action="deco">🛋️ Entrer et décorer</button>
    <p class="place-note">Plus le logement est confortable, plus le loyer est élevé. Deux étoiles donnent le loyer normal, trois étoiles un bonus.</p>`;
}

/* ---------- Les candidats ---------- */

function renderTenants(view, unitId) {
  const unit = est.unitDef(cfg(), unitId);
  const state = est.unitState(game.save, unitId);
  const unitCfg = unitCfgOf(unit);
  view.body.dataset.unit = unitId;
  view.setTitle("🧑‍🤝‍🧑 Les candidats du jour");
  view.setBack(() => renderUnit(view, unitId));
  const list = est.candidates(game.save, cfg(), unitId, dayKey());
  view.body.innerHTML = `
    <p class="place-intro">Trois personnes veulent visiter « ${escapeHtml(unit.name)} ». Qui choisis-tu ?</p>
    <div class="estate-list">
      ${list.map((t) => {
        const deal = est.offer(unit, state.home, unitCfg, cfg(), t);
        return `
          <article class="estate-candidate">
            <span class="estate-tenant-face">${t.emoji}</span>
            <div class="estate-candidate-main">
              <b>${escapeHtml(t.name)}</b> · ${escapeHtml(t.job)}
              <p>« ${escapeHtml(t.line)} »</p>
              <small class="${deal.wish ? "is-ok" : ""}">${deal.wish ? "💖 Souhait comblé : loyer +20 %" : `Souhaite ${escapeHtml(t.wish.label)}`}</small>
              <button class="btn btn--small btn--buy" data-action="sign" data-tenant="${t.id}">💰 ${deal.rent} / jour · ${deal.days} jours</button>
            </div>
          </article>`;
      }).join("")}
    </div>
    <p class="place-note">Astuce : pose le meuble que quelqu'un souhaite avant de signer, son loyer augmente. D'autres candidats viendront demain.</p>`;
}

/* ---------- Le lieu ---------- */

export const estatePlace = {
  render(view) {
    renderBuilding(view);
    if (view.body.dataset.bound) return;
    view.body.dataset.bound = "1";
    const current = () => view.body.dataset.unit;
    delegate(view.body, {
      unit: (el) => renderUnit(view, el.dataset.unit),
      buy: async () => {
        const unit = est.unitDef(cfg(), current());
        const missing = unit.price - game.save.wallet.coins;
        if (missing > 0) return toast(`Il te manque ${missing} pièces. Les mini-jeux, les missions et les loyers en rapportent 💰`);
        const sure = await showModal({
          emoji: "🔑",
          title: `Acheter « ${unit.name} » ?`,
          html: `<p>Il te coûtera <b>💰 ${unit.price}</b>. Il sera à toi pour toujours.</p>`,
          buttons: [{ label: "Oui, je l'achète", value: true, primary: true }, { label: "Pas maintenant", value: false }],
        });
        if (!sure) return;
        game.update((s) => est.buyUnit(s, cfg(), homeCfg(), unit.id));
        buzz(40);
        game.syncCity();
        renderUnit(view, unit.id);
        await showReward({ emoji: "🔑", title: "Félicitations, propriétaire !", text: `« ${unit.name} » est à toi. Il est vide : entre le décorer, puis trouve un locataire.`, reward: { xp: cfg().buyXp } });
        await game.give({ xp: cfg().buyXp });
        game.checkAchievements();
        view.refreshHud();
      },
      deco: () => {
        const unit = est.unitDef(cfg(), current());
        openDeco(view, () => { view.body.classList.add("place-body--scroll"); renderUnit(view, unit.id); }, {
          cfg: unitCfgOf(unit),
          title: `🛋️ ${unit.name}`,
          read: () => est.unitState(game.save, unit.id).home,
          write: (home) => game.update((s) => est.setUnitHome(s, unit.id, home)),
          status: (home) => {
            const check = comfortLine(home, unit);
            return `${check.html} · ${check.reason === "bed" ? "🛏️ il manque un lit" : check.ok ? "✅ prêt à louer" : "encore un effort"}`;
          },
        });
      },
      tenants: () => {
        const unit = est.unitDef(cfg(), current());
        const check = comfortLine(est.unitState(game.save, unit.id).home, unit);
        if (!check.ok) return toast(missingText(check, unit));
        renderTenants(view, unit.id);
      },
      sign: async (el) => {
        const unitId = current();
        const tenant = est.tenantDef(cfg(), el.dataset.tenant);
        const r = est.signLease(game.save, cfg(), homeCfg(), unitId, tenant.id, dayKey());
        game.update(() => r.save);
        buzz(40);
        renderUnit(view, unitId);
        await showReward({ emoji: tenant.emoji, title: `${tenant.name} emménage !`, text: `Premier loyer versé tout de suite. Reviens chaque jour encaisser le suivant.`, reward: { coins: r.deposit, xp: cfg().leaseXp } });
        await game.give({ xp: cfg().leaseXp });
        game.checkAchievements();
        view.refreshHud();
      },
      collect: async () => {
        const unitId = current();
        await collectUnit(unitId);
        renderUnit(view, unitId);
        view.refreshHud();
      },
    });
  },
};

/* ---------- Menu ☰ → Mes biens : vue d'ensemble, et tout encaisser d'un coup ---------- */

export async function showEstate() {
  const save = game.save;
  const units = est.ownedUnits(save, cfg());
  const today = dayKey();
  if (!units.length) {
    await showModal({
      className: "is-sheet",
      emoji: "🏢",
      title: "Mes biens",
      html: `<p class="modal-sub">Tu n'as pas encore de logement. Quatre résidences vendent des appartements en ville : cherche les étiquettes 🏢 sur le plan, la moins chère est la Résidence des Lilas, près de chez toi.</p>`,
      buttons: [{ label: "D'accord", value: true, primary: true }],
    });
    return;
  }
  const sum = est.summary(save, cfg());
  const wait = est.pending(save, cfg(), today);
  const rows = units.map((unit) => {
    const state = est.unitState(save, unit.id);
    const d = est.due(save, cfg(), unit.id, today);
    const tenant = state.tenant && est.tenantDef(cfg(), state.tenant.id);
    const building = est.buildingOf(cfg(), unit.building);
    return `<li class="estate-row">
      <span class="estate-tenant-face">${tenant ? tenant.emoji : "🚪"}</span>
      <span class="estate-row-main"><b>${escapeHtml(unit.name)}</b><small>${escapeHtml(building.name)} · ${tenant ? `${escapeHtml(tenant.name)}, 💰 ${state.tenant.rent} / jour` : "libre"}</small></span>
      <span class="estate-card-price${d.coins || d.ended ? " is-due" : " is-owned"}">${d.coins ? `💰 +${d.coins}` : d.ended ? "📦" : tenant ? "✓" : "…"}</span>
    </li>`;
  }).join("");
  const choice = await showModal({
    className: "is-sheet",
    emoji: "🏢",
    title: "Mes biens",
    html: `<p class="modal-sub">${plural(sum.owned, "logement")}, dont ${sum.rented} loué${sum.rented > 1 ? "s" : ""} · 💰 ${sum.perDay} par jour</p>
      <ul class="friend-list">${rows}</ul>`,
    buttons: wait.coins || wait.ended
      ? [{ label: wait.coins ? `Tout encaisser 💰 ${wait.coins}` : "Voir les départs", value: "collect", primary: true }, { label: "Fermer", value: "close" }]
      : [{ label: "Fermer", value: "close", primary: true }],
  });
  if (choice !== "collect") return;
  const r = est.collectAll(game.save, cfg(), today);
  game.update(() => r.save);
  buzz(25);
  if (r.coins) toast(`💰 +${r.coins} de loyers encaissés`);
  for (const f of r.farewells) await sayFarewell(f);
  game.checkAchievements();
}
