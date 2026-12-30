/* =======================================================================
   Atelier de couture : le jeu de fusion (façon Gossip Harbor).
   Logique pure : toutes les fonctions reçoivent l'état et en renvoient
   un nouveau. Les réglages viennent de data/minigames.json (« merge »).

   État : {
     cells: [niveau ou 0, …]   une case par emplacement du plateau
     energy, energyAt          énergie restante et heure du dernier calcul
     orders: [{ level, client }] les commandes en cours
     delivered                 nombre de commandes livrées
   }
   ======================================================================= */

const ORDER_SLOTS = 2;

export function maxLevel(cfg) {
  return cfg.chain.length;
}

/* avoid : niveau de l'autre commande en cours (on évite deux commandes identiques). */
function pickOrder(state, cfg, rankId, rnd, avoid = 0) {
  // Les commandes deviennent plus ambitieuses avec les livraisons et le grade.
  const base = 4 + Math.floor(state.delivered / 4) + Math.floor((rankId - 1) / 2);
  const top = Math.min(maxLevel(cfg), Math.max(4, base));
  const choices = [top - 1, top, top - 2].filter((l) => l >= 3 && l !== avoid);
  const level = rnd() < 0.6 ? choices[0] : choices[1] ?? choices[0];
  const client = cfg.clients[Math.floor(rnd() * cfg.clients.length)];
  return { level, client };
}

export function createMerge(cfg, now = Date.now(), rnd = Math.random) {
  const state = {
    cells: new Array(cfg.cols * cfg.rows).fill(0),
    energy: cfg.maxEnergy,
    energyAt: now,
    orders: [],
    delivered: 0,
  };
  // Quelques fournitures pour démarrer, et une première commande facile.
  state.cells[6] = 1;
  state.cells[7] = 1;
  state.cells[12] = 2;
  state.orders = [{ level: 3, client: cfg.clients[0] }, { level: 4, client: cfg.clients[2] }];
  return state;
}

/* Recharge l'énergie selon le temps écoulé (même app fermée). */
export function regenEnergy(state, cfg, now = Date.now()) {
  if (state.energy >= cfg.maxEnergy) return { ...state, energyAt: now };
  const step = cfg.energyEverySec * 1000;
  const gained = Math.floor((now - state.energyAt) / step);
  if (gained <= 0) return state;
  const energy = Math.min(cfg.maxEnergy, state.energy + gained);
  return { ...state, energy, energyAt: energy >= cfg.maxEnergy ? now : state.energyAt + gained * step };
}

/* Secondes avant le prochain point d'énergie (0 si l'énergie est pleine). */
export function nextEnergyIn(state, cfg, now = Date.now()) {
  if (state.energy >= cfg.maxEnergy) return 0;
  return Math.max(0, Math.ceil((state.energyAt + cfg.energyEverySec * 1000 - now) / 1000));
}

export function emptyCells(state) {
  return state.cells.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
}

/* Sort une fourniture du panier. Renvoie { state, index } ou { state, error }. */
export function spawn(state, cfg, rnd = Math.random) {
  if (state.energy <= 0) return { state, error: "energy" };
  const free = emptyCells(state);
  if (!free.length) return { state, error: "full" };
  const index = free[Math.floor(rnd() * free.length)];
  const cells = [...state.cells];
  cells[index] = rnd() < 0.85 ? 1 : 2;
  return { state: { ...state, cells, energy: state.energy - 1 }, index };
}

/* Déplace un objet. Sur un objet identique : fusion. Sur une case vide :
   déplacement. Sinon : les deux objets échangent leur place. */
export function moveItem(state, from, to, cfg) {
  const a = state.cells[from];
  const b = state.cells[to];
  if (from === to || !a) return { state, result: "none" };
  const cells = [...state.cells];
  if (a === b && a < maxLevel(cfg)) {
    cells[from] = 0;
    cells[to] = a + 1;
    return { state: { ...state, cells }, result: "merge", level: a + 1 };
  }
  cells[from] = b;
  cells[to] = a;
  return { state: { ...state, cells }, result: b ? "swap" : "move" };
}

export function canDeliver(state, orderIndex) {
  const order = state.orders[orderIndex];
  return !!order && state.cells.includes(order.level);
}

/* Livre une commande : l'objet quitte le plateau, une nouvelle commande arrive.
   Renvoie { state, reward: { coins, xp } } ou { state, error }. */
export function deliver(state, orderIndex, cfg, rankId = 1, rnd = Math.random) {
  if (!canDeliver(state, orderIndex)) return { state, error: "missing" };
  const order = state.orders[orderIndex];
  const cells = [...state.cells];
  cells[cells.indexOf(order.level)] = 0;
  let next = { ...state, cells, delivered: state.delivered + 1 };
  const orders = [...state.orders];
  const other = orders[1 - orderIndex]?.level || 0;
  orders[orderIndex] = pickOrder(next, cfg, rankId, rnd, other);
  next = { ...next, orders: orders.slice(0, ORDER_SLOTS) };
  return { state: next, reward: { coins: cfg.orderCoins[order.level], xp: cfg.orderXp[order.level] } };
}

/* Recharge toute l'énergie d'un coup (payée en paillettes par l'interface). */
export function refillEnergy(state, cfg, now = Date.now()) {
  return { ...state, energy: cfg.maxEnergy, energyAt: now };
}

/* Jette un objet (libère une case). */
export function discard(state, index) {
  if (!state.cells[index]) return state;
  const cells = [...state.cells];
  cells[index] = 0;
  return { ...state, cells };
}

/* Vérifie qu'un état lu dans une sauvegarde est utilisable. */
export function isValidMerge(state, cfg) {
  return !!state && Array.isArray(state.cells) && state.cells.length === cfg.cols * cfg.rows &&
    state.cells.every((v) => Number.isInteger(v) && v >= 0 && v <= maxLevel(cfg)) &&
    Number.isFinite(state.energy) && Array.isArray(state.orders) && state.orders.length > 0;
}
