/* Memory du Café : retrouver les paires en un minimum de coups. */

import { game } from "../../game.js";
import { starsForMoves } from "../../systems/rewards.js";
import { delegate, buzz, wait } from "../dom.js";
import { finishGame, shuffle, gameRoot } from "./common.js";

export function playMemory(view, onClose) {
  const cfg = game.content.minigames.memory;
  const symbols = shuffle(cfg.symbols).slice(0, cfg.pairs);
  const cards = shuffle([...symbols, ...symbols]).map((symbol, id) => ({ id, symbol, open: false, found: false }));
  let first = null;
  let locked = false;
  let moves = 0;
  let alive = true;

  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { alive = false; onClose(); });
  view.onLeave(() => { alive = false; });
  const root = gameRoot(view);
  root.innerHTML = `
    <p class="game-status">Coups : <b id="memory-moves">0</b> · 3 étoiles en ${cfg.stars.three} coups ou moins</p>
    <div class="fit-area"><div class="memory-grid">
      ${cards.map((c) => `<button class="memory-card" data-action="flip" data-card="${c.id}"><span class="memory-back">💖</span><span class="memory-face">${c.symbol}</span></button>`).join("")}
    </div></div>`;

  const cardEl = (c) => root.querySelector(`[data-card="${c.id}"]`);
  const setOpen = (c, open) => { c.open = open; cardEl(c)?.classList.toggle("is-open", open); };

  delegate(root, {
    flip: async (el) => {
      const card = cards[Number(el.dataset.card)];
      if (locked || card.open || card.found) return;
      setOpen(card, true);
      buzz(6);
      if (!first) { first = card; return; }
      moves += 1;
      root.querySelector("#memory-moves").textContent = moves;
      const a = first;
      first = null;
      if (a.symbol === card.symbol) {
        a.found = card.found = true;
        cardEl(a).classList.add("is-found");
        cardEl(card).classList.add("is-found");
        buzz(20);
        if (cards.every((c) => c.found)) {
          await wait(500);
          if (!alive) return;
          const stars = starsForMoves(moves, cfg.stars);
          const choice = await finishGame("memory", stars, {
            text: `Toutes les paires en ${moves} coups !`,
            failText: `${moves} coups, c'est un peu trop pour gagner. Retente : tu ne perds rien !`,
          });
          view.refreshHud();
          if (choice === "again") playMemory(view, onClose);
          else onClose();
        }
        return;
      }
      locked = true;
      await wait(750);
      setOpen(a, false);
      setOpen(card, false);
      locked = false;
    },
  });
}
