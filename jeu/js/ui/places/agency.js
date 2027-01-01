/* L'Agence Étoile : les missions de style. On choisit une tenue de son
   dressing pour répondre au thème, la tenue est notée de 1 à 3 étoiles.
   Raté ? On retente avec une autre tenue, sans rien perdre. */

import { game } from "../../game.js";
import { dayKey, wearOutfit, missionBest, recordMission } from "../../systems/save-format.js";
import { scoreOutfit, missionCoins, dailyMissions, missionHint } from "../../systems/style.js";
import { delegate, stars, escapeHtml } from "../dom.js";
import { showBrandEditor, brandBadge } from "../brand.js";
import { showResult } from "../overlays.js";

/* La marque de la joueuse : à créer quand l'histoire le propose, modifiable ensuite. */
function brandCard() {
  const brand = game.save.brand;
  return brand
    ? `<button class="brand-card" data-action="brand">${brandBadge(brand, game.content.brand)}<span>Modifier ma marque ›</span></button>`
    : `<button class="brand-card is-new" data-action="brand"><b>🏷️ Crée ta marque</b><span>Un nom, un emblème, une couleur ›</span></button>`;
}

function storyMission() {
  const goal = game.step()?.goal;
  if (goal?.type !== "mission") return null;
  return game.content.missions.missions.find((m) => m.id === goal.mission) || null;
}

function missionList() {
  const { missions } = game.content.missions;
  const daily = dailyMissions(missions, dayKey(), game.rank().rank.id);
  const story = storyMission();
  return { story, daily };
}

function missionCard(m, isStory) {
  const best = missionBest(game.save, m);
  const client = game.content.characters[m.client];
  return `
    <button class="mission-card${isStory ? " is-story" : ""}${best ? " is-done" : ""}" data-action="open" data-mission="${m.id}">
      <img class="mission-client" src="${client.image}" alt="" />
      <span class="mission-info">
        <span class="mission-tag">${isStory ? "Histoire" : "Mission du jour"} · ${escapeHtml(client.name)}</span>
        <b class="mission-title">${m.emoji} ${escapeHtml(m.title)}</b>
        <span class="mission-reward">💰 jusqu'à ${m.coins} ${best ? `· <span class="mission-stars">${stars(best)}</span>` : ""}</span>
      </span>
      <span class="mission-go">›</span>
    </button>`;
}

function renderList(view) {
  const { story, daily } = missionList();
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.classList.add("place-body--scroll");
  const waiting = !story && game.step()?.goal.type === "own_style";
  view.body.innerHTML = `
    <p class="place-intro">Choisis une mission, puis la tenue de ton dressing qui colle au thème.</p>
    ${waiting ? `<p class="place-note">Madame Colette t'attend dans une tenue classe. File chez Glam & Co ! 🛍️</p>` : ""}
    ${game.brandUnlocked() ? brandCard() : ""}
    <div class="mission-list">
      ${story ? missionCard(story, true) : ""}
      ${daily.map((m) => missionCard(m, false)).join("")}
    </div>
    <p class="place-note">Les missions du jour changent chaque matin.</p>`;
}

function renderMission(view, mission, selectedId) {
  const save = game.save;
  const owned = game.content.outfits.filter((o) => save.wardrobe.includes(o.id));
  const current = game.outfit(selectedId) || game.outfit(save.outfit);
  const client = game.content.characters[mission.client];
  view.setTitle(`${mission.emoji} ${mission.title}`);
  view.setBack(() => renderList(view));
  view.body.classList.remove("place-body--scroll");
  view.body.dataset.mission = mission.id;
  view.body.dataset.selected = current.id;
  view.body.innerHTML = `
    <div class="brief">
      <img class="brief-portrait" src="${client.image}" alt="" />
      <p class="brief-text"><b>${escapeHtml(client.name)}</b>${escapeHtml(mission.brief)}</p>
    </div>
    <div class="stage stage--small">
      <img class="heroine" src="${current.image}" alt="Tenue choisie" />
      <div class="podium"></div>
    </div>
    <p class="outfit-label">${escapeHtml(current.name)} · ${escapeHtml(current.style)}</p>
    <div class="thumbs">
      ${owned.map((o) => `
        <button class="thumb${o.id === current.id ? " is-selected" : ""}" data-action="select" data-outfit="${o.id}" aria-label="${escapeHtml(o.name)}">
          <img src="${o.image}" alt="" />
        </button>`).join("")}
    </div>
    <button class="btn btn--primary" data-action="submit">Présenter cette tenue ✨</button>`;
}

async function submit(view) {
  const mission = game.content.missions.missions.find((m) => m.id === view.body.dataset.mission);
  const outfit = game.outfit(view.body.dataset.selected);
  const result = scoreOutfit(mission, outfit);
  const best = missionBest(game.save, mission);
  const rewards = game.content.missions.rewards;
  // On ne paie que le progrès : refaire une mission déjà réussie ne rapporte pas deux fois.
  const reward = result > best
    ? { coins: missionCoins(mission, result, rewards) - missionCoins(mission, best, rewards), xp: result - best }
    : null;
  if (result > 0) game.update((s) => recordMission(wearOutfit(s, outfit.id), mission, result));

  const client = game.content.characters[mission.client];
  const praise = result === 3 ? "C'est exactement ce qu'il fallait !" : result === 2 ? "Très joli ! Il manque un petit détail pour la note parfaite." : "Pas mal, mais on peut faire mieux.";
  const choice = await showResult({
    title: result === 3 ? "Tenue parfaite !" : "Mission réussie !",
    stars: result,
    reward,
    text: `${client.name} : « ${praise} »${result > 0 && !reward ? " (déjà récompensée aujourd'hui)" : ""}`,
    failText: `${missionHint(mission, game.content.missions)} Essaie une autre tenue, ou passe en boutique !`,
  });
  if (reward) await game.give(reward);
  if (reward && result >= 2) await game.befriend(mission.client, 1);
  await game.notify({ type: "mission", mission: mission.id, stars: result });
  view.refreshHud();
  if (choice === "again" || result === 0) renderMission(view, mission, outfit.id);
  else renderList(view);
}

export const agencyPlace = {
  render(view) {
    renderList(view);
    if (view.body.dataset.bound) return;
    view.body.dataset.bound = "1";
    delegate(view.body, {
      open: (el) => renderMission(view, game.content.missions.missions.find((m) => m.id === el.dataset.mission), game.save.outfit),
      select: (el) => renderMission(view, game.content.missions.missions.find((m) => m.id === view.body.dataset.mission), el.dataset.outfit),
      submit: () => submit(view),
      brand: async () => {
        await showBrandEditor();
        view.refreshHud();
        if (view.body.isConnected) renderList(view);
      },
    });
  },
};
