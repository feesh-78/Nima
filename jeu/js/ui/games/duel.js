/* Duel de style au Palais des Défilés : trois thèmes, on choisit une tenue de son dressing,
   le jury note, et Victoire en face reçoit sa note. Règles : js/systems/duel.js. */

import { game } from "../../game.js";
import { scoreOutfit, missionHint } from "../../systems/style.js";
import { pickThemes, rivalScore, roundResult, duelStars } from "../../systems/duel.js";
import { buzz, wait, escapeHtml, stars as starText } from "../dom.js";
import { finishGame, gameRoot } from "./common.js";

const pickLine = (list) => list[Math.floor(Math.random() * list.length)];

export function playDuel(view, onClose) {
  const cfg = game.content.minigames.duel;
  const { missions, characters } = game.content;
  const rival = characters[cfg.rival];
  const owned = game.content.outfits.filter((o) => game.save.wardrobe.includes(o.id));
  const themes = pickThemes(cfg.themes, owned, cfg.rounds);
  const results = [];
  let round = 0;
  let selected = null;
  let busy = false;
  let alive = true;

  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { alive = false; onClose(); });
  view.onLeave(() => { alive = false; });
  const root = gameRoot(view, "duel");
  root.innerHTML = `
    <div class="duel-score" id="duel-score"></div>
    <div class="duel-theme" id="duel-theme"></div>
    <div class="duel-stage" id="duel-stage"></div>
    <div class="duel-wardrobe" id="duel-wardrobe"></div>
    <button class="btn btn--primary duel-go" id="duel-go" disabled>Choisis ta tenue</button>`;
  const $ = (sel) => root.querySelector(sel);

  const themeText = (t) => missionHint(t, missions).replace("Style attendu : ", "");

  function renderScore() {
    $("#duel-score").innerHTML = Array.from({ length: cfg.rounds }, (_, i) => {
      const r = results[i];
      return `<i class="${r ? `is-${r}` : i === round ? "is-current" : ""}">${r === "win" ? "✓" : r === "lose" ? "✗" : r === "draw" ? "=" : i + 1}</i>`;
    }).join("");
  }

  function renderRound() {
    const t = themes[round];
    selected = null;
    busy = false;
    renderScore();
    $("#duel-theme").innerHTML = `
      <span class="duel-theme-emoji">${t.emoji}</span>
      <div><b>Manche ${round + 1} · ${escapeHtml(t.title)}</b><span>Le jury attend : ${escapeHtml(themeText(t))}</span></div>`;
    $("#duel-stage").innerHTML = `
      <div class="duel-side duel-me"><div class="duel-spot"></div><div class="duel-placeholder">?</div><span class="duel-name">${escapeHtml(game.save.player.name)}</span></div>
      <div class="duel-vs">VS</div>
      <div class="duel-side duel-her"><div class="duel-spot"></div><img class="duel-portrait" src="${rival.image}" alt="" /><span class="duel-name">${escapeHtml(rival.name)}</span></div>`;
    renderWardrobe();
  }

  function renderWardrobe() {
    $("#duel-wardrobe").hidden = false;
    $("#duel-wardrobe").innerHTML = owned.map((o) => `
      <button class="cl-card${selected === o.id ? " is-selected" : ""}" data-outfit="${o.id}">
        <img src="${o.image}" alt="" loading="lazy" />
        <span class="cl-card-name">${escapeHtml(o.name)}</span>
      </button>`).join("");
    const outfit = selected && game.outfit(selected);
    const btn = $("#duel-go");
    btn.hidden = false;
    btn.disabled = !outfit;
    btn.textContent = outfit ? `Défiler en « ${outfit.name} »` : "Choisis ta tenue";
    if (outfit) {
      $(".duel-me").innerHTML = `<div class="duel-spot"></div><img class="duel-outfit" src="${outfit.image}" alt="" /><span class="duel-name">${escapeHtml(game.save.player.name)}</span>`;
    }
  }

  async function walk() {
    const outfit = selected && game.outfit(selected);
    if (!outfit || busy) return;
    busy = true;
    const t = themes[round];
    const mine = scoreOutfit(t, outfit);
    const hers = rivalScore(cfg.rivalOdds);
    const result = roundResult(mine, hers);
    $("#duel-wardrobe").hidden = true;
    $("#duel-go").hidden = true;
    const stage = $("#duel-stage");
    stage.classList.add("is-show");
    buzz(12);
    await wait(900);
    if (!alive) return;
    stage.querySelector(".duel-me").insertAdjacentHTML("beforeend", `<div class="duel-note">${starText(mine)}</div>`);
    buzz(mine === 3 ? 30 : 10);
    await wait(700);
    if (!alive) return;
    stage.querySelector(".duel-her").insertAdjacentHTML("beforeend", `<div class="duel-note">${starText(hers)}</div>`);
    await wait(500);
    if (!alive) return;
    results.push(result);
    renderScore();
    const why = mine === 3 ? "Tenue parfaite pour ce thème !" : mine === 0 ? `Hors sujet… ${missionHint(t, missions)}` : `Presque ! ${missionHint(t, missions)}`;
    const headline = result === "win" ? "Manche gagnée !" : result === "draw" ? "Égalité !" : "Manche pour Victoire…";
    const last = round >= cfg.rounds - 1;
    stage.insertAdjacentHTML("afterend", `
      <div class="duel-verdict is-${result}" id="duel-verdict">
        <b>${headline}</b>
        <p>${escapeHtml(why)}</p>
        <p class="duel-quote">${escapeHtml(rival.name)} : « ${escapeHtml(pickLine(cfg.rivalLines[result === "win" ? "lose" : result === "lose" ? "win" : "draw"]))} »</p>
        <button class="btn btn--primary" id="duel-next">${last ? "Voir le résultat" : "Manche suivante"}</button>
      </div>`);
  }

  async function next() {
    $("#duel-verdict")?.remove();
    $("#duel-stage").classList.remove("is-show");
    round += 1;
    if (round < cfg.rounds) {
      renderRound();
      return;
    }
    const stars = duelStars(results);
    const wins = results.filter((r) => r === "win").length;
    const choice = await finishGame("duel", stars, {
      text: `Tu remportes le duel, ${wins} manche${wins > 1 ? "s" : ""} gagnée${wins > 1 ? "s" : ""} sur ${cfg.rounds} !`,
      failText: "Victoire garde le podium cette fois. Relis bien le thème de chaque manche et retente : tu ne perds rien.",
    });
    view.refreshHud();
    if (choice === "again") playDuel(view, onClose);
    else onClose();
  }

  root.addEventListener("click", (e) => {
    const card = e.target.closest(".cl-card");
    if (card && !busy) {
      selected = card.dataset.outfit;
      buzz(6);
      renderWardrobe();
      return;
    }
    if (e.target.closest("#duel-go")) walk();
    if (e.target.closest("#duel-next")) next();
  });

  renderRound();
}
