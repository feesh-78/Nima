/* =======================================================================
   Salon de beauté : coiffure, couleur des cheveux, maquillage, yeux.
   Les choix possibles et leurs prix sont dans data/beauty.json.
   Logique pure, testée.

   save.beauty = { hairStyle: "long", hairColor: "chatain", lips: "…", shadow: "…", eyes: "…" }
   Un choix absent vaut le premier de sa liste (l'apparence d'origine).
   ======================================================================= */

/* Les choix d'origine : le premier de chaque liste. */
export function defaults(cfg) {
  return Object.fromEntries(cfg.tabs.map((t) => [t.id, cfg.options[t.id][0].id]));
}

/* Les choix actuels de la joueuse (complétés par ceux d'origine). */
export function currentBeauty(save, cfg) {
  const base = defaults(cfg);
  const mine = save.beauty || {};
  for (const tab of cfg.tabs) {
    if (cfg.options[tab.id].some((o) => o.id === mine[tab.id])) base[tab.id] = mine[tab.id];
  }
  return base;
}

/* L'apparence 3D correspondant à des choix : { hairStyle, hair, hair2, lips, shadow, eyes, extras } */
export function lookOf(choice, cfg) {
  const look = { extras: {} };
  for (const tab of cfg.tabs) {
    const option = cfg.options[tab.id].find((o) => o.id === choice[tab.id]) || cfg.options[tab.id][0];
    const { extras, ...rest } = option.look;
    Object.assign(look, rest);
    Object.assign(look.extras, extras || {});
  }
  return look;
}

/* Prix pour passer de « from » à « to » : on ne paie que ce qui change. */
export function cost(from, to, cfg) {
  return cfg.tabs.reduce((sum, t) => sum + (from[t.id] !== to[t.id] ? cfg.prices[t.id] : 0), 0);
}

/* Combien de choix diffèrent de l'apparence d'origine. */
export function changes(choice, cfg) {
  const base = defaults(cfg);
  return cfg.tabs.filter((t) => choice[t.id] !== base[t.id]).length;
}

export function setBeauty(save, choice) {
  return { ...save, beauty: { ...choice } };
}
