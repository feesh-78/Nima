/* =======================================================================
   Missions de style : note une tenue par rapport à un thème.
   Les missions sont décrites dans data/missions.json. Logique pure.

   Notation (0 = raté, on peut retenter sans rien perdre) :
   - le style demandé rapporte 2 points, un style « proche » 1 point ;
   - la couleur demandée (si la mission en demande une) rapporte 1 point ;
   - sans couleur demandée, le bon style vaut directement 3 étoiles
     et un style proche 2 étoiles.
   ======================================================================= */

export function scoreOutfit(mission, outfit) {
  const has = (list) => (list || []).some((tag) => outfit.tags.includes(tag));
  const style = has(mission.styles) ? 2 : has(mission.okStyles) ? 1 : 0;
  if (style === 0) return 0;
  if (!mission.color) return style + 1;
  return style + (outfit.colors.includes(mission.color) ? 1 : 0);
}

/* Pièces gagnées : proportionnelles aux étoiles (barème dans missions.json). */
export function missionCoins(mission, stars, rewards) {
  return Math.round(mission.coins * (rewards.coinsPerStar[stars] || 0));
}

/* Petit générateur pseudo-aléatoire stable à partir d'un texte (même jour = même tirage). */
function seeded(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Les missions du jour : les mêmes toute la journée, différentes le lendemain. */
export function dailyMissions(missions, day, rankId, count = 3) {
  const pool = missions.filter((m) => !m.story && rankId >= (m.minRank || 1));
  const rnd = seeded(day);
  const picked = [];
  const rest = [...pool];
  while (picked.length < count && rest.length) {
    picked.push(rest.splice(Math.floor(rnd() * rest.length), 1)[0]);
  }
  return picked;
}

/* Phrase d'aide affichée quand la tenue ne correspond pas. */
export function missionHint(mission, names) {
  const styles = mission.styles.map((s) => names.styleNames[s] || s);
  const text = styles.length > 2 ? "presque tous les styles" : styles.join(" ou ");
  return mission.color
    ? `Style attendu : ${text}, avec du ${names.colorNames[mission.color] || mission.color}.`
    : `Style attendu : ${text}.`;
}
