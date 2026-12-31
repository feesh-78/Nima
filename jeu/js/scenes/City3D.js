/* =======================================================================
   La ville de Nini City en 3D (Three.js) : tout est en volume.
   - Le plan vient de data/city.json (rues, lieux, décor, arbres, voitures,
     habitants qui se promènent).
   - Les lieux sont modélisés dans buildings3d.js, les personnages dans
     character3d.js, à partir de formes simples (voir kit3d.js).
   - On touche le sol pour s'y rendre, un bâtiment pour y entrer, un
     habitant pour lui dire bonjour.
   L'interface reçoit les événements par le « pont » (bridge) :
     bridge.onEnter(place), bridge.onLocked(place), bridge.onMove({x, y}),
     bridge.onTalk(id) → la phrase que l'habitant dit dans sa bulle.

   Unités : 1 unité 3D = 100 « pixels » du plan de la ville.
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";
import { buildGrid, cellOf, nearestFree, findPath, pathToPoints, footprint } from "../systems/pathfinding.js";
import { Builder, haloSprite } from "./kit3d.js";
import { buildModel, hasModel } from "./buildings3d.js";
import { Character } from "./character3d.js";

const U = 0.01; // pixels du plan → unités 3D
const PITCH = THREE.MathUtils.degToRad(44); // inclinaison de la caméra vers le sol
const FOV = 68; // grand angle : la perspective se sent bien sur un écran de téléphone
const VIEW_WIDTH = 5.0; // largeur de ville visible à hauteur de l'héroïne
const ZOOMS = [1, 0.62, 1.6]; // normal, de près, de haut
const SPEED = 2.5; // unités par seconde
const NPC_SPEED = 1.15;
const CURB = 0.06; // hauteur des trottoirs
const PLAYER_SIZE = 1.2;
const NPC_SIZE = 1.12;

const COLORS = {
  sky: 0x2a0b3d,
  fog: 0x4a1466,
  street: 0x3b1c66,
  dash: 0xffc4ec,
  block: 0xb98fe0,
  curb: 0xf7d6f0,
  lawn: 0x66d9b4,
  lawnEdge: 0x3fae8f,
  plaza: 0xf6dccb,
  plazaEdge: 0xff9fd0,
  ring: 0xff7ac4,
  ringTarget: 0xffd84d,
};
const TOWER_COLORS = [0x5a2a8a, 0x7a2bd1, 0x8a1f8f, 0x3d2f8f, 0xb3167a, 0x4a1466];
const WINDOW_LIGHTS = ["#ffe38a", "#ff9fd0", "#8ff3ff", "#ffffff", "#ffc2e2"];
const FLOWERS = ["#ff7ac4", "#ffffff", "#ffe066", "#c9a6f2"];

/* Générateur pseudo-aléatoire stable : le décor est le même à chaque visite. */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* Nom du modèle 3D d'un élément de décor (d'après son image : fontaine, palmier, banc). */
function modelOf(item) {
  return item.model || item.sprite.split("/").pop().split(".")[0];
}

export class City3D {
  static supported() {
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      return false;
    }
  }

  constructor(canvas, labelsEl) {
    this.canvas = canvas;
    this.labelsEl = labelsEl;
    this.built = false;
    this.running = false;
    this.paused = false;
    this.path = [];
    this.pendingPlace = null;
    this.places = new Map();
    this.cars = [];
    this.npcs = [];
    this.fading = [];
    this.zoomIndex = 0;
    this.zoom = 1;
    this.swoop = 0;
    this.idleTime = 0;
    this.lookKey = "";
    this.clock = new THREE.Clock();
    this.frame = this.frame.bind(this);
    this.layout = this.layout.bind(this);
  }

  /* ---------- Démarrage ---------- */

  /* people : les personnages (data/characters.json), pour les habitants qui se promènent. */
  async start(city, bridge, state, people = {}) {
    this.city = city;
    this.bridge = bridge;
    this.people = people;
    this.state = { rankId: 1, target: null, pos: null, look: null, ...state };
    if (!this.built) await this.build();
    const spawn = this.state.pos || city.spawn;
    const p = this.freePoint(spawn.x, spawn.y);
    this.player.group.position.set(p.x * U, CURB, p.y * U);
    this.player.face(0, true);
    this.path = [];
    this.pendingPlace = null;
    this.focus.set(p.x * U, 0.6, p.y * U - 1.45);
    this.swoop = 1; // la caméra plonge sur la ville en arrivant
    this.refresh(this.state);
    this.canvas.hidden = false;
    this.labelsEl.hidden = false;
    this.paused = false;
    this.layout();
    if (!this.running) {
      this.running = true;
      this.clock.getDelta();
      requestAnimationFrame(this.frame);
    }
  }

  stop() {
    this.running = false;
    this.canvas.hidden = true;
    this.labelsEl.hidden = true;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this.clock.getDelta();
  }

  /* Change de point de vue : normal → de près → de haut. */
  toggleZoom() {
    this.zoomIndex = (this.zoomIndex + 1) % ZOOMS.length;
    this.zoom = ZOOMS[this.zoomIndex];
    return this.zoom;
  }

  /* ---------- Construction du décor ---------- */

  async build() {
    const { width, height } = this.city.world;
    this.grid = buildGrid(this.city);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Les ombres du décor sont calculées une seule fois (il ne bouge pas).
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.sky);
    this.scene.fog = new THREE.Fog(COLORS.fog, 14, 38);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
    this.focus = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();

    this.scene.add(new THREE.AmbientLight(0xf0dcff, 1.25));
    const sun = new THREE.DirectionalLight(0xfff0e6, 1.75);
    const cx = (width * U) / 2;
    const cz = (height * U) / 2;
    sun.position.set(cx - 13, 22, cz + 9);
    sun.target.position.set(cx, 0, cz);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 15, bottom: -15, near: 1, far: 70 });
    sun.shadow.bias = -0.0012;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);

    this.blobTexture = canvasTexture(64, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.55, "rgba(255,255,255,0.7)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });

    this.buildGround(width * U, height * U);
    this.buildSkyline(width * U, height * U);
    this.buildBeach(width * U, height * U);
    this.buildGreenery();
    this.city.decor.forEach((d) => this.addDecor(d));
    (this.city.traffic || []).forEach((lane, i) => this.addCars(lane, i));
    this.city.places.forEach((p) => this.addPlace(p));
    this.addPlayer();
    (this.city.walkers || []).forEach((w) => this.addWalker(w));
    this.addSparkles();
    this.bindInput();
    addEventListener("resize", this.layout);
    this.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.canvas.addEventListener("webglcontextrestored", () => { this.renderer.shadowMap.needsUpdate = true; });
    this.renderer.shadowMap.needsUpdate = true;
    this.built = true;
  }

  /* Pâtés de maisons : tout ce qui n'est pas une rue. */
  blocks() {
    const { width, height } = this.city.world;
    const horizontal = this.city.streets.filter((s) => s.w >= s.h).sort((a, b) => a.y - b.y);
    const vertical = this.city.streets.filter((s) => s.w < s.h).sort((a, b) => a.x - b.x);
    const rows = [];
    let y = 0;
    for (const s of horizontal) {
      if (s.y > y) rows.push([y, s.y]);
      y = s.y + s.h;
    }
    if (y < height) rows.push([y, height]);
    const out = [];
    for (const [y1, y2] of rows) {
      let x = 0;
      for (const s of vertical.filter((v) => v.y < y2 && v.y + v.h > y1)) {
        if (s.x > x) out.push({ x, y: y1, w: s.x - x, h: y2 - y1 });
        x = s.x + s.w;
      }
      if (x < width) out.push({ x, y: y1, w: width - x, h: y2 - y1 });
    }
    return out;
  }

  buildGround(w, h) {
    const base = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ color: COLORS.street }));
    base.rotation.x = -Math.PI / 2;
    base.position.set(w / 2, 0, h / 2);
    base.receiveShadow = true;
    this.scene.add(base);

    // dallage des trottoirs
    const paving = canvasTexture(128, (g, s) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "rgba(120,60,160,0.28)";
      g.lineWidth = 3;
      g.strokeRect(0, 0, s, s);
    });
    paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
    const curbMat = new THREE.MeshLambertMaterial({ color: COLORS.curb });
    const side = new THREE.MeshLambertMaterial({ color: COLORS.block });
    for (const b of this.blocks()) {
      const bw = b.w * U;
      const bh = b.h * U;
      const map = paving.clone();
      map.repeat.set(bw / 0.8, bh / 0.8);
      const top = new THREE.MeshLambertMaterial({ color: COLORS.block, map });
      const block = new THREE.Mesh(new THREE.BoxGeometry(bw, CURB, bh), [side, side, top, side, side, side]);
      block.position.set((b.x + b.w / 2) * U, CURB / 2, (b.y + b.h / 2) * U);
      block.receiveShadow = true;
      this.scene.add(block);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.1, CURB * 0.6, bh + 0.1), curbMat);
      rim.position.set(block.position.x, CURB * 0.3, block.position.z);
      this.scene.add(rim);
    }

    // pelouses, place de la fontaine et fleurs
    const rnd = seededRandom(7);
    const deco = new Builder();
    for (const lawn of this.city.lawns) {
      const lw = lawn.w * U;
      const lh = lawn.h * U;
      const cx = (lawn.x + lawn.w / 2) * U;
      const cz = (lawn.y + lawn.h / 2) * U;
      deco.box(lw + 0.1, 0.03, lh + 0.1, lawn.plaza ? COLORS.plazaEdge : COLORS.lawnEdge, cx, CURB + 0.015, cz);
      deco.box(lw, 0.05, lh, lawn.plaza ? COLORS.plaza : COLORS.lawn, cx, CURB + 0.025, cz);
      if (lawn.plaza) continue;
      for (let i = 0; i < 26; i++) {
        deco.sphere(0.035, FLOWERS[Math.floor(rnd() * FLOWERS.length)], cx + (rnd() - 0.5) * (lw - 0.3), CURB + 0.07, cz + (rnd() - 0.5) * (lh - 0.3), { seg: 5, rings: 3, glow: true });
      }
    }
    const lawns = deco.build();
    lawns.userData.lit.castShadow = false;
    this.scene.add(lawns);

    // pointillés au milieu des rues et passages piétons aux carrefours
    const dashes = [];
    const horizontal = this.city.streets.filter((s) => s.w >= s.h);
    const vertical = this.city.streets.filter((s) => s.w < s.h);
    const inCrossing = (x, y) => this.city.streets.filter((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h).length > 1;
    for (const s of horizontal) {
      for (let x = s.x + 20; x < s.x + s.w - 20; x += 56) {
        if (!inCrossing(x + 15, s.y + s.h / 2)) dashes.push({ x: x + 15, y: s.y + s.h / 2, w: 30, h: 6 });
      }
    }
    for (const s of vertical) {
      for (let y = s.y + 20; y < s.y + s.h - 20; y += 56) {
        if (!inCrossing(s.x + s.w / 2, y + 15)) dashes.push({ x: s.x + s.w / 2, y: y + 15, w: 6, h: 30 });
      }
    }
    for (const hs of horizontal) {
      for (const vs of vertical) {
        if (vs.y > hs.y || vs.y + vs.h < hs.y + hs.h) continue;
        for (let k = 0; k < 5; k++) {
          const off = 8 + k * 16;
          dashes.push({ x: vs.x - 16, y: hs.y + off, w: 20, h: 8 }, { x: vs.x + vs.w + 16, y: hs.y + off, w: 20, h: 8 });
          dashes.push({ x: vs.x + off, y: hs.y - 16, w: 8, h: 20 });
          if (hs.y + hs.h + 16 < this.city.world.height) dashes.push({ x: vs.x + off, y: hs.y + hs.h + 16, w: 8, h: 20 });
        }
      }
    }
    const dashMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: COLORS.dash }), dashes.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    dashes.forEach((d, i) => {
      m.compose(new THREE.Vector3(d.x * U, 0.006, d.y * U), q, new THREE.Vector3(d.w * U, d.h * U, 1));
      dashMesh.setMatrixAt(i, m);
    });
    this.scene.add(dashMesh);
  }

  /* Immeubles du décor, tout autour de la ville, avec leurs fenêtres allumées.
     Tous les murs d'une même couleur sont fusionnés en un seul objet. */
  buildSkyline(w, h) {
    const rnd = seededRandom(42);
    const textures = TOWER_COLORS.map((color) => {
      const tex = canvasTexture(128, (g, s) => {
        g.fillStyle = `#${new THREE.Color(color).getHexString()}`;
        g.fillRect(0, 0, s, s);
        const cell = s / 4;
        for (let y = 0; y < 4; y++) {
          for (let x = 0; x < 4; x++) {
            g.fillStyle = rnd() < 0.5 ? WINDOW_LIGHTS[Math.floor(rnd() * WINDOW_LIGHTS.length)] : "rgba(20,5,40,0.55)";
            g.fillRect(x * cell + cell * 0.22, y * cell + cell * 0.2, cell * 0.56, cell * 0.6);
          }
        }
      });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return tex;
    });
    const walls = TOWER_COLORS.map(() => ({ pos: [], uv: [] }));
    const extras = new Builder(); // toits et enseignes

    const wall = (arr, a, b, top, len) => {
      const u = Math.max(1, Math.round(len / 1.1));
      const v = Math.max(1, Math.round(top / 1.1));
      arr.pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], top, b[1], a[0], 0, a[1], b[0], top, b[1], a[0], top, a[1]);
      arr.uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v);
    };
    const tower = (x, z, bw, bd, bh) => {
      const i = Math.floor(rnd() * TOWER_COLORS.length);
      const x1 = x - bw / 2;
      const x2 = x + bw / 2;
      const z1 = z - bd / 2;
      const z2 = z + bd / 2;
      wall(walls[i], [x1, z2], [x2, z2], bh, bw);
      wall(walls[i], [x2, z2], [x2, z1], bh, bd);
      wall(walls[i], [x2, z1], [x1, z1], bh, bw);
      wall(walls[i], [x1, z1], [x1, z2], bh, bd);
      const roof = new THREE.Color(TOWER_COLORS[i]).multiplyScalar(0.55);
      extras.box(bw, 0.06, bd, roof, x, bh, z);
      if (rnd() < 0.4) extras.box(bw * 0.5, 0.28, 0.08, ["#ff2e93", "#7af3ff", "#ffd84d"][Math.floor(rnd() * 3)], x, bh + 0.24, z + bd * 0.3, { glow: true });
    };

    for (let z = -5.5; z < h + 2; z += 1.9) {
      for (let row = 0; row < 3; row++) {
        const bw = 1.1 + rnd() * 0.9;
        const bh = 1.6 + rnd() * (2.2 + row * 1.8);
        tower(-1.0 - row * 1.9 - rnd() * 0.3, z + rnd() * 0.4, bw, 1.3 + rnd() * 0.4, bh);
        tower(w + 1.0 + row * 1.9 + rnd() * 0.3, z + rnd() * 0.4, bw, 1.3 + rnd() * 0.4, bh);
      }
    }
    for (let x = -5; x < w + 5; x += 1.9) {
      for (let row = 0; row < 3; row++) {
        tower(x + rnd() * 0.4, -1.0 - row * 1.9, 1.3 + rnd() * 0.4, 1.1 + rnd() * 0.8, 2 + rnd() * (2.5 + row * 2.2));
      }
    }
    walls.forEach((arr, i) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(arr.pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(arr.uv, 2));
      this.scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: textures[i] })));
    });
    const tops = extras.build({ shadows: false });
    this.scene.add(tops);
  }

  /* Au sud de la ville : une promenade, du sable et la mer. */
  buildBeach(w, h) {
    const sand = new THREE.Mesh(new THREE.BoxGeometry(w + 24, 0.05, 2.4), new THREE.MeshLambertMaterial({ color: 0xffd9c2 }));
    sand.position.set(w / 2, 0.025, h + 1.25);
    sand.receiveShadow = true;
    this.scene.add(sand);
    const seaTex = canvasTexture(256, (g, s) => {
      const grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, "#7af3ff");
      grad.addColorStop(0.5, "#5cc6ff");
      grad.addColorStop(1, "#a77be8");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      g.strokeStyle = "rgba(255,255,255,0.55)";
      g.lineWidth = 3;
      for (let y = 18; y < s; y += 36) {
        g.beginPath();
        for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin((x / s) * Math.PI * 4 + y) * 5);
        g.stroke();
      }
    });
    seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping;
    seaTex.repeat.set(8, 3);
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(w + 24, 14), new THREE.MeshBasicMaterial({ map: seaTex }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(w / 2, 0.02, h + 9.4);
    this.scene.add(this.sea);
    // palmiers, parasols et serviettes sur le sable
    const b = new Builder();
    for (let i = 0; i < 7; i++) {
      const x = 0.6 + i * 1.7;
      const palm = buildModel("palmier", 0.95 + (i % 3) * 0.12, 0.3);
      palm.position.set(x, 0.05, h + 0.7 + (i % 2) * 0.6);
      this.scene.add(palm);
      const ux = x + 0.85;
      const uz = h + 1.5 + (i % 2) * 0.5;
      b.cyl(0.015, 0.015, 0.6, "#ffffff", ux, 0.35, uz, { seg: 5 });
      b.cone(0.36, 0.17, i % 2 ? "#ff5fae" : "#fff5fb", ux, 0.71, uz, { seg: 8 });
      b.box(0.3, 0.012, 0.5, i % 2 ? "#7af3ff" : "#ffd84d", ux + 0.1, 0.06, uz + 0.25, { ry: 0.3 });
    }
    this.scene.add(b.build());
  }

  /* Arbres et lampadaires : fusionnés en un seul objet chacun. */
  buildGreenery() {
    const b = new Builder();
    for (const t of this.city.trees || []) {
      const s = t.size || 1;
      const x = t.x * U;
      const z = t.y * U;
      const a = (t.x * 13 + t.y * 7) % 6.28;
      b.cyl(0.05 * s, 0.075 * s, 0.55 * s, "#7a3b6b", x, CURB + 0.275 * s, z, { seg: 6 });
      b.ico(0.36 * s, t.color, x, CURB + 0.78 * s, z, { ry: a });
      b.ico(0.24 * s, t.color, x + Math.cos(a) * 0.14 * s, CURB + 1.08 * s, z + Math.sin(a) * 0.14 * s, { ry: a * 2 });
    }
    for (const l of this.city.lamps || []) {
      const x = l.x * U;
      const z = l.y * U;
      b.cyl(0.05, 0.06, 0.06, "#5d3a9b", x, CURB + 0.03, z, { seg: 8 });
      b.cyl(0.02, 0.028, 1.15, "#5d3a9b", x, CURB + 0.575, z, { seg: 6 });
      b.cyl(0.06, 0.03, 0.05, "#5d3a9b", x, CURB + 1.15, z, { seg: 8 });
      b.sphere(0.085, "#fff3c4", x, CURB + 1.24, z, { seg: 8, rings: 6, glow: true });
      const glow = haloSprite(0xffd9a8, 1.5, 0.8);
      glow.position.set(x, CURB + 1.2, z);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 20),
        new THREE.MeshBasicMaterial({ map: this.blobTexture, color: 0xffc9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.17 }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, CURB + 0.012, z);
      this.scene.add(glow, pool);
    }
    this.scene.add(b.build());
  }

  /* Fontaine, palmiers, bancs. */
  addDecor(item) {
    const id = modelOf(item);
    if (!hasModel(id)) return;
    const f = footprint(item, 0.3);
    const model = buildModel(id, id === "palmier" ? item.width / 100 : item.width * U, f.h * U);
    model.position.set(item.x * U, CURB + (id === "fontaine" ? 0.04 : 0), item.y * U);
    this.scene.add(model);
  }

  addPlace(place) {
    const f = footprint(place);
    const W = f.w * U;
    const D = f.h * U;
    const model = buildModel(hasModel(place.id) ? place.id : "boutique", W, D);
    model.position.set(place.x * U, CURB, place.y * U);
    model.userData.lit.userData.place = place;
    this.scene.add(model);

    // cercle lumineux devant la porte
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(place.x * U, CURB + 0.03, place.y * U + 0.24);
    this.scene.add(ring);

    const label = document.createElement("div");
    label.className = "city-label";
    const star = document.createElement("div");
    star.className = "city-star";
    star.textContent = "⭐";
    star.hidden = true;
    const name = document.createElement("span");
    label.append(star, name);
    this.labelsEl.appendChild(label);

    const height = model.userData.height;
    const top = new THREE.Vector3(place.x * U, CURB + height + 0.1, place.y * U - D * 0.5);
    const materials = [];
    model.traverse((o) => { if (o.material) materials.push(o.material); });
    this.places.set(place.id, { place, model, ring, label, name, star, top, W, D, height, materials, opacity: 1 });
  }

  /* Deux voitures par voie de circulation. */
  addCars(lane, index) {
    const length = (lane.axis === "x" ? this.city.world.width : this.city.world.height) * U;
    for (let n = 0; n < 2; n++) {
      const paint = n === 0 ? lane.color : "#ffffff";
      const b = new Builder();
      b.box(0.92, 0.2, 0.44, paint, 0, 0.2, 0);
      b.box(0.5, 0.17, 0.38, paint, -0.06, 0.38, 0);
      b.box(0.46, 0.03, 0.34, paint, -0.06, 0.475, 0);
      b.box(0.44, 0.11, 0.39, "#bfefff", -0.06, 0.385, 0, { glow: true }); // vitres
      b.box(0.04, 0.13, 0.34, "#bfefff", 0.2, 0.385, 0, { glow: true });
      b.box(0.04, 0.13, 0.34, "#bfefff", -0.32, 0.385, 0, { glow: true });
      b.box(0.06, 0.08, 0.46, "#f4f0fa", 0.45, 0.14, 0);
      b.box(0.06, 0.08, 0.46, "#f4f0fa", -0.45, 0.14, 0);
      for (const [wx, wz] of [[0.28, 0.21], [0.28, -0.21], [-0.28, 0.21], [-0.28, -0.21]]) {
        b.cyl(0.1, 0.1, 0.08, "#1a0530", wx, 0.1, wz, { rx: Math.PI / 2, seg: 10 });
        b.cyl(0.045, 0.045, 0.09, "#e9e4f2", wx, 0.1, wz, { rx: Math.PI / 2, seg: 8 });
      }
      for (const wz of [0.14, -0.14]) {
        b.box(0.03, 0.06, 0.1, "#fff3c4", 0.465, 0.24, wz, { glow: true });
        b.box(0.03, 0.05, 0.1, "#ff2e60", -0.465, 0.24, wz, { glow: true });
      }
      const car = b.build({ shadows: false });
      const beam = haloSprite(0xfff0c0, 0.7, 0.6);
      beam.position.set(0.6, 0.2, 0);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.72),
        new THREE.MeshBasicMaterial({ map: this.blobTexture, color: 0x12031f, transparent: true, opacity: 0.5, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.012;
      car.add(beam, shadow);
      car.rotation.y = lane.axis === "x" ? (lane.dir > 0 ? 0 : Math.PI) : (lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      this.scene.add(car);
      this.cars.push({ car, lane, length, t: ((index * 0.37 + n * 0.5) % 1) * (length + 6) - 3, speed: lane.speed * U });
    }
  }

  /* Ombre ronde sous un personnage. */
  blobShadow(size) {
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshBasicMaterial({ map: this.blobTexture, color: 0x12031f, transparent: true, opacity: 0.5, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.setScalar(size);
    this.scene.add(shadow);
    return shadow;
  }

  addPlayer() {
    this.player = new Character(this.state.look || {}, { size: PLAYER_SIZE, lookUp: 0.42 });
    this.lookKey = JSON.stringify(this.state.look || {});
    this.playerShadow = this.blobShadow(0.7);
    this.playerHit = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.0, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.playerHit.position.y = 0.5;
    this.playerHit.userData.me = true;
    this.player.group.add(this.playerHit);
    this.scene.add(this.player.group);
  }

  /* Un habitant qui se promène : { id, route: [[x, y], ...] } dans city.json. */
  addWalker(w) {
    const who = this.people[w.id];
    if (!who?.look || !w.route?.length) return;
    const char = new Character(who.look, { size: NPC_SIZE, lookUp: 0.3 });
    const start = this.freePoint(w.route[0][0], w.route[0][1]);
    char.group.position.set(start.x * U, CURB, start.y * U);
    char.face((w.route[0][0] * 7) % 6.28, true);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.15, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.58;
    char.group.add(hit);
    this.scene.add(char.group);
    const npc = { id: w.id, who, char, hit, route: w.route, index: 0, path: [], wait: 1 + this.npcs.length * 1.3, shadow: this.blobShadow(0.64) };
    hit.userData.npc = npc;
    npc.star = document.createElement("div"); // étoile quand l'histoire demande d'aller lui parler
    npc.star.className = "city-npc-star"; // le conteneur suit l'habitant, l'étoile à l'intérieur rebondit
    npc.star.innerHTML = '<div class="city-star">⭐</div>';
    npc.star.hidden = true;
    this.labelsEl.appendChild(npc.star);
    this.npcs.push(npc);
  }

  /* Paillettes qui tombent doucement sur la ville. */
  addSparkles() {
    const count = 160;
    const pos = new Float32Array(count * 3);
    const rnd = seededRandom(99);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rnd() - 0.5) * 14;
      pos[i * 3 + 1] = rnd() * 6;
      pos[i * 3 + 2] = (rnd() - 0.5) * 18;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.sparkles = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.07, map: this.blobTexture, color: 0xffd6f3, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.sparkles.renderOrder = 9500;
    this.sparkles.frustumCulled = false;
    this.scene.add(this.sparkles);
  }

  /* ---------- État venu de l'interface ---------- */

  /* state : { rankId, target (id du lieu de l'objectif en cours ou null), look (apparence de l'héroïne),
     talkTarget (habitant à qui l'histoire demande de parler, ou null) } */
  refresh(state) {
    this.state = { ...this.state, ...state };
    const lookKey = JSON.stringify(this.state.look || {});
    if (lookKey !== this.lookKey) {
      this.lookKey = lookKey;
      this.player.setLook(this.state.look || {});
    }
    for (const n of this.npcs) n.star.hidden = this.state.talkTarget !== n.id;
    for (const v of this.places.values()) {
      const locked = this.state.rankId < (v.place.minRank || 1);
      const target = this.state.target === v.place.id && !locked;
      v.model.userData.lit.material.color.set(locked ? 0x9488b3 : 0xffffff);
      v.model.userData.glow?.material.color.set(locked ? 0x5f5480 : 0xffffff);
      v.model.children.forEach((c) => { if (c.isSprite) c.visible = !locked; });
      v.name.textContent = locked ? `🔒 ${v.place.name}` : `${v.place.emoji} ${v.place.name}`;
      v.label.classList.toggle("is-locked", locked);
      v.star.hidden = !target;
      v.ring.visible = !locked;
      v.ring.material.color.set(target ? COLORS.ringTarget : COLORS.ring);
      v.ring.userData.target = target;
    }
  }

  /* ---------- Déplacements ---------- */

  get playerPos() {
    const p = this.player.group.position;
    return { x: p.x / U, y: p.z / U };
  }

  freePoint(x, y) {
    const c = cellOf(this.grid, x, y);
    const free = nearestFree(this.grid, c.cx, c.cy);
    if (free.cx === c.cx && free.cy === c.cy) return { x, y };
    return { x: (free.cx + 0.5) * this.grid.tile, y: (free.cy + 0.5) * this.grid.tile };
  }

  /* Chemin à pied entre deux points du plan (liste de points), ou null. */
  route(from, to) {
    const { width, height } = this.city.world;
    const a = cellOf(this.grid, from.x, from.y);
    const start = nearestFree(this.grid, a.cx, a.cy);
    const dest = this.freePoint(Math.max(10, Math.min(width - 10, to.x)), Math.max(10, Math.min(height - 10, to.y)));
    const cells = findPath(this.grid, start, cellOf(this.grid, dest.x, dest.y));
    if (!cells) return null;
    const pts = pathToPoints(this.grid, cells);
    pts.shift();
    pts.push(dest);
    return pts;
  }

  /* x, y : coordonnées du plan de la ville (pixels). */
  handleTap(x, y, place = null) {
    if (place) {
      if (this.state.rankId < (place.minRank || 1)) {
        this.bridge.onLocked?.(place);
        return;
      }
      this.pendingPlace = place;
      this.walkTo(place.x, place.y + 24);
      return;
    }
    this.pendingPlace = null;
    this.walkTo(x, y);
    this.showTapMarker(x, y);
  }

  walkTo(x, y) {
    const pts = this.route(this.playerPos, { x, y });
    if (!pts) return;
    this.path = pts;
    if (!this.path.length) this.arrive();
  }

  /* On touche un habitant : il s'arrête, salue et dit un mot ; l'héroïne s'approche. */
  greet(npc) {
    const me = this.player.group.position;
    const p = npc.char.group.position;
    npc.path = [];
    npc.wait = 4.5;
    npc.char.face(Math.atan2(me.x - p.x, me.z - p.z));
    npc.char.wave(2.2);
    const lines = npc.who.lines || ["Coucou !"];
    this.say(npc, this.bridge.onTalk?.(npc.id) || lines[Math.floor(Math.random() * lines.length)]);
    const d = Math.hypot(me.x - p.x, me.z - p.z);
    if (d > 0.9) {
      const k = 0.7 / d;
      this.pendingPlace = null;
      this.walkTo((p.x + (me.x - p.x) * k) / U, (p.z + (me.z - p.z) * k) / U);
    } else {
      this.player.face(Math.atan2(p.x - me.x, p.z - me.z));
      this.idleTime = -2;
    }
  }

  /* On touche l'héroïne : elle s'arrête, se tourne vers nous et fait coucou. */
  cheer() {
    this.path = [];
    this.pendingPlace = null;
    this.player.face(0);
    this.player.wave(1.8);
    this.idleTime = 1;
  }

  /* Bulle de dialogue au-dessus d'un habitant. */
  say(npc, text) {
    if (!this.bubble) {
      this.bubble = document.createElement("div");
      this.bubble.className = "city-bubble";
      this.bubbleName = document.createElement("b");
      this.bubbleText = document.createElement("span");
      this.bubble.append(this.bubbleName, this.bubbleText);
      this.labelsEl.appendChild(this.bubble);
    }
    this.bubbleName.textContent = npc.who.name;
    this.bubbleName.style.color = npc.who.color || "";
    this.bubbleText.textContent = text;
    this.bubble.hidden = false;
    this.bubbleFor = npc;
    this.bubbleLife = 4.2;
  }

  showTapMarker(x, y) {
    if (!this.tapMarker) {
      this.tapMarker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.15, 24),
        new THREE.MeshBasicMaterial({ color: 0xff2e93, transparent: true, depthWrite: false }));
      this.tapMarker.rotation.x = -Math.PI / 2;
      this.scene.add(this.tapMarker);
    }
    this.tapMarker.position.set(x * U, CURB + 0.03, y * U);
    this.tapMarker.userData.life = 1;
    this.tapMarker.visible = true;
  }

  arrive() {
    const p = this.playerPos;
    this.idleTime = 0;
    this.bridge.onMove?.({ x: Math.round(p.x), y: Math.round(p.y) });
    const place = this.pendingPlace;
    this.pendingPlace = null;
    if (place) {
      this.player.face(Math.PI); // face à la porte
      this.bridge.onEnter?.(place);
    }
  }

  /* ---------- Toucher l'écran ---------- */

  bindInput() {
    let down = null;
    this.canvas.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener("pointerup", (e) => {
      if (!down || this.paused) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 14) return; // c'était un glissement, pas un toucher
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.me) this.cheer();
      else if (hit?.npc) this.greet(hit.npc);
      else if (hit) this.handleTap(hit.x, hit.y, hit.place);
    });
  }

  /* Que touche-t-on à cet endroit de l'écran ? Un habitant, un lieu, ou un point du sol. */
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const targets = [this.playerHit, ...this.npcs.map((n) => n.hit), ...[...this.places.values()].map((v) => v.model.userData.lit)];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length) {
      const data = hits[0].object.userData;
      if (data.me) return { me: true };
      if (data.npc) return { npc: data.npc };
      return { x: data.place.x, y: data.place.y, place: data.place };
    }
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CURB);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(ground, point)) return null;
    return { x: point.x / U, y: point.z / U, place: null };
  }

  /* Position à l'écran d'un point du plan de la ville (pour les tests et les étiquettes). */
  screenOf(x, y, heightUnits = 0) {
    const v = new THREE.Vector3(x * U, CURB + heightUnits, y * U).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return {
      sx: r.left + ((v.x + 1) / 2) * r.width,
      sy: r.top + ((1 - v.y) / 2) * r.height,
      visible: v.z < 1 && Math.abs(v.x) < 0.92 && v.y > -0.72 && v.y < 0.7,
    };
  }

  /* ---------- Caméra et boucle d'animation ---------- */

  layout() {
    if (!this.renderer) return;
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * this.camera.aspect);
    this.baseDist = THREE.MathUtils.clamp(VIEW_WIDTH / 2 / Math.tan(hfov / 2), 5.5, 15);
  }

  updateCamera(dt) {
    const me = this.player.group.position;
    this.zoomNow = THREE.MathUtils.lerp(this.zoomNow ?? this.zoom, this.zoom, 1 - Math.exp(-dt * 5));
    const near = THREE.MathUtils.clamp((1 - this.zoomNow) / 0.38, 0, 1); // 1 = vue de près
    const south = this.city.world.height * U - 1.2; // on ne cadre pas le vide au sud
    const target = new THREE.Vector3(me.x, 0.6, Math.min(me.z - 1.45 + near * 1.1, south));
    this.focus.lerp(target, 1 - Math.exp(-dt * 5));
    this.swoop = Math.max(0, this.swoop - dt / 1.6);
    const ease = this.swoop * this.swoop;
    const pitch = PITCH - near * 0.26 + ease * 0.2;
    const dist = this.baseDist * this.zoomNow * (1 + ease * 1.1);
    this.camera.position.set(this.focus.x, this.focus.y + dist * Math.sin(pitch), this.focus.z + dist * Math.cos(pitch));
    this.camera.lookAt(this.focus);
    // la brume commence derrière l'héroïne, quelle que soit la distance de la caméra
    this.scene.fog.near = dist + 5;
    this.scene.fog.far = dist + 30;
  }

  /* Fait avancer un marcheur le long de son chemin. Renvoie vrai s'il a bougé. */
  advance(group, char, path, step) {
    if (!path.length) return false;
    let budget = step;
    while (budget > 0 && path.length) {
      const target = path[0];
      const dx = target.x * U - group.position.x;
      const dz = target.y * U - group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.02) char.face(Math.atan2(dx, dz));
      if (dist <= budget) {
        group.position.set(target.x * U, CURB, target.y * U);
        path.shift();
        budget -= dist;
      } else {
        group.position.x += (dx / dist) * budget;
        group.position.z += (dz / dist) * budget;
        budget = 0;
      }
    }
    return true;
  }

  updatePlayer(dt) {
    const moving = this.advance(this.player.group, this.player, this.path, SPEED * dt);
    this.player.update(dt, moving, 1);
    if (moving && !this.path.length) this.arrive();
    if (!moving) {
      // au repos depuis un moment : elle se tourne vers nous
      this.idleTime += dt;
      if (this.idleTime > 0.5 && this.idleTime < 0.6) this.player.face(0);
    }
    const p = this.player.group.position;
    this.playerShadow.position.set(p.x, CURB + 0.012, p.z);
  }

  updateWalkers(dt) {
    const me = this.player.group.position;
    for (const n of this.npcs) {
      const g = n.char.group;
      let moving = false;
      if (n.wait > 0) {
        n.wait -= dt;
        // l'héroïne passe tout près : on la regarde
        const d = Math.hypot(me.x - g.position.x, me.z - g.position.z);
        if (d < 1.1) n.char.face(Math.atan2(me.x - g.position.x, me.z - g.position.z));
        if (n.wait <= 0) {
          n.index = (n.index + 1) % n.route.length;
          const [x, y] = n.route[n.index];
          n.path = this.route({ x: g.position.x / U, y: g.position.z / U }, { x, y }) || [];
        }
      } else {
        moving = this.advance(g, n.char, n.path, NPC_SPEED * dt);
        if (!n.path.length) n.wait = 2.5 + ((n.index * 1.7) % 3);
      }
      n.char.update(dt, moving, 0.62);
      n.shadow.position.set(g.position.x, CURB + 0.012, g.position.z);
    }
  }

  updateCars(dt) {
    const walkers = [this.player.group.position, ...this.npcs.map((n) => n.char.group.position)];
    for (const c of this.cars) {
      const along = c.lane.axis === "x" ? c.car.position.x : c.car.position.z;
      // on laisse passer les piétons
      const blocked = walkers.some((p) => {
        const side = c.lane.axis === "x" ? p.z - c.lane.at * U : p.x - c.lane.at * U;
        const ahead = ((c.lane.axis === "x" ? p.x : p.z) - along) * c.lane.dir;
        return Math.abs(side) < 0.42 && ahead > 0 && ahead < 1.5;
      });
      if (!blocked) c.t += c.speed * dt;
      if (c.t > c.length + 3) c.t = -3;
      const p = c.lane.dir > 0 ? c.t : c.length - c.t;
      if (c.lane.axis === "x") c.car.position.set(p, 0, c.lane.at * U);
      else c.car.position.set(c.lane.at * U, 0, p);
    }
  }

  updateSparkles(dt) {
    const pos = this.sparkles.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * (0.35 + (i % 5) * 0.08);
      if (y < 0) y += 6;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    this.sparkles.position.set(this.focus.x, 0, this.focus.z - 2);
  }

  /* Étiquettes des lieux, cercles devant les portes, et bâtiments qui deviennent
     transparents quand l'héroïne passe derrière. */
  updatePlaces(dt, time) {
    const w = innerWidth;
    const h = innerHeight;
    const me = this.player.group.position;
    const reach = 1 / Math.tan(PITCH);
    for (const v of this.places.values()) {
      const p = v.top.clone().project(this.camera);
      const far = this.camera.position.distanceTo(v.top);
      // Sous le bandeau du haut, on ne garde que l'étiquette du lieu tout proche.
      const close = Math.hypot(me.x - v.place.x * U, me.z - v.place.y * U) < 2.6;
      const raw = ((1 - p.y) / 2) * h;
      const visible = p.z < 1 && Math.abs(p.x) < 1.25 && p.y > -1.1 && far < 26 && (raw > 104 || (close && p.y < 1.6));
      v.label.style.display = visible ? "" : "none";
      if (visible) {
        const scale = THREE.MathUtils.clamp(10 / far, 0.6, 1.05);
        const sy = Math.max(raw, 104);
        v.label.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${sy}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
        v.label.style.zIndex = String(1000 - Math.round(far * 10));
      }
      if (v.ring.visible) {
        const pulse = 1 + Math.sin(time * 3.2 + v.place.x) * (v.ring.userData.target ? 0.22 : 0.1);
        v.ring.scale.setScalar(pulse * (v.ring.userData.target ? 1.35 : 1));
      }
      // l'héroïne est-elle cachée derrière ce bâtiment ?
      const dz = v.place.y * U - me.z;
      const hidden = dz > 0.15 && dz < v.D + v.height * reach && Math.abs(me.x - v.place.x * U) < v.W / 2 + 0.25;
      const goal = hidden ? 0.28 : 1;
      if (Math.abs(v.opacity - goal) > 0.005) {
        v.opacity = THREE.MathUtils.lerp(v.opacity, goal, 1 - Math.exp(-dt * 8));
        if (Math.abs(v.opacity - goal) <= 0.005) v.opacity = goal;
        for (const m of v.materials) {
          m.transparent = m.isSpriteMaterial || v.opacity < 1;
          if (!m.isSpriteMaterial) m.opacity = v.opacity;
        }
      }
    }
    for (const n of this.npcs) {
      if (n.star.hidden) continue;
      const g = n.char.group.position;
      const p = new THREE.Vector3(g.x, CURB + NPC_SIZE * 1.2, g.z).project(this.camera);
      n.star.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px, 0) translate(-50%, -100%)`;
      n.star.style.visibility = p.z < 1 ? "visible" : "hidden";
    }
    if (this.bubbleFor) {
      this.bubbleLife -= dt;
      const g = this.bubbleFor.char.group.position;
      const p = new THREE.Vector3(g.x, CURB + NPC_SIZE * 1.12, g.z).project(this.camera);
      this.bubble.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px, 0) translate(-50%, -100%)`;
      if (this.bubbleLife <= 0) {
        this.bubble.hidden = true;
        this.bubbleFor = null;
      }
    }
  }

  /* Si le téléphone peine (moins de 30 images par seconde), on affiche un peu moins fin. */
  watchSpeed(rawDt) {
    this.slowFrames = (this.slowFrames || 0) + (rawDt > 1 / 30 ? 1 : -1);
    this.slowFrames = Math.max(0, this.slowFrames);
    if (this.slowFrames > 45 && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.5);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.layout();
      this.slowFrames = 0;
    }
  }

  frame() {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    if (this.paused) return;
    this.watchSpeed(rawDt);
    const time = this.clock.elapsedTime;
    this.updatePlayer(dt);
    this.updateWalkers(dt);
    this.updateCars(dt);
    this.updateCamera(dt);
    this.updateSparkles(dt);
    if (this.sea) this.sea.material.map.offset.y = (time * 0.03) % 1;
    if (this.tapMarker?.visible) {
      const m = this.tapMarker;
      m.userData.life -= dt * 2.2;
      m.scale.setScalar(1 + (1 - m.userData.life) * 2);
      m.material.opacity = Math.max(0, m.userData.life);
      if (m.userData.life <= 0) m.visible = false;
    }
    this.updatePlaces(dt, time);
    this.renderer.render(this.scene, this.camera);
  }
}
