/* =======================================================================
   Relations avec les habitants (data/friends.json). Logique pure, testée.

   save.friends = { ines: { pts: 3, day: "2027-01-02" }, ... }
   - pts : points d'affinité ; day : dernier jour où l'on a discuté.
   - On gagne 1 point en discutant (une fois par jour et par personne)
     et 1 point en réussissant une mission pour cette personne.
   - Les paliers (levels) débloquent un titre, une petite scène et un cadeau.
   On ne perd jamais de points : ne pas venir un jour n'enlève rien.
   ======================================================================= */

export function affinity(save, id) {
  return save.friends?.[id]?.pts || 0;
}

/* Palier atteint avec ce nombre de points (0 = le premier). */
export function levelFor(pts, levels) {
  let level = 0;
  for (let i = 0; i < levels.length; i++) if (pts >= levels[i]) level = i;
  return level;
}

export function chattedToday(save, id, today) {
  return save.friends?.[id]?.day === today;
}

export function addAffinity(save, id, n = 1) {
  const prev = save.friends?.[id] || { pts: 0, day: null };
  return { ...save, friends: { ...save.friends, [id]: { ...prev, pts: prev.pts + n } } };
}

/* Discuter : +1 point la première fois de la journée. Renvoie { save, gained }. */
export function chat(save, id, today) {
  if (chattedToday(save, id, today)) return { save, gained: false };
  const next = addAffinity(save, id, 1);
  return { save: { ...next, friends: { ...next.friends, [id]: { ...next.friends[id], day: today } } }, gained: true };
}

/* Où en est-on avec cette personne ? { pts, level, next (points du palier suivant ou null), ratio (0 à 1) } */
export function progress(save, id, levels) {
  const pts = affinity(save, id);
  const level = levelFor(pts, levels);
  const next = levels[level + 1] ?? null;
  const ratio = next === null ? 1 : (pts - levels[level]) / (next - levels[level]);
  return { pts, level, next, ratio };
}
