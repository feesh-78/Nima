/* Rush des soldes : on glisse le panier pour attraper les articles de la
   liste et éviter les fautes de goût. */

import { game } from "../../game.js";
import { starsForScore } from "../../systems/rewards.js";
import { buzz } from "../dom.js";
import { finishGame, shuffle, gameRoot } from "./common.js";

export function playRush(view, onClose) {
  const cfg = game.content.minigames.rush;
  const targets = shuffle(cfg.good).slice(0, 3);
  let alive = true;
  let running = false;
  let score = 0;
  let timeLeft = cfg.duration;
  let items = [];
  let basketX = 0.5; // position du panier, de 0 à 1
  let lastSpawn = 0;
  let lastFrame = 0;
  let raf = 0;

  const stop = () => { alive = false; running = false; cancelAnimationFrame(raf); };
  view.setTitle(`${cfg.emoji} ${cfg.title}`);
  view.setBack(() => { stop(); onClose(); });
  view.onLeave(stop);

  const root = gameRoot(view, "rush");
  root.innerHTML = `
    <div class="game-status rush-status">
      <span>⏱ <b id="rush-time">${cfg.duration}</b> s</span>
      <span>Attrape : <b class="rush-list">${targets.join(" ")}</b></span>
      <span>Score <b id="rush-score">0</b></span>
    </div>
    <div class="rush-arena" id="rush-arena">
      <div class="rush-basket" id="rush-basket">🧺</div>
      <div class="rush-intro" id="rush-intro">
        <p>Glisse le panier pour attraper<br /><b class="rush-list">${targets.join(" ")}</b></p>
        <p>Évite les fautes de goût<br /><b class="rush-list">${cfg.bad.join(" ")}</b></p>
        <button class="btn btn--primary" id="rush-go">C'est parti !</button>
      </div>
    </div>`;

  const arena = root.querySelector("#rush-arena");
  const basket = root.querySelector("#rush-basket");
  const scoreEl = root.querySelector("#rush-score");
  const timeEl = root.querySelector("#rush-time");

  const placeBasket = () => {
    basket.style.left = `${basketX * 100}%`;
  };
  const movePointer = (e) => {
    const r = arena.getBoundingClientRect();
    basketX = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
    placeBasket();
  };
  arena.addEventListener("pointerdown", movePointer);
  arena.addEventListener("pointermove", movePointer);
  placeBasket();

  function spawn() {
    const good = Math.random() < 0.65;
    const symbol = good ? targets[Math.floor(Math.random() * targets.length)] : cfg.bad[Math.floor(Math.random() * cfg.bad.length)];
    const el = document.createElement("div");
    el.className = "rush-item";
    el.textContent = symbol;
    arena.appendChild(el);
    const progress = 1 - timeLeft / cfg.duration;
    items.push({ el, good, x: 0.1 + Math.random() * 0.8, y: -0.08, speed: 0.38 + progress * 0.32 + Math.random() * 0.1 });
  }

  function pop(text, x, good) {
    const el = document.createElement("div");
    el.className = `rush-pop ${good ? "is-good" : "is-bad"}`;
    el.textContent = text;
    el.style.left = `${x * 100}%`;
    arena.appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    timeLeft -= dt;
    timeEl.textContent = Math.max(0, Math.ceil(timeLeft));

    const interval = 0.75 - (1 - timeLeft / cfg.duration) * 0.35;
    if (now - lastSpawn > interval * 1000) {
      lastSpawn = now;
      spawn();
    }

    const h = arena.clientHeight;
    const w = arena.clientWidth;
    const catchY = 1 - 70 / h; // hauteur du panier
    items = items.filter((it) => {
      it.y += it.speed * dt;
      it.el.style.transform = `translate3d(${it.x * w - 20}px, ${it.y * h}px, 0)`;
      const near = Math.abs(it.x - basketX) * w < 46;
      if (it.y >= catchY && it.y <= catchY + 0.07 && near) {
        score = Math.max(0, score + (it.good ? 1 : -2));
        scoreEl.textContent = score;
        pop(it.good ? "+1" : "−2", it.x, it.good);
        buzz(it.good ? 8 : 30);
        it.el.remove();
        return false;
      }
      if (it.y > 1.05) {
        it.el.remove();
        return false;
      }
      return true;
    });

    if (timeLeft <= 0) return end();
    raf = requestAnimationFrame(frame);
  }

  async function end() {
    running = false;
    items.forEach((it) => it.el.remove());
    if (!alive) return;
    const stars = starsForScore(score, cfg.stars);
    const choice = await finishGame("rush", stars, {
      text: `${score} articles dans le panier !`,
      failText: `${score} articles : il en faut ${cfg.stars.one} pour gagner. Retente, tu ne perds rien !`,
    });
    view.refreshHud();
    if (choice === "again") playRush(view, onClose);
    else onClose();
  }

  root.querySelector("#rush-go").addEventListener("click", () => {
    root.querySelector("#rush-intro").remove();
    running = true;
    lastFrame = performance.now();
    lastSpawn = lastFrame;
    raf = requestAnimationFrame(frame);
  });
}
