/* =======================================================================
   Les personnages de Nini City en 3D : l'héroïne et les habitants.

   Un personnage est une poupée articulée (bassin, buste, tête, cheveux,
   bras, avant-bras, cuisses, jambes) fabriquée en code à partir de son
   « look » : couleur de peau, coiffure, haut, bas, chaussures, accessoires.
   Les looks sont écrits dans data/outfits.json (tenues de l'héroïne) et
   data/characters.json (habitants).

   Animation : marche (jambes, bras, hanches, cheveux qui suivent) et
   repos (respiration, main sur la hanche, regard qui se promène).

   Repère : le personnage mesure 1 de haut, pieds en y = 0, regarde vers +Z.
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";
import { Builder, litMaterial } from "./kit3d.js";

const PI = Math.PI;

export const DEFAULT_LOOK = {
  build: "f",
  skin: "#c98d63",
  hair: "#4b2413",
  hair2: "#9a5a26",
  hairStyle: "long",
  eyes: "#6a4424",
  lips: "#d9567f",
  shadow: "#b98fe0",
  top: { type: "tee", color: "#ffffff", crop: true },
  coat: null,
  bottom: { type: "flare", color: "#8fb8e8" },
  socks: null,
  shoes: { type: "sneakers", color: "#ffffff" },
  extras: {},
};

/* ---------- Visage dessiné (yeux, sourcils, bouche) ---------- */

function faceTexture(look) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const male = look.build === "m";
  const eyeY = 120;
  const rx = male ? 21 : 28;
  const ry = male ? 12 : 20;
  for (const s of [-1, 1]) {
    const ex = 128 + s * 47;
    // joue rosée
    const blush = g.createRadialGradient(ex + s * 10, eyeY + 50, 2, ex + s * 10, eyeY + 50, 28);
    blush.addColorStop(0, "rgba(255,80,130,0.36)");
    blush.addColorStop(1, "rgba(255,80,130,0)");
    g.fillStyle = blush;
    g.fillRect(ex - 40, eyeY + 18, 100, 66);
    // fard à paupières
    if (!male) {
      g.fillStyle = look.shadow;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(ex + s * 4, eyeY - 13, rx + 6, ry + 1, s * -0.28, 0, PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(ex, eyeY);
    g.rotate(s * -0.18);
    // blanc de l'œil en amande, iris, reflet
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, 0, PI * 2);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = look.eyes;
    g.beginPath();
    g.arc(-s * 3, 2, male ? 12 : 17, 0, PI * 2);
    g.fill();
    g.fillStyle = "#1a0d08";
    g.beginPath();
    g.arc(-s * 3, 2, male ? 6 : 9, 0, PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(-s * 3 - 7, -5, male ? 3.5 : 5.5, 0, PI * 2);
    g.fill();
    g.restore();
    // eye-liner et cils
    g.strokeStyle = "#1a0d08";
    g.lineCap = "round";
    g.lineWidth = male ? 4 : 8;
    g.beginPath();
    g.ellipse(0, 0, rx, ry, 0, PI * 1.0, PI * 2.0);
    g.stroke();
    if (!male) {
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(s * (rx - 2), -6);
      g.lineTo(s * (rx + 13), -20);
      g.stroke();
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(s * 14, -17);
      g.lineTo(s * 22, -30);
      g.stroke();
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0.1, PI - 0.1);
      g.stroke();
    }
    g.restore();
    // sourcil
    g.strokeStyle = look.brows || look.hair;
    g.lineWidth = male ? 10 : 7;
    g.beginPath();
    g.moveTo(ex - s * 26, eyeY - 38);
    g.quadraticCurveTo(ex + s * 6, eyeY - 54, ex + s * 34, eyeY - 38);
    g.stroke();
  }
  // nez
  g.fillStyle = "rgba(90,40,20,0.28)";
  g.beginPath();
  g.ellipse(128, 164, 8, 4.5, 0, 0, PI * 2);
  g.fill();
  // barbe
  if (look.extras?.beard) {
    g.fillStyle = look.hair;
    g.beginPath();
    g.moveTo(30, 150);
    g.quadraticCurveTo(128, 350, 226, 150);
    g.quadraticCurveTo(180, 232, 128, 226);
    g.quadraticCurveTo(76, 232, 30, 150);
    g.fill();
    g.fillRect(104, 178, 48, 9);
  }
  // bouche
  const my = 200;
  if (male) {
    g.strokeStyle = "#7a3b2a";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(106, my - 2);
    g.quadraticCurveTo(128, my + 11, 152, my - 5);
    g.stroke();
  } else {
    g.fillStyle = look.lips;
    g.beginPath();
    g.moveTo(96, my);
    g.quadraticCurveTo(112, my - 20, 128, my - 10);
    g.quadraticCurveTo(144, my - 20, 160, my);
    g.quadraticCurveTo(128, my + 34, 96, my);
    g.fill();
    g.strokeStyle = "rgba(90,20,40,0.6)";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(99, my);
    g.quadraticCurveTo(128, my + 6, 157, my);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.65)";
    g.beginPath();
    g.ellipse(128, my + 12, 11, 4, 0, 0, PI * 2);
    g.fill();
  }
  // lunettes papillon
  if (look.extras?.glasses) {
    g.strokeStyle = look.extras.glasses;
    g.lineWidth = 7;
    g.lineJoin = "round";
    for (const s of [-1, 1]) {
      const ex = 128 + s * 47;
      g.beginPath();
      g.moveTo(ex - s * 32, eyeY - 18);
      g.lineTo(ex + s * 44, eyeY - 32);
      g.lineTo(ex + s * 34, eyeY + 20);
      g.quadraticCurveTo(ex, eyeY + 32, ex - s * 30, eyeY + 20);
      g.closePath();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(113, eyeY - 8);
    g.lineTo(143, eyeY - 8);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------- Le personnage ---------- */

const lerp = (a, b, t) => a + (b - a) * t;

export class Character {
  constructor(look = {}, { size = 1, lookUp = 0 } = {}) {
    this.group = new THREE.Group();
    this.group.scale.setScalar(size);
    this.material = litMaterial({ soft: true });
    this.lookUp = lookUp; // au repos, lève le visage vers une caméra placée en hauteur
    this.heading = 0;
    this.targetHeading = 0;
    this.walk = 0; // 0 = au repos, 1 = en marche
    this.phase = 0;
    this.time = Math.random() * 10;
    this.waveTime = 0;
    this.waving = 0;
    this.buildRig();
    this.setLook(look);
  }

  /* Le squelette : des groupes emboîtés, chacun pivotant autour de son articulation. */
  buildRig() {
    const G = (parent, x, y, z) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };
    const r = {};
    r.body = G(this.group, 0, 0, 0);
    r.hips = G(r.body, 0, 0.49, 0);
    r.legL = G(r.hips, 0.052, -0.02, 0);
    r.kneeL = G(r.legL, 0, -0.21, 0);
    r.legR = G(r.hips, -0.052, -0.02, 0);
    r.kneeR = G(r.legR, 0, -0.21, 0);
    r.torso = G(r.body, 0, 0.53, 0);
    r.armL = G(r.torso, 0.108, 0.175, 0);
    r.elbowL = G(r.armL, 0, -0.13, 0);
    r.armR = G(r.torso, -0.108, 0.175, 0);
    r.elbowR = G(r.armR, 0, -0.13, 0);
    r.head = G(r.torso, 0, 0.24, 0);
    r.hair1 = G(r.head, 0, 0.14, -0.07);
    r.hair2 = G(r.hair1, 0, -0.26, -0.03);
    this.rig = r;
    this.meshes = [];
  }

  /* Change l'apparence (tenue, coiffure…) : on refabrique les pièces de la poupée. */
  setLook(look) {
    const L = { ...DEFAULT_LOOK, ...look, extras: { ...(look.extras || {}) } };
    this.look = L;
    for (const m of this.meshes) {
      m.parent.remove(m);
      m.geometry.dispose();
      if (m.material.map) {
        m.material.map.dispose();
        m.material.dispose();
      }
    }
    this.meshes = [];
    const r = this.rig;
    const male = L.build === "m";
    const part = (joint, draw) => {
      const b = new Builder();
      draw(b);
      const geo = b.geometry(b.lit);
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.castShadow = true;
      joint.add(mesh);
      this.meshes.push(mesh);
    };
    const skin = L.skin;
    const top = L.top;
    const bot = L.bottom;
    const coat = L.coat;
    const pants = bot.type === "flare" || bot.type === "slim";
    const sleeve = coat || (top.type === "sweater" || top.type === "jacket" ? top.color : null);
    const legColor = pants ? bot.color : skin;

    // --- bassin, jupe, robe, pans de manteau
    part(r.hips, (b) => {
      b.sphere(0.086, pants || bot.type === "gown" ? bot.color : skin, 0, -0.005, 0, { sx: male ? 1.0 : 1.06, sy: 0.72, sz: 0.8 });
      if (pants) b.cyl(0.066, 0.082, 0.05, bot.color, 0, 0.035, 0, { sz: 0.8, seg: 12 });
      if (bot.type === "skirt") {
        b.cyl(0.072, 0.15, 0.13, bot.color, 0, -0.035, 0, { seg: 14, sz: 0.92 });
        b.cyl(0.152, 0.156, 0.018, bot.color2 || bot.color, 0, -0.1, 0, { seg: 14, sz: 0.92 });
        b.cyl(0.07, 0.074, 0.03, bot.color2 || bot.color, 0, 0.035, 0, { seg: 12, sz: 0.85 });
      }
      if (bot.type === "gown") {
        b.cyl(0.074, 0.11, 0.2, bot.color, 0, -0.07, 0, { seg: 14, sz: 0.85 });
        b.cyl(0.11, 0.2, 0.25, bot.color, 0, -0.295, 0, { seg: 14, sz: 0.9 });
      }
      if (coat) {
        b.cyl(0.092, 0.135, 0.34, coat, 0, -0.14, 0, { seg: 14, sz: 0.85, thetaStart: 0.45, thetaLength: PI * 2 - 0.9 });
        b.cyl(0.094, 0.094, 0.03, L.extras.belt || coat, 0, 0.03, 0, { seg: 14, sz: 0.82 });
      }
    });

    // --- jambes
    for (const side of ["L", "R"]) {
      part(r["leg" + side], (b) => {
        b.cyl(0.05, 0.04, 0.21, legColor, 0, -0.105, 0, { seg: 10 });
        b.sphere(0.04, legColor, 0, -0.21, 0, { seg: 8, rings: 6 });
      });
      part(r["knee" + side], (b) => {
        if (bot.type === "flare") {
          b.cyl(0.04, 0.078, 0.215, bot.color, 0, -0.105, 0, { seg: 10 });
        } else if (bot.type === "slim") {
          b.cyl(0.038, 0.03, 0.2, bot.color, 0, -0.1, 0, { seg: 10 });
        } else {
          b.cyl(0.036, 0.026, 0.2, skin, 0, -0.1, 0, { seg: 10 });
          if (L.socks) b.cyl(0.039, 0.031, 0.16, L.socks, 0, -0.115, 0, { seg: 10 });
        }
        const sh = L.shoes;
        if (sh.type === "heels") {
          b.sphere(0.03, skin, 0, -0.215, 0.02, { sz: 1.5, sy: 0.7, seg: 8, rings: 6 });
          b.sphere(0.03, sh.color, 0, -0.235, 0.055, { sz: 1.7, sy: 0.55, seg: 8, rings: 6 });
          b.cyl(0.012, 0.007, 0.07, sh.color, 0, -0.225, -0.025, { seg: 6 });
          b.box(0.045, 0.012, 0.1, sh.color, 0, -0.243, 0.03, { rx: 0.25 });
        } else if (sh.type === "loafers") {
          b.sphere(0.042, sh.color, 0, -0.225, 0.035, { sz: 1.75, sy: 0.72, seg: 8, rings: 6 });
          b.box(0.08, 0.016, 0.15, "#2a1408", 0, -0.252, 0.035);
          b.box(0.05, 0.012, 0.03, "#e0b354", 0, -0.2, 0.06);
        } else {
          b.sphere(0.046, sh.color, 0, -0.222, 0.034, { sz: 1.75, sy: 0.8, seg: 8, rings: 6 });
          b.box(0.088, 0.022, 0.165, sh.sole || "#e9e4f2", 0, -0.249, 0.034);
          b.box(0.04, 0.01, 0.05, sh.accent || "#ffb3da", 0, -0.192, 0.05, { rx: 0.5 });
        }
      });
    }

    // --- buste
    part(r.torso, (b) => {
      const bare = top.type === "tee" && top.crop;
      const bust = top.type === "bustier";
      b.cyl(male ? 0.07 : 0.058, male ? 0.078 : 0.072, 0.1, bare ? skin : top.color, 0, 0.04, 0, { sz: 0.76, seg: 12 });
      b.cyl(male ? 0.1 : 0.088, male ? 0.072 : 0.06, 0.125, top.color, 0, 0.135, 0, { sz: 0.72, seg: 12 });
      for (const s of [-1, 1]) {
        b.sphere(0.032, bust || (top.type === "tee" && !male && top.sleeveless) ? skin : sleeve || top.color, s * 0.098, 0.178, 0, { seg: 8, rings: 6 });
        if (!male) b.sphere(0.032, top.color, s * 0.038, 0.138, 0.036, { seg: 8, rings: 6 });
        if (bust) b.box(0.012, 0.1, 0.012, top.color, s * 0.05, 0.2, 0.03, { rz: s * 0.25 });
      }
      if (bust) b.cyl(0.07, 0.07, 0.04, skin, 0, 0.19, 0, { sz: 0.6, sx: 1.25, seg: 10 });
      b.cyl(0.024, 0.029, 0.07, skin, 0, 0.22, 0, { seg: 8 });
      if (top.type === "sweater") b.torus(0.034, 0.016, top.color, 0, 0.2, 0, { rx: PI / 2, seg: 10 });
      if (coat) {
        b.cyl(0.104, 0.092, 0.2, coat, 0, 0.1, 0, { sz: 0.78, seg: 14, thetaStart: 0.5, thetaLength: PI * 2 - 1.0 });
        for (const s of [-1, 1]) b.box(0.035, 0.15, 0.02, coat, s * 0.045, 0.12, 0.068, { rz: s * -0.22 });
      }
      if (top.type === "jacket") {
        b.cyl(0.108, 0.086, 0.2, top.color, 0, 0.1, 0, { sz: 0.78, seg: 14, thetaStart: 0.55, thetaLength: PI * 2 - 1.1 });
        b.cyl(0.085, 0.07, 0.19, top.under || "#ffffff", 0, 0.1, 0.004, { sz: 0.74, seg: 12 });
      }
      const x = L.extras;
      if (x.necklace) b.torus(0.042, 0.008, x.necklace, 0, 0.19, 0.012, { rx: PI / 2 - 0.5, seg: 12 });
      if (x.camera) {
        b.box(0.07, 0.05, 0.035, "#1c1420", 0, 0.07, 0.075);
        b.cyl(0.02, 0.02, 0.03, "#3a3350", 0, 0.07, 0.1, { rx: PI / 2, seg: 8 });
        for (const s of [-1, 1]) b.box(0.008, 0.16, 0.008, "#1c1420", s * 0.035, 0.15, 0.06, { rz: s * 0.2 });
      }
    });

    // --- bras
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1;
      part(r["arm" + side], (b) => {
        b.cyl(sleeve ? 0.031 : 0.026, sleeve ? 0.027 : 0.022, 0.13, sleeve || skin, 0, -0.065, 0, { seg: 8 });
        b.sphere(sleeve ? 0.027 : 0.022, sleeve || skin, 0, -0.13, 0, { seg: 6, rings: 5 });
        if (!sleeve && top.type === "tee") b.cyl(0.033, 0.032, 0.055, top.color, 0, -0.025, 0, { seg: 8 });
      });
      part(r["elbow" + side], (b) => {
        b.cyl(sleeve ? 0.027 : 0.021, sleeve ? 0.026 : 0.017, 0.12, sleeve || skin, 0, -0.06, 0, { seg: 8 });
        b.sphere(0.024, skin, 0, -0.135, 0, { seg: 8, rings: 6 });
        const x = L.extras;
        if (x.bag && s < 0) {
          b.box(0.085, 0.07, 0.04, x.bag, 0, -0.215, 0);
          b.torus(0.03, 0.007, x.bag, 0, -0.17, 0, { seg: 10 });
          b.box(0.02, 0.014, 0.045, "#e0b354", 0, -0.2, 0);
        }
        if (x.clutch && s < 0) b.box(0.03, 0.055, 0.1, x.clutch, -0.012, -0.15, 0.02);
        if (x.bracelet) b.torus(0.022, 0.007, x.bracelet, 0, -0.105, 0, { rx: PI / 2, seg: 8 });
      });
    }

    // --- tête et coiffure
    const hc = [0, 0.12, 0.005];
    part(r.head, (b) => {
      const x = L.extras;
      b.sphere(0.125, skin, hc[0], hc[1], hc[2], { seg: 16, rings: 12, sy: 1.03 });
      for (const s of [-1, 1]) {
        b.sphere(0.025, skin, s * 0.122, 0.108, 0, { seg: 6, rings: 5 });
        if (x.earrings) b.sphere(0.017, x.earrings, s * 0.13, 0.07, 0.005, { seg: 6, rings: 5 });
        if (x.hoops) b.torus(0.026, 0.006, x.hoops, s * 0.131, 0.06, 0.005, { ry: PI / 2, seg: 10 });
      }
      const hair = L.hair;
      const style = L.hairStyle;
      if (style === "beanie") {
        b.sphere(0.131, hair, 0, 0.12, -0.012, { seg: 14, rings: 10 });
        for (const [cx, cy, cz] of [[-0.09, 0.15, 0.085], [0.09, 0.15, 0.085], [-0.045, 0.158, 0.108], [0.045, 0.158, 0.108], [0, 0.16, 0.115], [-0.115, 0.12, 0.04], [0.115, 0.12, 0.04]]) {
          b.sphere(0.034, hair, cx, cy, cz, { seg: 6, rings: 5 });
        }
        b.sphere(0.142, x.beanie || "#b58ee8", 0, 0.16, -0.008, { thetaLength: PI / 2, sy: 1.15, seg: 14 });
        b.torus(0.136, 0.024, x.beanie2 || x.beanie || "#b58ee8", 0, 0.168, -0.008, { rx: PI / 2, seg: 14 });
        return;
      }
      b.sphere(0.138, hair, 0, 0.135, -0.018, { seg: 20, rings: 14 });
      if (style === "long") {
        for (const s of [-1, 1]) {
          b.sphere(0.05, hair, s * 0.118, 0.04, 0.03, { sx: 0.85, sy: 2.5, sz: 1.0, seg: 8, rings: 8 });
          b.sphere(0.02, L.hair2, s * 0.15, 0.05, 0.05, { sx: 0.7, sy: 3.4, sz: 0.8, seg: 6, rings: 6 });
          b.sphere(0.05, hair, s * 0.1, -0.07, 0.045, { sy: 1.5, seg: 8, rings: 6 });
        }
        for (const s of [-1, 1]) b.sphere(0.06, hair, s * 0.075, 0.214, 0.04, { sx: 1.25, sy: 0.85, sz: 0.8, seg: 8, rings: 6, rz: s * -0.6 });
      }
      if (style === "bob") {
        b.cyl(0.143, 0.152, 0.18, hair, 0, 0.06, -0.01, { seg: 16, thetaStart: 0.85, thetaLength: PI * 2 - 1.7 });
        b.sphere(0.075, hair, 0, 0.215, 0.085, { sx: 1.55, sy: 0.55, sz: 0.62, seg: 10, rings: 6 });
        for (const s of [-1, 1]) b.sphere(0.04, hair, s * 0.115, 0.03, 0.06, { sy: 1.9, seg: 8, rings: 6 });
      }
      if (style === "ponytail") {
        b.sphere(0.07, hair, 0.035, 0.225, 0.07, { sx: 1.5, sy: 0.55, sz: 0.8, seg: 8, rings: 6, rz: -0.35 });
        b.sphere(0.06, hair, -0.06, 0.215, 0.07, { sx: 1.2, sy: 0.55, sz: 0.8, seg: 8, rings: 6, rz: 0.4 });
        b.sphere(0.055, hair, 0, 0.275, -0.06, { seg: 8, rings: 6 });
        b.torus(0.04, 0.014, x.scrunchie || "#ffffff", 0, 0.262, -0.06, { rx: PI / 2 - 0.5, seg: 10 });
        for (const s of [-1, 1]) b.sphere(0.022, hair, s * 0.118, 0.03, 0.05, { sy: 3.2, seg: 6, rings: 6 });
      }
      if (x.headband) b.torus(0.141, 0.015, x.headband, 0, 0.135, 0.012, { rx: -0.2, seg: 16, arc: PI });
    });

    // --- cheveux qui bougent (longueurs, queue de cheval)
    if (L.hairStyle === "long") {
      part(r.hair1, (b) => {
        b.sphere(0.13, L.hair, 0, -0.14, -0.03, { sx: 1.15, sy: 1.5, sz: 0.6, seg: 12, rings: 10 });
        for (const s of [-1, 1]) b.sphere(0.065, L.hair, s * 0.125, -0.19, -0.01, { sy: 1.4, seg: 8, rings: 6 });
        for (const [hx, hy] of [[-0.085, -0.12], [-0.02, -0.17], [0.05, -0.13], [0.105, -0.16]]) b.sphere(0.017, L.hair2, hx, hy, -0.1, { sy: 5.5, sz: 0.6, seg: 6, rings: 6 });
      });
      part(r.hair2, (b) => {
        b.sphere(0.115, L.hair, 0, -0.1, 0, { sx: 1.12, sy: 1.4, sz: 0.55, seg: 12, rings: 10 });
        for (const s of [-1, 1]) b.sphere(0.055, L.hair, s * 0.105, -0.13, 0.01, { sy: 1.5, seg: 8, rings: 6 });
        for (const [hx, hy] of [[-0.065, -0.1], [0.0, -0.13], [0.07, -0.11]]) b.sphere(0.016, L.hair2, hx, hy, -0.058, { sy: 5.0, sz: 0.6, seg: 6, rings: 6 });
      });
    }
    if (L.hairStyle === "ponytail") {
      part(r.hair1, (b) => {
        b.sphere(0.06, L.hair, 0, -0.01, -0.035, { sy: 2.4, sz: 0.95, seg: 10, rings: 8 });
      });
      part(r.hair2, (b) => {
        b.sphere(0.05, L.hair, 0, 0.0, 0.0, { sx: 0.9, sy: 2.6, sz: 0.85, seg: 10, rings: 8 });
      });
    }

    // --- visage
    const faceGeo = new THREE.SphereGeometry(0.1265, 18, 14, PI / 2 - 0.95, 1.9, 0.75, 1.5);
    faceGeo.scale(1, 1.03, 1);
    faceGeo.translate(hc[0], hc[1], hc[2]);
    const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: faceTexture(L), transparent: true, depthWrite: false }));
    face.renderOrder = 5;
    r.head.add(face);
    this.meshes.push(face);
    this.pose(0);
  }

  /* Tourne le personnage vers un angle (0 = face à la caméra). */
  face(angle, instant = false) {
    this.targetHeading = angle;
    if (instant) {
      this.heading = angle;
      this.group.rotation.y = angle;
    }
  }

  /* Fait signe de la main pendant quelques secondes. */
  wave(seconds = 2) {
    this.waveTime = seconds;
  }

  /* À appeler à chaque image. moving : le personnage avance-t-il ? */
  update(dt, moving, speed = 1) {
    this.time += dt;
    this.walk = lerp(this.walk, moving ? 1 : 0, 1 - Math.exp(-dt * 9));
    this.waveTime = Math.max(0, this.waveTime - dt);
    this.waving = lerp(this.waving, this.waveTime > 0 ? 1 : 0, 1 - Math.exp(-dt * 10));
    if (moving) this.phase += dt * 9.2 * speed;
    let delta = this.targetHeading - this.heading;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    this.heading += delta * (1 - Math.exp(-dt * 11));
    this.group.rotation.y = this.heading;
    this.pose(this.walk);
  }

  /* Calcule la pose : mélange entre le repos (w = 0) et la marche (w = 1). */
  pose(w) {
    const r = this.rig;
    const t = this.time;
    const p = this.phase;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const gown = this.look.bottom.type === "gown";
    const stride = gown ? 0.34 : 0.62;
    const mix = (idle, walk) => lerp(idle, walk, w);

    r.body.position.y = mix(Math.sin(t * 1.7) * 0.003, Math.cos(p * 2) * 0.013);
    r.body.rotation.x = mix(0, 0.05);

    r.hips.rotation.y = mix(0, -0.16 * s);
    r.hips.rotation.z = mix(0.05 + Math.sin(t * 0.7) * 0.012, 0.075 * s);

    r.legL.rotation.x = mix(0, -stride * s);
    r.kneeL.rotation.x = mix(0, 0.12 + 0.95 * Math.max(0, c) * (gown ? 0.5 : 1));
    r.legR.rotation.x = mix(-0.14, stride * s);
    r.kneeR.rotation.x = mix(0.26, 0.12 + 0.95 * Math.max(0, -c) * (gown ? 0.5 : 1));
    r.legL.rotation.z = mix(0.02, 0);
    r.legR.rotation.z = mix(-0.05, 0);

    r.torso.rotation.y = mix(Math.sin(t * 0.6) * 0.04, 0.14 * s);
    r.torso.rotation.z = mix(-0.045, -0.04 * s);
    r.torso.rotation.x = mix(Math.sin(t * 1.7) * 0.012 - this.lookUp * 0.22, 0.02);
    r.torso.scale.y = 1 + Math.sin(t * 1.7) * 0.008 * (1 - w);

    // bras gauche : main sur la hanche au repos ; balancement en marchant
    r.armL.rotation.x = mix(0.1, 0.55 * s);
    r.armL.rotation.z = mix(0.78, 0.1);
    r.elbowL.rotation.x = mix(0, -(0.3 + 0.4 * Math.max(0, -s)));
    r.elbowL.rotation.z = mix(-1.75, 0);
    r.armR.rotation.x = mix(Math.sin(t * 1.3) * 0.03, -0.55 * s);
    r.armR.rotation.z = mix(-0.1, -0.1);
    r.elbowR.rotation.x = mix(-0.12, -(0.3 + 0.4 * Math.max(0, s)));
    r.elbowR.rotation.z = 0;
    if (this.waving > 0.001) { // coucou de la main
      const g = this.waving;
      r.armR.rotation.z = lerp(r.armR.rotation.z, -2.45, g);
      r.armR.rotation.x = lerp(r.armR.rotation.x, 0, g);
      r.elbowR.rotation.x = lerp(r.elbowR.rotation.x, 0, g);
      r.elbowR.rotation.z = lerp(0, -0.45 + Math.sin(t * 11) * 0.45, g);
    }

    r.head.rotation.y = mix(Math.sin(t * 0.5) * 0.16, -0.08 * s);
    r.head.rotation.z = mix(Math.sin(t * 0.8) * 0.03, 0.02 * s);
    r.head.rotation.x = mix(0.02 - this.lookUp, -0.03 - this.lookUp * 0.25);

    r.hair1.rotation.x = mix(0.03 + Math.sin(t * 1.2) * 0.015, 0.2 + 0.08 * Math.sin(p * 2 + 1));
    r.hair1.rotation.z = mix(0, 0.07 * Math.sin(p + 0.6));
    r.hair2.rotation.x = mix(0.02, 0.12 + 0.12 * Math.sin(p * 2 + 0.2));
    r.hair2.rotation.z = mix(0, 0.09 * Math.sin(p + 0.1));
  }

  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      if (m.material.map) {
        m.material.map.dispose();
        m.material.dispose();
      }
    }
    this.material.dispose();
  }
}
