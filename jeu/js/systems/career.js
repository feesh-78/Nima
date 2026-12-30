/* =======================================================================
   Carrière : les étoiles de style (xp) font monter en grade.
   Les grades sont décrits dans data/career.json. Logique pure.
   ======================================================================= */

/* Renvoie le grade actuel, le suivant et la progression (0 à 1) vers celui-ci. */
export function rankFor(xp, ranks) {
  let current = ranks[0];
  for (const r of ranks) if (xp >= r.xp) current = r;
  const next = ranks.find((r) => r.xp > current.xp) || null;
  const progress = next ? (xp - current.xp) / (next.xp - current.xp) : 1;
  return { rank: current, next, progress: Math.max(0, Math.min(1, progress)) };
}

export function isUnlocked(place, rankId) {
  return rankId >= (place.minRank || 1);
}
