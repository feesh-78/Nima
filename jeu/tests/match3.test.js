/* Règles du jeu d'alignement de la friperie, et niveaux de data/minigames.json. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createBoard, findRuns, canSwap, findMove, play, goalsDone, starsForLevel, areNeighbours } from "../js/systems/match3.js";
import { recordGame, setGameField, createNewSave } from "../js/systems/save-format.js";

const cfg = JSON.parse(readFileSync(new URL("../data/minigames.json", import.meta.url), "utf8")).match3;
const size = { cols: cfg.cols, rows: cfg.rows, kinds: cfg.symbols.length };
const B = (rows) => rows.flatMap((r) => [...r].map((ch, i) => ({ id: `${rows.indexOf(r)}-${i}-${ch}`, kind: Number(ch) })));

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("une nouvelle grille n'a aucun alignement et au moins un coup possible", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const board = createBoard(size, seeded(seed));
    assert.equal(board.length, size.cols * size.rows);
    assert.equal(findRuns(board, size.cols, size.rows).length, 0);
    assert.ok(findMove(board, size.cols, size.rows));
  }
});

test("on repère les alignements horizontaux et verticaux", () => {
  const board = B(["0001", "1232", "1323", "1232"]);
  const runs = findRuns(board, 4, 4);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs.find((r) => r.dir === "h").cells, [0, 1, 2]);
  assert.deepEqual(runs.find((r) => r.dir === "v").cells, [4, 8, 12]);
});

test("un échange n'est permis qu'entre voisines et s'il crée un alignement", () => {
  const board = B(["0102", "1010", "2323", "3232"]);
  assert.ok(areNeighbours(4, 1, 5));
  assert.ok(!areNeighbours(4, 3, 4), "fin de rangée et début de la suivante ne sont pas voisines");
  assert.ok(canSwap(board, 4, 4, 1, 5), "descendre le 1 aligne trois 0 en haut");
  assert.ok(!canSwap(board, 4, 4, 2, 3));
  assert.ok(!canSwap(board, 4, 4, 0, 5), "pas en diagonale");
  assert.equal(play(board, { cols: 4, rows: 4, kinds: 4 }, 2, 3, seeded(1)), null);
});

test("jouer un coup fait disparaître l'alignement, compte les pièces et garde une grille pleine", () => {
  const board = B(["0102", "1010", "2323", "3232"]);
  const result = play(board, { cols: 4, rows: 4, kinds: 4 }, 1, 5, seeded(3));
  assert.ok(result.steps.length >= 1);
  assert.ok(result.collected[0] >= 3);
  assert.equal(result.board.length, 16);
  assert.ok(result.board.every((t) => t && Number.isInteger(t.kind)));
  assert.equal(findRuns(result.board, 4, 4).length, 0, "la grille finale est stable");
  assert.ok(findMove(result.board, 4, 4), "il reste toujours un coup possible");
  assert.equal(new Set(result.board.map((t) => t.id)).size, 16, "chaque case a un identifiant unique");
});

test("aligner 4 pièces vide toute la rangée", () => {
  const board = B(["00102", "12021", "21212", "12121"]);
  const result = play(board, { cols: 5, rows: 4, kinds: 3 }, 2, 7, seeded(5));
  assert.equal(result.steps[0].bonus, "row");
  assert.equal(result.steps[0].cleared.filter((t) => t.index < 5).length, 5);
});

test("étoiles et objectifs", () => {
  assert.ok(goalsDone({ 0: 3, 2: 1 }, { 0: 4, 2: 1 }));
  assert.ok(!goalsDone({ 0: 3, 2: 1 }, { 0: 4 }));
  assert.equal(starsForLevel(false, 9, cfg.stars), 0);
  assert.equal(starsForLevel(true, 0, cfg.stars), 1);
  assert.equal(starsForLevel(true, cfg.stars.two, cfg.stars), 2);
  assert.equal(starsForLevel(true, cfg.stars.three, cfg.stars), 3);
});

test("les niveaux sont cohérents", () => {
  assert.ok(cfg.levels.length >= 8);
  for (const [i, level] of cfg.levels.entries()) {
    assert.ok(Number.isInteger(level.moves) && level.moves >= 8, `niveau ${i + 1} : coups`);
    const kinds = level.kinds || cfg.symbols.length;
    assert.ok(kinds >= 4 && kinds <= cfg.symbols.length, `niveau ${i + 1} : nombre de motifs`);
    const goals = Object.entries(level.goals);
    assert.ok(goals.length >= 1);
    for (const [kind, n] of goals) {
      assert.ok(Number(kind) < kinds, `niveau ${i + 1} : objectif sur un motif absent`);
      assert.ok(n >= 3 && n <= level.moves * 2, `niveau ${i + 1} : objectif irréaliste`);
    }
  }
});

test("le niveau atteint est conservé quand on enregistre une partie", () => {
  let save = createNewSave({ name: "Nima" });
  save = setGameField(save, "match3", { level: 3 });
  save = recordGame(save, "match3", 2);
  assert.deepEqual(save.games.match3, { plays: 1, best: 2, level: 3 });
});
