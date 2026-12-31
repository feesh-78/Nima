/* Le plan de la ville : quartiers, lieux, monuments découverts, position de l'héroïne.
   On touche un lieu connu pour s'y rendre en taxi. */

import { game } from "../game.js";
import { isFound } from "../systems/explore.js";
import { $, escapeHtml } from "./dom.js";
import { showModal } from "./overlays.js";
import { toast } from "./toast.js";

const SCALE = 0.1; // pixels du plan par pixel de la ville

function draw(canvas, city, save) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = city.world.width * SCALE;
  const h = city.world.height * SCALE;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.aspectRatio = `${w} / ${h}`;
  const g = canvas.getContext("2d");
  g.scale(dpr * SCALE, dpr * SCALE);
  const beach = city.beach || { y0: city.world.height, y1: city.world.height };
  // rues (fond), plage, mer
  g.fillStyle = "#4a2a7a";
  g.fillRect(0, 0, city.world.width, beach.y0);
  g.fillStyle = "#ffd9c2";
  g.fillRect(0, beach.y0, city.world.width, beach.y1 - beach.y0);
  g.fillStyle = "#6fd3f5";
  g.fillRect(0, beach.y1, city.world.width, city.world.height - beach.y1);
  // pâtés de maisons, teintés selon le quartier
  const districtAt = (x, y) => (city.districts || []).find((d) => d.rects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh));
  for (const b of city.blocks || []) {
    g.fillStyle = districtAt(b.x + 20, b.y + 20)?.color || "#b98fe0";
    g.beginPath();
    g.roundRect(b.x, b.y, b.w, b.h, 30);
    g.fill();
  }
  for (const lawn of city.lawns || []) {
    g.fillStyle = lawn.plaza ? "#f6dccb" : "#7fe0b8";
    g.beginPath();
    g.roundRect(lawn.x, lawn.y, lawn.w, lawn.h, 30);
    g.fill();
  }
  g.fillStyle = "#6fd3f5";
  for (const wtr of city.waters || []) {
    g.beginPath();
    g.ellipse(wtr.x, wtr.y, wtr.rx, wtr.ry, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#e7c9a8";
  for (const r of city.walkways || []) g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = "rgba(255,255,255,0.55)";
  for (const b of city.buildings || []) g.fillRect(b.x - b.w / 2, b.y - b.d, b.w, b.d);
  // noms des quartiers
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 120px Nunito, sans-serif";
  g.lineJoin = "round";
  for (const d of city.districts || []) {
    const [rx, ry, rw, rh] = d.rects[d.rects.length - 1];
    const ty = ry + Math.min(rh, 880) - 70;
    g.lineWidth = 30;
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.strokeText(d.name, rx + rw / 2, ty, rw - 40);
    g.fillStyle = "#2a0b3d";
    g.fillText(d.name, rx + rw / 2, ty, rw - 40);
  }
  // lieux et monuments
  const goal = game.step()?.goal;
  const targetId = goal?.type === "reach" ? goal.landmark : game.targetPlace();
  const pin = (x, y, emoji, known, target) => {
    if (target) {
      g.fillStyle = "#ffd84d";
      g.beginPath();
      g.arc(x, y, 120, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = known ? "#ffffff" : "rgba(255,255,255,0.45)";
    g.beginPath();
    g.arc(x, y, 84, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 12;
    g.strokeStyle = known ? "#ff2e93" : "rgba(122,43,209,0.4)";
    g.stroke();
    g.font = "100px sans-serif";
    g.fillStyle = "#2a0b3d";
    g.fillText(known ? emoji : target ? "⭐" : "?", x, y + 8);
  };
  for (const l of city.landmarks || []) pin(l.x, l.y - 80, l.emoji, isFound(save, l.id), l.id === targetId);
  for (const p of city.places) pin(p.x, p.y - 90, p.emoji, true, p.id === targetId);
  // l'héroïne
  const me = game.city3d?.built ? game.city3d.playerPos : save.pos || city.spawn;
  g.fillStyle = "#ff2e93";
  g.beginPath();
  g.arc(me.x, me.y, 60, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 22;
  g.strokeStyle = "#ffffff";
  g.stroke();
}

export async function showPlan() {
  const { city } = game.content;
  const save = game.save;
  const total = (city.landmarks || []).length;
  const found = (city.landmarks || []).filter((l) => isFound(save, l.id)).length;
  const done = showModal({
    className: "is-sheet is-plan",
    title: "Plan de Nini City",
    html: `
      <p class="modal-sub">📍 Lieux découverts : <b>${found} / ${total}</b> · Touche un lieu connu pour y aller en taxi 🚕</p>
      <div class="plan-wrap"><canvas class="plan-canvas" id="plan-canvas"></canvas></div>
      <p class="plan-pick" id="plan-pick">Les « ? » sont des lieux à découvrir en te promenant. Ton objectif est entouré d'or ⭐</p>`,
    buttons: [{ label: "Fermer", value: "close", primary: true }],
  });
  const canvas = $("#plan-canvas");
  draw(canvas, city, save);
  let target = null;
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * city.world.width;
    const y = ((e.clientY - r.top) / r.height) * city.world.height;
    const spots = [
      ...city.places.map((p) => ({ name: `${p.emoji} ${p.name}`, x: p.x, y: p.y, px: p.x, py: p.y - 90, known: true })),
      ...(city.landmarks || []).map((l) => ({ name: `${l.emoji} ${l.name}`, x: l.x, y: l.y, px: l.x, py: l.y - 80, known: isFound(save, l.id) })),
    ];
    const near = spots.map((s) => ({ ...s, d: Math.hypot(s.px - x, s.py - y) })).sort((a, b) => a.d - b.d)[0];
    const pick = $("#plan-pick");
    if (!near || near.d > 190) return;
    if (!near.known) {
      target = null;
      pick.textContent = "Ce lieu est encore inconnu : va le découvrir à pied !";
      return;
    }
    if (target && target.name === near.name) {
      // deuxième toucher sur le même lieu : on y va
      if (!game.use3d || !game.city3d?.built) {
        toast("Le taxi n'est disponible que dans la ville en 3D.");
        return;
      }
      game.city3d.teleport(near.x, near.y + 40);
      $("#modal [data-modal]").click();
      toast(`🚕 Te voilà : ${near.name}`);
      return;
    }
    target = near;
    pick.innerHTML = `<b>${escapeHtml(near.name)}</b> · touche encore pour y aller en taxi 🚕`;
  };
  await done;
}
