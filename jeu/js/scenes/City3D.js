/* =======================================================================
   La ville de Nini City en 3D (Three.js) : tout est en volume.
   - Le plan vient de data/city.json (rues, lieux, décor, arbres, voitures,
     habitants qui se promènent).
   - Les lieux sont modélisés dans buildings3d.js, les personnages dans
     character3d.js, à partir de formes simples (voir kit3d.js).
   - On glisse le doigt pour avancer dans cette direction (tant qu'on le
     garde posé), ou on touche le sol pour s'y rendre. On touche un bâtiment
     pour y entrer (ou on marche sur le cercle devant sa porte), un habitant
     pour lui dire bonjour.
   L'interface reçoit les événements par le « pont » (bridge) :
     bridge.onEnter(place), bridge.onLocked(place), bridge.onMove({x, y}),
     bridge.onTalk(id) → la phrase que l'habitant dit dans sa bulle,
     bridge.onDiscover(monument), bridge.onPickup(trésor), bridge.onDistrict(quartier).

   Unités : 1 unité 3D = 100 « pixels » du plan de la ville.
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";
import { buildGrid, cellOf, nearestFree, findPath, pathToPoints, footprint, isFree } from "../systems/pathfinding.js";
import { Builder, haloSprite } from "./kit3d.js";
import { buildModel, hasModel, drawBuilding } from "./buildings3d.js";
import { Character } from "./character3d.js";

const U = 0.01; // pixels du plan → unités 3D
const PITCH = THREE.MathUtils.degToRad(44); // inclinaison de la caméra vers le sol
const FOV = 68; // grand angle : la perspective se sent bien sur un écran de téléphone
const VIEW_WIDTH = 5.0; // largeur de ville visible à hauteur de l'héroïne
const ZOOMS = [1, 0.62, 1.6]; // normal, de près, de haut
const SPEED = 2.5; // unités par seconde, en marchant
const RUN_SPEED = 4.4; // sur les longs trajets, elle court
const STICK_RADIUS = 56; // course du doigt (pixels) pour aller à pleine vitesse
const RUN_FROM = 9; // distance (unités) à partir de laquelle elle court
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
    this.player.group.position.set(p.x * U, this.heightAt(p.x, p.y), p.y * U);
    this.player.face(0, true);
    this.path = [];
    this.pendingPlace = null;
    this.district = null;
    this.focus.set(p.x * U, 0.6, p.y * U - 1.45);
    this.swoop = 1; // la caméra plonge sur la ville en arrivant
    this.refresh(this.state);
    this.explore();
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
    this.releaseStick?.();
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
    const reach = Math.hypot(width, height) * U * 0.5 + 3; // toute la ville tient dans la carte des ombres
    sun.position.set(cx - 26, 44, cz + 18);
    sun.target.position.set(cx, 0, cz);
    sun.castShadow = true;
    const big = this.renderer.capabilities.maxTextureSize >= 4096 && reach > 16;
    sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 140 });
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

    this.spinners = [];
    this.landmarks = new Map();
    this.buildGround(width * U, height * U);
    this.buildSkyline(width * U, (this.city.beach ? this.city.beach.y0 : height) * U);
    this.buildBeach(width * U, height * U);
    this.buildWaters();
    this.buildBuildings();
    this.buildGreenery();
    this.city.decor.forEach((d) => this.addDecor(d));
    (this.city.landmarks || []).forEach((l) => this.addLandmark(l));
    this.addPickups();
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
    if (this.city.blocks) return this.city.blocks;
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
    const base = new THREE.Mesh(new THREE.PlaneGeometry(w + 70, h + 70), new THREE.MeshLambertMaterial({ color: COLORS.street }));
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
    // Tous les trottoirs en deux objets : les dessus dallés, et les bordures.
    const tops = { pos: [], uv: [], nor: [] };
    const edges = new Builder();
    for (const b of this.blocks()) {
      const x1 = b.x * U;
      const x2 = (b.x + b.w) * U;
      const z1 = b.y * U;
      const z2 = (b.y + b.h) * U;
      tops.pos.push(x1, CURB, z2, x2, CURB, z2, x2, CURB, z1, x1, CURB, z2, x2, CURB, z1, x1, CURB, z1);
      for (const [x, z] of [[x1, z2], [x2, z2], [x2, z1], [x1, z2], [x2, z1], [x1, z1]]) tops.uv.push(x / 0.8, z / 0.8);
      for (let i = 0; i < 6; i++) tops.nor.push(0, 1, 0);
      edges.box(b.w * U + 0.1, CURB * 0.6, b.h * U + 0.1, COLORS.curb, (x1 + x2) / 2, CURB * 0.3, (z1 + z2) / 2);
      edges.box(b.w * U, CURB * 0.9, b.h * U, COLORS.block, (x1 + x2) / 2, CURB * 0.5, (z1 + z2) / 2);
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute("position", new THREE.Float32BufferAttribute(tops.pos, 3));
    topGeo.setAttribute("normal", new THREE.Float32BufferAttribute(tops.nor, 3));
    topGeo.setAttribute("uv", new THREE.Float32BufferAttribute(tops.uv, 2));
    const pavement = new THREE.Mesh(topGeo, new THREE.MeshLambertMaterial({ color: COLORS.block, map: paving }));
    pavement.receiveShadow = true;
    this.scene.add(pavement);
    const curbs = edges.build({ shadows: false });
    this.scene.add(curbs);

    // pelouses, place de la fontaine et fleurs
    const rnd = seededRandom(7);
    const deco = new Builder();
    for (const lawn of this.city.lawns) {
      const lw = lawn.w * U;
      const lh = lawn.h * U;
      const cx = (lawn.x + lawn.w / 2) * U;
      const cz = (lawn.y + lawn.h / 2) * U;
      deco.box(lw + 0.1, 0.03, lh + 0.1, lawn.plaza ? COLORS.plazaEdge : COLORS.lawnEdge, cx, CURB + 0.015, cz);
      deco.box(lw, 0.05, lh, lawn.plaza ? COLORS.plaza : lawn.park ? 0x7fe0b8 : COLORS.lawn, cx, CURB + 0.025, cz);
      if (lawn.plaza) continue;
      const flowers = Math.min(160, Math.round(lw * lh * 2.6));
      for (let i = 0; i < flowers; i++) {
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
        if (vs.y > hs.y || vs.y + vs.h < hs.y + hs.h || hs.x > vs.x || hs.x + hs.w < vs.x + vs.w) continue;
        for (let k = 0; k < 5; k++) {
          const off = 8 + k * 16;
          dashes.push({ x: vs.x - 16, y: hs.y + off, w: 20, h: 8 }, { x: vs.x + vs.w + 16, y: hs.y + off, w: 20, h: 8 });
          if (hs.y - 16 > vs.y) dashes.push({ x: vs.x + off, y: hs.y - 16, w: 8, h: 20 });
          if (hs.y + hs.h + 16 < vs.y + vs.h) dashes.push({ x: vs.x + off, y: hs.y + hs.h + 16, w: 8, h: 20 });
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

    for (let z = -5.5; z < h - 0.5; z += 1.9) {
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

  /* Au sud de la ville : le sable, la mer, la jetée et le ponton. */
  buildBeach(w, h) {
    const beach = this.city.beach || { y0: this.city.world.height, y1: this.city.world.height + 240 };
    const z0 = beach.y0 * U;
    const z1 = beach.y1 * U;
    const sand = new THREE.Mesh(new THREE.BoxGeometry(w + 60, 0.05, z1 - z0 + 0.4), new THREE.MeshLambertMaterial({ color: 0xffd9c2 }));
    sand.position.set(w / 2, 0.025, (z0 + z1) / 2 + 0.2);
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
    seaTex.repeat.set(Math.round((w + 60) / 4), 5);
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(w + 60, 24), new THREE.MeshBasicMaterial({ map: seaTex }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.set(w / 2, 0.02, z1 + 12);
    this.scene.add(this.sea);

    const b = new Builder();
    // parasols et serviettes sur le sable
    const rnd = seededRandom(31);
    for (let x = 0.9; x < w - 0.5; x += 1.5 + rnd() * 0.8) {
      if ((this.city.walkways || []).some((r) => Math.abs(x - (r.x + r.w / 2) * U) < 1.1)) continue;
      const z = z0 + 0.9 + rnd() * (z1 - z0 - 1.5);
      const hot = rnd() < 0.5;
      b.cyl(0.015, 0.015, 0.6, "#ffffff", x, 0.35, z, { seg: 5 });
      b.cone(0.36, 0.17, hot ? "#ff5fae" : "#fff5fb", x, 0.71, z, { seg: 8 });
      b.box(0.3, 0.012, 0.5, hot ? "#7af3ff" : "#ffd84d", x + 0.1, 0.06, z + 0.25, { ry: 0.3 });
    }
    // jetée et ponton : des planches sur pilotis, avec une rambarde
    for (const r of this.city.walkways || []) {
      const cx = (r.x + r.w / 2) * U;
      const rw = r.w * U;
      const za = r.y * U - 0.2;
      const zb = (r.y + r.h) * U;
      b.box(rw, 0.08, zb - za, "#e7c9a8", cx, 0.12, (za + zb) / 2);
      for (let z = za + 0.2; z < zb; z += 0.36) b.box(rw, 0.012, 0.03, "#c9a37a", cx, 0.166, z);
      for (let z = za + 0.5; z < zb; z += 0.9) {
        for (const s of [-1, 1]) {
          b.cyl(0.035, 0.035, 0.5, "#8a5a3e", cx + s * (rw / 2 - 0.02), -0.05, z, { seg: 6 });
          b.cyl(0.02, 0.02, 0.36, "#fff0f8", cx + s * (rw / 2 - 0.03), 0.34, z, { seg: 5 });
        }
      }
      for (const s of [-1, 1]) b.box(0.03, 0.03, zb - za - 0.5, "#ff9fd0", cx + s * (rw / 2 - 0.03), 0.5, (za + zb) / 2 + 0.2);
    }
    this.scene.add(b.build());
  }

  /* Lacs et bassins (data : waters, des ovales). */
  buildWaters() {
    const waters = this.city.waters || [];
    if (!waters.length) return;
    const tex = canvasTexture(128, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      grad.addColorStop(0, "#9ff3ff");
      grad.addColorStop(1, "#5cc6ee");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });
    for (const wtr of waters) {
      const rim = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshLambertMaterial({ color: 0xf6dccb }));
      rim.rotation.x = -Math.PI / 2;
      rim.scale.set(wtr.rx * U + 0.12, wtr.ry * U + 0.12, 1);
      rim.position.set(wtr.x * U, CURB + 0.056, wtr.y * U);
      const water = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: tex }));
      water.rotation.x = -Math.PI / 2;
      water.scale.set(wtr.rx * U, wtr.ry * U, 1);
      water.position.set(wtr.x * U, CURB + 0.062, wtr.y * U);
      this.scene.add(rim, water);
    }
  }

  /* Immeubles du décor, fusionnés par grands carrés de ville : ceux qui sont hors de l'écran ne coûtent rien. */
  buildBuildings() {
    const chunks = new Map();
    for (const item of this.city.buildings || []) {
      const key = `${Math.floor(item.x / 900)}:${Math.floor(item.y / 980)}`;
      if (!chunks.has(key)) chunks.set(key, new Builder());
      drawBuilding(chunks.get(key), { x: item.x * U, z: item.y * U, w: item.w * U, d: item.d * U, h: item.h, style: item.style, tint: item.tint });
    }
    for (const b of chunks.values()) {
      const group = b.build();
      group.position.y = CURB;
      this.scene.add(group);
    }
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
    const lamps = this.city.lamps || [];
    const halos = new Float32Array(lamps.length * 3);
    const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16),
      new THREE.MeshBasicMaterial({ map: this.blobTexture, color: 0xffc9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.17 }), lamps.length);
    const m = new THREE.Matrix4();
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    lamps.forEach((l, i) => {
      const x = l.x * U;
      const z = l.y * U;
      const base = l.y >= (this.city.beach?.y1 ?? Infinity) ? 0.16 : CURB; // sur la jetée
      b.cyl(0.05, 0.06, 0.06, "#5d3a9b", x, base + 0.03, z, { seg: 8 });
      b.cyl(0.02, 0.028, 1.15, "#5d3a9b", x, base + 0.575, z, { seg: 6 });
      b.cyl(0.06, 0.03, 0.05, "#5d3a9b", x, base + 1.15, z, { seg: 8 });
      b.sphere(0.085, "#fff3c4", x, base + 1.24, z, { seg: 8, rings: 6, glow: true });
      halos.set([x, base + 1.2, z], i * 3);
      m.compose(new THREE.Vector3(x, base + 0.012, z), flat, new THREE.Vector3(1, 1, 1));
      pools.setMatrixAt(i, m);
    });
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(halos, 3));
    const haloPoints = new THREE.Points(haloGeo, new THREE.PointsMaterial({
      size: 1.5, map: this.blobTexture, color: 0xffd9a8, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    haloPoints.renderOrder = 9000;
    pools.frustumCulled = false;
    haloPoints.frustumCulled = false;
    this.scene.add(pools, haloPoints);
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

  /* Un monument à découvrir : son modèle, et une étiquette qui n'apparaît qu'une fois découvert. */
  addLandmark(item) {
    if (!hasModel(item.model)) return;
    const f = footprint(item);
    const model = buildModel(item.model, f.w * U, f.h * U);
    const onWater = item.y >= (this.city.beach?.y1 ?? Infinity);
    model.position.set(item.x * U, onWater ? (item.solid === false ? 0.02 : 0.16) : CURB + (item.model === "lac" ? 0.06 : 0), item.y * U);
    this.scene.add(model);
    model.userData.spinners.forEach((sp) => this.spinners.push(sp));
    const label = document.createElement("div");
    label.className = "city-label city-label--landmark";
    const name = document.createElement("span");
    const star = document.createElement("div"); // étoile quand l'histoire demande d'y aller
    star.className = "city-star";
    star.textContent = "⭐";
    star.hidden = true;
    label.append(star, name);
    label.style.display = "none";
    this.labelsEl.appendChild(label);
    const top = new THREE.Vector3(item.x * U, Math.min(model.userData.height, 3.2) + 0.3, item.y * U - f.h * U * 0.5);
    this.landmarks.set(item.id, { item, model, label, name, star, top, found: false, near: false, target: false, radius: Math.max(f.w, f.h) * U * 0.5 + 1.1 });
  }

  /* Trésors à ramasser : de petites gemmes qui tournent (un seul objet pour toutes). */
  addPickups() {
    const max = 40;
    this.pickupMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.17, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), max);
    this.pickupMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.pickupMesh.count = 0;
    this.pickupMesh.frustumCulled = false;
    this.scene.add(this.pickupMesh);
    this.pickups = [];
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
     talkTarget (habitant à qui l'histoire demande de parler, ou null),
     found (monuments déjà découverts), pickups (trésors du jour : [{ id, x, y, kind }]) } */
  refresh(state) {
    this.state = { ...this.state, ...state };
    const lookKey = JSON.stringify(this.state.look || {});
    if (lookKey !== this.lookKey) {
      this.lookKey = lookKey;
      this.player.setLook(this.state.look || {});
    }
    for (const n of this.npcs) n.star.hidden = this.state.talkTarget !== n.id;
    const found = new Set(this.state.found || []);
    for (const v of this.landmarks.values()) {
      v.found = found.has(v.item.id);
      v.name.textContent = `${v.item.emoji} ${v.item.name}`;
      const target = this.state.targetLandmark === v.item.id;
      if (target && !v.target) v.near = false; // nouvel objectif : y être déjà compte dès le prochain pas
      v.target = target;
      v.star.hidden = !target;
    }
    this.pickups = (this.state.pickups || []).slice(0, 40);
    this.pickupMesh.count = this.pickups.length;
    const gold = new THREE.Color(0xffd84d);
    const gem = new THREE.Color(0x7af3ff);
    this.pickups.forEach((pk, i) => this.pickupMesh.setColorAt(i, pk.kind === "sparkle" ? gem : gold));
    if (this.pickupMesh.instanceColor) this.pickupMesh.instanceColor.needsUpdate = true;
    for (const v of this.places.values()) {
      const locked = this.state.rankId < (v.place.minRank || 1);
      const target = this.state.target === v.place.id && !locked;
      v.model.userData.lit.material.color.set(locked ? 0x9488b3 : 0xffffff);
      v.model.userData.glow?.material.color.set(locked ? 0x5f5480 : 0xffffff);
      v.model.children.forEach((c) => { if (c.isSprite) c.visible = !locked; });
      const custom = this.state.placeLabels?.[v.place.id];
      v.name.textContent = locked ? `🔒 ${v.place.name}` : custom || `${v.place.emoji} ${v.place.name}`;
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
      this.doorLatch = place.id; // en ressortant, il faudra s'éloigner avant de pouvoir rentrer au doigt
      this.bridge.onEnter?.(place);
    }
  }

  /* ---------- Toucher l'écran ---------- */

  bindInput() {
    let touch = null; // doigt posé : { id, x, y, stick (vrai dès qu'il glisse) }
    const stickEl = document.createElement("div");
    stickEl.className = "city-stick";
    stickEl.hidden = true;
    const knob = document.createElement("i");
    stickEl.appendChild(knob);
    this.labelsEl.appendChild(stickEl);
    const release = () => {
      const wasStick = touch?.stick;
      touch = null;
      this.stick = null;
      stickEl.hidden = true;
      if (wasStick) {
        const p = this.playerPos;
        this.bridge.onMove?.({ x: Math.round(p.x), y: Math.round(p.y) });
        this.idleTime = 0;
      }
      return wasStick;
    };
    this.releaseStick = release;
    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.paused || touch) return;
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY, stick: false };
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!touch || e.pointerId !== touch.id || this.paused) return;
      const dx = e.clientX - touch.x;
      const dy = e.clientY - touch.y;
      const len = Math.hypot(dx, dy);
      if (!touch.stick) {
        if (len < 16) return; // tant que le doigt ne glisse pas, c'est peut-être un simple toucher
        touch.stick = true;
        this.path = [];
        this.pendingPlace = null;
        stickEl.style.transform = `translate3d(${touch.x}px, ${touch.y}px, 0)`;
        stickEl.hidden = false;
      }
      const k = Math.min(1, len / STICK_RADIUS);
      const ux = len ? dx / len : 0;
      const uy = len ? dy / len : 0;
      this.stick = { x: ux * k, y: uy * k };
      knob.style.transform = `translate(${ux * k * STICK_RADIUS}px, ${uy * k * STICK_RADIUS}px)`;
    });
    const end = (e) => {
      if (!touch || e.pointerId !== touch.id) return;
      const start = touch;
      if (release() || this.paused) return; // c'était un glissement : elle s'arrête
      if (e.type === "pointercancel") return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14) return;
      const hit = this.pick(e.clientX, e.clientY);
      if (hit?.me) this.cheer();
      else if (hit?.npc) this.greet(hit.npc);
      else if (hit) this.handleTap(hit.x, hit.y, hit.place);
    };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
  }

  /* Peut-on se tenir à cet endroit (unités 3D) ? */
  walkable(x, z) {
    const { width, height } = this.city.world;
    const px = x / U;
    const py = z / U;
    if (px < 8 || py < 8 || px > width - 8 || py > height - 8) return false;
    const c = cellOf(this.grid, px, py);
    return isFree(this.grid, c.cx, c.cy);
  }

  /* Déplacement au doigt : elle avance dans la direction du glissement et longe les obstacles.
     Renvoie vrai si elle a bougé. */
  moveWithStick(dt) {
    const mag = Math.hypot(this.stick.x, this.stick.y);
    if (mag < 0.18) return false;
    const g = this.player.group;
    const dx = this.stick.x / mag;
    const dz = this.stick.y / mag;
    this.sprinting = mag > 0.9;
    const step = (this.sprinting ? RUN_SPEED : SPEED * (0.55 + mag * 0.5)) * dt;
    const pad = 0.1; // on garde une petite marge avec les murs
    const tryMove = (mx, mz) => {
      const nx = g.position.x + mx * step;
      const nz = g.position.z + mz * step;
      if (!this.walkable(nx + Math.sign(mx) * pad, nz + Math.sign(mz) * pad)) return false;
      g.position.x = nx;
      g.position.z = nz;
      return true;
    };
    const moved = tryMove(dx, dz) || (Math.abs(dx) > 0.2 && tryMove(Math.sign(dx), 0)) || (Math.abs(dz) > 0.2 && tryMove(0, Math.sign(dz)));
    this.player.face(Math.atan2(dx, dz));
    if (moved) this.checkDoors();
    return moved;
  }

  /* En marchant au doigt, on entre dans un lieu en passant sur le cercle devant sa porte. */
  checkDoors() {
    const me = this.player.group.position;
    for (const v of this.places.values()) {
      const d = Math.hypot(me.x - v.place.x * U, me.z - (v.place.y * U + 0.24));
      if (this.doorLatch === v.place.id) {
        if (d > 0.75) this.doorLatch = null; // elle s'est éloignée : la porte « se réarme »
        continue;
      }
      if (d > 0.3) continue;
      this.doorLatch = v.place.id;
      if (this.state.rankId < (v.place.minRank || 1)) {
        this.bridge.onLocked?.(v.place);
        continue;
      }
      this.releaseStick?.();
      this.player.face(Math.PI);
      this.bridge.onEnter?.(v.place);
      return;
    }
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
        group.position.set(target.x * U, group.position.y, target.y * U);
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

  /* Distance qu'il reste à parcourir sur le chemin en cours (unités 3D). */
  remaining() {
    let from = this.player.group.position;
    let total = 0;
    let px = from.x;
    let pz = from.z;
    for (const pt of this.path) {
      total += Math.hypot(pt.x * U - px, pt.y * U - pz);
      px = pt.x * U;
      pz = pt.y * U;
    }
    return total;
  }

  /* Emmène l'héroïne d'un coup à un endroit du plan (taxi). */
  teleport(x, y) {
    const p = this.freePoint(x, y);
    this.path = [];
    this.pendingPlace = null;
    this.player.group.position.set(p.x * U, this.heightAt(p.x, p.y), p.y * U);
    this.player.face(0, true);
    this.focus.set(p.x * U, 0.6, p.y * U - 1.45);
    this.swoop = 0.6;
    this.idleTime = 1;
    this.bridge.onMove?.({ x: Math.round(p.x), y: Math.round(p.y) });
    this.explore();
  }

  /* Hauteur du sol : le trottoir en ville, les planches sur la jetée. */
  heightAt(x, y) {
    return y >= (this.city.beach?.y1 ?? Infinity) ? 0.16 : CURB;
  }

  /* Ce que la promenade fait découvrir : monuments, trésors, changement de quartier. */
  explore() {
    const me = this.player.group.position;
    for (const v of this.landmarks.values()) {
      const dist = Math.hypot(me.x - v.item.x * U, me.z - (v.item.y * U - v.radius * 0.3));
      if (dist < v.radius) {
        if (v.near) continue;
        v.near = true; // on ne prévient qu'une fois par passage
        v.found = true;
        this.bridge.onNear?.(v.item);
      } else if (dist > v.radius + 0.6) {
        v.near = false;
      }
    }
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      if (Math.hypot(me.x - pk.x * U, me.z - pk.y * U) < 0.5) {
        pk.taken = true;
        this.bridge.onPickup?.(pk);
      }
    }
    const x = me.x / U;
    const y = me.z / U;
    // le quartier le plus proche (dans une rue, on est entre deux pâtés de maisons)
    let district = null;
    let best = Infinity;
    for (const d of this.city.districts || []) {
      for (const [rx, ry, rw, rh] of d.rects) {
        const dist = Math.hypot(Math.max(rx - x, 0, x - (rx + rw)), Math.max(ry - y, 0, y - (ry + rh)));
        if (dist < best) {
          best = dist;
          district = d;
        }
      }
    }
    if (district && district.id !== this.district) {
      this.district = district.id;
      this.bridge.onDistrict?.(district);
    }
  }

  updatePlayer(dt) {
    let moving;
    if (this.stick) {
      moving = this.moveWithStick(dt);
      if (!moving) this.sprinting = false;
    } else {
      const far = this.path.length ? this.remaining() : 0;
      this.sprinting = this.path.length ? (this.sprinting ? far > 2.5 : far > RUN_FROM) : false;
      const speed = this.sprinting ? RUN_SPEED : SPEED;
      moving = this.advance(this.player.group, this.player, this.path, speed * dt);
    }
    this.player.update(dt, moving, this.sprinting ? 1.45 : 1);
    if (moving) {
      this.player.group.position.y = this.heightAt(this.player.group.position.x / U, this.player.group.position.z / U);
      this.exploreTimer = (this.exploreTimer || 0) + dt;
      if (this.exploreTimer > 0.2) {
        this.exploreTimer = 0;
        this.explore();
      }
    }
    if (moving && !this.stick && !this.path.length) this.arrive();
    if (!moving) {
      // au repos depuis un moment : elle se tourne vers nous
      this.idleTime += dt;
      if (this.idleTime > 0.5 && this.idleTime < 0.6) this.player.face(0);
    }
    const p = this.player.group.position;
    this.playerShadow.position.set(p.x, p.y + 0.012, p.z);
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
    for (const v of this.landmarks.values()) {
      const p = v.top.clone().project(this.camera);
      const far = this.camera.position.distanceTo(v.top);
      const raw = ((1 - p.y) / 2) * h;
      const visible = (v.found || v.target) && p.z < 1 && Math.abs(p.x) < 1.2 && p.y > -1.05 && raw > 104 && far < (v.target ? 45 : 22);
      v.label.style.display = visible ? "" : "none";
      if (visible) {
        const scale = THREE.MathUtils.clamp(9 / far, 0.55, 0.9);
        v.label.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${raw}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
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

  updatePickups(time) {
    if (!this.pickups.length) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const none = new THREE.Vector3(0, 0, 0);
    this.pickups.forEach((pk, i) => {
      q.setFromAxisAngle(up, time * 2 + i);
      const y = this.heightAt(pk.x, pk.y) + 0.42 + Math.sin(time * 2.4 + i) * 0.07;
      m.compose(new THREE.Vector3(pk.x * U, y, pk.y * U), q, pk.taken ? none : one);
      this.pickupMesh.setMatrixAt(i, m);
    });
    this.pickupMesh.instanceMatrix.needsUpdate = true;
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
    for (const sp of this.spinners) sp.object.rotation[sp.axis] += dt * sp.speed;
    this.updatePickups(time);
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
