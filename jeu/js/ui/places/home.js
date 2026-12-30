/* Chez toi : l'héroïne dans sa tenue du jour, le dressing et le cadeau du jour. */

import { game } from "../../game.js";
import { wearOutfit, giftAvailable, claimDailyGift, DAILY_GIFT_COINS } from "../../systems/save-format.js";
import { delegate, buzz, escapeHtml } from "../dom.js";
import { toast } from "../toast.js";
import { showReward } from "../overlays.js";
import { openDeco } from "./deco.js";

function renderHome(view) {
  const save = game.save;
  const worn = game.outfit(save.outfit) || game.content.outfits[0];
  view.setTitle(`${view.place.emoji} ${view.place.name}`);
  view.setBack(null);
  view.body.innerHTML = `
    <div class="stage">
      <img class="heroine" src="${worn.image}" alt="Ton personnage" />
      <div class="podium"></div>
    </div>
    <p class="hub-caption">Tenue du jour : ${escapeHtml(worn.name)}</p>
    <nav class="hub-menu">
      <button class="menu-btn" data-action="wardrobe"><span>👗</span>Dressing</button>
      <button class="menu-btn" data-action="deco"><span>🛋️</span>Déco</button>
      <button class="menu-btn${giftAvailable(save) ? " has-badge" : ""}" data-action="gift"><span>🎁</span>Cadeau</button>
    </nav>`;
}

function renderWardrobe(view, selectedId) {
  const save = game.save;
  const owned = game.content.outfits.filter((o) => save.wardrobe.includes(o.id));
  const current = game.outfit(selectedId) || game.outfit(save.outfit);
  const isWorn = current.id === save.outfit;
  view.setTitle("👗 Mon dressing");
  view.setBack(() => renderHome(view));
  view.body.dataset.selected = current.id;
  view.body.innerHTML = `
    <div class="stage stage--small">
      <img class="heroine" src="${current.image}" alt="Aperçu de la tenue" />
      <div class="podium"></div>
    </div>
    <p class="outfit-label">${escapeHtml(current.name)} · ${escapeHtml(current.style)}</p>
    <div class="thumbs">
      ${owned.map((o) => `
        <button class="thumb${o.id === current.id ? " is-selected" : ""}" data-action="select" data-outfit="${o.id}" aria-label="${escapeHtml(o.name)}">
          <img src="${o.image}" alt="" />
          ${o.id === save.outfit ? `<span class="thumb-badge">Portée</span>` : ""}
        </button>`).join("")}
    </div>
    <button class="btn ${isWorn ? "btn--ghost" : "btn--primary"}" data-action="wear">${isWorn ? "Tu la portes déjà ✨" : "Porter cette tenue"}</button>`;
}

export const homePlace = {
  render(view) {
    renderHome(view);
    if (view.body.dataset.bound) return;
    view.body.dataset.bound = "1";
    delegate(view.body, {
      wardrobe: () => renderWardrobe(view, game.save.outfit),
      deco: () => openDeco(view, () => view.home()),
      select: (el) => renderWardrobe(view, el.dataset.outfit),
      wear: () => {
        const id = view.body.dataset.selected;
        if (id === game.save.outfit) return;
        game.update((s) => wearOutfit(s, id));
        buzz();
        renderWardrobe(view, id);
        toast("Trop belle ✨");
      },
      gift: async () => {
        if (!giftAvailable(game.save)) {
          toast("Tu as déjà ouvert ton cadeau aujourd'hui. Reviens demain 💕");
          return;
        }
        game.update(claimDailyGift);
        renderHome(view);
        await showReward({ title: "Cadeau du jour", text: "À demain pour un nouveau cadeau !", reward: { coins: DAILY_GIFT_COINS } });
      },
    });
  },
};
