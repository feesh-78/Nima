/* =======================================================================
   Fenêtres par-dessus le jeu : dialogues de l'histoire et popups
   (résultat d'un mini-jeu, promotion, objectifs, menu).
   Chaque fonction renvoie une promesse terminée à la fermeture.
   ======================================================================= */

import { $, escapeHtml, stars as starText, buzz } from "./dom.js";
import { fillName } from "../systems/story.js";

/* ---------- Dialogues ---------- */

/* lines : répliques de data/story.json ; characters : data/characters.json */
export function playDialogue(lines, characters, playerName) {
  const box = $("#dialogue");
  const queue = [...lines];
  return new Promise((resolve) => {
    let typing = null;
    let fullText = "";

    const finish = () => {
      box.hidden = true;
      box.onclick = null;
      resolve();
    };

    const showLine = (line) => {
      const who = characters[line.who] || characters.narrateur;
      const name = fillName(who.name || "", playerName);
      fullText = fillName(line.text, playerName);
      box.dataset.who = line.who;
      box.classList.toggle("is-narration", line.who === "narrateur");
      box.classList.toggle("is-player", line.who === "nima");
      $("#dialogue-portrait").hidden = !who.image;
      if (who.image) $("#dialogue-portrait").src = who.image;
      $("#dialogue-name").textContent = name;
      $("#dialogue-name").style.background = who.color;
      $("#dialogue-name").hidden = !name;
      const textEl = $("#dialogue-text");
      const choicesEl = $("#dialogue-choices");
      choicesEl.innerHTML = "";
      $("#dialogue-next").hidden = !!line.choices;

      // texte qui s'écrit lettre par lettre (un toucher l'affiche d'un coup)
      clearInterval(typing);
      let i = 0;
      textEl.textContent = "";
      typing = setInterval(() => {
        i += 2;
        textEl.textContent = fullText.slice(0, i);
        if (i >= fullText.length) endTyping();
      }, 22);

      function endTyping() {
        clearInterval(typing);
        typing = null;
        textEl.textContent = fullText;
        if (line.choices) {
          choicesEl.innerHTML = line.choices
            .map((c, idx) => `<button class="btn btn--ghost dialogue-choice" data-choice="${idx}">${escapeHtml(fillName(c.text, playerName))}</button>`)
            .join("");
        }
      }

      box.onclick = (e) => {
        const choice = e.target.closest("[data-choice]");
        if (choice) {
          buzz();
          queue.unshift(...(line.choices[Number(choice.dataset.choice)].reply || []));
          return next();
        }
        if (typing) return endTyping();
        if (line.choices) return; // il faut choisir une réponse
        next();
      };
    };

    const next = () => {
      const line = queue.shift();
      if (!line) return finish();
      showLine(line);
    };

    box.hidden = false;
    next();
  });
}

/* ---------- Popups ---------- */

/* Popup générique : { emoji, image, title, html, buttons: [{ label, value, primary }] }.
   Renvoie la « value » du bouton choisi (null si fermée autrement). */
export function showModal({ emoji, image, title, html = "", buttons = [{ label: "OK", value: true, primary: true }], className = "" }) {
  const modal = $("#modal");
  return new Promise((resolve) => {
    $("#modal-card").className = `modal-card ${className}`;
    $("#modal-card").innerHTML = `
      ${image ? `<img class="modal-image" src="${image}" alt="" />` : ""}
      ${emoji ? `<div class="modal-emoji">${emoji}</div>` : ""}
      ${title ? `<h2 class="modal-title">${escapeHtml(title)}</h2>` : ""}
      <div class="modal-body">${html}</div>
      <div class="modal-actions">
        ${buttons.map((b, i) => `<button class="btn ${b.primary ? "btn--primary" : "btn--ghost"}" data-modal="${i}">${escapeHtml(b.label)}</button>`).join("")}
      </div>`;
    modal.hidden = false;
    modal.onclick = (e) => {
      const btn = e.target.closest("[data-modal]");
      if (!btn) return;
      modal.hidden = true;
      modal.onclick = null;
      resolve(buttons[Number(btn.dataset.modal)].value);
    };
  });
}

function rewardChips(reward) {
  const chips = [];
  if (reward?.coins) chips.push(`<span class="chip">💰 +${reward.coins}</span>`);
  if (reward?.sparkles) chips.push(`<span class="chip">💎 +${reward.sparkles}</span>`);
  if (reward?.xp) chips.push(`<span class="chip">⭐ +${reward.xp}</span>`);
  if (reward?.outfits?.length) chips.push(`<span class="chip">👗 +${reward.outfits.length} tenue${reward.outfits.length > 1 ? "s" : ""}</span>`);
  return chips.length ? `<div class="reward-row">${chips.join("")}</div>` : "";
}

/* Résultat d'un mini-jeu ou d'une mission. Renvoie "again" ou "close". */
export function showResult({ title, stars, reward, text, failText, canRetry = true }) {
  const won = stars > 0;
  buzz(won ? 30 : 10);
  return showModal({
    className: won ? "is-win" : "is-fail",
    emoji: won ? "🎉" : "💪",
    title: won ? title || "Bravo !" : "Presque !",
    html: `
      <div class="result-stars">${starText(stars)}</div>
      <p>${escapeHtml(won ? text || "" : failText || "Ce n'est pas grave : tu peux retenter autant que tu veux, tu ne perds rien.")}</p>
      ${won ? rewardChips(reward) : ""}`,
    buttons: [
      ...(canRetry ? [{ label: won ? "Rejouer" : "Retenter", value: "again", primary: !won }] : []),
      { label: won ? "Super !" : "Plus tard", value: "close", primary: won },
    ],
  });
}

export function showReward({ emoji = "🎁", title, text = "", reward }) {
  buzz(30);
  return showModal({ className: "is-win", emoji, title, html: `<p>${escapeHtml(text)}</p>${rewardChips(reward)}` });
}
