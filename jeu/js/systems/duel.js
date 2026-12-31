/* =======================================================================
   Duel de style au Palais des Défilés : trois thèmes, un jury, et la
   rivale en face. Logique pure, testée. Réglages dans data/minigames.json.

   Chaque manche : on choisit une tenue de SON dressing pour le thème.
   Le jury note comme pour une mission (0 à 3 étoiles, voir style.js),
   la rivale reçoit une note tirée au sort, et la meilleure note gagne.
   Les thèmes sont toujours choisis parmi ceux que le dressing de la
   joueuse permet de réussir : jamais de défi impossible.
   ======================================================================= */

import { scoreOutfit } from "./style.js";

/* Meilleure note possible sur ce thème avec ces tenues. */
export function bestScore(theme, outfits) {
  return outfits.reduce((best, o) => Math.max(best, scoreOutfit(theme, o)), 0);
}

/* Thèmes que l'on peut réussir (2 étoiles ou plus) avec ces tenues. */
export function playableThemes(themes, owned) {
  return themes.filter((t) => bestScore(t, owned) >= 2);
}

/* Tire les thèmes d'un duel : différents entre eux, tant qu'il y en a assez de jouables. */
export function pickThemes(themes, owned, count, rnd = Math.random) {
  const pool = playableThemes(themes, owned);
  const source = pool.length ? pool : themes;
  const rest = [...source];
  const picked = [];
  while (picked.length < count) {
    if (!rest.length) rest.push(...source);
    picked.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]);
  }
  return picked;
}

/* Note de la rivale : odds = probabilités d'obtenir 1, 2 ou 3 étoiles. */
export function rivalScore(odds, rnd = Math.random) {
  const r = rnd();
  let sum = 0;
  for (let i = 0; i < odds.length; i++) {
    sum += odds[i];
    if (r < sum) return i + 1;
  }
  return odds.length;
}

export function roundResult(mine, hers) {
  return mine > hers ? "win" : mine === hers ? "draw" : "lose";
}

/* Étoiles du duel : une manche gagnée vaut 1 point, une égalité un demi-point.
   2 points ou plus = duel remporté (2 ou 3 étoiles). */
export function duelStars(results) {
  const points = results.reduce((sum, r) => sum + (r === "win" ? 1 : r === "draw" ? 0.5 : 0), 0);
  const max = results.length;
  if (points >= max - 0.5) return 3;
  if (points > max / 2) return 2;
  if (points === max / 2) return 1;
  return 0;
}
