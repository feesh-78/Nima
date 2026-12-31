/* =======================================================================
   Déplacements dans la ville : grille de cases libres ou bloquées, et
   recherche du plus court chemin (A*). Logique pure.
   ======================================================================= */

/* Zone au sol occupée par un bâtiment ou un décor (rectangle en pixels). */
export function footprint(item, ratio = 0.42) {
  const w = item.width * 0.86;
  const h = (item.footprintHeight ?? item.width * ratio);
  return { x: item.x - w / 2, y: item.y - h, w, h };
}

export function buildGrid(city) {
  const { width, height, tile } = city.world;
  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const blocked = new Uint8Array(cols * rows);
  const block = (r) => {
    const x1 = Math.max(0, Math.floor(r.x / tile));
    const x2 = Math.min(cols - 1, Math.floor((r.x + r.w - 1) / tile));
    const y1 = Math.max(0, Math.floor(r.y / tile));
    const y2 = Math.min(rows - 1, Math.floor((r.y + r.h - 1) / tile));
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) blocked[y * cols + x] = 1;
  };
  city.places.forEach((p) => block(footprint(p)));
  city.decor.filter((d) => d.solid).forEach((d) => block(footprint(d, 0.3)));
  // les arbres : un petit obstacle rond autour du tronc
  (city.trees || []).forEach((t) => block({ x: t.x - 16, y: t.y - 22, w: 32, h: 28 }));
  // immeubles du décor (repérés par le milieu de leur façade sud) et monuments
  (city.buildings || []).forEach((b) => block({ x: b.x - b.w / 2, y: b.y - b.d, w: b.w, h: b.d }));
  (city.landmarks || []).filter((l) => l.solid !== false).forEach((l) => block(footprint(l)));
  // zones interdites (lac, mer), puis passages posés dessus (jetée, ponton)
  (city.blocked || []).forEach(block);
  for (const r of city.walkways || []) {
    const x1 = Math.max(0, Math.ceil(r.x / tile));
    const x2 = Math.min(cols - 1, Math.floor((r.x + r.w) / tile) - 1);
    const y1 = Math.max(0, Math.floor(r.y / tile));
    const y2 = Math.min(rows - 1, Math.floor((r.y + r.h) / tile) - 1);
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) blocked[y * cols + x] = 0;
  }
  return { cols, rows, tile, blocked };
}

export function cellOf(grid, x, y) {
  return {
    cx: Math.max(0, Math.min(grid.cols - 1, Math.floor(x / grid.tile))),
    cy: Math.max(0, Math.min(grid.rows - 1, Math.floor(y / grid.tile))),
  };
}

export function isFree(grid, cx, cy) {
  return cx >= 0 && cy >= 0 && cx < grid.cols && cy < grid.rows && !grid.blocked[cy * grid.cols + cx];
}

/* Case libre la plus proche d'une case (elle-même si elle est libre). */
export function nearestFree(grid, cx, cy) {
  if (isFree(grid, cx, cy)) return { cx, cy };
  for (let radius = 1; radius < Math.max(grid.cols, grid.rows); radius++) {
    let best = null;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        if (!isFree(grid, cx + dx, cy + dy)) continue;
        const d = dx * dx + dy * dy;
        if (!best || d < best.d) best = { cx: cx + dx, cy: cy + dy, d };
      }
    }
    if (best) return { cx: best.cx, cy: best.cy };
  }
  return null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/* Plus court chemin entre deux cases libres : liste de cases, ou null. */
export function findPath(grid, from, to) {
  const { cols, rows } = grid;
  const start = from.cy * cols + from.cx;
  const goal = to.cy * cols + to.cx;
  if (start === goal) return [from];
  const g = new Float32Array(cols * rows).fill(Infinity);
  const parent = new Int32Array(cols * rows).fill(-1);
  const closed = new Uint8Array(cols * rows);
  const open = [start];
  g[start] = 0;
  const h = (i) => {
    const dx = Math.abs((i % cols) - to.cx);
    const dy = Math.abs(Math.floor(i / cols) - to.cy);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (g[open[i]] + h(open[i]) < g[open[bi]] + h(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    closed[cur] = 1;
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isFree(grid, nx, ny)) continue;
      // pas de diagonale qui « coupe » le coin d'un bâtiment
      if (dx && dy && (!isFree(grid, cx + dx, cy) || !isFree(grid, cx, cy + dy))) continue;
      const n = ny * cols + nx;
      if (closed[n]) continue;
      const cost = g[cur] + (dx && dy ? 1.41 : 1);
      if (cost < g[n]) {
        g[n] = cost;
        parent[n] = cur;
        if (!open.includes(n)) open.push(n);
      }
    }
  }
  if (parent[goal] === -1) return null;
  const path = [];
  for (let i = goal; i !== -1; i = parent[i]) path.push({ cx: i % cols, cy: Math.floor(i / cols) });
  return path.reverse();
}

/* Chemin en pixels (centres des cases), sans les points intermédiaires alignés. */
export function pathToPoints(grid, path) {
  const pts = path.map((c) => ({ x: (c.cx + 0.5) * grid.tile, y: (c.cy + 0.5) * grid.tile }));
  return pts.filter((p, i) => {
    if (i === 0 || i === pts.length - 1) return true;
    const a = pts[i - 1];
    const b = pts[i + 1];
    return (p.x - a.x) * (b.y - p.y) !== (p.y - a.y) * (b.x - p.x);
  });
}
