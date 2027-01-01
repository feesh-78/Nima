/* =======================================================================
   Succès : de petits objectifs à long terme (data/achievements.json).
   Chaque succès regarde une valeur de la partie et la compare à un but.
   Logique pure, testée.

   Types (champ check.type) :
   - story      : nombre de chapitres terminés
   - rank       : grade atteint
   - outfits    : tenues possédées
   - gameStars  : meilleur score en étoiles à un mini-jeu (check.game)
   - gameLevel  : niveau atteint dans un mini-jeu à niveaux (check.game)
   - friends    : nombre d'habitants au palier check.level ou plus
   - found      : lieux découverts en ville
   - pickups    : trésors ramassés en tout
   - beauty     : éléments du look changés au salon
   - furniture  : meubles possédés
   - brand      : 1 si la marque est créée
   - coins      : pièces en poche
   - estates    : logements achetés
   - tenants    : locataires logés (partis ou encore là)
   - rent       : loyers encaissés en tout
   ======================================================================= */

import { levelFor, affinity } from "./friends.js";
import { currentBeauty, changes } from "./beauty.js";

/* ctx : { story, friends, beauty, rankId } (contenus du jeu et grade actuel) */
export function valueOf(check, save, ctx) {
  switch (check.type) {
    case "story": {
      const chapters = [...new Set(ctx.story.steps.map((s) => s.chapter))];
      return chapters.filter((ch) => ctx.story.steps.every((s, i) => s.chapter !== ch || i < save.story.step)).length;
    }
    case "rank":
      return ctx.rankId;
    case "outfits":
      return save.wardrobe.length;
    case "gameStars":
      return save.games[check.game]?.best || 0;
    case "gameLevel":
      return save.games[check.game]?.level || 0;
    case "friends":
      return Object.keys(ctx.friends.people).filter((id) => levelFor(affinity(save, id), ctx.friends.levels) >= check.level).length;
    case "found":
      return save.explore?.found?.length || 0;
    case "pickups":
      return save.explore?.total || 0;
    case "beauty":
      return changes(currentBeauty(save, ctx.beauty), ctx.beauty);
    case "furniture":
      return save.home?.owned?.length || 0;
    case "brand":
      return save.brand ? 1 : 0;
    case "coins":
      return save.wallet.coins;
    case "estates":
      return Object.keys(save.estate?.units || {}).length;
    case "tenants":
      return (save.estate?.tenants || 0) + Object.values(save.estate?.units || {}).filter((u) => u.tenant).length;
    case "rent":
      return save.estate?.rent || 0;
    default:
      return 0;
  }
}

/* Où en est un succès : { value, goal, ratio, done, claimed } */
export function progressOf(achievement, save, ctx) {
  const goal = achievement.check.goal;
  const value = Math.min(goal, valueOf(achievement.check, save, ctx));
  return { value, goal, ratio: value / goal, done: value >= goal, claimed: (save.achievements || []).includes(achievement.id) };
}

/* Succès atteints mais pas encore débloqués. */
export function newlyDone(list, save, ctx) {
  return list.filter((a) => {
    const p = progressOf(a, save, ctx);
    return p.done && !p.claimed;
  });
}

export function claim(save, id) {
  if ((save.achievements || []).includes(id)) return save;
  return { ...save, achievements: [...(save.achievements || []), id] };
}
