/* Barèmes des mini-jeux (seuils dans data/minigames.json). Logique pure. */

/* Plus le score est haut, mieux c'est (shooting, rush). 0 = raté. */
export function starsForScore(score, t) {
  if (score >= t.three) return 3;
  if (score >= t.two) return 2;
  if (score >= t.one) return 1;
  return 0;
}

/* Moins il y a de coups, mieux c'est (memory). Toujours au moins 1 étoile une fois fini… si on reste sous la limite. */
export function starsForMoves(moves, t) {
  if (moves <= t.three) return 3;
  if (moves <= t.two) return 2;
  if (moves <= t.one) return 1;
  return 0;
}

export function gameReward(stars, rewards) {
  return { coins: rewards.coins[stars] || 0, xp: rewards.xp[stars] || 0 };
}
