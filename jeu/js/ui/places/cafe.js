/* Le Café Paillettes : Inès, ses potins et le Memory. */

import { game } from "../../game.js";
import { delegate, stars, escapeHtml } from "../dom.js";
import { playMemory } from "../games/memory.js";

const POTINS = [
  "Il paraît que Victoire a porté la même robe deux soirs de suite. Scandale.",
  "Madame Colette prend toujours un café noir. Sans sucre. Comme son regard.",
  "Sacha cherche une muse pour sa prochaine expo… Je dis ça, je dis rien.",
  "La Maison Étoile prépare une collection secrète. Personne ne l'a encore vue !",
  "On raconte que le Palais des Défilés rouvrira bientôt ses portes…",
  "Quelqu'un a commandé douze cupcakes roses à livrer à l'Atelier. En pleine nuit !",
  "Victoire prend des cours de couture en cachette. Chut, je ne t'ai rien dit.",
  "Le vieux libraire jure qu'une grande créatrice a vécu ici, il y a vingt ans.",
  "Sacha ne retire jamais son bonnet. Jamais. Même à la piscine, paraît-il.",
  "Madame Colette a souri hier. Trois témoins. On attend encore la photo.",
  "La friperie a reçu un carton de robes des années 2000. Des pépites !",
  "Un inconnu laisse des croquis signés « C. L. » dans la boîte aux lettres de l'agence…",
];

function renderCafe(view) {
  const ines = game.content.characters.ines;
  const best = game.save.games.memory?.best || 0;
  const potin = POTINS[new Date().getDate() % POTINS.length];
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.innerHTML = `
    <div class="brief brief--big">
      <img class="brief-portrait" src="${ines.image}" alt="" />
      <p class="brief-text"><b>${escapeHtml(ines.name)}</b>Le potin du jour : ${escapeHtml(potin)}</p>
    </div>
    <div class="game-card">
      <div class="game-card-emoji">🧁</div>
      <h3 class="game-card-title">Memory des potins</h3>
      <p class="game-card-text">Retrouve les paires en un minimum de coups pour gagner des pièces et des étoiles.</p>
      ${best ? `<p class="game-card-best">Ton record : <span class="mission-stars">${stars(best)}</span></p>` : ""}
      <button class="btn btn--primary" data-action="memory">Jouer</button>
    </div>`;
}

export const cafePlace = {
  render(view) {
    renderCafe(view);
    delegate(view.body, { memory: () => playMemory(view, () => view.home()) });
  },
};
