/* Le Salon Bulle : coiffure, couleur des cheveux et maquillage de l'héroïne,
   avec un aperçu en 3D que l'on fait tourner du doigt.
   Les choix et leurs prix sont dans data/beauty.json ; les règles dans js/systems/beauty.js. */

import * as THREE from "../../../vendor/three-0.160.0.module.min.js";
import { game } from "../../game.js";
import { currentBeauty, lookOf, cost, setBeauty } from "../../systems/beauty.js";
import { spendCoins } from "../../systems/save-format.js";
import { Character } from "../../scenes/character3d.js";
import { buzz, escapeHtml } from "../dom.js";
import { toast } from "../toast.js";

/* Aperçu 3D : l'héroïne seule, éclairée comme en ville. Renvoie { setLook, zoom, dispose } ou null. */
function createPreview(canvas, look) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xf0dcff, 1.35));
  const sun = new THREE.DirectionalLight(0xfff0e6, 1.7);
  sun.position.set(-2, 4, 4);
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const doll = new Character(look, { size: 1 });
  scene.add(doll.group);
  const views = { full: { y: 0.54, dist: 2.75 }, hair: { y: 0.74, dist: 1.75 }, face: { y: 0.88, dist: 1.2 } };
  let view = { ...views.hair };
  let goal = views.hair;
  let yaw = 0.35;
  let spin = 0.25; // elle tourne doucement toute seule
  let alive = true;
  let last = performance.now();

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw }; spin = 0; });
  canvas.addEventListener("pointermove", (e) => { if (drag) yaw = drag.yaw + (e.clientX - drag.x) * 0.012; });
  const stop = () => { drag = null; };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);

  const frame = (now) => {
    if (!alive) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!drag) yaw += spin * dt;
    view.y += (goal.y - view.y) * Math.min(1, dt * 5);
    view.dist += (goal.dist - view.dist) * Math.min(1, dt * 5);
    doll.face(yaw, true);
    doll.update(dt, false);
    camera.position.set(0, view.y + 0.08, view.dist);
    camera.lookAt(0, view.y, 0);
    renderer.render(scene, camera);
  };
  requestAnimationFrame(frame);
  addEventListener("resize", resize);

  return {
    setLook: (next) => doll.setLook(next),
    zoom: (name) => { goal = views[name] || views.full; },
    faceFront: () => { yaw = 0.2; spin = 0; },
    dispose: () => {
      alive = false;
      removeEventListener("resize", resize);
      doll.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}

export const salonPlace = {
  render(view) {
    const cfg = game.content.beauty;
    const mine = () => currentBeauty(game.save, cfg);
    let choice = mine();
    let tab = cfg.tabs[0].id;
    // l'aperçu porte la tenue du moment, avec la coiffure et le maquillage essayés
    const fullLook = (c) => {
      const base = game.content.characters.nima?.look || {};
      const beauty = lookOf(c, cfg);
      const outfit = game.outfit(game.save.outfit)?.look || {};
      return { ...base, ...beauty, ...outfit, extras: { ...beauty.extras, ...(outfit.extras || {}) } };
    };

    view.setTitle(`${view.place.emoji} ${view.place.name}`);
    view.setBack(null);
    view.body.classList.remove("place-body--scroll");
    view.body.innerHTML = `
      <div class="salon">
        <div class="salon-stage"><canvas class="salon-canvas" id="salon-canvas"></canvas><span class="salon-hint">↔ fais-la tourner</span></div>
        <div class="salon-tabs" id="salon-tabs"></div>
        <div class="salon-options" id="salon-options"></div>
        <div class="salon-actions">
          <button class="btn btn--ghost btn--small" id="salon-reset">Annuler</button>
          <button class="btn btn--primary" id="salon-ok"></button>
        </div>
      </div>`;
    const $ = (sel) => view.body.querySelector(sel);
    const preview = createPreview($("#salon-canvas"), fullLook(choice));
    if (!preview) $(".salon-stage").innerHTML = `<p class="place-note">L'aperçu en 3D n'est pas disponible sur cet appareil, mais tu peux quand même changer de look.</p>`;
    view.onLeave(() => preview?.dispose());

    const renderControls = () => {
      $("#salon-tabs").innerHTML = cfg.tabs.map((t) =>
        `<button class="salon-tab${t.id === tab ? " is-on" : ""}" data-tab="${t.id}">${t.emoji}<span>${escapeHtml(t.label)}</span></button>`).join("");
      const price = cfg.prices[tab];
      const current = mine();
      $("#salon-options").innerHTML = cfg.options[tab].map((o) => {
        const on = choice[tab] === o.id;
        const owned = current[tab] === o.id;
        const dot = o.swatch ? `<i class="salon-swatch" style="background:${o.swatch}"></i>` : `<i class="salon-emoji">${o.emoji || "✨"}</i>`;
        return `<button class="salon-option${on ? " is-on" : ""}" data-option="${o.id}">${dot}<span>${escapeHtml(o.name)}</span><em>${owned ? "actuel" : `💰 ${price}`}</em></button>`;
      }).join("");
      const total = cost(current, choice, cfg);
      const ok = $("#salon-ok");
      const enough = game.save.wallet.coins >= total;
      ok.disabled = total === 0;
      ok.classList.toggle("btn--locked", total > 0 && !enough);
      ok.textContent = total === 0 ? "Essaie un nouveau look" : `Valider · 💰 ${total}`;
      $("#salon-reset").disabled = total === 0;
    };

    const select = (nextTab) => {
      tab = nextTab;
      preview?.zoom(cfg.tabs.find((t) => t.id === tab).zoom);
      if (cfg.tabs.find((t) => t.id === tab).zoom === "face") preview?.faceFront();
      renderControls();
    };

    view.body.addEventListener("click", async (e) => {
      const tabBtn = e.target.closest("[data-tab]");
      if (tabBtn) return select(tabBtn.dataset.tab);
      const opt = e.target.closest("[data-option]");
      if (opt) {
        choice = { ...choice, [tab]: opt.dataset.option };
        preview?.setLook(fullLook(choice));
        buzz(6);
        return renderControls();
      }
      if (e.target.closest("#salon-reset")) {
        choice = mine();
        preview?.setLook(fullLook(choice));
        return renderControls();
      }
      if (e.target.closest("#salon-ok")) {
        const total = cost(mine(), choice, cfg);
        if (!total) return;
        if (game.save.wallet.coins < total) {
          toast(`Il te manque ${total - game.save.wallet.coins} pièces. Les mini-jeux, les missions et les trésors en rapportent 💰`);
          return;
        }
        game.update((s) => setBeauty(spendCoins(s, total), choice));
        buzz(25);
        toast("Nouveau look validé : tu es sublime ✨");
        preview?.zoom("full");
        renderControls();
        view.refreshHud();
        await game.notify({ type: "beauty" });
      }
    });

    select(tab);
  },
};
