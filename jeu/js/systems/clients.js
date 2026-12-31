/* =======================================================================
   « Conseil cliente » (boutique) : une cliente décrit une occasion, parfois
   une couleur, et son budget ; on lui propose une tenue de la réserve.
   Logique pure, testée. Réglages dans data/minigames.json (clients).

   La cliente ne nomme pas le style : elle parle d'une occasion (« un
   entretien d'embauche »), et c'est à la joueuse de deviner le style.
   Chaque refus explique pourquoi, pour que la note ne paraisse jamais arbitraire.
   ======================================================================= */

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/* Invente une cliente à partir d'une tenue du catalogue : il existe donc toujours une bonne réponse. */
export function makeClient(outfits, cfg, rnd = Math.random) {
  const target = pick(outfits, rnd);
  const style = pick(target.tags.filter((t) => cfg.occasions[t]), rnd);
  const color = rnd() < 0.6 ? pick(target.colors, rnd) : null;
  const budget = Math.max(50, Math.ceil((target.price + 10) / 10) * 10);
  return {
    name: pick(cfg.names, rnd),
    avatar: pick(cfg.avatars, rnd),
    style,
    occasion: pick(cfg.occasions[style], rnd),
    color,
    budget,
  };
}

/* Avis de la cliente sur une tenue : { style, color (null si elle n'a rien demandé), budget, perfect } */
export function judge(client, outfit) {
  const style = outfit.tags.includes(client.style);
  const color = client.color ? outfit.colors.includes(client.color) : null;
  const budget = outfit.price <= client.budget;
  return { style, color, budget, perfect: style && color !== false && budget };
}

/* Les tenues qui conviendraient parfaitement. */
export function solutions(client, outfits) {
  return outfits.filter((o) => judge(client, o).perfect);
}

/* Ce que dit la cliente après une proposition. names : { styles, colors } pour écrire en français. */
export function reaction(client, verdict, names) {
  if (verdict.perfect) return "C'est exactement ce qu'il me fallait. Je la prends !";
  const good = [];
  const bad = [];
  (verdict.style ? good : bad).push(verdict.style ? "le style est parfait" : `il me faut un look plus ${names.styles[client.style]} pour ${client.occasion}`);
  if (verdict.color !== null) (verdict.color ? good : bad).push(verdict.color ? "j'adore la couleur" : `je voulais du ${names.colors[client.color]}`);
  if (!verdict.budget) bad.push(`c'est au-dessus de mon budget de ${client.budget} pièces`);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  return good.length ? `${cap(good.join(" et "))}, mais ${bad.join(", et ")}.` : `${cap(bad.join(", et "))}.`;
}

/* Étoiles de la séance : toutes les clientes servies en peu de propositions. */
export function starsForSession(served, total, proposals, thresholds) {
  if (served < total) return served >= total - 1 ? 1 : 0;
  if (proposals <= thresholds.three) return 3;
  if (proposals <= thresholds.two) return 2;
  return 1;
}
