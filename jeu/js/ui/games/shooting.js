/* Shooting photo : appuyer sur le déclencheur quand le curseur passe
   dans la zone parfaite. Cinq photos, de plus en plus rapides. */

import { game } from "../../game.js";
import { starsForScore } from "../../systems/rewards.js";
import { buzz, wait } from "../dom.js";
import { finishGame, gameRoot } from "./common.js";

const POSES = [
  "translateY(0) rotate(0deg)",
  "scaleX(-1) rotate(-3deg)",
  "rotate(4deg) translateY(-6px)",
  "scaleX(-1) rotate(3deg) translateY(-4px)",
  "rotate(-2deg) scale(1.04)",
];

export function playShooting(view, onClose) {
  const cfg = game.content.minigames.shooting;
  const outfit = game.outfit(game.save.outfit) || game.content.outfits[0];
  let alive = true;
  let shot = 0;
  let score = 0;
  let pos = 0; // position du curseur, de 0 à 1
  let dir = 1;
  let busy = false;
  let last = 0;
  let raf = 0;

  const stop = () => { alive = false; cancelAnimationFrame(raf); };
  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { stop(); onClose(); });
  view.onLeave(stop);

  const root = gameRoot(view, "shooting");
  root.innerHTML = `
    <p class="game-status">Photo <b id="shoot-count">1</b> / ${cfg.shots} · Score <b id="shoot-score">0</b></p>
    <div class="shoot-stage">
      <img class="heroine shoot-model" id="shoot-model" src="${outfit.image}" alt="" />
      <div class="shoot-flash" id="shoot-flash"></div>
      <div class="shoot-feedback" id="shoot-feedback"></div>
    </div>
    <div class="shoot-gauge">
      <div class="shoot-zone shoot-zone--ok"></div>
      <div class="shoot-zone shoot-zone--good"></div>
      <div class="shoot-zone shoot-zone--perfect"></div>
      <div class="shoot-cursor" id="shoot-cursor"></div>
    </div>
    <button class="btn btn--primary shoot-btn" id="shoot-btn">📸 Clic !</button>`;

  const cursor = root.querySelector("#shoot-cursor");
  const model = root.querySelector("#shoot-model");
  const feedback = root.querySelector("#shoot-feedback");

  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!busy) {
      const speed = 0.85 + shot * 0.22; // allers-retours de plus en plus rapides
      pos += dir * speed * dt;
      if (pos >= 1) { pos = 1; dir = -1; }
      if (pos <= 0) { pos = 0; dir = 1; }
      cursor.style.left = `${pos * 100}%`;
    }
    raf = requestAnimationFrame(frame);
  }

  async function shoot() {
    if (busy || !alive) return;
    busy = true;
    const d = Math.abs(pos - 0.5);
    const points = d < 0.07 ? 3 : d < 0.19 ? 2 : d < 0.32 ? 1 : 0;
    score += points;
    root.querySelector("#shoot-score").textContent = score;
    feedback.textContent = ["Floue…", "Pas mal", "Super !", "PARFAIT ✨"][points];
    feedback.className = `shoot-feedback is-visible is-p${points}`;
    const flash = root.querySelector("#shoot-flash");
    flash.classList.remove("is-on");
    void flash.offsetWidth; // relance l'animation du flash
    flash.classList.add("is-on");
    buzz(points === 3 ? 30 : 10);
    await wait(650);
    if (!alive) return;
    shot += 1;
    if (shot >= cfg.shots) return end();
    model.style.transform = POSES[shot % POSES.length];
    feedback.className = "shoot-feedback";
    root.querySelector("#shoot-count").textContent = shot + 1;
    busy = false;
  }

  async function end() {
    cancelAnimationFrame(raf);
    const stars = starsForScore(score, cfg.stars);
    const choice = await finishGame("shooting", stars, {
      text: `Score : ${score} sur ${cfg.shots * 3}. Sacha adore !`,
      failText: `Score : ${score} sur ${cfg.shots * 3}. Vise le centre de la jauge et retente !`,
    });
    view.refreshHud();
    if (!alive) return;
    if (choice === "again") playShooting(view, onClose);
    else onClose();
  }

  root.querySelector("#shoot-btn").addEventListener("pointerdown", (e) => { e.preventDefault(); shoot(); });
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
