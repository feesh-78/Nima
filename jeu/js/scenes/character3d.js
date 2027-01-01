/* =======================================================================
   Les personnages de Nini City en 3D : l'héroïne et les habitants.

   Un personnage est une poupée articulée (bassin, buste, tête, cheveux,
   bras, avant-bras, cuisses, jambes, pieds) fabriquée en code à partir de
   son « look » : couleur de peau, coiffure, haut, bas, chaussures,
   accessoires. Les looks sont écrits dans data/outfits.json (tenues de
   l'héroïne) et data/characters.json (habitants).

   Le style suit les illustrations du jeu : grande tête au menton fin,
   grands yeux en amande, lèvres pulpeuses, longue chevelure en mèches
   ondulées, silhouette lisse (formes de révolution).

   Animation : marche (jambes, pieds, bras, hanches, cheveux qui suivent),
   repos (respiration, main sur la hanche, regard qui se promène),
   clignement des yeux, coucou de la main.

   Repère : le personnage mesure 1 de haut, pieds en y = 0, regarde vers +Z.
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";
import { Builder, characterMaterial } from "./kit3d.js";

const PI = Math.PI;

export const DEFAULT_LOOK = {
  build: "f",
  skin: "#e2a878",
  hair: "#5c2c14",
  hair2: "#a7652e",
  hairStyle: "long",
  eyes: "#8a5a2c",
  lips: "#d4667a",
  shadow: "#f4f0ff",
  top: { type: "tee", color: "#ffffff", crop: true },
  coat: null,
  bottom: { type: "flare", color: "#8fb8e8" },
  socks: null,
  shoes: { type: "sneakers", color: "#ffffff" },
  extras: {},
};

/* ---------- Outils de forme ---------- */

/* Profil d'une forme de révolution : ctrl = [[hauteur, rayon], ...] (hauteurs croissantes). */
function profile(ctrl) {
  return (y) => {
    if (y <= ctrl[0][0]) return ctrl[0][1];
    for (let i = 1; i < ctrl.length; i++) {
      if (y <= ctrl[i][0]) {
        const t = (y - ctrl[i - 1][0]) / (ctrl[i][0] - ctrl[i - 1][0]);
        const s = t * t * (3 - 2 * t); // transition douce
        return ctrl[i - 1][1] + (ctrl[i][1] - ctrl[i - 1][1]) * s;
      }
    }
    return ctrl[ctrl.length - 1][1];
  };
}

/* Comme profile(), mais en courbe continue (Catmull-Rom) : pas de palier à chaque point.
   Sert à la tête, où le moindre palier se voit sur la joue. */
function smoothProfile(ctrl) {
  const at = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  return (y) => {
    if (y <= ctrl[0][0]) return ctrl[0][1];
    for (let i = 1; i < ctrl.length; i++) {
      if (y <= ctrl[i][0]) {
        const [y1, r1] = ctrl[i - 1];
        const [y2, r2] = ctrl[i];
        const t = (y - y1) / (y2 - y1);
        const m1 = ((r2 - at(i - 2)[1]) / (y2 - at(i - 2)[0] || 1)) * (y2 - y1);
        const m2 = ((at(i + 1)[1] - r1) / (at(i + 1)[0] - y1 || 1)) * (y2 - y1);
        const t2 = t * t;
        const t3 = t2 * t;
        return Math.max(0, (2 * t3 - 3 * t2 + 1) * r1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * r2 + (t3 - t2) * m2);
      }
    }
    return ctrl[ctrl.length - 1][1];
  };
}

/* Tranche d'un profil entre deux hauteurs, épaissie de « off » (pour un vêtement par-dessus). */
function slice(fn, y0, y1, off = 0, n = 9, closed = false) {
  const pts = [];
  if (closed) pts.push([0, y0]);
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    pts.push([fn(y) + off, y]);
  }
  if (closed) pts.push([0, y1]);
  return pts;
}

const mixColor = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/* Silhouettes (hauteurs relatives à l'articulation de la pièce). */
const BODY = {
  f: {
    torso: profile([[-0.035, 0.071], [0, 0.059], [0.04, 0.062], [0.085, 0.077], [0.125, 0.087], [0.155, 0.089], [0.178, 0.082], [0.195, 0.054], [0.206, 0.03]]),
    hips: profile([[-0.078, 0.018], [-0.06, 0.064], [-0.032, 0.087], [-0.005, 0.09], [0.02, 0.079], [0.05, 0.062]]),
    shoulder: 0.089,
  },
  m: {
    torso: profile([[-0.035, 0.076], [0, 0.073], [0.06, 0.083], [0.12, 0.098], [0.16, 0.104], [0.18, 0.095], [0.197, 0.06], [0.207, 0.033]]),
    hips: profile([[-0.078, 0.018], [-0.06, 0.062], [-0.032, 0.08], [-0.005, 0.082], [0.02, 0.077], [0.05, 0.074]]),
    shoulder: 0.108,
  },
};
const THIGH = profile([[-0.21, 0.038], [-0.16, 0.043], [-0.09, 0.05], [-0.02, 0.054], [0.015, 0.046], [0.03, 0.02]]);
const SHIN = profile([[-0.2, 0.024], [-0.17, 0.026], [-0.11, 0.034], [-0.05, 0.04], [0, 0.038]]);
const FLARE = profile([[-0.245, 0.086], [-0.19, 0.066], [-0.12, 0.046], [-0.06, 0.04], [0, 0.042]]);
const UPPER_ARM = profile([[-0.13, 0.021], [-0.1, 0.023], [-0.04, 0.026], [0, 0.027], [0.014, 0.016]]);
const FOREARM = profile([[-0.12, 0.016], [-0.09, 0.018], [-0.03, 0.023], [0, 0.022]]);
// visage de poupée : menton fin, joues qui s'affinent vers le bas, front large et bombé
const HEAD_DOLL = smoothProfile([[-0.128, 0.0], [-0.124, 0.02], [-0.114, 0.036], [-0.098, 0.052], [-0.078, 0.068], [-0.054, 0.085], [-0.026, 0.102], [0.004, 0.114], [0.04, 0.12], [0.078, 0.112], [0.106, 0.09], [0.124, 0.055], [0.132, 0.0]]);
// garçons : mâchoire plus large
const HEAD_BOY = smoothProfile([[-0.128, 0.0], [-0.122, 0.03], [-0.105, 0.058], [-0.075, 0.084], [-0.04, 0.104], [0, 0.118], [0.04, 0.121], [0.08, 0.11], [0.108, 0.088], [0.124, 0.055], [0.132, 0.0]]);
const headOf = (look) => (look.build === "m" ? HEAD_BOY : HEAD_DOLL);
const HEAD_Z = 0.96; // tête un peu moins profonde que large
const HC = [0, 0.125, 0.008]; // centre de la tête, depuis la base du cou

/* ---------- Visage dessiné (yeux, sourcils, joues) ---------- */

/* Œil de poupée mannequin, comme sur les illustrations : en amande, relevé vers la tempe,
   paupière lourde et maquillée, gros trait d'eye-liner ailé, longs cils, sourcil fin et arqué.
   Dessiné autour de (0, 0), coin extérieur vers +x. a, h : demi-largeur et demi-hauteur. */
function dollEye(g, look, a, h, closed) {
  const liner = "#160a0a";
  const upper = () => g.bezierCurveTo(-a * 0.55, -h * 1.1, a * 0.3, -h * 1.5, a, -9);
  const lower = () => g.bezierCurveTo(a * 0.55, h * 0.95, -a * 0.35, h * 0.9, -a, 7);
  const eyeShape = () => {
    g.beginPath();
    g.moveTo(-a, 7);
    upper();
    lower();
    g.closePath();
  };
  g.rotate(-0.12); // regard de chat : le coin extérieur remonte

  // paupière maquillée : du bord des cils jusqu'au creux, puis un voile qui s'estompe vers le sourcil
  const veil = g.createLinearGradient(0, -h * 2.5, 0, -h * 0.6);
  veil.addColorStop(0, "rgba(255,255,255,0)");
  veil.addColorStop(1, look.shadow);
  g.fillStyle = veil;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(a * 0.12, -h * 1.1, a * 1.12, h * 1.45, -0.12, 0, PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(-a, 7);
  upper();
  g.bezierCurveTo(a * 0.5, -h * 2.25, -a * 0.6, -h * 2.0, -a, 7);
  g.closePath();
  g.fillStyle = look.shadow;
  g.globalAlpha = 0.88;
  g.fill();
  g.globalAlpha = 1;
  // reflet nacré sur la paupière, et pli marqué
  g.fillStyle = "rgba(255,255,255,0.55)";
  g.beginPath();
  g.ellipse(-a * 0.08, -h * 1.42, a * 0.34, h * 0.24, -0.25, 0, PI * 2);
  g.fill();
  g.strokeStyle = "rgba(70,30,30,0.5)";
  g.lineWidth = 3;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-a * 0.82, -h * 0.9);
  g.bezierCurveTo(-a * 0.45, -h * 2.02, a * 0.45, -h * 2.26, a * 0.98, -h * 0.98);
  g.stroke();

  if (closed) {
    // paupière baissée : peau maquillée, et la ligne des cils en bas
    eyeShape();
    g.fillStyle = mixColor(look.skin, look.shadow, 0.6);
    g.fill();
    g.strokeStyle = liner;
    g.lineCap = "round";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(a + 26, -30);
    g.quadraticCurveTo(a + 10, -14, a, -9);
    lower();
    g.stroke();
    g.lineWidth = 5;
    for (const [x1, y1, x2, y2] of [[a * 0.8, h * 0.3, a * 1.16, h * 0.86], [a * 0.5, h * 0.66, a * 0.72, h * 1.3], [a * 0.16, h * 0.84, a * 0.28, h * 1.42]]) {
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    g.rotate(0.12);
    dollBrow(g, look, a, h);
    return;
  }
  {
    eyeShape();
    g.fillStyle = "#fffaf6";
    g.fill();
    g.save();
    eyeShape();
    g.clip();
    // iris : grand, en partie caché par la paupière (regard langoureux)
    const ir = h * 1.24;
    const iy = -h * 0.16;
    const iris = g.createRadialGradient(2, iy + 7, 2, 2, iy, ir);
    iris.addColorStop(0, mixColor(look.eyes, "#ffe0a8", 0.6));
    iris.addColorStop(0.5, look.eyes);
    iris.addColorStop(0.86, mixColor(look.eyes, "#000000", 0.5));
    iris.addColorStop(1, "#1a0d08");
    g.fillStyle = iris;
    g.beginPath();
    g.arc(2, iy, ir, 0, PI * 2);
    g.fill();
    g.fillStyle = "#120806";
    g.beginPath();
    g.arc(2, iy, ir * 0.4, 0, PI * 2);
    g.fill();
    // ombre portée de la paupière et des cils
    const lid = g.createLinearGradient(0, -h * 1.5, 0, -h * 0.1);
    lid.addColorStop(0, "rgba(30,8,14,0.72)");
    lid.addColorStop(1, "rgba(30,8,14,0)");
    g.fillStyle = lid;
    g.fillRect(-a, -h * 1.6, a * 2, h * 1.5);
    // reflets
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(-ir * 0.34, iy - ir * 0.2, ir * 0.22, 0, PI * 2);
    g.fill();
    g.globalAlpha = 0.8;
    g.beginPath();
    g.arc(ir * 0.36, iy + ir * 0.4, ir * 0.11, 0, PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.restore();
  }

  // eye-liner : trait épais qui s'élargit vers l'extérieur, terminé par une aile
  g.fillStyle = liner;
  g.beginPath();
  g.moveTo(-a - 4, 9);
  g.bezierCurveTo(-a * 0.55, -h * 1.18, a * 0.3, -h * 1.66, a + 6, -16);
  g.quadraticCurveTo(a + 24, -26, a + 44, -46);
  g.quadraticCurveTo(a + 22, -10, a - 2, -2);
  g.bezierCurveTo(a * 0.32, -h * 1.26, -a * 0.5, -h * 0.9, -a - 4, 9);
  g.closePath();
  g.fill();
  // cils : trois mèches épaisses à la base, effilées et recourbées vers la tempe
  g.fillStyle = liner;
  for (const [x, y, dx, dy, w] of [[a * 0.98, -h * 0.72, a * 0.44, -h * 0.98, 9], [a * 0.7, -h * 1.12, a * 0.36, -h * 0.98, 8.5], [a * 0.38, -h * 1.36, a * 0.26, -h * 0.86, 7.5]]) {
    g.beginPath();
    g.moveTo(x - w, y + 2);
    g.quadraticCurveTo(x + dx * 0.25, y + dy * 0.75, x + dx, y + dy);
    g.quadraticCurveTo(x + dx * 0.55, y + dy * 0.45, x + w, y + 4);
    g.closePath();
    g.fill();
  }
  // bord du bas, tout fin
  g.strokeStyle = "rgba(40,14,12,0.8)";
  g.lineCap = "round";
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(a, -9);
  lower();
  g.stroke();

  g.rotate(0.12);
  dollBrow(g, look, a, h);
}

/* Sourcil fin, haut et arqué, effilé vers la tempe. Presque à l'horizontale : le regard reste doux. */
function dollBrow(g, look, a, h) {
  g.fillStyle = look.brows || mixColor(look.hair, "#140806", 0.5);
  g.rotate(-0.02);
  g.beginPath();
  g.moveTo(-a * 0.95, -h * 2.72);
  g.bezierCurveTo(-a * 0.35, -h * 3.2, a * 0.4, -h * 3.5, a * 1.3, -h * 2.62);
  g.bezierCurveTo(a * 0.45, -h * 3.1, -a * 0.3, -h * 2.86, -a * 0.9, -h * 2.34);
  g.closePath();
  g.fill();
}

function faceTexture(look, closed = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const male = look.build === "m";
  const ey = male ? 232 : 246;
  const a = male ? 44 : 66; // demi-largeur de l'œil
  const h = male ? 22 : 31; // demi-hauteur
  const liner = "#1a0d0c";
  const eyeShape = () => {
    g.beginPath();
    g.moveTo(-a, 7);
    g.bezierCurveTo(-a * 0.5, -h * 1.28, a * 0.45, -h * 1.34, a, -10);
    g.bezierCurveTo(a * 0.5, h * 0.98, -a * 0.45, h * 1.02, -a, 7);
    g.closePath();
  };
  for (const s of [-1, 1]) {
    const ex = 256 + s * (male ? 86 : 98);
    // pommette : un voile rosé en biais, plus discret qu'une joue ronde
    g.save();
    g.translate(ex + s * 26, ey + 76);
    g.rotate(-s * 0.5);
    g.scale(1.7, 0.75);
    const blush = g.createRadialGradient(0, 0, 2, 0, 0, 44);
    blush.addColorStop(0, male ? "rgba(255,95,120,0.2)" : "rgba(255,105,130,0.26)");
    blush.addColorStop(1, "rgba(255,95,120,0)");
    g.fillStyle = blush;
    g.fillRect(-50, -50, 100, 100);
    g.restore();

    g.save();
    g.translate(ex, ey);
    g.scale(s, 1);
    if (!male) {
      dollEye(g, look, a, h, closed);
      g.restore();
      continue;
    }
    // fard à paupières, en dégradé jusqu'au sourcil
    if (!male) {
      const sh = g.createLinearGradient(0, -h - 34, 0, 4);
      sh.addColorStop(0, "rgba(255,255,255,0)");
      sh.addColorStop(0.45, look.shadow);
      sh.addColorStop(1, look.shadow);
      g.fillStyle = sh;
      g.globalAlpha = 0.62;
      g.beginPath();
      g.ellipse(8, -16, a + 8, h + 4, -0.2, 0, PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
    if (closed) {
      // paupière fermée : la peau maquillée et une ligne de cils
      eyeShape();
      g.fillStyle = male ? mixColor(look.skin, "#5a2a18", 0.18) : look.shadow;
      g.fill();
      g.strokeStyle = liner;
      g.lineCap = "round";
      g.lineWidth = male ? 5 : 9;
      g.beginPath();
      g.moveTo(-a, 7);
      g.bezierCurveTo(-a * 0.45, h * 1.02, a * 0.5, h * 0.98, a, -10);
      g.stroke();
    } else {
      // blanc de l'œil
      eyeShape();
      g.fillStyle = "#ffffff";
      g.fill();
      g.save();
      eyeShape();
      g.clip();
      // iris : bord sombre, cœur lumineux
      const ir = male ? 19 : 33;
      const iris = g.createRadialGradient(-2, 4, 2, -2, -1, ir);
      iris.addColorStop(0, mixColor(look.eyes, "#ffd9a0", 0.55));
      iris.addColorStop(0.55, look.eyes);
      iris.addColorStop(0.88, mixColor(look.eyes, "#000000", 0.55));
      iris.addColorStop(1, "#1a0d08");
      g.fillStyle = iris;
      g.beginPath();
      g.arc(-2, -1, ir, 0, PI * 2);
      g.fill();
      g.fillStyle = "#120806";
      g.beginPath();
      g.arc(-2, -1, ir * 0.42, 0, PI * 2);
      g.fill();
      // ombre de la paupière sur l'œil
      const lid = g.createLinearGradient(0, -h * 1.3, 0, -h * 0.2);
      lid.addColorStop(0, "rgba(40,10,20,0.5)");
      lid.addColorStop(1, "rgba(40,10,20,0)");
      g.fillStyle = lid;
      g.fillRect(-a, -h * 1.4, a * 2, h * 1.3);
      // reflets
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(-12, -13, male ? 5 : 8, 0, PI * 2);
      g.fill();
      g.globalAlpha = 0.85;
      g.beginPath();
      g.arc(8, 9, male ? 2.5 : 4, 0, PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.restore();
      // trait d'eye-liner sur la paupière du haut
      g.strokeStyle = liner;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.lineWidth = male ? 5 : 11;
      g.beginPath();
      g.moveTo(-a, 7);
      g.bezierCurveTo(-a * 0.5, -h * 1.28, a * 0.45, -h * 1.34, a, -10);
      g.stroke();
      // ligne des cils du bas
      g.strokeStyle = male ? "rgba(60,25,15,0.5)" : "rgba(40,15,12,0.8)";
      g.lineWidth = male ? 2 : 3;
      g.beginPath();
      g.moveTo(a, -10);
      g.bezierCurveTo(a * 0.5, h * 0.98, -a * 0.45, h * 1.02, -a, 7);
      g.stroke();
    }
    if (!male) {
      // aile de l'eye-liner et cils
      g.fillStyle = liner;
      g.beginPath();
      g.moveTo(a - 10, -16);
      g.quadraticCurveTo(a + 10, -22, a + 30, -40);
      g.quadraticCurveTo(a + 14, -12, a - 4, -4);
      g.closePath();
      g.fill();
      g.strokeStyle = liner;
      g.lineCap = "round";
      g.lineWidth = 4;
      for (const [x1, y1, x2, y2] of [[a * 0.62, -h * 1.02, a * 0.86, -h * 1.5], [a * 0.3, -h * 1.2, a * 0.44, -h * 1.66]]) {
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
    }
    // sourcil arqué
    g.fillStyle = look.brows || mixColor(look.hair, "#1a0d08", 0.35);
    g.beginPath();
    const bt = male ? 15 : 17;
    g.moveTo(-a + 2, -h - 22);
    g.quadraticCurveTo(10, -h - 52, a + 18, -h - 26);
    g.lineTo(a + 16, -h - 22);
    g.quadraticCurveTo(10, -h - 52 + bt + 4, -a + 4, -h - 22 + bt);
    g.closePath();
    g.fill();
    g.restore();
  }
  // narines et ombre sous le nez
  g.fillStyle = "rgba(110,50,30,0.35)";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(256 + s * (male ? 9 : 7), male ? 326 : 336, male ? 4.5 : 3.6, male ? 3 : 2.4, 0, 0, PI * 2);
    g.fill();
  }
  // barbe
  if (look.extras?.beard) {
    g.fillStyle = look.hair;
    g.beginPath();
    g.moveTo(40, 300);
    g.quadraticCurveTo(256, 720, 472, 300);
    g.quadraticCurveTo(380, 440, 256, 432);
    g.quadraticCurveTo(132, 440, 40, 300);
    g.fill();
    g.beginPath();
    g.moveTo(196, 362);
    g.quadraticCurveTo(256, 338, 316, 362);
    g.quadraticCurveTo(256, 356, 196, 362);
    g.lineWidth = 12;
    g.strokeStyle = look.hair;
    g.stroke();
  }
  if (male) {
    // sourire
    g.strokeStyle = "#7a3b2a";
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(214, 384);
    g.quadraticCurveTo(256, 408, 304, 378);
    g.stroke();
  } else {
    // ombre douce sous la lèvre du bas
    const sh = g.createRadialGradient(256, 428, 2, 256, 428, 36);
    sh.addColorStop(0, "rgba(120,50,40,0.28)");
    sh.addColorStop(1, "rgba(120,50,40,0)");
    g.fillStyle = sh;
    g.fillRect(200, 400, 112, 60);
  }
  // lunettes papillon
  if (look.extras?.glasses) {
    g.strokeStyle = look.extras.glasses;
    g.lineWidth = 12;
    g.lineJoin = "round";
    for (const s of [-1, 1]) {
      const ex = 256 + s * (male ? 86 : 94);
      g.beginPath();
      g.moveTo(ex - s * 62, ey - 34);
      g.lineTo(ex + s * 84, ey - 60);
      g.lineTo(ex + s * 68, ey + 40);
      g.quadraticCurveTo(ex, ey + 62, ex - s * 58, ey + 40);
      g.closePath();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(226, ey - 14);
    g.lineTo(286, ey - 14);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* La surface du visage : épouse la forme de la tête, juste devant la peau. */
function faceGeometry(HEAD) {
  const nx = 22;
  const ny = 20;
  const span = 1.05; // demi-angle couvert, en radians
  const y0 = -0.125;
  const y1 = 0.12;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= ny; j++) {
    const v = j / ny;
    const y = y0 + (y1 - y0) * v;
    const r = HEAD(y) * 1.012 + 0.0008;
    for (let i = 0; i <= nx; i++) {
      const u = i / nx;
      const phi = -span + 2 * span * u;
      pos.push(HC[0] + r * Math.sin(phi), HC[1] + y, HC[2] + r * Math.cos(phi) * HEAD_Z);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = j * (nx + 1) + i;
      idx.push(p, p + 1, p + nx + 1, p + 1, p + nx + 2, p + nx + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

/* ---------- Coiffures ---------- */

const lerp = (a, b, t) => a + (b - a) * t;
const ramp = (pts) => profile(pts); // même interpolation, pour des courbes en fonction de t

/* Mèche le long d'une fonction fn(t) → [x, y, z, rayon], t de t0 à t1. shift : décalage du repère. */
function strand(b, fn, t0, t1, color, shift = [0, 0, 0], o = {}) {
  const n = o.n || 7;
  const path = [];
  for (let i = 0; i <= n; i++) {
    const p = fn(lerp(t0, t1, i / n));
    path.push([p[0] + shift[0], p[1] + shift[1], p[2] + shift[2], p[3]]);
  }
  b.lock(path, color, { gloss: 0.55, thick: o.thick ?? 0.62, sides: o.sides || 7, rings: o.rings || n * 2 });
}

/* Longue chevelure ondulée : une couronne de mèches de la tête jusqu'aux hanches. */
function longLocks(look) {
  const A = ramp([[0, 0.112], [0.22, 0.142], [0.5, 0.178], [0.8, 0.19], [1, 0.15]]);
  const B = ramp([[0, 0.112], [0.22, 0.132], [0.5, 0.128], [0.8, 0.118], [1, 0.09]]);
  const R = ramp([[0, 0.022], [0.18, 0.046], [0.4, 0.052], [0.78, 0.044], [0.94, 0.02], [1, 0.003]]);
  const N = 15;
  const dark = mixColor(look.hair, "#000000", 0.2);
  const locks = [];
  for (let k = 0; k < N; k++) {
    const theta = lerp(0.36 * PI, 1.64 * PI, k / (N - 1));
    const phase = k * 2.4;
    const back = Math.abs(Math.cos(theta)); // 1 = plein dos
    const length = 0.44 + back * 0.12 + (k % 3) * 0.012;
    const color = k % 4 === 1 ? look.hair2 : k % 2 === 0 ? dark : look.hair;
    locks.push({
      color,
      fn: (t) => {
        const wave = Math.sin(t * 2.3 * PI * 2 + phase);
        const d = 0.032 * t * wave;
        const rho = 0.014 * t * Math.sin(t * 2.3 * PI * 2 + phase + 1.3);
        const a = A(t) + rho;
        const bz = B(t) + rho;
        return [a * Math.sin(theta + d / a), 0.1 - (length + 0.03) * t, -0.02 - 0.025 * t + bz * Math.cos(theta + d / bz), R(t) * (k % 4 === 1 ? 0.72 : 1)];
      },
    });
  }
  return { locks, dark };
}

function buildHairStatic(b, look) {
  const hair = look.hair;
  const hair2 = look.hair2 || mixColor(hair, "#ffffff", 0.3);
  const x = look.extras;
  const style = look.hairStyle;
  const at = (px, py, pz) => [HC[0] + px, HC[1] + py, HC[2] + pz];
  const cap = (r = 0.13, color = hair) => b.sphere(r, color, ...at(0, 0.045, -0.03), { seg: 22, rings: 16, gloss: 0.7 });

  if (style === "beanie") {
    cap(0.125);
    for (const [cx, cy, cz] of [[-0.085, 0.07, 0.085], [0.085, 0.07, 0.085], [-0.045, 0.082, 0.106], [0.045, 0.082, 0.106], [0, 0.086, 0.113], [-0.112, 0.04, 0.045], [0.112, 0.04, 0.045], [-0.118, -0.005, 0.01], [0.118, -0.005, 0.01]]) {
      b.sphere(0.03, hair, ...at(cx, cy, cz), { seg: 8, rings: 6, gloss: 0.3 });
    }
    const beanie = x.beanie || "#b58ee8";
    b.lathe([[0.136, 0.0], [0.139, 0.04], [0.128, 0.085], [0.098, 0.122], [0.05, 0.144], [0, 0.15]], beanie, ...at(0, 0.058, -0.012), { seg: 18 });
    b.torus(0.137, 0.025, mixColor(beanie, "#000000", 0.12), ...at(0, 0.066, -0.012), { rx: PI / 2, seg: 18 });
    return;
  }

  cap();
  if (style === "long") {
    // deux rideaux de mèches depuis la raie au milieu, qui encadrent le visage et tombent devant les épaules
    const dark = mixColor(hair, "#000000", 0.2);
    const curtain = (s, pts, color, gloss) => b.lock(pts.map(([px, py, pz, pr]) => [...at(s * px, py, pz), pr]), color, { gloss, rings: 22, sides: 8 });
    for (const s of [-1, 1]) {
      // mèche qui encadre le visage et retombe en ondulant devant l'épaule
      curtain(s, [[0.008, 0.128, 0.03, 0.02], [0.058, 0.114, 0.07, 0.03], [0.1, 0.065, 0.075, 0.032], [0.118, 0.0, 0.066, 0.03], [0.126, -0.08, 0.06, 0.03],
        [0.112, -0.15, 0.078, 0.03], [0.134, -0.22, 0.09, 0.03], [0.114, -0.29, 0.1, 0.026], [0.126, -0.35, 0.092, 0.016], [0.112, -0.39, 0.086, 0.003]], hair, 0.55);
      // mèche caramel
      curtain(s, [[0.02, 0.132, 0.01, 0.016], [0.08, 0.108, 0.05, 0.026], [0.122, 0.045, 0.045, 0.028], [0.14, -0.04, 0.035, 0.028], [0.156, -0.12, 0.042, 0.028],
        [0.146, -0.2, 0.06, 0.028], [0.166, -0.27, 0.07, 0.026], [0.148, -0.34, 0.08, 0.02], [0.158, -0.4, 0.072, 0.003]], hair2, 0.7);
    }
  }
  if (style === "bob") {
    const N = 13;
    const dark = mixColor(hair, "#000000", 0.14);
    for (let k = 0; k < N; k++) {
      const theta = lerp(0.3 * PI, 1.7 * PI, k / (N - 1));
      const rad = ramp([[0, 0.118], [0.5, 0.146], [0.85, 0.146], [1, 0.128]]);
      const R = ramp([[0, 0.03], [0.5, 0.046], [0.82, 0.04], [1, 0.005]]);
      const color = k % 3 === 1 ? hair2 : k % 3 === 2 ? dark : hair;
      strand(b, (t) => [rad(t) * Math.sin(theta), 0.1 - 0.225 * t, -0.012 + rad(t) * Math.cos(theta) * 0.98, R(t)], 0, 1, color, HC, { n: 6 });
    }
    if (x.fringe !== false) {
      // frange : un volume lisse sur le front, et de fines mèches arrondies par-dessus
      b.sphere(0.07, hair, ...at(0, 0.088, 0.062), { sx: 1.5, sy: 0.62, sz: 0.7, seg: 14, rings: 10, gloss: 0.7 });
      for (let k = 0; k < 9; k++) {
        const theta = lerp(-0.24 * PI, 0.24 * PI, k / 8);
        strand(b, (t) => [0.122 * Math.sin(theta * (1 + t * 0.2)), 0.122 - 0.082 * t, 0.122 * Math.cos(theta) * 0.97 - (1 - t) * 0.035, lerp(0.022, 0.006, t * t)], 0, 1, k % 3 === 1 ? hair2 : hair, HC, { n: 5, thick: 0.75 });
      }
    } else {
      // raie sur le côté : deux mèches balayées qui dégagent le front
      for (const s of [-1, 1]) {
        b.lock([at(s * 0.02, 0.13, 0.03), at(s * 0.075, 0.108, 0.07), at(s * 0.112, 0.05, 0.068), at(s * 0.126, -0.02, 0.05), at(s * 0.124, -0.09, 0.04)]
          .map((p, i) => [...p, [0.022, 0.034, 0.036, 0.03, 0.006][i]]), s > 0 ? hair : hair2, { gloss: 0.7, rings: 14 });
      }
    }
  }
  if (style === "ponytail") {
    // mèches balayées sur le front et deux fines mèches le long des joues
    for (const s of [-1, 1]) {
      b.lock([at(s * 0.01, 0.132, 0.04), at(s * 0.075, 0.112, 0.07), at(s * 0.116, 0.06, 0.056), at(s * 0.124, 0.0, 0.03)].map((p, i) => [...p, [0.024, 0.036, 0.034, 0.012][i]]), hair, { gloss: 0.6 });
      b.lock([at(s * 0.105, 0.06, 0.07), at(s * 0.122, -0.02, 0.072), at(s * 0.118, -0.1, 0.07), at(s * 0.108, -0.15, 0.066)].map((p, i) => [...p, [0.014, 0.016, 0.014, 0.003][i]]), hair2, { gloss: 0.7 });
    }
    b.torus(0.118, 0.014, hair2, ...at(0, 0.066, -0.01), { rx: PI / 2 - 0.42, seg: 22, arc: PI, sy: 0.9, gloss: 1 });
    b.sphere(0.048, hair, ...at(0, 0.16, -0.075), { seg: 10, rings: 8, gloss: 0.6 });
    b.torus(0.036, 0.014, x.scrunchie || "#ffffff", ...at(0, 0.15, -0.07), { rx: PI / 2 - 0.6, seg: 12 });
  }
  if (x.headband) b.torus(0.137, 0.013, x.headband, ...at(0, 0.03, 0.0), { rx: -0.22, seg: 20, arc: PI, gloss: 0.8 });
}

/* ---------- Le personnage ---------- */

let sharedMaterial = null;
let sharedFaceGeometry = null;

export class Character {
  constructor(look = {}, { size = 1, lookUp = 0 } = {}) {
    this.group = new THREE.Group();
    this.group.scale.setScalar(size);
    sharedMaterial ??= characterMaterial();
    sharedFaceGeometry ??= { f: faceGeometry(HEAD_DOLL), m: faceGeometry(HEAD_BOY) };
    this.material = sharedMaterial;
    this.lookUp = lookUp; // au repos, lève le visage vers une caméra placée en hauteur
    this.heading = 0;
    this.targetHeading = 0;
    this.walk = 0; // 0 = au repos, 1 = en marche
    this.phase = 0;
    this.time = Math.random() * 10;
    this.waveTime = 0;
    this.waving = 0;
    this.blink = 1.5 + Math.random() * 3; // secondes avant le prochain clignement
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
    r.footL = G(r.kneeL, 0, -0.2, 0);
    r.legR = G(r.hips, -0.052, -0.02, 0);
    r.kneeR = G(r.legR, 0, -0.21, 0);
    r.footR = G(r.kneeR, 0, -0.2, 0);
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
    if (look.hair && !look.hair2) L.hair2 = mixColor(look.hair, "#ffffff", 0.3); // mèches plus claires que la couleur de base
    this.look = L;
    for (const m of this.meshes) {
      m.parent.remove(m);
      if (m.geometry !== sharedFaceGeometry.f && m.geometry !== sharedFaceGeometry.m) m.geometry.dispose();
    }
    this.faceTextures?.forEach((t) => t.dispose());
    this.faceMaterial?.dispose();
    this.meshes = [];
    const r = this.rig;
    const male = L.build === "m";
    const shape = BODY[male ? "m" : "f"];
    r.armL.position.x = shape.shoulder + 0.006;
    r.armR.position.x = -shape.shoulder - 0.006;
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
    const x = L.extras;
    const pants = bot.type === "flare" || bot.type === "slim";
    const satin = bot.type === "gown" ? 0.75 : 0;
    const sleeve = coat || (top.type === "sweater" || top.type === "jacket" ? top.color : null);
    const legColor = pants ? bot.color : skin;
    const seam = (c) => mixColor(c, "#000000", 0.16);

    // --- bassin, jupe, robe, pans de manteau
    part(r.hips, (b) => {
      const base = pants || bot.type === "gown" ? bot.color : bot.type === "skirt" ? bot.color2 || bot.color : skin;
      b.lathe(slice(shape.hips, -0.078, 0.05, pants ? 0.003 : 0, 9, true), base, 0, 0, 0, { sz: 0.8, seg: 16, gloss: satin });
      if (pants) {
        b.lathe([[0.066, 0.03], [0.069, 0.044], [0.066, 0.058]], seam(bot.color), 0, 0, 0, { sz: 0.8, seg: 16 }); // ceinture
        b.sphere(0.008, "#d9c7a0", 0, 0.044, 0.056, { seg: 6, rings: 4, gloss: 1 }); // bouton
        for (const s of [-1, 1]) b.torus(0.022, 0.003, seam(bot.color), s * 0.045, 0.012, 0.053, { seg: 8, arc: PI, rz: PI, ry: s * 0.5, sy: 0.7 }); // poches
      }
      if (bot.type === "skirt") {
        // jupe plissée : panneaux alternés, un pli sur deux en retrait
        const n = 18;
        const c2 = bot.color2 || seam(bot.color);
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * PI * 2;
          const a1 = ((i + 1) / n) * PI * 2;
          const rb = i % 2 ? 0.146 : 0.156;
          const rt = 0.068;
          const P = (a, rr, y) => [Math.sin(a) * rr, y, Math.cos(a) * rr * 0.92];
          const geo = new THREE.BufferGeometry();
          const v = [P(a0, rb, -0.11), P(a1, rb, -0.11), P(a1, rt, 0.036), P(a0, rb, -0.11), P(a1, rt, 0.036), P(a0, rt, 0.036)].flat();
          geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
          geo.computeVertexNormals();
          b.add(geo, i % 2 ? c2 : bot.color, 0, 0, 0);
        }
        b.lathe([[0.066, 0.028], [0.07, 0.04], [0.066, 0.052]], c2, 0, 0, 0, { sz: 0.85, seg: 16 });
        b.lathe([[0.1, -0.058], [0.103, -0.064], [0.106, -0.07]], c2, 0, 0, 0, { sz: 0.92, seg: 18 }); // bande du carreau
      }
      if (bot.type === "gown") {
        b.lathe([[0.064, 0.05], [0.082, 0.01], [0.092, -0.03], [0.088, -0.1], [0.086, -0.2], [0.1, -0.3], [0.15, -0.395], [0.19, -0.432], [0.194, -0.44]], bot.color, 0, 0, 0, { sz: 0.9, seg: 20, gloss: satin });
        for (let i = 0; i < 5; i++) { // plis de satin
          const a = -0.9 + i * 0.45;
          b.lock([[Math.sin(a) * 0.09, -0.12, Math.cos(a) * 0.082, 0.006], [Math.sin(a) * 0.1, -0.28, Math.cos(a) * 0.09, 0.012], [Math.sin(a + 0.06) * 0.178, -0.43, Math.cos(a + 0.06) * 0.162, 0.014]], mixColor(bot.color, "#ffffff", 0.06), { gloss: 1, sides: 5, rings: 6 });
        }
      }
      if (coat) {
        b.lathe([[0.088, 0.05], [0.096, 0.01], [0.105, -0.08], [0.12, -0.2], [0.132, -0.31]], coat, 0, 0, 0, { sz: 0.85, seg: 18, phiStart: 0.38, phiLength: PI * 2 - 0.76 });
        b.lathe([[0.09, 0.022], [0.094, 0.036], [0.09, 0.05]], x.belt || seam(coat), 0, 0, 0, { sz: 0.83, seg: 18 });
        b.box(0.03, 0.026, 0.008, "#e0b354", 0.012, 0.036, 0.079, { gloss: 1 });
        b.box(0.016, 0.07, 0.008, x.belt || seam(coat), -0.02, -0.005, 0.08, { rz: 0.25 });
      }
    });

    // --- jambes et pieds
    for (const side of ["L", "R"]) {
      part(r["leg" + side], (b) => {
        b.lathe(slice(THIGH, -0.21, 0.03, pants ? 0.003 : 0), legColor, 0, 0, 0, { seg: 12, gloss: pants ? 0 : 0.12 });
        b.sphere(0.039 + (pants ? 0.003 : 0), legColor, 0, -0.21, 0, { seg: 10, rings: 8 });
      });
      part(r["knee" + side], (b) => {
        if (bot.type === "flare") {
          b.lathe(slice(FLARE, -0.245, 0, 0.002), bot.color, 0, 0, 0, { seg: 14 });
          b.lathe([[0.084, -0.236], [0.089, -0.241], [0.086, -0.247]], seam(bot.color), 0, 0, 0, { seg: 14 }); // ourlet
        } else if (bot.type === "slim") {
          b.lathe(slice(SHIN, -0.195, 0, 0.004), bot.color, 0, 0, 0, { seg: 12 });
        } else {
          b.lathe(slice(SHIN, -0.2, 0, 0), skin, 0, 0, 0, { seg: 12, gloss: 0.12 });
          if (L.socks) {
            b.lathe(slice(SHIN, -0.2, -0.03, 0.004), L.socks, 0, 0, 0, { seg: 12 });
            b.lathe([[0.042, -0.02], [0.046, -0.03], [0.043, -0.042]], L.socks, 0, 0, 0, { seg: 12 });
          }
        }
      });
      part(r["foot" + side], (b) => {
        const sh = L.shoes;
        if (sh.type === "heels") {
          b.sphere(0.025, skin, 0, -0.018, 0.022, { sz: 1.9, sy: 0.72, seg: 8, rings: 6, rx: 0.42 });
          b.sphere(0.029, sh.color, 0, -0.044, 0.072, { sz: 1.75, sy: 0.5, seg: 10, rings: 6, gloss: 0.9 });
          b.cone(0.02, 0.05, sh.color, 0, -0.049, 0.125, { rx: PI / 2, seg: 8, sy: 0.6, gloss: 0.9 });
          b.cyl(0.011, 0.005, 0.064, sh.color, 0, -0.027, -0.03, { seg: 6, gloss: 0.9 });
          b.sphere(0.021, sh.color, 0, 0.0, -0.022, { sy: 1.1, sz: 0.8, seg: 8, rings: 6, gloss: 0.9 });
        } else if (sh.type === "loafers") {
          b.sphere(0.04, sh.color, 0, -0.028, 0.036, { sx: 0.95, sz: 1.85, sy: 0.72, seg: 10, rings: 8, gloss: 0.8 });
          b.box(0.076, 0.012, 0.15, "#2a1408", 0, -0.054, 0.036);
          b.box(0.07, 0.02, 0.04, "#2a1408", 0, -0.05, -0.02);
          b.box(0.052, 0.01, 0.022, sh.color, 0, -0.004, 0.058, { rx: 0.5, gloss: 0.8 });
          b.box(0.02, 0.012, 0.012, "#e0b354", 0, 0.0, 0.062, { rx: 0.5, gloss: 1 });
        } else {
          const sole = sh.sole || "#f1eef8";
          const lace = sh.accent || "#dcd7ea";
          b.box(0.09, 0.034, 0.125, sole, 0, -0.043, 0.032);
          b.cyl(0.045, 0.045, 0.034, sole, 0, -0.043, 0.094, { seg: 12 });
          b.cyl(0.045, 0.045, 0.034, sole, 0, -0.043, -0.03, { seg: 12 });
          b.sphere(0.045, sh.color, 0, -0.008, 0.032, { sx: 0.95, sy: 0.85, sz: 1.85, seg: 12, rings: 8, gloss: 0.3 });
          b.sphere(0.042, sh.color, 0, -0.016, 0.098, { sy: 0.7, seg: 10, rings: 6, gloss: 0.3 });
          b.cyl(0.036, 0.039, 0.034, sh.color, 0, 0.016, -0.006, { seg: 10 });
          for (let i = 0; i < 3; i++) b.box(0.044, 0.006, 0.01, lace, 0, 0.03 - i * 0.01, 0.036 + i * 0.022, { rx: 0.45 });
          b.box(0.092, 0.006, 0.128, lace, 0, -0.027, 0.032);
        }
      });
    }

    // --- buste
    part(r.torso, (b) => {
      const T = shape.torso;
      const Z = 0.7;
      const bust = top.type === "bustier";
      const crop = top.type === "tee" && top.crop;
      const open = coat || top.type === "jacket";
      const inner = top.type === "jacket" ? top.under || "#ffffff" : top.color;
      b.lathe(slice(T, -0.035, 0.206, 0, 12), skin, 0, 0, 0, { sz: Z, seg: 16, gloss: 0.12 });
      b.lathe([[0.03, 0.2], [0.026, 0.225], [0.024, 0.262]], skin, 0, 0, 0, { seg: 10 }); // cou
      // le haut
      const y0 = crop ? 0.055 : -0.035;
      const y1 = bust ? 0.15 : top.type === "sweater" ? 0.206 : 0.19;
      const off = top.type === "sweater" ? 0.011 : 0.005;
      b.lathe(slice(T, y0, y1, off, 10), inner, 0, 0, 0, { sz: Z, seg: 16, gloss: bust ? satin : 0 });
      if (crop) b.lathe([[T(0.055) + 0.005, 0.047], [T(0.055) + 0.008, 0.055], [T(0.055) + 0.005, 0.063]], seam(inner), 0, 0, 0, { sz: Z, seg: 16 });
      if (top.type === "sweater") {
        b.torus(0.036, 0.015, top.color, 0, 0.212, 0, { rx: PI / 2, seg: 12 });
        b.lathe([[T(-0.03) + 0.012, -0.04], [T(-0.03) + 0.016, -0.028], [T(-0.03) + 0.012, -0.016]], seam(top.color), 0, 0, 0, { sz: Z, seg: 16 });
      }
      for (const s of [-1, 1]) {
        const sc = bust ? skin : sleeve || (top.type === "tee" || top.type === "blouse" ? top.color : skin);
        b.sphere(0.025 + (sleeve ? 0.009 : 0), sc, s * (shape.shoulder - 0.002), 0.176, 0, { seg: 10, rings: 8 });
        if (!male) b.sphere(0.031, inner, s * 0.036, 0.128, 0.03 + off, { sy: 0.95, seg: 10, rings: 8, gloss: bust ? satin : 0 });
        if (bust) b.lock([[s * 0.05, 0.15, 0.05, 0.005], [s * 0.06, 0.19, 0.03, 0.005], [s * 0.062, 0.205, -0.005, 0.005]], top.color, { sides: 5, rings: 4, thick: 1 });
      }
      if (open) {
        const c = coat || top.color;
        b.lathe(slice(T, -0.045, 0.2, 0.016, 10), c, 0, 0, 0, { sz: Z + 0.06, seg: 18, phiStart: 0.42, phiLength: PI * 2 - 0.84 });
        for (const s of [-1, 1]) {
          b.box(0.04, 0.13, 0.012, c, s * 0.047, 0.135, 0.07, { rz: s * -0.2, ry: s * 0.25 }); // revers
          b.box(0.05, 0.03, 0.03, c, s * 0.04, 0.204, 0.02, { rz: s * -0.5, ry: s * 0.3 }); // col
          if (coat) b.sphere(0.006, seam(c), s * 0.05, 0.05, 0.073, { seg: 6, rings: 4 });
        }
        b.torus(0.04, 0.012, c, 0, 0.207, -0.008, { rx: PI / 2, seg: 12, arc: PI, rz: PI });
      }
      if (x.necklace) b.torus(0.044, 0.006, x.necklace, 0, 0.19, 0.014, { rx: PI / 2 - 0.55, seg: 16, gloss: 1 });
      if (x.camera) {
        b.box(0.072, 0.05, 0.036, "#1c1420", 0, 0.07, 0.09);
        b.cyl(0.02, 0.02, 0.03, "#3a3350", 0, 0.07, 0.115, { rx: PI / 2, seg: 10, gloss: 1 });
        for (const s of [-1, 1]) b.box(0.008, 0.16, 0.008, "#1c1420", s * 0.035, 0.15, 0.072, { rz: s * 0.2 });
      }
    });

    // --- bras et mains
    for (const side of ["L", "R"]) {
      const s = side === "L" ? 1 : -1;
      part(r["arm" + side], (b) => {
        b.lathe(slice(UPPER_ARM, -0.13, 0.014, sleeve ? 0.007 : 0), sleeve || skin, 0, 0, 0, { seg: 10, gloss: sleeve ? 0 : 0.12 });
        b.sphere((sleeve ? 0.029 : 0.022), sleeve || skin, 0, -0.13, 0, { seg: 8, rings: 6 });
        if (!sleeve && (top.type === "tee" || top.type === "blouse")) {
          b.lathe(slice(UPPER_ARM, -0.055, 0.014, 0.004), top.color, 0, 0, 0, { seg: 10 });
          b.lathe([[0.03, -0.062], [0.034, -0.055], [0.031, -0.048]], seam(top.color), 0, 0, 0, { seg: 10 });
        }
      });
      part(r["elbow" + side], (b) => {
        b.lathe(slice(FOREARM, -0.12, 0, sleeve ? 0.007 : 0), sleeve || skin, 0, 0, 0, { seg: 10, gloss: sleeve ? 0 : 0.12 });
        if (sleeve) b.lathe([[0.024, -0.124], [0.028, -0.116], [0.025, -0.108]], seam(sleeve), 0, 0, 0, { seg: 10 });
        // main : paume, doigts, pouce
        b.sphere(0.019, skin, 0, -0.134, 0, { sx: 0.95, sy: 1.0, sz: 0.62, seg: 8, rings: 6 });
        b.sphere(0.016, skin, 0, -0.156, 0.002, { sx: 0.95, sy: 1.2, sz: 0.5, seg: 8, rings: 6 });
        b.sphere(0.008, skin, s * -0.016, -0.14, 0.008, { sy: 1.5, seg: 6, rings: 5 });
        if (x.bag && s < 0) {
          b.box(0.09, 0.07, 0.042, x.bag, 0, -0.232, 0, { gloss: 0.6 });
          b.box(0.094, 0.026, 0.046, mixColor(x.bag, "#ffffff", 0.1), 0, -0.2, 0, { gloss: 0.6 });
          b.torus(0.03, 0.006, x.bag, 0, -0.178, 0, { seg: 12, arc: PI });
          b.box(0.022, 0.014, 0.05, "#e0b354", 0, -0.205, 0, { gloss: 1 });
        }
        if (x.clutch && s < 0) b.box(0.028, 0.058, 0.105, x.clutch, -0.012, -0.158, 0.02, { gloss: 1 });
        if (x.bracelet) b.torus(0.022, 0.006, x.bracelet, 0, -0.105, 0, { rx: PI / 2, seg: 10, gloss: 1 });
      });
    }

    // --- tête, traits du visage en relief, coiffure
    part(r.head, (b) => {
      const HEAD = headOf(L);
      const pts = [];
      for (const y of [-0.128, -0.126, -0.122, -0.116, -0.108, -0.098, -0.086, -0.072, -0.058, -0.044, -0.03, -0.015, 0, 0.015, 0.03, 0.045, 0.06, 0.074, 0.087, 0.098, 0.108, 0.116, 0.122, 0.127, 0.13, 0.132]) pts.push([HEAD(y), y]);
      b.lathe(pts, skin, HC[0], HC[1], HC[2], { sz: HEAD_Z, seg: 28, gloss: 0.1 });
      const front = (y) => HC[2] + HEAD(y) * HEAD_Z;
      // nez : tout petit chez les poupées
      if (male) b.sphere(0.011, skin, 0, HC[1] - 0.034, front(-0.034) - 0.002, { sx: 0.9, sy: 0.8, sz: 0.75, seg: 8, rings: 6 });
      else b.sphere(0.0085, skin, 0, HC[1] - 0.04, front(-0.04) - 0.002, { sx: 0.9, sy: 0.75, sz: 0.8, seg: 8, rings: 6 });
      if (!male) {
        // grande bouche en cœur, pulpeuse et brillante
        const ly = HC[1] - 0.074;
        const lz = front(-0.074) - 0.006;
        for (const s of [-1, 1]) b.sphere(0.017, L.lips, s * 0.0125, ly + 0.0095, lz, { sx: 1.32, sy: 0.82, sz: 0.85, seg: 16, rings: 12, gloss: 0.95 });
        b.sphere(0.0225, L.lips, 0, ly - 0.0075, lz - 0.001, { sx: 1.38, sy: 0.78, sz: 0.8, seg: 18, rings: 12, gloss: 0.95 });
        b.sphere(0.0055, mixColor(L.lips, "#5a1020", 0.45), 0, ly + 0.0025, lz + 0.0105, { sx: 3.4, sy: 0.28, sz: 0.6, seg: 8, rings: 4 }); // commissure
        b.sphere(0.0045, mixColor(L.lips, "#ffffff", 0.7), 0.006, ly - 0.0065, lz + 0.0165, { sx: 1.9, sy: 0.6, sz: 0.5, seg: 8, rings: 4, gloss: 1 }); // reflet
      }
      for (const s of [-1, 1]) {
        b.sphere(0.022, skin, s * 0.119, HC[1] + 0.0, HC[2] - 0.005, { sx: 0.55, sy: 1.2, seg: 8, rings: 6 });
        if (x.earrings) b.sphere(0.015, x.earrings, s * 0.128, HC[1] - 0.04, HC[2], { seg: 8, rings: 6, gloss: 1 });
        if (x.hoops) b.torus(0.026, 0.005, x.hoops, s * 0.129, HC[1] - 0.05, HC[2], { ry: PI / 2, seg: 14, gloss: 1 });
      }
      buildHairStatic(b, L);
    });

    // --- cheveux qui bougent (longueurs, queue de cheval)
    const h1 = [-HC[0], HC[1] - 0.14, HC[2] + 0.07]; // du centre de la tête vers le repère de hair1
    const h2 = [h1[0], h1[1] + 0.26, h1[2] + 0.03];
    if (L.hairStyle === "long") {
      const { locks, dark } = longLocks(L);
      part(r.hair1, (b) => {
        b.sphere(0.115, dark, h1[0], h1[1] - 0.12, h1[2] - 0.06, { sx: 1.25, sy: 1.6, sz: 0.55, seg: 12, rings: 10 });
        for (const l of locks) strand(b, l.fn, 0, 0.56, l.color, h1, { n: 7 });
      });
      part(r.hair2, (b) => {
        b.sphere(0.1, dark, h2[0], h2[1] - 0.36, h2[2] - 0.08, { sx: 1.35, sy: 1.35, sz: 0.5, seg: 12, rings: 10 });
        for (const l of locks) strand(b, l.fn, 0.46, 1, l.color, h2, { n: 8 });
      });
    }
    if (L.hairStyle === "ponytail") {
      const hair2 = L.hair2 || mixColor(L.hair, "#ffffff", 0.3);
      part(r.hair1, (b) => {
        for (let k = 0; k < 5; k++) {
          const dx = (k - 2) * 0.018;
          const ph = k * 1.9;
          strand(b, (t) => [
            dx * (1 + t * 1.6) + Math.sin(t * 7 + ph) * 0.012 * t,
            0.16 + Math.sin(Math.min(1, t * 3) * PI * 0.5) * 0.03 - t * 0.44,
            -0.08 - Math.sin(Math.min(1, t * 2.2) * PI * 0.5) * 0.085 + t * 0.03 + Math.cos(t * 7 + ph) * 0.01 * t,
            lerp(0.03, 0.036, Math.min(1, t * 3)) * (t > 0.8 ? lerp(1, 0.12, (t - 0.8) / 0.2) : 1),
          ], 0, 1, k % 2 ? hair2 : L.hair, h1, { n: 10, thick: 0.9 });
        }
      });
    }

    // --- visage (deux images : yeux ouverts, yeux fermés pour cligner)
    this.faceTextures = [faceTexture(L, false), faceTexture(L, true)];
    this.faceMaterial = new THREE.MeshBasicMaterial({ map: this.faceTextures[0], transparent: true, depthWrite: false });
    const face = new THREE.Mesh(L.build === "m" ? sharedFaceGeometry.m : sharedFaceGeometry.f, this.faceMaterial);
    face.renderOrder = 5;
    r.head.add(face);
    this.meshes.push(face);
    this.pose(this.walk);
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
    // clignement des yeux
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 2.2 + Math.random() * 3.5;
    const map = this.faceTextures[this.blink < 0 ? 1 : 0];
    if (this.faceMaterial.map !== map) this.faceMaterial.map = map;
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
    const stride = gown ? 0.27 : 0.62;
    const bend = gown ? 0.45 : 1;
    const mix = (idle, walk) => lerp(idle, walk, w);

    r.body.position.y = mix(Math.sin(t * 1.7) * 0.003, Math.cos(p * 2) * 0.013);
    r.body.rotation.x = mix(0, 0.05);

    r.hips.rotation.y = mix(0, -0.16 * s);
    r.hips.rotation.z = mix(0.05 + Math.sin(t * 0.7) * 0.012, 0.075 * s);

    r.legL.rotation.x = mix(0, -stride * s);
    r.kneeL.rotation.x = mix(0, 0.12 + 0.95 * Math.max(0, c) * bend);
    r.legR.rotation.x = mix(-0.14, stride * s);
    r.kneeR.rotation.x = mix(0.26, 0.12 + 0.95 * Math.max(0, -c) * bend);
    r.legL.rotation.z = mix(0.02, 0);
    r.legR.rotation.z = mix(-0.05, 0);
    // les pieds restent à peu près à plat, et la pointe se lève quand la jambe avance
    r.footL.rotation.x = -(r.legL.rotation.x + r.kneeL.rotation.x) * 0.8 - mix(0, 0.22 * Math.max(0, s));
    r.footR.rotation.x = -(r.legR.rotation.x + r.kneeR.rotation.x) * 0.8 - mix(0, 0.22 * Math.max(0, -s));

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

    r.head.rotation.y = mix(Math.sin(t * 0.5) * 0.1, -0.08 * s);
    r.head.rotation.z = mix(Math.sin(t * 0.8) * 0.03, 0.02 * s);
    r.head.rotation.x = mix(0.02 - this.lookUp, -0.03 - this.lookUp * 0.25);

    // les longueurs restent à la verticale dans le dos quand le visage se lève vers la caméra
    // (sinon, attachées à la tête, elles basculent vers l'avant et traversent le buste)
    r.hair1.rotation.x = mix(0.03 + Math.sin(t * 1.2) * 0.015 + this.lookUp, 0.16 + 0.07 * Math.sin(p * 2 + 1) + this.lookUp * 0.25);
    r.hair1.rotation.z = mix(0, 0.06 * Math.sin(p + 0.6));
    r.hair2.rotation.x = mix(0.02, 0.1 + 0.1 * Math.sin(p * 2 + 0.2));
    r.hair2.rotation.z = mix(0, 0.08 * Math.sin(p + 0.1));
  }

  dispose() {
    for (const m of this.meshes) if (m.geometry !== sharedFaceGeometry.f && m.geometry !== sharedFaceGeometry.m) m.geometry.dispose();
    this.faceTextures?.forEach((t) => t.dispose());
    this.faceMaterial?.dispose();
  }
}
