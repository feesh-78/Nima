/* =======================================================================
   La déco de l'appartement : une pièce sur grille, des meubles à placer.
   Logique pure. Les meubles, murs et sols sont dans data/home.json.

   État (dans la sauvegarde) : {
     wall, floor                  style du mur et du sol
     walls: [...], floors: [...]  styles possédés
     owned: [...]                 meubles possédés (un exemplaire de chacun)
     placed: [{ item, x, y, flip }] meubles posés dans la pièce
   }
   Les tapis (flat) se glissent sous les autres meubles.
   ======================================================================= */

export function createHome(cfg) {
  const { starter } = cfg;
  return {
    wall: starter.wall,
    floor: starter.floor,
    walls: [starter.wall],
    floors: [starter.floor],
    owned: starter.placed.map((p) => p.item),
    placed: starter.placed.map((p) => ({ ...p })),
  };
}

export function furnitureDef(cfg, id) {
  return cfg.furniture.find((f) => f.id === id) || null;
}

export function isValidHome(home, cfg) {
  return !!home && Array.isArray(home.owned) && Array.isArray(home.placed) &&
    Array.isArray(home.walls) && Array.isArray(home.floors) &&
    home.placed.every((p) => furnitureDef(cfg, p.item) && Number.isInteger(p.x) && Number.isInteger(p.y));
}

/* Meubles possédés mais rangés (pas dans la pièce). */
export function stored(home) {
  const inRoom = new Set(home.placed.map((p) => p.item));
  return home.owned.filter((id) => !inRoom.has(id));
}

function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/* Peut-on poser ce meuble ici ? (ignore : index du meuble qu'on déplace) */
export function canPlace(home, cfg, itemId, x, y, ignore = -1) {
  const def = furnitureDef(cfg, itemId);
  if (!def) return false;
  if (x < 0 || y < 0 || x + def.w > cfg.room.cols || y + def.h > cfg.room.rows) return false;
  const box = { x, y, w: def.w, h: def.h };
  return home.placed.every((p, i) => {
    if (i === ignore) return true;
    const other = furnitureDef(cfg, p.item);
    if (!!other.flat !== !!def.flat) return true; // un tapis ne gêne pas un meuble
    return !overlaps(box, { x: p.x, y: p.y, w: other.w, h: other.h });
  });
}

/* Première place libre pour un meuble (de haut en bas), ou null. */
export function findSpot(home, cfg, itemId) {
  for (let y = 0; y < cfg.room.rows; y++) {
    for (let x = 0; x < cfg.room.cols; x++) {
      if (canPlace(home, cfg, itemId, x, y)) return { x, y };
    }
  }
  return null;
}

/* Sort un meuble du rangement et le pose. Renvoie { home, index } ou { home, error }. */
export function placeItem(home, cfg, itemId) {
  if (!home.owned.includes(itemId)) return { home, error: "not-owned" };
  if (home.placed.some((p) => p.item === itemId)) return { home, error: "already" };
  const spot = findSpot(home, cfg, itemId);
  if (!spot) return { home, error: "full" };
  const placed = [...home.placed, { item: itemId, x: spot.x, y: spot.y, flip: false }];
  return { home: { ...home, placed }, index: placed.length - 1 };
}

export function moveItem(home, cfg, index, x, y) {
  const p = home.placed[index];
  if (!p || !canPlace(home, cfg, p.item, x, y, index)) return { home, error: "blocked" };
  const placed = home.placed.map((q, i) => (i === index ? { ...q, x, y } : q));
  return { home: { ...home, placed } };
}

export function flipItem(home, index) {
  const placed = home.placed.map((q, i) => (i === index ? { ...q, flip: !q.flip } : q));
  return { ...home, placed };
}

export function storeItem(home, index) {
  return { ...home, placed: home.placed.filter((_, i) => i !== index) };
}

export function addFurniture(home, itemId) {
  return home.owned.includes(itemId) ? home : { ...home, owned: [...home.owned, itemId] };
}

/* kind : "wall" ou "floor". Ajoute le style s'il est nouveau, puis l'applique. */
export function applyStyle(home, kind, id) {
  const list = kind === "wall" ? "walls" : "floors";
  return { ...home, [kind]: id, [list]: home[list].includes(id) ? home[list] : [...home[list], id] };
}
