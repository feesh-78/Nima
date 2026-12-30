/* L'Atelier : jeu de fusion. On sort des fournitures du panier, on fusionne
   deux objets identiques pour obtenir le suivant, et on livre les commandes.
   Le plateau est gardé dans la sauvegarde : on le retrouve à chaque visite. */

import { game } from "../../game.js";
import * as merge from "../../systems/merge.js";
import { buzz, escapeHtml } from "../dom.js";
import { toast } from "../toast.js";
import { showReward, showModal } from "../overlays.js";
import { spendSparkles } from "../../systems/save-format.js";

export const atelierPlace = {
  render(view) {
    const cfg = game.content.minigames.merge;
    let state = merge.isValidMerge(game.save.merge, cfg) ? game.save.merge : merge.createMerge(cfg);
    state = merge.regenEnergy(state, cfg);
    let selected = -1;
    let drag = null;

    const item = (level) => cfg.chain[level - 1];
    const commit = (next) => {
      state = next;
      game.update((s) => ({ ...s, merge: state }));
    };

    view.setTitle(`${view.place.emoji} ${view.place.name}`);
    view.setBack(null);
    view.body.innerHTML = `
      <div class="merge-orders" id="merge-orders"></div>
      <p class="merge-hint" id="merge-hint"></p>
      <div class="fit-area"><div class="merge-grid" id="merge-grid" style="--cols:${cfg.cols};--rows:${cfg.rows}"></div></div>
      <div class="merge-bar">
        <button class="btn btn--primary merge-spawn" id="merge-spawn">🧺 Sortir une fourniture</button>
        <div class="merge-energy"><b id="merge-energy"></b><span id="merge-timer"></span></div>
        <button class="merge-trash" id="merge-trash" aria-label="Jeter l'objet sélectionné">🗑️</button>
      </div>`;

    const grid = view.body.querySelector("#merge-grid");
    const ordersEl = view.body.querySelector("#merge-orders");
    const hint = view.body.querySelector("#merge-hint");

    function renderOrders() {
      ordersEl.innerHTML = state.orders.map((o, i) => {
        const client = game.content.characters[o.client];
        const it = item(o.level);
        const ready = merge.canDeliver(state, i);
        return `
          <div class="order${ready ? " is-ready" : ""}">
            <img class="order-client" src="${client.image}" alt="" />
            <div class="order-info">
              <span class="order-want">${it.emoji} <small>${escapeHtml(it.name)}</small></span>
              <span class="order-reward">💰 ${cfg.orderCoins[o.level]} · ⭐ ${cfg.orderXp[o.level]}</span>
            </div>
            <button class="btn btn--small ${ready ? "btn--buy" : "btn--locked"}" data-order="${i}">Livrer</button>
          </div>`;
      }).join("");
    }

    function renderGrid() {
      grid.innerHTML = state.cells.map((level, i) => `
        <div class="merge-cell${i === selected ? " is-selected" : ""}" data-cell="${i}">
          ${level ? `<span class="merge-item" data-level="${level}">${item(level).emoji}<i>${level}</i></span>` : ""}
        </div>`).join("");
    }

    function renderEnergy() {
      state = merge.regenEnergy(state, cfg);
      view.body.querySelector("#merge-energy").textContent = `⚡ ${state.energy} / ${cfg.maxEnergy}`;
      const sec = merge.nextEnergyIn(state, cfg);
      view.body.querySelector("#merge-timer").textContent = sec ? `+1 dans ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : "";
    }

    function renderHint() {
      const level = selected >= 0 ? state.cells[selected] : 0;
      if (!level) {
        hint.textContent = "Glisse un objet sur son jumeau pour les fusionner.";
        return;
      }
      const next = level < cfg.chain.length ? item(level + 1) : null;
      hint.textContent = next
        ? `${item(level).emoji} ${item(level).name} · deux identiques donnent ${next.emoji} ${next.name}`
        : `${item(level).emoji} ${item(level).name} · le sommet de la création !`;
    }

    function renderAll() {
      renderOrders();
      renderGrid();
      renderEnergy();
      renderHint();
    }

    function act(from, to) {
      const r = merge.moveItem(state, from, to, cfg);
      if (r.result === "none") return;
      commit(r.state);
      selected = r.result === "merge" ? to : -1;
      if (r.result === "merge") buzz(18);
      renderAll();
      if (r.result === "merge") {
        grid.querySelector(`[data-cell="${to}"] .merge-item`)?.classList.add("is-new");
      }
    }

    /* Toucher une case : sélectionne, puis déplace ou fusionne vers la case suivante touchée. */
    function tapCell(index) {
      if (selected >= 0 && selected !== index && state.cells[selected]) return act(selected, index);
      selected = state.cells[index] ? (selected === index ? -1 : index) : -1;
      renderGrid();
      renderHint();
    }

    /* Glisser-déposer au doigt. */
    grid.addEventListener("pointerdown", (e) => {
      const cell = e.target.closest("[data-cell]");
      if (!cell) return;
      const index = Number(cell.dataset.cell);
      drag = { index, x: e.clientX, y: e.clientY, moved: false, ghost: null };
      grid.setPointerCapture(e.pointerId);
    });
    grid.addEventListener("pointermove", (e) => {
      if (!drag || !state.cells[drag.index]) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.ghost = document.createElement("div");
        drag.ghost.className = "merge-ghost";
        drag.ghost.textContent = item(state.cells[drag.index]).emoji;
        document.body.appendChild(drag.ghost);
        grid.querySelector(`[data-cell="${drag.index}"]`)?.classList.add("is-dragging");
      }
      drag.ghost.style.transform = `translate3d(${e.clientX - 28}px, ${e.clientY - 44}px, 0)`;
    });
    const endDrag = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      d.ghost?.remove();
      if (!d.moved) return tapCell(d.index);
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const cell = under?.closest?.("[data-cell]");
      if (under?.closest?.("#merge-trash")) {
        commit(merge.discard(state, d.index));
        selected = -1;
        return renderAll();
      }
      if (cell && grid.contains(cell)) return act(d.index, Number(cell.dataset.cell));
      renderGrid();
    };
    grid.addEventListener("pointerup", endDrag);
    grid.addEventListener("pointercancel", () => { drag?.ghost?.remove(); drag = null; renderGrid(); });

    view.body.querySelector("#merge-spawn").addEventListener("click", () => {
      state = merge.regenEnergy(state, cfg);
      const r = merge.spawn(state, cfg);
      if (r.error === "energy") return offerRefill();
      if (r.error === "full") return toast("Le plan de travail est plein : fusionne des objets ou jette-en un 🗑️");
      commit(r.state);
      buzz(8);
      renderAll();
      grid.querySelector(`[data-cell="${r.index}"] .merge-item`)?.classList.add("is-new");
    });

    /* Plus d'énergie : on attend, ou on recharge tout de suite avec des paillettes. */
    async function offerRefill() {
      const sec = merge.nextEnergyIn(state, cfg);
      const cost = cfg.refillSparkles;
      const rich = game.save.wallet.sparkles >= cost;
      const choice = await showModal({
        emoji: "⚡",
        title: "Plus d'énergie",
        html: `<p>Une fourniture revient dans ${Math.ceil(sec / 60)} min.</p>
          <p>${rich ? `Tu peux aussi tout recharger tout de suite pour 💎 ${cost}.` : `Avec 💎 ${cost}, tu pourrais tout recharger tout de suite. Les promotions et l'histoire en rapportent.`}</p>`,
        buttons: rich
          ? [{ label: `Recharger pour 💎 ${cost}`, value: "refill", primary: true }, { label: "J'attends", value: "wait" }]
          : [{ label: "D'accord", value: "wait", primary: true }],
      });
      if (choice !== "refill") return;
      game.update((s) => spendSparkles(s, cost));
      commit(merge.refillEnergy(state, cfg));
      buzz(25);
      renderAll();
      view.refreshHud();
      toast("Énergie rechargée ⚡");
    }

    view.body.querySelector("#merge-trash").addEventListener("click", () => {
      if (selected < 0 || !state.cells[selected]) return toast("Sélectionne d'abord l'objet à jeter (ou glisse-le sur la corbeille).");
      commit(merge.discard(state, selected));
      selected = -1;
      renderAll();
    });

    ordersEl.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-order]");
      if (!btn) return;
      const index = Number(btn.dataset.order);
      const order = state.orders[index];
      const r = merge.deliver(state, index, cfg, game.rank().rank.id);
      if (r.error) {
        const it = item(order.level);
        return toast(`Il te faut ${it.emoji} ${it.name} sur le plan de travail pour livrer.`);
      }
      commit(r.state);
      selected = -1;
      renderAll();
      const client = game.content.characters[order.client];
      await showReward({ emoji: "📦", title: "Commande livrée !", text: `${client.name} adore le résultat.`, reward: r.reward });
      await game.give(r.reward);
      await game.notify({ type: "deliver" });
      view.refreshHud();
    });

    const timer = setInterval(renderEnergy, 1000);
    view.onLeave(() => {
      clearInterval(timer);
      drag?.ghost?.remove();
    });

    if (!merge.isValidMerge(game.save.merge, cfg)) commit(state);
    renderAll();
  },
};
