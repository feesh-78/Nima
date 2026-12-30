/* Fin d'un mini-jeu : résultat, récompense, histoire. */

import { game } from "../../game.js";
import { recordGame } from "../../systems/save-format.js";
import { gameReward } from "../../systems/rewards.js";
import { showResult } from "../overlays.js";

/* Renvoie "again" (rejouer) ou "close". */
export async function finishGame(gameId, stars, { text, failText } = {}) {
  const cfg = game.content.minigames;
  const reward = gameReward(stars, cfg.rewards);
  game.update((s) => recordGame(s, gameId, stars));
  const choice = await showResult({ title: cfg[gameId].title, stars, reward, text, failText });
  if (stars > 0) await game.give(reward);
  await game.notify({ type: "minigame", game: gameId, stars });
  return choice;
}

export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Zone de jeu neuve à chaque partie : les écouteurs de la partie précédente disparaissent avec elle. */
export function gameRoot(view, className = "") {
  const root = document.createElement("div");
  root.className = `game-root ${className}`.trim();
  view.body.classList.remove("place-body--scroll");
  view.body.replaceChildren(root);
  return root;
}
