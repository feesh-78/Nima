/* Les boutiques : Glam & Co, Vintage Mania et Maison Étoile.
   Chaque tenue de data/outfits.json indique sa boutique (« shop »). */

import { game } from "../../game.js";
import { buyOutfit, wearOutfit, canAfford } from "../../systems/save-format.js";
import { delegate, buzz, escapeHtml } from "../dom.js";
import { toast } from "../toast.js";
import { playRush } from "../games/rush.js";
import { playMatch3, currentLevel } from "../games/match3.js";
import { playClients } from "../games/clients.js";

const INTRO = {
  boutique: "Les dernières tendances, et des soldes à ne pas rater !",
  friperie: "Des pépites vintage à petit prix.",
  luxe: "Haute couture. Ici, chaque robe est une œuvre d'art.",
};

function renderShop(view) {
  const save = game.save;
  const items = game.content.outfits.filter((o) => o.shop === view.place.id);
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.innerHTML = `
    <p class="place-intro">${INTRO[view.place.id] || ""}</p>
    ${view.place.id === "boutique" ? `<div class="game-row">
      <button class="btn btn--primary game-cta" data-action="clients">💁 Conseiller des clientes</button>
      <button class="btn btn--primary game-cta" data-action="rush">🛍️ Rush des soldes</button>
    </div>` : ""}
    ${view.place.id === "friperie" ? `<button class="btn btn--primary game-cta" data-action="match3">🧺 Le grand tri vintage · niveau ${currentLevel(save, game.content.minigames.match3) + 1}</button>` : ""}
    <div class="shop-grid">
      ${items.map((o) => {
        const owned = save.wardrobe.includes(o.id);
        const action = owned
          ? `<span class="shop-owned">✓ Dans ton dressing</span>`
          : `<button class="btn btn--small ${canAfford(save, o) ? "btn--buy" : "btn--locked"}" data-action="buy" data-outfit="${o.id}">💰 ${o.price}</button>`;
        return `
          <article class="shop-card${owned ? " is-owned" : ""}">
            <div class="shop-img"><img src="${o.image}" alt="" /></div>
            <div class="shop-info">
              <span class="shop-style">${escapeHtml(o.style)}</span>
              <h3 class="shop-name">${escapeHtml(o.name)}</h3>
              ${action}
            </div>
          </article>`;
      }).join("")}
    </div>`;
}

export const shopPlace = {
  render(view) {
    renderShop(view);
    view.body.classList.add("place-body--scroll");
    if (view.body.dataset.bound) return;
    view.body.dataset.bound = "1";
    delegate(view.body, {
      buy: async (el) => {
        const outfit = game.outfit(el.dataset.outfit);
        if (!canAfford(game.save, outfit)) {
          const missing = outfit.price - game.save.wallet.coins;
          toast(`Il te manque ${missing} pièces. Les mini-jeux et les missions en rapportent 💰`);
          return;
        }
        game.update((s) => wearOutfit(buyOutfit(s, outfit), outfit.id));
        buzz(25);
        renderShop(view);
        toast(`« ${outfit.name} » est à toi, et tu la portes déjà ✨`);
        await game.notify({ type: "buy", outfit: outfit.id });
        view.refreshHud();
      },
      rush: () => playRush(view, () => { view.home(); }),
      clients: () => playClients(view, () => { view.home(); }),
      match3: () => playMatch3(view, () => { view.home(); }),
    });
  },
};
