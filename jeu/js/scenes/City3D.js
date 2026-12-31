/* =======================================================================
   La ville de Nini City en 3D (Three.js).
   - Le plan vient de data/city.json (mêmes données que la ville en 2D).
   - Sol, trottoirs, pelouses, immeubles du décor, arbres, lampadaires et
     voitures sont de vrais volumes 3D.
   - Les lieux illustrés (boutique, café…) et l'héroïne sont des « cartes »
     dessinées, posées debout dans ce décor.
   - On touche le sol pour s'y rendre, un bâtiment pour y entrer.
   L'interface reçoit les événements par le « pont » (bridge) :
     bridge.onEnter(place), bridge.onLocked(place), bridge.onMove({x, y}).

   Unités : 1 unité 3D = 100 « pixels » du plan de la ville.
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";
import { buildGrid, cellOf, nearestFree, findPath, pathToPoints } from "../systems/pathfinding.js";

const U = 0.01; // pixels du plan → unités 3D
const PITCH = THREE.MathUtils.degToRad(52); // inclinaison de la caméra vers le sol
const TILT = THREE.MathUtils.degToRad(22); // les cartes dessinées sont un peu penchées vers l'arrière
const CARD_K = 1 / Math.cos(PITCH - TILT); // compense l'écrasement dû à la vue plongeante
const FOV = 52;
const VIEW_WIDTH = 6.4; // largeur de ville visible à hauteur de l'héroïne
const SPEED = 2.6; // unités par seconde
const PLAYER_HEIGHT = 1.0;
const CURB = 0.06; // hauteur des trottoirs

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
const FLOWERS = [0xff7ac4, 0xffffff, 0xffe066, 0xc9a6f2];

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
    this.rings = [];
    this.zoom = 1;
    this.swoop = 0;
    this.walkTime = 0;
    this.clock = new THREE.Clock();
    this.frame = this.frame.bind(this);
    this.layout = this.layout.bind(this);
  }

  /* ---------- Démarrage ---------- */

  async start(city, bridge, state) {
    this.city = city;
    this.bridge = bridge;
    this.state = { rankId: 1, target: null, pos: null, ...state };
    if (!this.built) await this.build();
    const spawn = this.state.pos || city.spawn;
    const p = this.freePoint(spawn.x, spawn.y);
    this.player.position.set(p.x * U, CURB, p.y * U);
    this.path = [];
    this.pendingPlace = null;
    this.focus.copy(this.player.position);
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

  toggleZoom() {
    this.zoom = this.zoom === 1 ? 1.55 : 1;
    return this.zoom;
  }

  /* ---------- Construction du décor ---------- */

  async build() {
    const { width, height } = this.city.world;
    this.grid = buildGrid(this.city);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.sky);
    this.scene.fog = new THREE.Fog(COLORS.fog, 13, 36);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
    this.focus = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();

    this.scene.add(new THREE.AmbientLight(0xe6d2ff, 2.2));
    const sun = new THREE.DirectionalLight(0xffc2e2, 1.6);
    sun.position.set(-5, 10, 7);
    this.scene.add(sun);

    this.glowTexture = canvasTexture(128, (g, s) => {
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.25, "rgba(255,240,200,0.55)");
      grad.addColorStop(1, "rgba(255,200,230,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
    });

    const urls = new Set(["assets/city/nima-mini.webp"]);
    [...this.city.places, ...this.city.decor].forEach((item) => urls.add(item.sprite));
    const loader = new THREE.TextureLoader();
    this.textures = new Map();
    await Promise.all([...urls].map(async (url) => {
      const tex = await loader.loadAsync(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.textures.set(url, tex);
    }));

    this.buildGround(width * U, height * U);
    this.buildSkyline(width * U, height * U);
    this.buildBeach(width * U, height * U);
    this.city.decor.forEach((d) => this.addCard(d));
    (this.city.trees || []).forEach((t) => this.addTree(t));
    (this.city.lamps || []).forEach((l) => this.addLamp(l));
    (this.city.traffic || []).forEach((lane, i) => this.addCars(lane, i));
    this.city.places.forEach((p) => this.addPlace(p));
    this.addPlayer();
    this.addSparkles();
    this.bindInput();
    addEventListener("resize", this.layout);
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
    for (const b of this.blocks()) {
      const bw = b.w * U;
      const bh = b.h * U;
      const map = paving.clone();
      map.repeat.set(bw / 0.8, bh / 0.8);
      const top = new THREE.MeshLambertMaterial({ color: COLORS.block, map });
      const side = new THREE.MeshLambertMaterial({ color: COLORS.block });
      const block = new THREE.Mesh(new THREE.BoxGeometry(bw, CURB, bh), [side, side, top, side, side, side]);
      block.position.set((b.x + b.w / 2) * U, CURB / 2, (b.y + b.h / 2) * U);
      this.scene.add(block);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.1, CURB * 0.6, bh + 0.1), curbMat);
      rim.position.set(block.position.x, CURB * 0.3, block.position.z);
      this.scene.add(rim);
    }

    // pelouses et place de la fontaine
    const rnd = seededRandom(7);
    const flowerGeo = new THREE.SphereGeometry(0.035, 6, 5);
    for (const lawn of this.city.lawns) {
      const lw = lawn.w * U;
      const lh = lawn.h * U;
      const cx = (lawn.x + lawn.w / 2) * U;
      const cz = (lawn.y + lawn.h / 2) * U;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.1, 0.03, lh + 0.1),
        new THREE.MeshLambertMaterial({ color: lawn.plaza ? COLORS.plazaEdge : COLORS.lawnEdge }));
      edge.position.set(cx, CURB + 0.015, cz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.05, lh),
        new THREE.MeshLambertMaterial({ color: lawn.plaza ? COLORS.plaza : COLORS.lawn }));
      top.position.set(cx, CURB + 0.025, cz);
      this.scene.add(edge, top);
      if (lawn.plaza) continue;
      for (let i = 0; i < 24; i++) {
        const f = new THREE.Mesh(flowerGeo, new THREE.MeshBasicMaterial({ color: FLOWERS[Math.floor(rnd() * FLOWERS.length)] }));
        f.position.set(cx + (rnd() - 0.5) * (lw - 0.3), CURB + 0.07, cz + (rnd() - 0.5) * (lh - 0.3));
        this.scene.add(f);
      }
    }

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

  /* Immeubles du décor, tout autour de la ville, avec leurs fenêtres allumées. */
  buildSkyline(w, h) {
    const rnd = seededRandom(42);
    const windowTextures = TOWER_COLORS.map((color) => canvasTexture(128, (g, s) => {
      const c = new THREE.Color(color);
      g.fillStyle = `#${c.getHexString()}`;
      g.fillRect(0, 0, s, s);
      const cell = s / 4;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const lit = rnd() < 0.5;
          g.fillStyle = lit ? WINDOW_LIGHTS[Math.floor(rnd() * WINDOW_LIGHTS.length)] : "rgba(20,5,40,0.55)";
          g.fillRect(x * cell + cell * 0.22, y * cell + cell * 0.2, cell * 0.56, cell * 0.6);
        }
      }
    }));
    windowTextures.forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });

    const tower = (x, z, bw, bd, bh) => {
      const i = Math.floor(rnd() * TOWER_COLORS.length);
      const side = (len) => {
        const map = windowTextures[i].clone();
        map.repeat.set(Math.max(1, Math.round(len / 1.1)), Math.max(1, Math.round(bh / 1.1)));
        return new THREE.MeshBasicMaterial({ map });
      };
      const roof = new THREE.MeshLambertMaterial({ color: new THREE.Color(TOWER_COLORS[i]).multiplyScalar(0.55) });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), [side(bd), side(bd), roof, roof, side(bw), side(bw)]);
      mesh.position.set(x, bh / 2, z);
      this.scene.add(mesh);
      if (rnd() < 0.4) { // enseigne lumineuse sur le toit
        const sign = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.5, 0.28, 0.08),
          new THREE.MeshBasicMaterial({ color: [0xff2e93, 0x7af3ff, 0xffd84d][Math.floor(rnd() * 3)] }));
        sign.position.set(x, bh + 0.24, z + bd * 0.3);
        this.scene.add(sign);
      }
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
  }

  /* Au sud de la ville : une promenade, du sable et la mer. */
  buildBeach(w, h) {
    const sand = new THREE.Mesh(new THREE.BoxGeometry(w + 24, 0.05, 2.4), new THREE.MeshLambertMaterial({ color: 0xffd9c2 }));
    sand.position.set(w / 2, 0.025, h + 1.25);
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
    // parasols et palmiers sur le sable
    const palm = this.city.decor.find((d) => d.sprite.includes("palmier"));
    for (let i = 0; i < 7; i++) {
      const x = (60 + i * 170) / U * U; // tous les 170 pixels
      if (palm) this.addCard({ sprite: palm.sprite, x, y: h / U + 70 + (i % 2) * 60, width: 95 + (i % 3) * 12 });
      const umbrella = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      pole.position.y = 0.3;
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.16, 8), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xff5fae : 0xfff5fb, flatShading: true }));
      top.position.y = 0.66;
      umbrella.add(pole, top);
      umbrella.position.set((x + 85) * U, 0.05, h + 1.5 + (i % 2) * 0.5);
      this.scene.add(umbrella);
    }
  }

  /* Une image dessinée posée debout dans le décor. */
  addCard(item, tint = 0xffffff) {
    const tex = this.textures.get(item.sprite);
    const cw = item.width * U;
    const ch = cw * (tex.image.height / tex.image.width) * CARD_K;
    const geo = new THREE.PlaneGeometry(cw, ch);
    geo.translate(0, ch / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.03, color: tint, fog: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -TILT;
    mesh.position.set(item.x * U, CURB, item.y * U);
    mesh.renderOrder = item.y;
    this.scene.add(mesh);

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x1a0530, transparent: true, opacity: 0.28, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(cw * 0.95, cw * 0.3, 1);
    shadow.position.set(item.x * U, CURB + 0.004, item.y * U - cw * 0.05);
    shadow.renderOrder = item.y - 0.5;
    this.scene.add(shadow);
    return { mesh, height: ch, width: cw };
  }

  addPlace(place) {
    const card = this.addCard(place);
    card.mesh.userData.place = place;

    // cercle lumineux devant la porte
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(place.x * U, CURB + 0.008, place.y * U + 0.24);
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

    const top = new THREE.Vector3(place.x * U, CURB + card.height * Math.cos(TILT) + 0.1, place.y * U - card.height * Math.sin(TILT));
    this.places.set(place.id, { place, card, ring, label, name, star, top });
  }

  addTree(t) {
    const group = new THREE.Group();
    const s = t.size || 1;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.55, 6), new THREE.MeshLambertMaterial({ color: 0x7a3b6b }));
    trunk.position.y = 0.275;
    const leafMat = new THREE.MeshLambertMaterial({ color: t.color, flatShading: true });
    const a = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), leafMat);
    a.position.y = 0.78;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), leafMat);
    b.position.set(0.14, 1.08, 0.05);
    group.add(trunk, a, b);
    group.scale.setScalar(s);
    group.rotation.y = (t.x * 13 + t.y * 7) % 6.28;
    group.position.set(t.x * U, CURB, t.y * U);
    this.scene.add(group);
  }

  addLamp(l) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 1.15, 6), new THREE.MeshLambertMaterial({ color: 0x5d3a9b }));
    pole.position.set(l.x * U, CURB + 0.575, l.y * U);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
    head.position.set(l.x * U, CURB + 1.2, l.y * U);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTexture, color: 0xffd9a8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85, fog: false }));
    glow.scale.setScalar(1.5);
    glow.position.copy(head.position);
    glow.renderOrder = 9000;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ map: this.glowTexture, color: 0xffc9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.32 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(l.x * U, CURB + 0.012, l.y * U);
    this.scene.add(pole, head, glow, pool);
  }

  /* Deux voitures par voie de circulation. */
  addCars(lane, index) {
    const length = (lane.axis === "x" ? this.city.world.width : this.city.world.height) * U;
    for (let n = 0; n < 2; n++) {
      const car = new THREE.Group();
      const paint = new THREE.MeshLambertMaterial({ color: n === 0 ? lane.color : "#ffffff" });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.42), paint);
      body.position.y = 0.2;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.17, 0.36), new THREE.MeshLambertMaterial({ color: 0x2a0b3d }));
      cabin.position.set(-0.05, 0.38, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.38), paint);
      roof.position.set(-0.05, 0.47, 0);
      car.add(body, cabin, roof);
      const wheelGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10);
      const wheelMat = new THREE.MeshLambertMaterial({ color: 0x1a0530 });
      for (const [wx, wz] of [[0.28, 0.21], [0.28, -0.21], [-0.28, 0.21], [-0.28, -0.21]]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.09, wz);
        car.add(wheel);
      }
      for (const wz of [0.13, -0.13]) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.09), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
        light.position.set(0.455, 0.22, wz);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.09), new THREE.MeshBasicMaterial({ color: 0xff2e60 }));
        tail.position.set(-0.455, 0.22, wz);
        car.add(light, tail);
      }
      const beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTexture, color: 0xfff0c0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6, fog: false }));
      beam.scale.setScalar(0.7);
      beam.position.set(0.6, 0.2, 0);
      beam.renderOrder = 9000;
      car.add(beam);
      car.rotation.y = lane.axis === "x" ? (lane.dir > 0 ? 0 : Math.PI) : (lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      this.scene.add(car);
      this.cars.push({ car, lane, length, t: ((index * 0.37 + n * 0.5) % 1) * (length + 6) - 3, speed: lane.speed * U });
    }
  }

  addPlayer() {
    const tex = this.textures.get("assets/city/nima-mini.webp");
    const ch = PLAYER_HEIGHT * CARD_K;
    const cw = PLAYER_HEIGHT * (tex.image.width / tex.image.height);
    const geo = new THREE.PlaneGeometry(cw, ch);
    geo.translate(0, ch / 2, 0);
    this.playerSprite = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.03, fog: false }));
    this.playerSprite.rotation.x = -TILT;
    this.playerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshBasicMaterial({ color: 0x1a0530, transparent: true, opacity: 0.35, depthWrite: false }));
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.scale.set(0.5, 0.18, 1);
    this.playerShadow.position.y = 0.006;
    this.player = new THREE.Group();
    this.player.add(this.playerShadow, this.playerSprite);
    this.scene.add(this.player);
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
      size: 0.11, map: this.glowTexture, color: 0xffd6f3, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    this.sparkles.renderOrder = 9500;
    this.sparkles.frustumCulled = false;
    this.scene.add(this.sparkles);
  }

  /* ---------- État venu de l'interface ---------- */

  /* state : { rankId, target (id du lieu de l'objectif en cours ou null) } */
  refresh(state) {
    this.state = { ...this.state, ...state };
    for (const v of this.places.values()) {
      const locked = this.state.rankId < (v.place.minRank || 1);
      const target = this.state.target === v.place.id && !locked;
      v.card.mesh.material.color.set(locked ? 0x7d6a9e : 0xffffff);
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
    return { x: this.player.position.x / U, y: this.player.position.z / U };
  }

  freePoint(x, y) {
    const c = cellOf(this.grid, x, y);
    const free = nearestFree(this.grid, c.cx, c.cy);
    if (free.cx === c.cx && free.cy === c.cy) return { x, y };
    return { x: (free.cx + 0.5) * this.grid.tile, y: (free.cy + 0.5) * this.grid.tile };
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
    const { width, height } = this.city.world;
    const me = this.playerPos;
    const from = cellOf(this.grid, me.x, me.y);
    const start = nearestFree(this.grid, from.cx, from.cy);
    const dest = this.freePoint(Math.max(10, Math.min(width - 10, x)), Math.max(10, Math.min(height - 10, y)));
    const cells = findPath(this.grid, start, cellOf(this.grid, dest.x, dest.y));
    if (!cells) return;
    const pts = pathToPoints(this.grid, cells);
    pts.shift();
    pts.push(dest);
    this.path = pts;
    if (!this.path.length) this.arrive();
  }

  showTapMarker(x, y) {
    if (!this.tapMarker) {
      this.tapMarker = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.15, 24),
        new THREE.MeshBasicMaterial({ color: 0xff2e93, transparent: true, depthWrite: false }));
      this.tapMarker.rotation.x = -Math.PI / 2;
      this.scene.add(this.tapMarker);
    }
    this.tapMarker.position.set(x * U, CURB + 0.02, y * U);
    this.tapMarker.userData.life = 1;
    this.tapMarker.visible = true;
  }

  arrive() {
    this.playerSprite.position.y = 0;
    const p = this.playerPos;
    this.bridge.onMove?.({ x: Math.round(p.x), y: Math.round(p.y) });
    const place = this.pendingPlace;
    this.pendingPlace = null;
    if (place) this.bridge.onEnter?.(place);
  }

  /* ---------- Toucher l'écran ---------- */

  bindInput() {
    let down = null;
    this.canvas.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    this.canvas.addEventListener("pointerup", (e) => {
      if (!down || this.paused) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 14) return; // c'était un glissement, pas un toucher
      const hit = this.pick(e.clientX, e.clientY);
      if (hit) this.handleTap(hit.x, hit.y, hit.place);
    });
  }

  /* Que touche-t-on à cet endroit de l'écran ? Un lieu, ou un point du sol. */
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const cards = [...this.places.values()].map((v) => v.card.mesh);
    const hits = this.raycaster.intersectObjects(cards, false);
    if (hits.length) {
      const place = hits[0].object.userData.place;
      return { x: place.x, y: place.y, place };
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
    this.baseDist = THREE.MathUtils.clamp(VIEW_WIDTH / 2 / Math.tan(hfov / 2), 7, 15);
  }

  updateCamera(dt) {
    const south = this.city.world.height * U - 1.6; // on ne cadre pas le vide au sud
    const target = new THREE.Vector3(this.player.position.x, 0.5, Math.min(this.player.position.z - 1.5, south));
    this.focus.lerp(target, 1 - Math.exp(-dt * 5));
    this.swoop = Math.max(0, this.swoop - dt / 1.6);
    const ease = this.swoop * this.swoop;
    this.zoomNow = THREE.MathUtils.lerp(this.zoomNow ?? this.zoom, this.zoom, 1 - Math.exp(-dt * 6));
    const dist = this.baseDist * this.zoomNow * (1 + ease * 1.1);
    this.camera.position.set(this.focus.x, this.focus.y + dist * Math.sin(PITCH), this.focus.z + dist * Math.cos(PITCH));
    this.camera.lookAt(this.focus);
  }

  updatePlayer(dt) {
    if (!this.path.length) return;
    let budget = SPEED * dt;
    while (budget > 0 && this.path.length) {
      const target = this.path[0];
      const dx = target.x * U - this.player.position.x;
      const dz = target.y * U - this.player.position.z;
      const dist = Math.hypot(dx, dz);
      if (Math.abs(dx) > 0.01) this.playerSprite.scale.x = dx < 0 ? -1 : 1;
      if (dist <= budget) {
        this.player.position.set(target.x * U, CURB, target.y * U);
        this.path.shift();
        budget -= dist;
      } else {
        this.player.position.x += (dx / dist) * budget;
        this.player.position.z += (dz / dist) * budget;
        budget = 0;
      }
    }
    this.walkTime += dt;
    const hop = Math.abs(Math.sin(this.walkTime * 10.5));
    this.playerSprite.position.y = hop * 0.08;
    this.playerShadow.scale.set(0.5 * (1 - hop * 0.2), 0.18 * (1 - hop * 0.2), 1);
    if (!this.path.length) this.arrive();
  }

  updateCars(dt) {
    const me = this.player.position;
    for (const c of this.cars) {
      const along = c.lane.axis === "x" ? c.car.position.x : c.car.position.z;
      const side = c.lane.axis === "x" ? me.z - c.lane.at * U : me.x - c.lane.at * U;
      const ahead = ((c.lane.axis === "x" ? me.x : me.z) - along) * c.lane.dir;
      const blocked = Math.abs(side) < 0.4 && ahead > 0 && ahead < 1.4; // on laisse passer la piétonne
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

  updateLabels(time) {
    const w = innerWidth;
    const h = innerHeight;
    for (const v of this.places.values()) {
      const p = v.top.clone().project(this.camera);
      const far = this.camera.position.distanceTo(v.top);
      const visible = p.z < 1 && Math.abs(p.x) < 1.25 && p.y > -1.1 && p.y < 1.15 && far < 26;
      v.label.style.display = visible ? "" : "none";
      if (visible) {
        const scale = THREE.MathUtils.clamp(11 / far, 0.62, 1.05);
        v.label.style.transform = `translate3d(${((p.x + 1) / 2) * w}px, ${((1 - p.y) / 2) * h}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
        v.label.style.zIndex = String(1000 - Math.round(far * 10));
      }
      if (v.ring.visible) {
        const pulse = 1 + Math.sin(time * 3.2 + v.place.x) * (v.ring.userData.target ? 0.22 : 0.1);
        v.ring.scale.setScalar(pulse * (v.ring.userData.target ? 1.35 : 1));
      }
    }
  }

  frame() {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.paused) return;
    const time = this.clock.elapsedTime;
    this.updatePlayer(dt);
    this.updateCars(dt);
    this.updateCamera(dt);
    this.updateSparkles(dt);
    if (this.sea) this.sea.material.map.offset.y = (time * 0.03) % 1;
    this.player.children[1].renderOrder = this.player.position.z / U;
    this.playerShadow.renderOrder = this.player.position.z / U - 0.5;
    if (this.tapMarker?.visible) {
      const m = this.tapMarker;
      m.userData.life -= dt * 2.2;
      m.scale.setScalar(1 + (1 - m.userData.life) * 2);
      m.material.opacity = Math.max(0, m.userData.life);
      if (m.userData.life <= 0) m.visible = false;
    }
    this.updateLabels(time);
    this.renderer.render(this.scene, this.camera);
  }
}
