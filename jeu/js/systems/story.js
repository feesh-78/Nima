/* =======================================================================
   Histoire : une suite d'objectifs décrits dans data/story.json.
   Le jeu signale ce qui se passe (visite d'un lieu, mini-jeu réussi…)
   et ce module dit si l'objectif en cours est atteint. Logique pure.

   Types d'objectif :
   - visit      { place }                : entrer dans un lieu
   - minigame   { game, minStars }       : réussir un mini-jeu
   - mission    { mission, minStars }    : réussir une mission de style
   - own_style  { style }                : posséder une tenue de ce style
   - deliver    {}                       : livrer une commande à l'atelier
   - rank       { rank }                 : atteindre un grade
   - talk       { who }                  : parler à un habitant, en ville ou en
                                           entrant dans le lieu où il travaille
   - reach      { landmark }             : s'approcher d'un monument de la ville
   - beauty     {}                       : valider un nouveau look au salon
   - pickups    { count }                : ramasser des trésors en ville (comptés
                                           depuis le début de l'étape)
   - brand      {}                       : avoir créé sa marque
   - found      { count }                : avoir découvert ce nombre de lieux de la ville
   ======================================================================= */

export function currentStep(save, story) {
  return story.steps[save.story.step] || null;
}

/* event : { type, ... } ; ctx : { save, outfits, rankId, homes: { personnage: lieu } } */
export function goalMet(goal, event, ctx) {
  switch (goal.type) {
    case "visit":
      return event?.type === "visit" && event.place === goal.place;
    case "minigame":
      return event?.type === "minigame" && event.game === goal.game && event.stars >= (goal.minStars || 1);
    case "mission":
      return event?.type === "mission" && event.mission === goal.mission && event.stars >= (goal.minStars || 1);
    case "deliver":
      return event?.type === "deliver";
    case "talk":
      return (event?.type === "talk" && event.who === goal.who) ||
        (event?.type === "visit" && !!ctx.homes && ctx.homes[goal.who] === event.place);
    case "reach":
      return event?.type === "near" && event.landmark === goal.landmark;
    case "beauty":
      return event?.type === "beauty";
    case "pickups":
      return pickupsSince(ctx.save) >= goal.count;
    case "brand":
      return !!ctx.save.brand;
    case "found":
      return (ctx.save.explore?.found?.length || 0) >= goal.count;
    case "own_style":
      return ctx.outfits.some((o) => ctx.save.wardrobe.includes(o.id) && o.tags.includes(goal.style));
    case "rank":
      return ctx.rankId >= goal.rank;
    default:
      return false;
  }
}

/* Renvoie l'étape terminée par cet événement (ou null). Ne modifie rien. */
export function completedStep(save, story, event, ctx) {
  const step = currentStep(save, story);
  if (!step) return null;
  return goalMet(step.goal, event, ctx) ? step : null;
}

/* On note le nombre de trésors ramassés au début de chaque étape, pour compter « depuis l'étape ». */
export function advance(save) {
  return { ...save, story: { ...save.story, step: save.story.step + 1, mark: { pickups: save.explore?.total || 0 } } };
}

/* Trésors ramassés depuis le début de l'étape en cours. */
export function pickupsSince(save) {
  return Math.max(0, (save.explore?.total || 0) - (save.story.mark?.pickups || 0));
}

export function markIntroSeen(save) {
  return { ...save, story: { ...save.story, introSeen: true } };
}

/* Remplace {name} par le prénom de la joueuse. */
export function fillName(text, name) {
  return text.replaceAll("{name}", name);
}

/* Remplace {brand} par le nom de sa marque dans les répliques d'un dialogue. */
export function fillBrand(lines, brandName) {
  return lines.map((l) => (l.text?.includes("{brand}") ? { ...l, text: l.text.replaceAll("{brand}", brandName) } : l));
}
