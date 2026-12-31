/* =======================================================================
   Exploration de la grande ville. Logique pure, testée.

   save.explore = { found: ["phare", ...], day: "2027-01-02", picked: [12, 40], total: 57 }
   - found  : monuments déjà découverts (data/city.json : landmarks) ;
   - picked : trésors ramassés aujourd'hui (numéros dans city.pickups).
   Chaque jour, une partie des emplacements possibles reçoit un trésor.
   Rien ne se perd : un trésor non ramassé est simplement remplacé le lendemain.
   ======================================================================= */

import { cellOf, isFree, nearestFree } from "./pathfinding.js";

export const PICKUPS_PER_DAY = 28;
export const REWARDS = {
  coin: { coins: 5 },
  sparkle: { sparkles: 1 },
  landmark: { coins: 25, xp: 1 },
  allLandmarks: { coins: 200, sparkles: 5 },
};

/* Cases que l'on peut atteindre à pied depuis un point de départ. */
export function reachableCells(grid, from) {
  const seen = new Uint8Array(grid.cols * grid.rows);
  const start = nearestFree(grid, from.cx, from.cy);
  if (!start) return seen;
  const queue = [start.cy * grid.cols + start.cx];
  seen[queue[0]] = 1;
  while (queue.length) {
    const i = queue.pop();
    const cx = i % grid.cols;
    const cy = Math.floor(i / grid.cols);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isFree(grid, nx, ny)) continue;
      const j = ny * grid.cols + nx;
      if (seen[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return seen;
}

/* Emplacements de trésors utilisables : sur une case libre, et que l'on peut rejoindre. */
export function validPickups(city, grid) {
  const spawn = cellOf(grid, city.spawn.x, city.spawn.y);
  const reach = reachableCells(grid, spawn);
  return (city.pickups || [])
    .map(([x, y], id) => ({ id, x, y }))
    .filter((p) => {
      const c = cellOf(grid, p.x, p.y);
      return isFree(grid, c.cx, c.cy) && reach[c.cy * grid.cols + c.cx] === 1;
    });
}

/* Hasard stable pour une journée : même jour = mêmes trésors. */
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

/* Les trésors du jour : [{ id, x, y, kind: "coin" | "sparkle" }] */
export function dailyPickups(spots, day, count = PICKUPS_PER_DAY) {
  const rnd = seeded(`tresors-${day}`);
  const rest = [...spots];
  const picked = [];
  while (picked.length < count && rest.length) {
    const spot = rest.splice(Math.floor(rnd() * rest.length), 1)[0];
    picked.push({ ...spot, kind: rnd() < 0.14 ? "sparkle" : "coin" });
  }
  return picked;
}

const today = (save, day) => (save.explore?.day === day ? save.explore.picked : []);

/* Ceux qu'il reste à ramasser aujourd'hui. */
export function pickupsLeft(save, spots, day, count = PICKUPS_PER_DAY) {
  const taken = new Set(today(save, day));
  return dailyPickups(spots, day, count).filter((p) => !taken.has(p.id));
}

/* Ramasse un trésor. Renvoie la partie inchangée s'il était déjà pris. */
export function collect(save, id, day) {
  const taken = today(save, day);
  if (taken.includes(id)) return save;
  return { ...save, explore: { found: save.explore?.found || [], day, picked: [...taken, id], total: (save.explore?.total || 0) + 1 } };
}

export function isFound(save, id) {
  return (save.explore?.found || []).includes(id);
}

/* Découvre un monument. Renvoie la partie inchangée s'il était déjà connu. */
export function discover(save, id) {
  if (isFound(save, id)) return save;
  const explore = save.explore || { found: [], day: null, picked: [], total: 0 };
  return { ...save, explore: { ...explore, found: [...explore.found, id] } };
}
