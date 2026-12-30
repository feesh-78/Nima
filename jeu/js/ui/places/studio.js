/* Le Studio Flash : Sacha et le shooting photo. */

import { game } from "../../game.js";
import { delegate, stars, escapeHtml } from "../dom.js";
import { playShooting } from "../games/shooting.js";

function renderStudio(view) {
  const sacha = game.content.characters.sacha;
  const best = game.save.games.shooting?.best || 0;
  const worn = game.outfit(game.save.outfit);
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.innerHTML = `
    <div class="brief brief--big">
      <img class="brief-portrait" src="${sacha.image}" alt="" />
      <p class="brief-text"><b>${escapeHtml(sacha.name)}</b>Prête pour la séance ? Tu poses dans ta tenue du jour : ${escapeHtml(worn.name)}.</p>
    </div>
    <div class="game-card">
      <div class="game-card-emoji">📸</div>
      <h3 class="game-card-title">Shooting photo</h3>
      <p class="game-card-text">Déclenche quand le curseur passe au centre de la jauge. Cinq photos, de plus en plus rapides !</p>
      ${best ? `<p class="game-card-best">Ton record : <span class="mission-stars">${stars(best)}</span></p>` : ""}
      <button class="btn btn--primary" data-action="shoot">Commencer la séance</button>
    </div>`;
}

export const studioPlace = {
  render(view) {
    renderStudio(view);
    delegate(view.body, { shoot: () => playShooting(view, () => view.home()) });
  },
};
