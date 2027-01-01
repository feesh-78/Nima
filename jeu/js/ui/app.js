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
import { cloudSync } from "./cloud-sync.js";
import { showPlan } from "./plan.js";
import { brandBadge } from "./brand.js";
import { homePlace } from "./places/home.js";
import { shopPlace } from "./places/shop.js";
import { agencyPlace } from "./places/agency.js";
import { cafePlace } from "./places/cafe.js";
import { atelierPlace } from "./places/atelier.js";
import { studioPlace } from "./places/studio.js";
import { defilePlace } from "./places/defile.js";
import { salonPlace } from "./places/salon.js";
import { estatePlace, showEstate } from "./places/estate.js";
import { pending as estatePending } from "../systems/estate.js";
import { progressOf } from "../systems/achievements.js";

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
  salon: salonPlace,
  "res-lilas": estatePlace,
  "res-voiles": estatePlace,
  "tour-azur": estatePlace,
  villa: estatePlace,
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
      ${game.save.brand ? `<p class="brand-line">${brandBadge(game.save.brand, game.content.brand)}</p>` : ""}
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

/* Succès : ce qui est débloqué, et où l'on en est pour le reste. */
async function showAchievements() {
  game.checkAchievements();
  const ctx = game.achievementCtx();
  const list = game.content.achievements.map((a) => ({ a, p: progressOf(a, game.save, ctx) }));
  const done = list.filter((x) => x.p.claimed).length;
  // d'abord ceux en cours (les plus avancés en tête), puis ceux déjà débloqués
  list.sort((x, y) => Number(x.p.claimed) - Number(y.p.claimed) || y.p.ratio - x.p.ratio);
  const rows = list.map(({ a, p }) => {
    const gift = [a.reward.coins ? `💰 ${a.reward.coins}` : "", a.reward.sparkles ? `💎 ${a.reward.sparkles}` : ""].filter(Boolean).join(" · ");
    return `
      <li class="ach-card${p.claimed ? " is-done" : ""}">
        <span class="ach-emoji">${p.claimed ? "🏆" : a.emoji}</span>
        <div class="ach-info">
          <div class="ach-title">${escapeHtml(a.title)}<em>${gift}</em></div>
          <div class="ach-text">${escapeHtml(a.text)}</div>
          <div class="friend-bar"><i style="width:${Math.round(p.ratio * 100)}%"></i></div>
          <div class="ach-count">${p.claimed ? "Débloqué ✓" : `${p.value} / ${p.goal}`}</div>
        </div>
      </li>`;
  }).join("");
  await showModal({
    className: "is-sheet",
    emoji: "🏆",
    title: "Mes succès",
    html: `<p class="modal-sub">${done} / ${list.length} débloqués. Les récompenses arrivent toutes seules dès qu'un succès est atteint.</p>
      <ul class="friend-list">${rows}</ul>`,
    buttons: [{ label: "Fermer", value: true, primary: true }],
  });
}

/* Sauvegarde en ligne : le code secret de la partie et l'état de la synchronisation. */
async function showCloud() {
  await saveManager.flush().catch(() => {});
  const sent = await cloudSync.push();
  const code = cloudSync.ensureCode();
  const when = cloudSync.lastSync ? new Date(cloudSync.lastSync).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null;
  const status = cloudSync.lastError && !sent
    ? "⚠️ Pas de connexion pour l'instant. Ta partie reste bien enregistrée sur ce téléphone et sera envoyée plus tard."
    : when ? `✅ Partie enregistrée en ligne à ${when}.` : "Envoi en cours…";
  const choice = await showModal({
    className: "is-sheet",
    emoji: "☁️",
    title: "Sauvegarde en ligne",
    html: `
      <p class="modal-sub">${status}</p>
      <p>Ton code de sauvegarde :</p>
      <p class="cloud-code" id="cloud-code">${escapeHtml(code)}</p>
      <p class="modal-sub">Note-le quelque part : il permet de retrouver ta partie sur un autre téléphone. Ne le donne à personne.</p>
      ${cloudSync.oldCodes.length ? `<p class="modal-sub">Codes de tes parties précédentes sur ce téléphone :<br>${cloudSync.oldCodes.map(escapeHtml).join("<br>")}</p>` : ""}`,
    buttons: [
      { label: "Copier le code", value: "copy", primary: true },
      { label: "Fermer", value: "close" },
    ],
  });
  if (choice === "copy") {
    try {
      await navigator.clipboard.writeText(code);
      toast("Code copié ✨");
    } catch {
      toast("Copie impossible : note le code à la main.");
    }
  }
}

/* Écran d'accueil : retrouver une partie avec son code. */
async function restoreFromCode() {
  const choice = await showModal({
    className: "is-sheet",
    emoji: "☁️",
    title: "Retrouver ma partie",
    html: `
      <p class="modal-sub">Tape le code de sauvegarde noté sur ton autre téléphone (menu ☰ → Sauvegarde en ligne).</p>
      <input class="input cloud-input" id="cloud-input" type="text" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="NINI-XXXX-XXXX-XXXX-XXXX" maxlength="30" />`,
    buttons: [
      { label: "Retrouver", value: "go", primary: true },
      { label: "Annuler", value: "cancel" },
    ],
  });
  if (choice !== "go") return;
  const typed = $("#cloud-input").value;
  const existing = await saveManager.peek();
  if (existing) {
    const sure = await showModal({
      className: "is-sheet",
      emoji: "💾",
      title: "Remplacer la partie de ce téléphone ?",
      html: `<p class="modal-sub">La partie de ${escapeHtml(existing.player.name)} qui est sur ce téléphone sera mise de côté, pas effacée : son code restera noté dans ☰ → Sauvegarde en ligne.</p>`,
      buttons: [
        { label: "Oui, retrouver l'autre partie", value: "go", primary: true },
        { label: "Annuler", value: "cancel" },
      ],
    });
    if (sure !== "go") return;
  }
  try {
    const save = await cloudSync.restore(typed);
    toast(`☁️ Partie de ${save.player.name} retrouvée !`);
    await renderTitle();
  } catch (err) {
    // code mal tapé, inconnu, ou pas de connexion : on l'explique simplement
    const offline = navigator.onLine === false || /fetch|network|abort|serveur/i.test(err.message || "");
    toast(offline ? "Pas de connexion au serveur de sauvegarde. Réessaie dans un instant." : `${err.message}. Vérifie le code et réessaie.`);
  }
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
      { label: "🏢 Mes biens", value: "estate" },
      { label: "🏆 Mes succès", value: "achievements" },
      ...(cloudSync.enabled ? [{ label: "☁️ Sauvegarde en ligne", value: "cloud" }] : []),
      { label: "Retour à l'écran d'accueil", value: "title" },
    ],
  });
  if (choice === "friends") await showFriends();
  if (choice === "achievements") await showAchievements();
  if (choice === "estate") { await showEstate(); renderHud(); }
  if (choice === "cloud") await showCloud();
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
  // astuce affichée une seule fois : le déplacement au doigt
  try {
    if (game.use3d && !localStorage.getItem("nini-city:astuce-doigt")) {
      localStorage.setItem("nini-city:astuce-doigt", "1");
      setTimeout(() => toast("👆 Astuce : pose ton doigt et glisse-le pour te promener. Plus tu glisses loin, plus elle court !"), 1500);
    }
  } catch { /* rien */ }
  // annonce affichée une seule fois aux parties déjà commencées : l'immobilier vient d'arriver
  try {
    if (game.save.story.step > 0 && !localStorage.getItem("nini-city:annonce-immo")) {
      localStorage.setItem("nini-city:annonce-immo", "1");
      await showModal({
        emoji: "🏢",
        title: "Nouveau : l'immobilier !",
        html: `<p>Quatre résidences vendent des logements en ville. Achète-en un, décore-le, puis installe un locataire : il te verse un loyer chaque jour.</p>
          <p class="modal-sub">La moins chère est la Résidence des Lilas, juste à l'ouest de chez toi. Cherche les 🏢 sur le plan.</p>`,
        buttons: [{ label: "J'y vais !", value: true, primary: true }],
      });
    }
  } catch { /* rien */ }
  // des loyers attendent : on le rappelle en arrivant
  const rents = estatePending(game.save, game.content.estate, dayKey());
  if (rents.coins || rents.ended) setTimeout(() => toast(rents.coins ? `🏢 ${rents.coins} pièces de loyers t'attendent : ☰ → Mes biens` : "🏢 Un bail est terminé : ☰ → Mes biens"), 3200);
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
    onNear: (item) => { game.near(item).catch(showError); },
    onPickup: (pk) => game.pickup(pk),
    onDistrict: (d) => { $("#hud-district").textContent = d.name; },
  };

  saveManager.onChange((save) => renderHud(save));

  on("#btn-continue", "click", async () => {
    // si une partie plus avancée existe en ligne (jouée sur un autre téléphone), on la reprend
    const pulled = (await cloudSync.reconcile(await saveManager.peek())) === "pulled";
    const save = await saveManager.continueGame();
    if (!save) {
      await renderTitle();
      throw new Error("partie introuvable sur ce téléphone");
    }
    if (pulled) toast("☁️ Partie plus récente reprise depuis la sauvegarde en ligne");
    await enterGame();
    cloudSync.push();
  });
  on("#btn-restore", "click", restoreFromCode);
  cloudSync.init().then(() => { $("#btn-restore").hidden = !cloudSync.enabled; });

  on("#btn-new", "click", async () => {
    const existing = await saveManager.peek();
    $("#new-warning").hidden = !existing;
    $("#input-name").value = existing?.player.name || "Nima";
    showScreen("screen-new");
  });

  on("#form-new", "submit", async () => {
    $("#input-name").blur();
    await saveManager.newGame($("#input-name").value);
    cloudSync.startFresh(); // une nouvelle partie a son propre code de sauvegarde
    await enterGame();
  });

  on("#btn-new-back", "click", renderTitle);
  on("#btn-objective", "click", showObjectives);
  on("#btn-menu", "click", showMenu);
  on("#btn-plan", "click", showPlan);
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
