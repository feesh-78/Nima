/* =======================================================================
   Jeu d'alignement (« match-3 ») de la friperie. Logique pure, testée.

   La grille est un tableau de cases { id, kind } (kind = numéro du motif),
   rangé ligne par ligne : index = rangée * cols + colonne.
   - On échange deux cases voisines si cela aligne au moins 3 motifs.
   - Les alignements disparaissent, les cases tombent, de nouvelles arrivent,
     et cela peut s'enchaîner (cascades).
   - Aligner 4 motifs vide aussi toute la rangée ou la colonne ;
     en aligner 5 ou plus fait disparaître tous les motifs de ce genre.
   ======================================================================= */

let nextId = 1;
const tile = (kind) => ({ id: nextId++, kind });

/* Suites de 3 motifs identiques ou plus : [{ cells: [index...], kind, dir: "h" | "v" }] */
export function findRuns(board, cols, rows) {
  const runs = [];
  const scan = (count, length, at, dir) => {
    for (let line = 0; line < count; line++) {
      let start = 0;
      for (let i = 1; i <= length; i++) {
        const same = i < length && board[at(line, i)].kind === board[at(line, start)].kind;
        if (same) continue;
        if (i - start >= 3) {
          const cells = [];
          for (let k = start; k < i; k++) cells.push(at(line, k));
          runs.push({ cells, kind: board[cells[0]].kind, dir });
        }
        start = i;
      }
    }
  };
  scan(rows, cols, (r, c) => r * cols + c, "h");
  scan(cols, rows, (c, r) => r * cols + c, "v");
  return runs;
}

export function areNeighbours(cols, a, b) {
  const dc = Math.abs((a % cols) - (b % cols));
  const dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols));
  return dc + dr === 1;
}

function swapped(board, a, b) {
  const next = board.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/* L'échange est-il permis ? (cases voisines, et il crée un alignement) */
export function canSwap(board, cols, rows, a, b) {
  if (!areNeighbours(cols, a, b) || board[a].kind === board[b].kind) return false;
  return findRuns(swapped(board, a, b), cols, rows).length > 0;
}

/* Un coup possible [a, b], ou null si la grille est bloquée. */
export function findMove(board, cols, rows) {
  for (let i = 0; i < board.length; i++) {
    const c = i % cols;
    if (c < cols - 1 && canSwap(board, cols, rows, i, i + 1)) return [i, i + 1];
    if (i + cols < board.length && canSwap(board, cols, rows, i, i + cols)) return [i, i + cols];
  }
  return null;
}

/* Nouvelle grille : aucun alignement au départ, et au moins un coup possible. */
export function createBoard({ cols, rows, kinds }, rnd = Math.random) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const board = [];
    for (let i = 0; i < cols * rows; i++) {
      const c = i % cols;
      let kind;
      do {
        kind = Math.floor(rnd() * kinds);
      } while (
        (c >= 2 && board[i - 1].kind === kind && board[i - 2].kind === kind) ||
        (i >= cols * 2 && board[i - cols].kind === kind && board[i - cols * 2].kind === kind)
      );
      board.push(tile(kind));
    }
    if (findMove(board, cols, rows)) return board;
  }
  throw new Error("impossible de créer une grille jouable");
}

/* Une étape de cascade : fait disparaître les alignements, fait tomber, remplit. */
function settle(board, cols, rows, kinds, rnd) {
  const runs = findRuns(board, cols, rows);
  if (!runs.length) return null;
  const gone = new Set();
  let bonus = null;
  for (const run of runs) {
    run.cells.forEach((i) => gone.add(i));
    if (run.cells.length >= 5) {
      bonus = "kind";
      board.forEach((t, i) => { if (t.kind === run.kind) gone.add(i); });
    } else if (run.cells.length === 4) {
      bonus = bonus === "kind" ? bonus : run.dir === "h" ? "row" : "col";
      const first = run.cells[0];
      if (run.dir === "h") {
        const r = Math.floor(first / cols);
        for (let c = 0; c < cols; c++) gone.add(r * cols + c);
      } else {
        const c = first % cols;
        for (let r = 0; r < rows; r++) gone.add(r * cols + c);
      }
    }
  }
  const cleared = [...gone].map((i) => ({ id: board[i].id, kind: board[i].kind, index: i }));
  const next = new Array(board.length);
  const moved = [];
  const spawned = [];
  for (let c = 0; c < cols; c++) {
    let write = rows - 1;
    for (let r = rows - 1; r >= 0; r--) {
      const i = r * cols + c;
      if (gone.has(i)) continue;
      const to = write * cols + c;
      next[to] = board[i];
      if (to !== i) moved.push({ id: board[i].id, to });
      write -= 1;
    }
    const missing = write + 1;
    for (let r = write; r >= 0; r--) {
      const t = tile(Math.floor(rnd() * kinds));
      next[r * cols + c] = t;
      spawned.push({ id: t.id, kind: t.kind, to: r * cols + c, drop: missing });
    }
  }
  return { cleared, bonus, moved, spawned, board: next };
}

/* Joue l'échange a ↔ b. Renvoie null s'il n'est pas permis, sinon
   { board, steps: [{ cleared, bonus, moved, spawned, board }], collected: { kind: nombre }, reshuffled } */
export function play(board, { cols, rows, kinds }, a, b, rnd = Math.random) {
  if (!canSwap(board, cols, rows, a, b)) return null;
  let current = swapped(board, a, b);
  const steps = [];
  const collected = {};
  for (;;) {
    const step = settle(current, cols, rows, kinds, rnd);
    if (!step) break;
    step.cleared.forEach((t) => { collected[t.kind] = (collected[t.kind] || 0) + 1; });
    steps.push(step);
    current = step.board;
  }
  let reshuffled = false;
  if (!findMove(current, cols, rows)) {
    current = createBoard({ cols, rows, kinds }, rnd); // grille bloquée : on redistribue
    reshuffled = true;
  }
  return { board: current, steps, collected, reshuffled };
}

/* Étoiles gagnées : 0 si les objectifs ne sont pas atteints, sinon selon les coups restants. */
export function starsForLevel(done, movesLeft, thresholds = { three: 5, two: 2 }) {
  if (!done) return 0;
  if (movesLeft >= thresholds.three) return 3;
  if (movesLeft >= thresholds.two) return 2;
  return 1;
}

/* Les objectifs sont-ils tous atteints ? goals et collected : { kind: nombre } */
export function goalsDone(goals, collected) {
  return Object.entries(goals).every(([kind, n]) => (collected[kind] || 0) >= n);
}
