/* Conseil cliente (boutique) : trois clientes à la suite. Chacune décrit une occasion,
   parfois une couleur, et son budget ; on lui propose une tenue de la réserve.
   Les règles sont dans js/systems/clients.js, les réglages dans data/minigames.json. */

import { game } from "../../game.js";
import { makeClient, judge, reaction, starsForSession } from "../../systems/clients.js";
import { buzz, wait, escapeHtml } from "../dom.js";
import { finishGame, gameRoot } from "./common.js";

export function playClients(view, onClose) {
  const cfg = game.content.minigames.clients;
  const { missions } = game.content;
  const outfits = game.content.outfits.filter((o) => !o.gift); // les tenues offertes par l'histoire ne se vendent pas
  const names = { styles: cfg.styleHints, colors: missions.colorNames };
  const styles = [...new Set(outfits.map((o) => o.style))];
  let alive = true;
  let index = 0;
  let served = 0;
  let proposals = 0;
  let client = null;
  let tries = 0;
  let rejected = new Set();
  let selected = null;
  let filter = null;
  let busy = false;

  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { alive = false; onClose(); });
  view.onLeave(() => { alive = false; });
  const root = gameRoot(view, "cl");
  root.innerHTML = `
    <div class="cl-client">
      <div class="cl-avatar" id="cl-avatar"></div>
      <div class="cl-bubble">
        <div class="cl-head"><b id="cl-name"></b><span id="cl-count"></span></div>
        <p id="cl-text"></p>
        <div class="cl-tries" id="cl-tries"></div>
      </div>
    </div>
    <div class="cl-filters" id="cl-filters"></div>
    <div class="cl-stock" id="cl-stock"></div>
    <button class="btn btn--primary cl-propose" id="cl-propose" disabled>Choisis une tenue dans la réserve</button>`;
  const $ = (sel) => root.querySelector(sel);

  const request = (c) => `Bonjour ! Je cherche une tenue pour ${c.occasion}.${c.color ? ` Si possible avec du ${names.colors[c.color]}.` : ""} J'ai ${c.budget} pièces.`;

  function renderStock() {
    $("#cl-filters").innerHTML = [null, ...styles].map((s) =>
      `<button class="cl-chip${filter === s ? " is-on" : ""}" data-style="${s ?? ""}">${s ?? "Tout"}</button>`).join("");
    $("#cl-stock").innerHTML = outfits.filter((o) => !filter || o.style === filter).map((o) => `
      <button class="cl-card${selected === o.id ? " is-selected" : ""}${rejected.has(o.id) ? " is-rejected" : ""}" data-outfit="${o.id}" ${rejected.has(o.id) ? "disabled" : ""}>
        <img src="${o.image}" alt="" loading="lazy" />
        <span class="cl-card-name">${escapeHtml(o.name)}</span>
        <span class="cl-card-price">💰 ${o.price}</span>
      </button>`).join("");
    const outfit = selected && game.outfit(selected);
    const btn = $("#cl-propose");
    btn.disabled = !outfit || busy;
    btn.textContent = outfit ? `Proposer « ${outfit.name} »` : "Choisis une tenue dans la réserve";
  }

  function renderClient(text) {
    $("#cl-avatar").textContent = client.avatar;
    $("#cl-name").textContent = client.name;
    $("#cl-count").textContent = `Cliente ${index + 1} / ${cfg.count}`;
    $("#cl-text").textContent = text;
    $("#cl-tries").innerHTML = Array.from({ length: cfg.tries }, (_, i) => `<i class="${i < tries ? "is-used" : ""}"></i>`).join("");
  }

  function nextClient() {
    const before = client;
    for (let i = 0; i < 8; i++) { // pas deux fois la même occasion de suite
      client = makeClient(outfits, cfg);
      if (!before || (client.occasion !== before.occasion && client.name !== before.name)) break;
    }
    tries = 0;
    rejected = new Set();
    selected = null;
    filter = null;
    busy = false;
    renderClient(request(client));
    renderStock();
    $("#cl-stock").scrollTop = 0;
  }

  async function end() {
    const stars = starsForSession(served, cfg.count, proposals, cfg.stars);
    const choice = await finishGame("clients", stars, {
      text: `${served} cliente${served > 1 ? "s" : ""} ravie${served > 1 ? "s" : ""} en ${proposals} proposition${proposals > 1 ? "s" : ""} !`,
      failText: "Les clientes sont reparties sans rien… Écoute bien l'occasion, la couleur et le budget, et retente : tu ne perds rien.",
    });
    view.refreshHud();
    if (choice === "again") playClients(view, onClose);
    else onClose();
  }

  async function propose() {
    const outfit = selected && game.outfit(selected);
    if (!outfit || busy) return;
    busy = true;
    tries += 1;
    proposals += 1;
    const verdict = judge(client, outfit);
    const out = !verdict.perfect && tries >= cfg.tries;
    const text = reaction(client, verdict, names) + (out ? " Je vais réfléchir… merci quand même !" : "");
    $(".cl-client").classList.toggle("is-happy", verdict.perfect);
    $(".cl-client").classList.toggle("is-unsure", !verdict.perfect);
    renderClient(text);
    buzz(verdict.perfect ? 30 : 10);
    if (verdict.perfect) served += 1;
    else rejected.add(outfit.id);
    selected = null;
    renderStock();
    if (!verdict.perfect && !out) {
      busy = false;
      renderStock();
      return;
    }
    await wait(verdict.perfect ? 1500 : 2300);
    if (!alive) return;
    $(".cl-client").classList.remove("is-happy", "is-unsure");
    index += 1;
    if (index >= cfg.count) await end();
    else nextClient();
  }

  root.addEventListener("click", (e) => {
    const chip = e.target.closest(".cl-chip");
    if (chip) {
      filter = chip.dataset.style || null;
      renderStock();
      return;
    }
    const card = e.target.closest(".cl-card");
    if (card && !card.disabled) {
      selected = card.dataset.outfit;
      buzz(6);
      renderStock();
      return;
    }
    if (e.target.closest("#cl-propose")) propose();
  });

  nextClient();
}
