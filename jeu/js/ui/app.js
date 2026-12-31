/* =======================================================================
   L'interface du jeu : écran d'accueil, nouvelle partie, ville (barre du
   haut, objectif en cours, menu) et entrée dans les lieux.
   Chaque lieu a son module dans js/ui/places/.
   ======================================================================= */

import { game } from "../game.js";
import { saveManager } from "../systems/save-manager.js";
import { formatPlayTime, dayKey } from "../systems/save-format.js";
import { chattedToday } from "../systems/friends.js";
import { $, $$, showScreen, on, escapeHtml } from "./dom.js";
import { showError, toast } from "./toast.js";
import { showModal } from "./overlays.js";
import { homePlace } from "./places/home.js";
import { shopPlace } from "./places/shop.js";
import { agencyPlace } from "./places/agency.js";
import { cafePlace } from "./places/cafe.js";
import { atelierPlace } from "./places/atelier.js";
import { studioPlace } from "./places/studio.js";
import { defilePlace } from "./places/defile.js";

const PLACES = {
  appart: homePlace,
  boutique: shopPlace,
  friperie: shopPlace,
  luxe: shopPlace,
  agence: agencyPlace,
  cafe: cafePlace,
  atelier: atelierPlace,
  studio: studioPlace,
  defile: defilePlace,
};

/* ---------- Accueil ---------- */

async function renderTitle() {
  saveManager.stop();
  game.startTitle();
  const existing = await saveManager.peek();
  const btnContinue = $("#btn-continue");
  const btnNew = $("#btn-new");
  if (existing) {
    btnContinue.hidden = false;
    $("#continue-detail").textContent =
      `${existing.player.name} · ${formatPlayTime(existing.stats.playTimeSec)} de jeu`;
    btnNew.classList.replace("btn--primary", "btn--ghost");
  } else {
    btnContinue.hidden = true;
    btnNew.classList.replace("btn--ghost", "btn--primary");
  }
  showScreen("screen-title");
}

/* ---------- Ville : barre du haut et objectif ---------- */

function renderHud(save = game.save) {
  if (!save || !game.content) return;
  const { rank, next, progress } = game.rank(save);
  $$(".js-coins").forEach((el) => { el.textContent = save.wallet.coins; });
  $$(".js-sparkles").forEach((el) => { el.textContent = save.wallet.sparkles; });
  $$(".js-name").forEach((el) => { el.textContent = save.player.name; });
  $$(".js-rank").forEach((el) => { el.textContent = rank.title; });
  $$(".js-xpbar").forEach((el) => { el.style.width = `${Math.round(progress * 100)}%`; });
  $$(".js-xp").forEach((el) => { el.textContent = next ? `⭐ ${save.xp} / ${next.xp}` : `⭐ ${save.xp}`; });
  $$(".js-xp-short").forEach((el) => { el.textContent = save.xp; });

  const step = game.step();
  $("#objective-emoji").textContent = step ? step.emoji || "🎯" : "✨";
  $("#objective-text").textContent = step ? step.label : "Missions du jour à l'Agence, mini-jeux, shopping : la ville est à toi !";
}

async function showObjectives() {
  const { story } = game.content;
  const index = game.save.story.step;
  const { rank, next } = game.rank();
  const finished = index >= story.steps.length;
  // on affiche le chapitre en cours (le dernier si l'histoire est terminée)
  const chapterId = finished ? story.steps[story.steps.length - 1].chapter : story.steps[index].chapter;
  const chapter = story.chapters.find((c) => c.id === chapterId);
  const rows = story.steps.map((s, i) => {
    if (s.chapter !== chapterId) return "";
    const state = i < index ? "done" : i === index ? "current" : "todo";
    const label = state === "todo" ? "???" : escapeHtml(s.label);
    return `<li class="objective-row is-${state}"><span>${state === "done" ? "✅" : state === "current" ? s.emoji || "🎯" : "🔒"}</span>${label}</li>`;
  }).join("");
  await showModal({
    className: "is-sheet",
    title: chapter.title,
    html: `
      <p class="modal-sub">${rank.title} · ⭐ ${game.save.xp}${next ? ` (prochain grade à ${next.xp})` : ""}</p>
      <ul class="objective-list">${rows}</ul>
      ${finished ? "<p>Chapitre terminé ! La suite de l'histoire arrive bientôt. 💕</p>" : ""}`,
    buttons: [{ label: "Fermer", value: true, primary: true }],
  });
}

/* Carnet de relations : où on en est avec chaque habitant. */
async function showFriends() {
  const { friends, characters } = game.content;
  const today = dayKey();
  const cards = Object.keys(friends.people).map((id) => {
    const who = characters[id];
    const f = game.friend(id);
    const max = friends.levels.length - 1;
    const hearts = "💗".repeat(f.level) + "🤍".repeat(max - f.level);
    const chatted = chattedToday(game.save, id, today);
    const place = game.place(friends.people[id].home);
    const hint = f.next === null
      ? "Relation au maximum ✨"
      : chatted ? "Déjà discuté aujourd'hui ✓ · une mission réussie pour cette personne compte aussi"
        : `Va lui parler en ville (souvent près de ${place.emoji} ${escapeHtml(place.name)})`;
    return `
      <li class="friend-card">
        <img class="friend-portrait" src="${who.image}" alt="" />
        <div class="friend-info">
          <div class="friend-name">${escapeHtml(who.name)} <span class="friend-hearts">${hearts}</span></div>
          <div class="friend-title">${escapeHtml(f.title)}</div>
          <div class="friend-bar"><i style="width:${Math.round(f.ratio * 100)}%"></i></div>
          <div class="friend-hint">${hint}</div>
        </div>
      </li>`;
  }).join("");
  await showModal({
    className: "is-sheet",
    emoji: "💗",
    title: "Mes relations",
    html: `<p class="modal-sub">Discute chaque jour avec les habitants : chaque palier débloque une scène et un cadeau.</p>
      <ul class="friend-list">${cards}</ul>`,
    buttons: [{ label: "Fermer", value: true, primary: true }],
  });
}

async function showMenu() {
  const choice = await showModal({
    className: "is-sheet",
    emoji: "💖",
    title: "Nini City",
    html: `<p class="modal-sub">Ta partie est enregistrée automatiquement.</p>`,
    buttons: [
      { label: "Continuer à jouer", value: "play", primary: true },
      { label: "💗 Mes relations", value: "friends" },
      { label: "Retour à l'écran d'accueil", value: "title" },
    ],
  });
  if (choice === "friends") await showFriends();
  if (choice === "title") {
    await saveManager.flush().catch(showError);
    await renderTitle();
  }
}

/* ---------- Lieux ---------- */

const view = { place: null, module: null, back: null, onLeave: null };

function leaveCurrent() {
  try {
    view.onLeave?.();
  } catch (err) {
    console.error(err);
  }
  view.onLeave = null;
  view.back = null;
}

async function openPlace(place) {
  const module = PLACES[place.id];
  if (!module) {
    toast(`${place.emoji} ${place.name} ouvrira bientôt ses portes !`);
    return;
  }
  game.pauseCity();
  view.place = place;
  view.module = module;
  const screen = $("#screen-place");
  screen.dataset.place = place.id;
  showScreen("screen-place");
  renderPlace();
  await game.notify({ type: "visit", place: place.id });
  renderHud();
}

function renderPlace() {
  leaveCurrent();
  // Élément neuf à chaque fois : aucun écouteur du lieu précédent ne survit.
  const old = $("#place-body");
  const body = document.createElement("div");
  body.id = "place-body";
  body.className = "place-body";
  old.replaceWith(body);
  $("#place-title").textContent = `${view.place.emoji} ${view.place.name}`;
  view.module.render({
    body,
    place: view.place,
    setTitle: (t) => { $("#place-title").textContent = t; },
    setBack: (fn) => { view.back = fn; },
    onLeave: (fn) => { view.onLeave = fn; },
    home: renderPlace, // revient à l'accueil du lieu
    refreshHud: () => renderHud(),
  });
}

function closePlace() {
  leaveCurrent();
  view.place = null;
  $("#place-body").innerHTML = "";
  showScreen("screen-city");
  game.resumeCity();
  renderHud();
}

/* ---------- Entrée dans la partie ---------- */

async function enterGame() {
  await game.loadContent();
  renderHud();
  showScreen("screen-city");
  await game.startCity();
  $("#btn-zoom").hidden = !game.use3d;
  await game.playIntroIfNeeded();
  await game.notify({ type: "state" });
  renderHud();
}

export function initApp() {
  game.bridge = {
    onEnter: (place) => openPlace(place).catch(showError),
    onLocked: (place) => {
      const rank = game.content.career.ranks.find((r) => r.id === place.minRank);
      toast(`🔒 ${place.name} s'ouvre au grade « ${rank?.title || "supérieur"} ». Gagne des étoiles ⭐ !`);
    },
    onMove: (pos) => {
      if (saveManager.save) saveManager.save = { ...saveManager.save, pos };
    },
    onTalk: (id) => game.talk(id),
  };

  saveManager.onChange((save) => renderHud(save));

  on("#btn-continue", "click", async () => {
    const save = await saveManager.continueGame();
    if (!save) {
      await renderTitle();
      throw new Error("partie introuvable sur ce téléphone");
    }
    await enterGame();
  });

  on("#btn-new", "click", async () => {
    const existing = await saveManager.peek();
    $("#new-warning").hidden = !existing;
    $("#input-name").value = existing?.player.name || "Nima";
    showScreen("screen-new");
  });

  on("#form-new", "submit", async () => {
    $("#input-name").blur();
    await saveManager.newGame($("#input-name").value);
    await enterGame();
  });

  on("#btn-new-back", "click", renderTitle);
  on("#btn-objective", "click", showObjectives);
  on("#btn-menu", "click", showMenu);
  on("#btn-zoom", "click", () => { game.city3d?.toggleZoom(); });
  on("#btn-profile", "click", showObjectives);

  on("#place-back", "click", () => {
    if (view.back) {
      const back = view.back;
      view.back = null;
      back();
    } else {
      closePlace();
    }
  });

  return game.loadContent().then(renderTitle).catch(showError);
}
