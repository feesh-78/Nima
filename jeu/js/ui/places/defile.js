/* Le Palais des Défilés : Victoire et le Duel de style. */

import { game } from "../../game.js";
import { delegate, stars, escapeHtml } from "../dom.js";
import { playDuel } from "../games/duel.js";

function renderPalace(view) {
  const rival = game.content.characters.victoire;
  const best = game.save.games.duel?.best || 0;
  const count = game.save.wardrobe.length;
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.innerHTML = `
    <div class="brief brief--big">
      <img class="brief-portrait" src="${rival.image}" alt="" />
      <p class="brief-text"><b>${escapeHtml(rival.name)}</b>Le podium est libre. Trois thèmes, un jury, toi et moi. Tu as ${count} tenue${count > 1 ? "s" : ""} dans ton dressing : ça devrait être rapide.</p>
    </div>
    <div class="game-card">
      <div class="game-card-emoji">👑</div>
      <h3 class="game-card-title">Duel de style</h3>
      <p class="game-card-text">À chaque manche, choisis dans ton dressing la tenue qui colle au thème. Le jury note, et la meilleure note l'emporte. Plus ton dressing est fourni, plus tu as de chances !</p>
      ${best ? `<p class="game-card-best">Ton record : <span class="mission-stars">${stars(best)}</span></p>` : ""}
      <button class="btn btn--primary" data-action="duel">Monter sur le podium</button>
    </div>`;
}

export const defilePlace = {
  render(view) {
    renderPalace(view);
    delegate(view.body, { duel: () => playDuel(view, () => view.home()) });
  },
};
