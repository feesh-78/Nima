/* Le Grand tri vintage (friperie) : on aligne 3 pièces identiques ou plus
   pour remplir les objectifs du niveau avant la fin des coups.
   Les règles sont dans js/systems/match3.js, les niveaux dans data/minigames.json. */

import { game } from "../../game.js";
import { setGameField } from "../../systems/save-format.js";
import { createBoard, play, canSwap, areNeighbours, findMove, goalsDone, starsForLevel } from "../../systems/match3.js";
import { buzz, wait } from "../dom.js";
import { finishGame, gameRoot } from "./common.js";

export function currentLevel(save, cfg) {
  return Math.min(save.games.match3?.level || 0, cfg.levels.length - 1);
}

export function playMatch3(view, onClose) {
  const cfg = game.content.minigames.match3;
  const index = currentLevel(game.save, cfg);
  const level = cfg.levels[index];
  const size = { cols: cfg.cols, rows: cfg.rows, kinds: level.kinds || cfg.symbols.length };
  let board = createBoard(size);
  let movesLeft = level.moves;
  const collected = {};
  let selected = null;
  let busy = false;
  let alive = true;
  let hintTimer = null;

  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { alive = false; clearTimeout(hintTimer); onClose(); });
  view.onLeave(() => { alive = false; clearTimeout(hintTimer); });
  const root = gameRoot(view, "m3");
  root.innerHTML = `
    <div class="m3-top">
      <div class="m3-level">Niveau ${index + 1}</div>
      <div class="m3-goals" id="m3-goals"></div>
      <div class="m3-moves"><b id="m3-moves">${movesLeft}</b><span>coups</span></div>
    </div>
    <div class="fit-area"><div class="m3-board" id="m3-board" style="--cols:${size.cols};--rows:${size.rows}"></div></div>
    <p class="game-status" id="m3-tip">Glisse une pièce vers sa voisine pour en aligner 3. Aligne-en 4 pour vider toute une rangée !</p>`;
  const boardEl = root.querySelector("#m3-board");
  const els = new Map(); // id de case → élément

  const place = (el, index, rowOffset = 0) => {
    el.style.setProperty("--c", index % size.cols);
    el.style.setProperty("--r", Math.floor(index / size.cols) + rowOffset);
    el.dataset.index = index;
  };
  const addTile = (t, index, rowOffset = 0) => {
    const el = document.createElement("button");
    el.className = "m3-tile";
    el.textContent = cfg.symbols[t.kind];
    place(el, index, rowOffset);
    boardEl.appendChild(el);
    els.set(t.id, el);
    return el;
  };
  const renderGoals = () => {
    root.querySelector("#m3-goals").innerHTML = Object.entries(level.goals).map(([kind, n]) => {
      const left = Math.max(0, n - (collected[kind] || 0));
      return `<span class="m3-goal${left ? "" : " is-done"}">${cfg.symbols[kind]}<b>${left ? left : "✓"}</b></span>`;
    }).join("");
    root.querySelector("#m3-moves").textContent = movesLeft;
  };
  const armHint = () => {
    clearTimeout(hintTimer);
    boardEl.querySelectorAll(".is-hint").forEach((el) => el.classList.remove("is-hint"));
    hintTimer = setTimeout(() => {
      if (!alive || busy) return;
      const move = findMove(board, size.cols, size.rows);
      move?.forEach((i) => els.get(board[i].id)?.classList.add("is-hint"));
    }, 6000);
  };

  board.forEach((t, i) => addTile(t, i));
  renderGoals();
  armHint();

  async function end() {
    const done = goalsDone(level.goals, collected);
    const stars = starsForLevel(done, movesLeft, cfg.stars);
    if (done && index === currentLevel(game.save, cfg)) {
      game.update((s) => setGameField(s, "match3", { level: (s.games.match3?.level || 0) + 1 }));
    }
    const last = index >= cfg.levels.length - 1;
    const choice = await finishGame("match3", stars, {
      text: last ? `Niveau ${index + 1} réussi : la friperie est impeccable !` : `Niveau ${index + 1} réussi, avec ${movesLeft} coup${movesLeft > 1 ? "s" : ""} d'avance !`,
      failText: "Plus de coups ! Ce n'est pas grave : retente, tu ne perds rien.",
    });
    view.refreshHud();
    if (choice === "again") playMatch3(view, onClose);
    else onClose();
  }

  async function tryMove(a, b) {
    if (busy || !alive || a === b || !areNeighbours(size.cols, a, b)) return;
    busy = true;
    clearTimeout(hintTimer);
    boardEl.querySelectorAll(".is-hint, .is-selected").forEach((el) => el.classList.remove("is-hint", "is-selected"));
    selected = null;
    const elA = els.get(board[a].id);
    const elB = els.get(board[b].id);
    if (!canSwap(board, size.cols, size.rows, a, b)) {
      // échange impossible : les deux pièces font un aller-retour
      place(elA, b);
      place(elB, a);
      buzz(8);
      await wait(170);
      place(elA, a);
      place(elB, b);
      await wait(170);
      busy = false;
      armHint();
      return;
    }
    const result = play(board, size, a, b);
    place(elA, b);
    place(elB, a);
    movesLeft -= 1;
    await wait(180);
    for (const [n, step] of result.steps.entries()) {
      if (!alive) return;
      step.cleared.forEach((t) => els.get(t.id)?.classList.add("is-pop"));
      if (step.bonus) boardEl.classList.add("is-flash");
      buzz(step.bonus ? 28 : 10 + n * 4);
      await wait(190);
      boardEl.classList.remove("is-flash");
      step.cleared.forEach((t) => {
        els.get(t.id)?.remove();
        els.delete(t.id);
        collected[t.kind] = (collected[t.kind] || 0) + 1;
      });
      step.moved.forEach((m) => place(els.get(m.id), m.to));
      const fresh = step.spawned.map((s) => [addTile({ id: s.id, kind: s.kind }, s.to, -s.drop), s.to]);
      boardEl.getBoundingClientRect(); // force le navigateur à prendre en compte la position de départ
      fresh.forEach(([el, to]) => place(el, to));
      renderGoals();
      await wait(250);
    }
    board = result.board;
    if (result.reshuffled && alive) {
      // plus aucun coup possible : on remet des pièces neuves
      els.forEach((el) => el.remove());
      els.clear();
      board.forEach((t, i) => addTile(t, i));
      root.querySelector("#m3-tip").textContent = "Plus aucun coup possible : on remélange les portants !";
    }
    if (!alive) return;
    if (goalsDone(level.goals, collected) || movesLeft <= 0) {
      await wait(250);
      if (alive) await end();
      return;
    }
    busy = false;
    armHint();
  }

  // Toucher une pièce puis sa voisine, ou glisser la pièce dans une direction.
  let drag = null;
  boardEl.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".m3-tile");
    if (!el || busy) return;
    drag = { index: Number(el.dataset.index), x: e.clientX, y: e.clientY, moved: false };
  });
  boardEl.addEventListener("pointermove", (e) => {
    if (!drag || drag.moved || busy) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    drag.moved = true;
    const col = drag.index % size.cols;
    const row = Math.floor(drag.index / size.cols);
    let target = null;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0 && col < size.cols - 1) target = drag.index + 1;
      if (dx < 0 && col > 0) target = drag.index - 1;
    } else {
      if (dy > 0 && row < size.rows - 1) target = drag.index + size.cols;
      if (dy < 0 && row > 0) target = drag.index - size.cols;
    }
    if (target !== null) tryMove(drag.index, target);
  });
  boardEl.addEventListener("pointerup", () => {
    if (!drag) return;
    const { index: at, moved } = drag;
    drag = null;
    if (moved || busy) return;
    if (selected === null) {
      selected = at;
      els.get(board[at].id)?.classList.add("is-selected");
      return;
    }
    const from = selected;
    els.get(board[from].id)?.classList.remove("is-selected");
    selected = null;
    if (from === at) return;
    if (areNeighbours(size.cols, from, at)) tryMove(from, at);
    else {
      selected = at;
      els.get(board[at].id)?.classList.add("is-selected");
    }
  });
  boardEl.addEventListener("pointercancel", () => { drag = null; });
}
