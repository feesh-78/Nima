/* =======================================================================
   La marque de la joueuse (chapitre 5) : un nom, un emblème, une couleur.
   Choix possibles dans data/brand.json. Logique pure, testée.

   save.brand = null (pas encore créée) ou { name: "Maison Nima", emblem: "💎", color: "rose" }
   ======================================================================= */

export const MAX_BRAND_NAME = 18;

/* Nettoie un nom saisi : lettres, chiffres, espaces et quelques signes ; longueur limitée. */
export function cleanBrandName(text) {
  return String(text ?? "")
    .replace(/[^\p{L}\p{N} '&.\-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_BRAND_NAME)
    .trim();
}

/* Idées de noms à partir du prénom de la joueuse. */
export function suggestions(cfg, playerName) {
  return cfg.suggestions.map((s) => cleanBrandName(s.replaceAll("{name}", playerName))).filter(Boolean);
}

/* Fabrique une marque valide : ce qui manque ou n'existe pas est remplacé par le premier choix. */
export function makeBrand(cfg, { name, emblem, color } = {}, playerName = "Nini") {
  return {
    name: cleanBrandName(name) || suggestions(cfg, playerName)[0],
    emblem: cfg.emblems.includes(emblem) ? emblem : cfg.emblems[0],
    color: cfg.colors.some((c) => c.id === color) ? color : cfg.colors[0].id,
  };
}

export function isValidBrand(brand, cfg) {
  return !!brand && cleanBrandName(brand.name) === brand.name && brand.name.length > 0 &&
    cfg.emblems.includes(brand.emblem) && cfg.colors.some((c) => c.id === brand.color);
}

export function brandColor(brand, cfg) {
  return (cfg.colors.find((c) => c.id === brand?.color) || cfg.colors[0]).hex;
}

export function setBrand(save, brand) {
  return { ...save, brand: { ...brand } };
}
