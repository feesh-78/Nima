/* =======================================================================
   Les lieux de Nini City modélisés en 3D.

   Chaque lieu est une fonction qui « dessine » le bâtiment avec le Builder
   (voir kit3d.js). Repère d'un bâtiment :
     - l'origine (0, 0, 0) est le pas de la porte ;
     - la façade regarde vers +Z (vers la caméra) ;
     - W = largeur au sol, D = profondeur au sol (le bâtiment va de z = -D à z = 0).
   Chaque fonction renvoie { height, lights } :
     height = hauteur totale (pour placer l'étiquette),
     lights = halos lumineux à ajouter [{ x, y, z, color, size }].

   Pour ajouter un lieu : écrire sa fonction puis l'ajouter à MODELS en bas.
   ======================================================================= */

import { Builder, heartShape, starShape, archShape, haloSprite } from "./kit3d.js";

const PI = Math.PI;
const GOLD = "#f2c14e";
const WHITE = "#ffffff";
const WARM = "#ffeec2"; // lumière chaude des vitrines
const SILVER = "#e4e3f4";
const GREEN = "#3fae6a";

/* ---------- Petits éléments réutilisés ---------- */

/* Muret autour d'un toit plat. */
function parapet(b, w, d, y, zc, color, h = 0.1, t = 0.05) {
  b.box(w, h, t, color, 0, y + h / 2, zc + d / 2 - t / 2);
  b.box(w, h, t, color, 0, y + h / 2, zc - d / 2 + t / 2);
  b.box(t, h, d, color, -w / 2 + t / 2, y + h / 2, zc);
  b.box(t, h, d, color, w / 2 - t / 2, y + h / 2, zc);
}

/* Boules décoratives aux quatre coins d'un toit. */
function finials(b, w, d, y, zc, color, r = 0.06) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.sphere(r, color, (sx * w) / 2, y, zc + (sz * d) / 2, { seg: 8, rings: 6 });
}

/* Plante en pot. */
function plant(b, x, y, z, s = 1, pot = "#ff7fb8") {
  b.cyl(0.07 * s, 0.05 * s, 0.11 * s, pot, x, y + 0.055 * s, z, { seg: 8 });
  b.ico(0.1 * s, GREEN, x, y + 0.2 * s, z);
  b.ico(0.07 * s, "#56c47e", x + 0.05 * s, y + 0.28 * s, z - 0.02 * s);
}

/* Buisson fleuri. */
function bush(b, x, y, z, s = 1, flower = "#ff7ac4") {
  b.ico(0.12 * s, GREEN, x, y + 0.09 * s, z);
  b.sphere(0.03 * s, flower, x - 0.05 * s, y + 0.17 * s, z + 0.06 * s, { seg: 6, rings: 4, glow: true });
  b.sphere(0.03 * s, flower, x + 0.06 * s, y + 0.14 * s, z + 0.07 * s, { seg: 6, rings: 4, glow: true });
  b.sphere(0.03 * s, WHITE, x + 0.01 * s, y + 0.2 * s, z, { seg: 6, rings: 4, glow: true });
}

/* Petite robe sur mannequin, dans une vitrine. */
function dress(b, x, y, z, color, s = 1) {
  b.cone(0.07 * s, 0.17 * s, color, x, y + 0.085 * s, z, { seg: 8 });
  b.cyl(0.028 * s, 0.035 * s, 0.07 * s, color, x, y + 0.2 * s, z, { seg: 6 });
  b.sphere(0.022 * s, "#f6d7c3", x, y + 0.26 * s, z, { seg: 6, rings: 4 });
}

/* Applique dorée lumineuse, de part et d'autre d'une porte. */
function lantern(b, x, y, z, lights) {
  b.box(0.05, 0.03, 0.05, GOLD, x, y + 0.07, z + 0.02);
  b.box(0.045, 0.09, 0.045, "#fff1b8", x, y, z + 0.03, { glow: true });
  b.box(0.05, 0.02, 0.05, GOLD, x, y - 0.055, z + 0.02);
  lights?.push({ x, y, z: z + 0.08, color: 0xffd9a0, size: 0.45, opacity: 0.55 });
}

/* Guirlande d'ampoules le long d'une façade. */
function bulbs(b, x1, x2, y, z, n, colors = ["#fff3b8"]) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const sag = Math.sin(t * PI) * 0.04;
    b.sphere(0.025, colors[i % colors.length], x1 + (x2 - x1) * t, y - sag, z, { seg: 6, rings: 4, glow: true });
  }
}

/* Climatiseur sur le toit. */
function acUnit(b, x, y, z) {
  b.box(0.3, 0.18, 0.24, "#c9c4d6", x, y + 0.09, z);
  b.box(0.22, 0.02, 0.16, "#8f8aa3", x, y + 0.19, z);
}

/* Tapis devant une porte, jusqu'au trottoir. */
function carpet(b, w, zFront, color, y = 0.012) {
  b.box(w, 0.02, -zFront + 0.12, color, 0, y, zFront / 2 + 0.06);
}

/* ---------- Glam & Co : la boutique rose ---------- */

function boutique(b, W, D) {
  const lights = [];
  const zf = -0.22;
  const d = D - 0.22;
  const zc = zf - d / 2;
  const h1 = 1.0;
  const h2 = 0.86;
  b.box(W, 0.1, d, "#e0559f", 0, 0.05, zc + 0.01);
  b.box(W - 0.02, h1, d, "#ff86c3", 0, h1 / 2, zc);
  b.box(W + 0.08, 0.08, d + 0.08, "#fff0f8", 0, h1 + 0.04, zc);
  const y2 = h1 + 0.08;
  b.box(W - 0.1, h2, d - 0.06, "#ffb0d8", 0, y2 + h2 / 2, zc);
  const top = y2 + h2;
  b.box(W + 0.06, 0.1, d + 0.06, "#ffd3e9", 0, top + 0.05, zc);
  parapet(b, W + 0.06, d + 0.06, top + 0.1, zc, "#fff0f8", 0.09);
  finials(b, W, d, top + 0.24, zc, "#ff9fd0");

  // rez-de-chaussée : porte vitrée et deux vitrines
  b.box(0.56, 0.8, 0.06, "#fff0f8", 0, 0.4, zf);
  b.box(0.46, 0.72, 0.02, "#ffe9f6", 0, 0.38, zf + 0.035, { glow: true });
  b.box(0.02, 0.72, 0.03, "#ff9fd0", 0, 0.38, zf + 0.04);
  b.sphere(0.02, GOLD, -0.04, 0.36, zf + 0.06, { seg: 6, rings: 4 });
  b.sphere(0.02, GOLD, 0.04, 0.36, zf + 0.06, { seg: 6, rings: 4 });
  const ww = (W - 0.95) / 2;
  for (const s of [-1, 1]) {
    const x = s * (0.36 + ww / 2);
    b.window(ww, 0.58, WARM, "#fff0f8", x, 0.44, zf + 0.01);
    dress(b, x - ww * 0.22, 0.17, zf + 0.07, s < 0 ? "#ff4fa3" : "#b58ee8", 1.3);
    dress(b, x + ww * 0.22, 0.17, zf + 0.07, s < 0 ? "#ffffff" : "#1c1420", 1.3);
    plant(b, s * 0.4, 0, zf + 0.13, 1.1);
  }
  b.awning(W + 0.04, 0.34, "#ff4fa3", WHITE, 0, h1 - 0.03, zf, 10);

  // étage : trois vitrines en arche
  b.archWindow(0.74, 0.62, "#ffe2f2", "#fff0f8", 0, y2 + 0.14, zf + 0.03);
  dress(b, -0.18, y2 + 0.16, zf + 0.1, "#ff7ac4", 1.5);
  dress(b, 0.02, y2 + 0.16, zf + 0.1, "#c9a6f2", 1.7);
  dress(b, 0.2, y2 + 0.16, zf + 0.1, "#2a1b3d", 1.5);
  for (const s of [-1, 1]) {
    b.archWindow(0.36, 0.52, WARM, "#fff0f8", s * (W / 2 - 0.36), y2 + 0.16, zf + 0.03);
    dress(b, s * (W / 2 - 0.36), y2 + 0.18, zf + 0.1, s < 0 ? "#ff4fa3" : "#b58ee8", 1.3);
    b.shape(heartShape(0.13), 0.03, "#ff4fa3", s * (W / 2 - 0.08), y2 + 0.42, zf + 0.04);
  }

  // toit : grand cœur en néon
  const hy = top + 0.62;
  b.box(0.5, 0.08, 0.26, "#e0559f", 0, top + 0.14, zc);
  b.box(0.06, 0.2, 0.06, "#e0559f", 0, top + 0.26, zc);
  b.shape(heartShape(0.86), 0.1, "#c2187a", 0, hy, zc - 0.02);
  b.shape(heartShape(0.72), 0.1, "#ff2e93", 0, hy, zc + 0.03, { glow: true });
  b.shape(heartShape(0.4), 0.1, "#ff9fd0", 0, hy + 0.02, zc + 0.05, { glow: true });
  lights.push({ x: 0, y: hy, z: zc + 0.2, color: 0xff4fa3, size: 2.1, opacity: 0.6 });
  acUnit(b, W / 2 - 0.35, top + 0.1, zc - d / 2 + 0.25);
  return { height: hy + 0.5, lights };
}

/* ---------- Café Paillettes ---------- */

function cafe(b, W, D) {
  const lights = [];
  const zf = -0.36;
  const d = D - 0.36;
  const zc = zf - d / 2;
  const h = 1.08;
  b.box(W, 0.12, d, "#ff9cc8", 0, 0.06, zc + 0.01);
  b.box(W - 0.02, h, d, "#ffe6a3", 0, h / 2, zc);
  b.box(W + 0.08, 0.1, d + 0.08, "#ffb3d4", 0, h + 0.05, zc);
  const top = h + 0.1;
  b.box(W, 0.04, d, "#fbe3c0", 0, top + 0.02, zc);
  parapet(b, W + 0.04, d + 0.04, top, zc, "#ffe6a3", 0.14);
  finials(b, W, d, top + 0.19, zc, GOLD, 0.07);

  // façade
  b.box(0.5, 0.82, 0.06, "#ff8fbf", 0, 0.41, zf);
  b.box(0.4, 0.72, 0.02, "#ffeaf4", 0, 0.4, zf + 0.035, { glow: true });
  b.box(0.02, 0.72, 0.03, "#ff8fbf", 0, 0.4, zf + 0.04);
  b.shape(heartShape(0.11), 0.03, "#ff4fa3", 0, 0.3, zf + 0.06);
  const ww = (W - 0.9) / 2;
  for (const s of [-1, 1]) {
    const x = s * (0.34 + ww / 2);
    b.window(ww, 0.5, WARM, "#ff8fbf", x, 0.5, zf + 0.01);
    b.box(ww, 0.04, 0.08, "#fff6ea", x, 0.3, zf + 0.06); // présentoir
    for (let i = 0; i < 3; i++) {
      const cx = x - ww * 0.28 + i * ww * 0.28;
      b.cyl(0.03, 0.022, 0.04, "#ff8fbf", cx, 0.34, zf + 0.07, { seg: 6 });
      b.sphere(0.03, i % 2 ? "#fff6ea" : "#ffb3d4", cx, 0.375, zf + 0.07, { seg: 6, rings: 4 });
    }
    lantern(b, s * 0.31, 0.62, zf, lights);
  }
  b.awning(W + 0.06, 0.36, "#ff7fb5", WHITE, 0, h - 0.06, zf, 10);

  // terrasse : deux tables et leurs chaises en cœur
  for (const s of [-1, 1]) {
    const tx = s * (W / 2 - 0.42);
    const tz = -0.15;
    b.cyl(0.12, 0.12, 0.02, WHITE, tx, 0.25, tz, { seg: 12 });
    b.cyl(0.012, 0.012, 0.24, "#ff9cc8", tx, 0.12, tz, { seg: 5 });
    b.cyl(0.05, 0.05, 0.01, "#ff9cc8", tx, 0.01, tz, { seg: 8 });
    for (const c of [-1, 1]) {
      const cx = tx + c * 0.19;
      b.cyl(0.055, 0.055, 0.02, "#ff7fb5", cx, 0.14, tz, { seg: 8 });
      b.cyl(0.008, 0.008, 0.14, "#ff7fb5", cx, 0.07, tz, { seg: 4 });
      b.shape(heartShape(0.13), 0.02, "#ff7fb5", cx + c * 0.05, 0.24, tz, { ry: (c * PI) / 2 });
    }
  }

  // toit : tasse géante et sa chantilly
  const cx = -0.22;
  const cy = top + 0.04;
  b.cyl(0.5, 0.4, 0.05, "#ff9cc8", cx, cy + 0.025, zc, { seg: 18 });
  b.cyl(0.38, 0.22, 0.34, "#ffc7de", cx, cy + 0.22, zc, { seg: 18 });
  b.torus(0.38, 0.025, "#fff0f6", cx, cy + 0.39, zc, { rx: PI / 2, seg: 18 });
  b.torus(0.13, 0.035, "#ffc7de", cx + 0.42, cy + 0.24, zc, { seg: 12 });
  b.sphere(0.34, "#fff6ea", cx, cy + 0.42, zc, { sy: 0.55 });
  b.sphere(0.25, "#fffaf2", cx, cy + 0.56, zc, { sy: 0.6 });
  b.sphere(0.16, "#fff6ea", cx, cy + 0.68, zc, { sy: 0.7 });
  b.shape(heartShape(0.24), 0.08, "#ff5fa8", cx, cy + 0.86, zc, { bevel: 0.01 });
  // cupcake
  const ux = cx + 0.62;
  b.cyl(0.17, 0.12, 0.17, "#ff7fb5", ux, cy + 0.085, zc + 0.14, { seg: 12 });
  b.sphere(0.18, "#ffd9e8", ux, cy + 0.2, zc + 0.14, { sy: 0.6 });
  b.sphere(0.12, "#fff6ea", ux, cy + 0.3, zc + 0.14, { sy: 0.7 });
  b.sphere(0.055, "#e8274b", ux, cy + 0.41, zc + 0.14, { seg: 8, rings: 6 });
  acUnit(b, W / 2 - 0.28, top + 0.04, zc - d / 2 + 0.2);
  return { height: cy + 1.08, lights };
}

/* ---------- Agence Étoile : la tour de verre ---------- */

function agence(b, W, D) {
  const lights = [];
  const zf = -0.2;
  const d = D - 0.2;
  const zc = zf - d / 2;
  const H = 2.75;
  const r = Math.min(0.52, d / 2 + 0.06);
  // ailes argentées
  b.box(W, 0.08, d, "#b9b6d3", 0, 0.04, zc);
  b.box(W, H - 0.3, d - 0.2, "#cfcbe6", 0, (H - 0.3) / 2, zc - 0.1);
  b.box(W + 0.06, 0.08, d - 0.14, "#f4f3ff", 0, H - 0.26, zc - 0.1);
  for (const s of [-1, 1]) {
    b.box(0.09, H - 0.3, 0.09, "#f4f3ff", s * (W / 2 - 0.045), (H - 0.3) / 2, zc + d / 2 - 0.15);
    for (let i = 0; i < 4; i++) {
      b.window(0.2, 0.32, "#ffb6dc", "#f4f3ff", s * (W / 2 - 0.24), 0.52 + i * 0.56, zc + d / 2 - 0.2);
    }
  }
  // cylindre de verre rose et ses anneaux
  const cz = zc + d / 2 - r + 0.08;
  b.cyl(r, r, H, "#ffa9d8", 0, H / 2, cz, { seg: 20, glow: true });
  for (let i = 0; i <= 5; i++) b.cyl(r + 0.035, r + 0.035, 0.06, i === 5 ? "#f4f3ff" : "#d2d0e8", 0, 0.03 + (i * (H - 0.06)) / 5, cz, { seg: 20 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    b.box(0.025, H, 0.025, "#f4f3ff", Math.sin(a) * (r + 0.01), H / 2, cz + Math.cos(a) * (r + 0.01), { ry: a });
  }
  // silhouettes de mannequins dans les étages
  for (let i = 1; i < 5; i++) {
    for (const s of [-1, 0, 1]) dress(b, s * 0.2, 0.08 + (i * (H - 0.06)) / 5, cz + r - 0.1 - Math.abs(s) * 0.07, ["#ff4fa3", "#2a1b3d", "#b58ee8"][(i + s + 3) % 3], 1.25);
  }
  // entrée : tambour vitré et marquise
  b.cyl(0.24, 0.24, 0.46, "#fff3fa", 0, 0.25, cz + r + 0.02, { seg: 14, glow: true });
  b.cyl(0.33, 0.33, 0.05, "#f4f3ff", 0, 0.52, cz + r + 0.02, { seg: 16 });
  b.cyl(0.26, 0.26, 0.04, "#d2d0e8", 0, 0.02, cz + r + 0.02, { seg: 14 });
  b.box(0.02, 0.44, 0.03, "#d2d0e8", 0, 0.25, cz + r + 0.26);
  carpet(b, 0.4, zf + 0.25, "#ff7fb8");
  // sommet : grande étoile d'argent et projecteurs
  b.cyl(r * 0.8, r + 0.035, 0.12, "#bcb9d8", 0, H + 0.06, cz, { seg: 20 });
  b.shape(starShape(1.0), 0.14, "#cfcce6", 0, H + 0.62, cz, { bevel: 0.02 });
  b.shape(starShape(0.62), 0.16, "#fff3c4", 0, H + 0.62, cz + 0.03, { glow: true });
  lights.push({ x: 0, y: H + 0.62, z: cz + 0.2, color: 0xfff0c0, size: 1.6, opacity: 0.4 });
  for (const s of [-1, 1]) {
    b.cyl(0.06, 0.09, 0.14, "#8f8aa3", s * (W / 2 - 0.2), H - 0.14, zc - 0.05, { seg: 8, rz: s * 0.5 });
    b.sphere(0.05, "#fff8d8", s * (W / 2 - 0.25), H - 0.06, zc - 0.05, { seg: 8, rings: 5, glow: true });
    lights.push({ x: s * (W / 2 - 0.25), y: H - 0.04, z: zc, color: 0xfff3c4, size: 0.7, opacity: 0.6 });
  }
  return { height: H + 1.15, lights };
}

/* ---------- Studio Flash ---------- */

function studio(b, W, D) {
  const lights = [];
  const zf = -0.2;
  const d = D - 0.2;
  const zc = zf - d / 2;
  const h1 = 0.95;
  const h2 = 0.9;
  const NAVY = "#2a1b5c";
  const MAG = "#e23fb0";
  const CYAN = "#62f0ff";
  b.box(W, 0.12, d + 0.04, MAG, 0, 0.06, zc);
  b.box(W - 0.04, h1 + h2, d, NAVY, 0, (h1 + h2) / 2, zc);
  b.box(W + 0.06, 0.1, d + 0.06, MAG, 0, h1, zc);
  const top = h1 + h2;
  b.box(W + 0.1, 0.12, d + 0.1, "#3b2a78", 0, top + 0.06, zc);
  // néons : bords du toit et colonnes
  b.box(W + 0.12, 0.03, 0.03, CYAN, 0, top + 0.13, zc + d / 2 + 0.05, { glow: true });
  b.box(0.03, 0.03, d + 0.12, CYAN, -W / 2 - 0.05, top + 0.13, zc, { glow: true });
  b.box(0.03, 0.03, d + 0.12, CYAN, W / 2 + 0.05, top + 0.13, zc, { glow: true });
  for (const s of [-1, 1]) {
    b.box(0.16, top, 0.1, MAG, s * (W / 2 - 0.06), top / 2, zf);
    b.box(0.03, h2 - 0.3, 0.03, CYAN, s * (W / 2 - 0.06), h1 + h2 / 2, zf + 0.06, { glow: true });
    b.box(0.03, h1 - 0.4, 0.03, CYAN, s * (W / 2 - 0.06), h1 / 2 + 0.05, zf + 0.06, { glow: true });
  }
  // étage : grande baie du plateau photo
  const bw = W - 0.62;
  b.window(bw, 0.56, "#e6c8ff", MAG, 0, h1 + 0.46, zf + 0.01);
  for (const s of [-1, 1]) {
    b.box(0.16, 0.2, 0.03, WHITE, s * bw * 0.3, h1 + 0.5, zf + 0.06, { ry: -s * 0.4 }); // boîtes à lumière
    b.box(0.015, 0.26, 0.015, "#1a1038", s * bw * 0.3, h1 + 0.3, zf + 0.06);
  }
  b.box(0.08, 0.06, 0.05, "#1a1038", 0, h1 + 0.42, zf + 0.06);
  b.box(0.015, 0.2, 0.015, "#1a1038", 0, h1 + 0.29, zf + 0.06);
  // rez-de-chaussée : double porte et vitrines
  b.box(0.5, 0.66, 0.06, MAG, 0, 0.33, zf);
  b.box(0.42, 0.6, 0.02, "#1a1038", 0, 0.32, zf + 0.035);
  b.box(0.012, 0.6, 0.03, MAG, 0, 0.32, zf + 0.04);
  for (const s of [-1, 1]) {
    b.window(0.46, 0.44, "#d9b3ff", MAG, s * (W / 2 - 0.47), 0.42, zf + 0.01);
    b.box(0.12, 0.14, 0.03, WHITE, s * (W / 2 - 0.47), 0.42, zf + 0.06);
    b.box(0.012, 0.2, 0.012, "#1a1038", s * (W / 2 - 0.47), 0.28, zf + 0.06);
  }
  carpet(b, 0.46, zf, "#ff5fb7");
  // enseigne : pellicule de film et étoiles
  b.box(1.0, 0.2, 0.06, "#120a26", 0, h1 - 0.14, zf + 0.06);
  b.box(0.9, 0.1, 0.02, "#f3eaff", 0, h1 - 0.14, zf + 0.1, { glow: true });
  for (let i = 0; i < 9; i++) {
    b.box(0.05, 0.025, 0.02, WHITE, -0.44 + i * 0.11, h1 - 0.065, zf + 0.1, { glow: true });
    b.box(0.05, 0.025, 0.02, WHITE, -0.44 + i * 0.11, h1 - 0.215, zf + 0.1, { glow: true });
  }
  for (const s of [-1, 1]) b.shape(starShape(0.26), 0.04, "#ffe066", s * 0.68, h1 - 0.14, zf + 0.09, { glow: true });
  // toit : appareil photo géant
  const cy = top + 0.12;
  b.box(0.92, 0.52, 0.42, "#ff5fb7", 0, cy + 0.26, zc);
  b.box(0.92, 0.1, 0.44, "#d93a9c", 0, cy + 0.05, zc);
  b.box(0.36, 0.14, 0.32, "#ff8fd0", 0, cy + 0.59, zc);
  b.cyl(0.06, 0.06, 0.06, "#d93a9c", 0.32, cy + 0.55, zc, { seg: 8 });
  b.box(0.14, 0.08, 0.03, WHITE, -0.3, cy + 0.42, zc + 0.215, { glow: true });
  b.cyl(0.25, 0.25, 0.18, "#2a1b3d", 0, cy + 0.26, zc + 0.28, { rx: PI / 2, seg: 16 });
  b.torus(0.25, 0.03, "#ff9fd8", 0, cy + 0.26, zc + 0.37, { seg: 16 });
  b.sphere(0.19, "#5b4bff", 0, cy + 0.26, zc + 0.33, { sz: 0.5, glow: true });
  b.sphere(0.06, "#cfd0ff", -0.06, cy + 0.32, zc + 0.42, { seg: 6, rings: 4, sz: 0.4, glow: true });
  lights.push({ x: 0, y: cy + 0.26, z: zc + 0.5, color: 0x8f7bff, size: 1.3, opacity: 0.55 });
  // projecteurs
  for (const s of [-1, 1]) {
    const px = s * (W / 2 - 0.2);
    b.box(0.03, 0.2, 0.03, "#1a1038", px, cy + 0.1, zc + d / 2 - 0.15);
    b.cyl(0.09, 0.06, 0.16, "#1a1038", px, cy + 0.26, zc + d / 2 - 0.13, { rx: 1.0, rz: s * 0.5, seg: 8 });
    b.sphere(0.07, "#fff6c9", px - s * 0.03, cy + 0.3, zc + d / 2 - 0.06, { seg: 8, rings: 5, glow: true });
    lights.push({ x: px, y: cy + 0.32, z: zc + d / 2, color: 0xffe9a8, size: 0.9, opacity: 0.7 });
  }
  return { height: cy + 0.95, lights };
}

/* ---------- Maison Étoile : le luxe ---------- */

function luxe(b, W, D) {
  const lights = [];
  const zf = -0.2;
  const d = D - 0.2;
  const zc = zf - d / 2;
  const hf = 0.88;
  const BLACK = "#1d1626";
  const CREAM = "#f6f0e4";
  b.box(W + 0.04, 0.12, d + 0.04, BLACK, 0, 0.06, zc);
  b.box(W, hf * 2, d, CREAM, 0, hf, zc);
  b.box(W + 0.06, 0.07, d + 0.06, GOLD, 0, hf + 0.02, zc);
  const top = hf * 2;
  b.box(W + 0.1, 0.1, d + 0.1, CREAM, 0, top + 0.05, zc);
  b.box(W + 0.12, 0.03, d + 0.12, GOLD, 0, top + 0.115, zc);
  // pilastres
  const cols = [-W / 2 + 0.07, -W / 6 - 0.02, W / 6 + 0.02, W / 2 - 0.07];
  for (const x of cols) {
    b.box(0.1, top - 0.12, 0.07, "#fffaf0", x, top / 2 + 0.06, zf + 0.02);
    b.box(0.14, 0.05, 0.1, GOLD, x, top - 0.03, zf + 0.02);
    b.box(0.14, 0.05, 0.1, GOLD, x, 0.15, zf + 0.02);
  }
  // vitrines avec auvents noirs bombés
  const xs = [-W / 3 + 0.02, 0, W / 3 - 0.02];
  const items = ["#1c1420", "#ff8fc7", "#e9d9b8"];
  for (let f = 0; f < 2; f++) {
    xs.forEach((x, i) => {
      const y = f * hf + 0.2;
      if (f === 0 && i === 1) return;
      b.box(0.5, 0.56, 0.05, GOLD, x, y + 0.24, zf);
      b.box(0.44, 0.5, 0.02, "#ffe3d0", x, y + 0.24, zf + 0.03, { glow: true });
      dress(b, x, y + 0.02, zf + 0.07, items[(i + f) % 3], 1.5);
      b.cyl(0.15, 0.15, 0.52, BLACK, x, y + 0.5, zf + 0.02, { rz: PI / 2, seg: 8, thetaStart: 0, thetaLength: PI / 2 });
      b.box(0.54, 0.025, 0.03, GOLD, x, y + 0.5, zf + 0.17);
    });
  }
  // porte dorée
  b.box(0.52, 0.72, 0.06, GOLD, 0, 0.42, zf);
  b.box(0.42, 0.62, 0.03, "#c9973a", 0, 0.4, zf + 0.03);
  b.box(0.17, 0.5, 0.02, "#ffe9b0", -0.1, 0.42, zf + 0.05, { glow: true });
  b.box(0.17, 0.5, 0.02, "#ffe9b0", 0.1, 0.42, zf + 0.05, { glow: true });
  b.cyl(0.2, 0.2, 0.6, BLACK, 0, 0.78, zf + 0.02, { rz: PI / 2, seg: 8, thetaStart: 0, thetaLength: PI / 2 });
  b.box(0.62, 0.025, 0.03, GOLD, 0, 0.78, zf + 0.22);
  for (const s of [-1, 1]) lantern(b, s * 0.36, 0.52, zf + 0.02, lights);
  carpet(b, 0.46, zf, "#c8243f");
  // toit mansardé noir et blason doré
  b.frustum(W + 0.08, d + 0.08, W - 0.34, d - 0.34, 0.36, BLACK, 0, top + 0.13, zc);
  b.box(W - 0.34, 0.04, d - 0.34, "#efe8da", 0, top + 0.5, zc);
  b.box(W - 0.6, 0.03, d - 0.6, BLACK, 0, top + 0.53, zc);
  finials(b, W + 0.02, d + 0.02, top + 0.2, zc, GOLD, 0.06);
  const sy = top + 0.72;
  const sz = zc + d / 2 - 0.2;
  b.shape(starShape(0.62, 4, 0.28), 0.06, GOLD, 0, sy, sz, { rz: PI / 4 });
  b.shape(starShape(0.78, 4, 0.22), 0.05, "#ffd978", 0, sy, sz - 0.02);
  b.gem(0.13, "#eaf7ff", 0, sy, sz + 0.06, { glow: true, sy: 1.25 });
  lights.push({ x: 0, y: sy, z: sz + 0.2, color: 0xfff0c0, size: 1.5, opacity: 0.5 });
  return { height: sy + 0.5, lights };
}

/* ---------- L'Atelier de couture ---------- */

function atelier(b, W, D) {
  const lights = [];
  const zf = -0.22;
  const d = D - 0.22;
  const zc = zf - d / 2;
  const h1 = 0.92;
  const h2 = 0.8;
  const YEL = "#ffe487";
  const LIL = "#b892ea";
  const PUR = "#8f5fd6";
  b.box(W + 0.04, 0.1, d + 0.04, LIL, 0, 0.05, zc);
  b.box(W, h1 + h2, d, YEL, 0, (h1 + h2) / 2, zc);
  const top = h1 + h2;
  b.box(W + 0.1, 0.08, d + 0.1, "#fff6d0", 0, top + 0.04, zc);
  for (const s of [-1, 1]) b.box(0.1, top, 0.08, "#fff1b3", s * (W / 2 - 0.04), top / 2, zf + 0.01);
  // rez-de-chaussée : porte violette au cœur doré, vitrines arrondies
  b.shape(archShape(0.46, 0.78), 0.06, "#fff6d0", 0, 0.02, zf + 0.01);
  b.shape(archShape(0.38, 0.72), 0.06, PUR, 0, 0.02, zf + 0.03);
  b.shape(heartShape(0.13), 0.03, GOLD, 0, 0.5, zf + 0.08);
  b.box(0.012, 0.5, 0.02, "#7448bd", 0, 0.27, zf + 0.065);
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.46);
    b.window(0.52, 0.42, WARM, LIL, x, 0.42, zf + 0.01);
    for (let i = 0; i < 3; i++) b.cyl(0.035, 0.035, 0.3, ["#ff7ac4", "#b58ee8", "#ffd24d"][i], x - 0.13 + i * 0.09, 0.37, zf + 0.07, { seg: 6, rz: 0.15 }); // rouleaux de tissu
    dress(b, x + 0.14, 0.22, zf + 0.07, s < 0 ? "#ff9fd0" : WHITE, 1.2);
    b.awning(0.6, 0.2, LIL, WHITE, x, 0.74, zf, 6);
    lantern(b, s * 0.33, 0.56, zf, lights);
  }
  // mètre ruban et gros bouton
  b.box(W + 0.02, 0.1, 0.05, "#ffd24d", 0, h1 + 0.02, zf + 0.03);
  for (let i = 0; i < 17; i++) b.box(0.012, i % 2 ? 0.035 : 0.06, 0.02, "#7448bd", -W / 2 + 0.1 + (i * (W - 0.2)) / 16, h1 + 0.035, zf + 0.06);
  b.cyl(0.13, 0.13, 0.05, "#ff5fa8", 0, h1 + 0.02, zf + 0.07, { rx: PI / 2, seg: 14 });
  b.torus(0.1, 0.02, "#ff9fd0", 0, h1 + 0.02, zf + 0.095, { seg: 12 });
  for (const [dx, dy] of [[-0.035, 0.035], [0.035, 0.035], [-0.035, -0.035], [0.035, -0.035]]) b.sphere(0.016, "#c2187a", dx, h1 + 0.02 + dy, zf + 0.1, { seg: 5, rings: 3 });
  // étage : grande baie de l'atelier
  b.box(1.02, 0.56, 0.06, "#fff6d0", 0, h1 + 0.42, zf + 0.01);
  b.box(0.94, 0.48, 0.02, "#fff3d6", 0, h1 + 0.42, zf + 0.045, { glow: true });
  b.awning(1.08, 0.16, "#ff9fd0", WHITE, 0, h1 + 0.72, zf + 0.02, 8);
  dress(b, 0.26, h1 + 0.2, zf + 0.08, "#ff9fd0", 1.7);
  b.box(0.2, 0.04, 0.06, "#c9a37a", -0.2, h1 + 0.3, zf + 0.08);
  b.box(0.14, 0.1, 0.05, WHITE, -0.2, h1 + 0.37, zf + 0.08);
  b.box(0.03, 0.14, 0.05, WHITE, -0.25, h1 + 0.34, zf + 0.08);
  for (const s of [-1, 1]) {
    b.archWindow(0.2, 0.36, "#ffe6f5", PUR, s * (W / 2 - 0.3), h1 + 0.24, zf + 0.03);
    b.cyl(0.035, 0.035, 0.02, s < 0 ? "#ff7ac4" : LIL, s * (W / 2 - 0.3), h1 + 0.13, zf + 0.04, { rx: PI / 2, seg: 8 });
  }
  // toit mansardé lilas
  b.frustum(W + 0.1, d + 0.1, W - 0.3, d - 0.3, 0.32, "#a98be3", 0, top + 0.08, zc);
  b.box(W - 0.3, 0.04, d - 0.3, "#c5aef0", 0, top + 0.42, zc);
  const ry = top + 0.44;
  // bobine de fil géante
  const bx = -0.32;
  b.cyl(0.3, 0.3, 0.06, "#ffd24d", bx, ry + 0.05, zc, { seg: 16, rz: 0.22 });
  b.cyl(0.22, 0.22, 0.46, "#ff5fa8", bx - 0.06, ry + 0.3, zc, { seg: 16, rz: 0.22 });
  b.cyl(0.3, 0.3, 0.06, "#ffd24d", bx - 0.12, ry + 0.55, zc, { seg: 16, rz: 0.22 });
  for (let i = 0; i < 5; i++) b.torus(0.225, 0.012, "#ff8fc0", bx - 0.02 - i * 0.02, ry + 0.14 + i * 0.08, zc, { rx: PI / 2, rz: 0.22, seg: 14 });
  b.cyl(0.012, 0.012, 0.95, "#e9e7f5", bx - 0.08, ry + 0.62, zc + 0.06, { seg: 5, rz: 0.75 }); // aiguille
  // ciseaux dorés
  const sx = 0.42;
  for (const s of [-1, 1]) {
    b.torus(0.12, 0.035, GOLD, sx + s * 0.13, ry + 0.18, zc + 0.05, { seg: 12, rz: s * 0.3 });
    b.box(0.07, 0.62, 0.03, "#eeeaf8", sx - s * 0.1, ry + 0.56, zc + 0.05 + s * 0.015, { rz: s * 0.32 });
  }
  b.sphere(0.03, GOLD, sx, ry + 0.38, zc + 0.08, { seg: 6, rings: 4 });
  // ruban rose
  for (const s of [-1, 1]) {
    b.torus(0.13, 0.04, "#ff7ac4", s * 0.16 + 0.05, ry + 0.14, zc + d / 2 - 0.28, { seg: 10, sy: 0.6 });
    b.box(0.09, 0.24, 0.03, "#ff7ac4", s * 0.12 + 0.05, ry + 0.02, zc + d / 2 - 0.22, { rz: s * 0.5 });
  }
  b.sphere(0.06, "#ff5fa8", 0.05, ry + 0.14, zc + d / 2 - 0.27, { seg: 8, rings: 5 });
  return { height: ry + 1.05, lights };
}

/* ---------- Chez toi : l'immeuble parisien ---------- */

function appart(b, W, D) {
  const lights = [];
  const zf = -0.16;
  const d = D - 0.16;
  const zc = zf - d / 2;
  const hf = 0.6;
  const WALL = "#f2c4e4";
  const TRIM = "#fff0fa";
  const LIL = "#b9a0ec";
  const top = hf * 3 + 0.1;
  b.box(W + 0.04, 0.1, d + 0.04, "#d49ac9", 0, 0.05, zc);
  b.box(W, top, d, WALL, 0, top / 2, zc);
  for (let f = 1; f < 3; f++) b.box(W + 0.05, 0.05, d + 0.05, TRIM, 0, f * hf + 0.1, zc);
  b.box(W + 0.1, 0.08, d + 0.1, TRIM, 0, top + 0.04, zc);
  const xs = [-W / 2 + 0.3, 0, W / 2 - 0.3];
  for (let f = 0; f < 3; f++) {
    xs.forEach((x, i) => {
      const y = f * hf + 0.22;
      if (f === 0 && i === 1) return;
      b.archWindow(0.26, 0.36, f === 1 && i === 1 ? "#ffd3ea" : WARM, TRIM, x, y, zf + 0.02);
      b.box(0.01, 0.3, 0.02, TRIM, x, y + 0.15, zf + 0.05);
      // jardinière fleurie
      b.box(0.34, 0.05, 0.08, "#8fd6a4", x, y - 0.03, zf + 0.06);
      for (let k = 0; k < 4; k++) b.sphere(0.028, k % 2 ? "#ff7ac4" : "#ff4fa3", x - 0.12 + k * 0.08, y + 0.01, zf + 0.08, { seg: 6, rings: 4, glow: true });
      if (i === 1) { // balcon
        b.box(0.46, 0.03, 0.12, TRIM, x, y - 0.07, zf + 0.07);
        b.box(0.46, 0.015, 0.015, "#8a6bc9", x, y + 0.1, zf + 0.13);
        for (let k = 0; k < 6; k++) b.box(0.012, 0.16, 0.012, "#8a6bc9", x - 0.22 + k * 0.088, y + 0.02, zf + 0.13);
      }
    });
  }
  // porte rose au cœur
  b.shape(archShape(0.36, 0.56), 0.06, TRIM, 0, 0.08, zf + 0.01);
  b.shape(archShape(0.28, 0.5), 0.06, "#ff7fb8", 0, 0.08, zf + 0.03);
  b.shape(heartShape(0.1), 0.03, TRIM, 0, 0.42, zf + 0.07);
  b.sphere(0.018, GOLD, 0.08, 0.28, zf + 0.07, { seg: 5, rings: 3 });
  b.box(0.42, 0.04, 0.14, TRIM, 0, 0.06, zf + 0.07);
  for (const s of [-1, 1]) {
    bush(b, s * 0.34, 0, zf + 0.09, 0.9);
    lantern(b, s * 0.25, 0.46, zf, lights);
  }
  // toit mansardé, lucarne au cœur
  b.frustum(W + 0.08, d + 0.08, W - 0.26, d - 0.26, 0.4, LIL, 0, top + 0.08, zc);
  const ty = top + 0.48;
  b.box(W - 0.26, 0.04, d - 0.26, "#e7c9f2", 0, ty + 0.02, zc);
  parapet(b, W - 0.26, d - 0.26, ty + 0.04, zc, TRIM, 0.07, 0.03);
  b.box(0.5, 0.42, 0.2, TRIM, 0, top + 0.3, zc + d / 2 - 0.06);
  b.cyl(0.25, 0.25, 0.2, TRIM, 0, top + 0.5, zc + d / 2 - 0.06, { rx: PI / 2, seg: 14 });
  b.shape(heartShape(0.3), 0.04, "#ff8cc6", 0, top + 0.42, zc + d / 2 + 0.05, { glow: true });
  lights.push({ x: 0, y: top + 0.42, z: zc + d / 2 + 0.15, color: 0xff8cc6, size: 0.9, opacity: 0.5 });
  // terrasse sur le toit : transat, plantes, guirlande
  b.box(0.2, 0.03, 0.4, "#ff7fb8", -0.3, ty + 0.12, zc - 0.02, { rx: -0.35 });
  b.box(0.2, 0.03, 0.2, "#ff7fb8", -0.3, ty + 0.25, zc - 0.26, { rx: -1.1 });
  plant(b, 0.4, ty + 0.04, zc - 0.1, 1.2, "#fff0fa");
  plant(b, 0.2, ty + 0.04, zc + 0.12, 0.9, "#ff9fd0");
  b.box(0.2, 0.14, 0.2, "#d9c4ee", W / 2 - 0.36, ty + 0.11, zc - d / 2 + 0.3);
  for (const s of [-1, 1]) b.box(0.015, 0.34, 0.015, "#8a6bc9", s * (W / 2 - 0.16), ty + 0.2, zc + d / 2 - 0.16);
  bulbs(b, -W / 2 + 0.16, W / 2 - 0.16, ty + 0.36, zc + d / 2 - 0.16, 8, ["#fff3b8", "#ffb3da"]);
  return { height: ty + 0.6, lights };
}

/* ---------- Vintage Mania : la friperie ---------- */

function friperie(b, W, D) {
  const lights = [];
  const zf = -0.22;
  const d = D - 0.22;
  const zc = zf - d / 2;
  const h1 = 0.92;
  const h2 = 0.82;
  const TEAL = "#3fc1b0";
  const CORAL = "#ff8f7d";
  const CREAM = "#fff1d6";
  b.box(W + 0.04, 0.1, d + 0.04, "#2a9c8f", 0, 0.05, zc);
  b.box(W, h1, d, CORAL, 0, h1 / 2, zc);
  b.box(W + 0.06, 0.07, d + 0.06, CREAM, 0, h1 + 0.035, zc);
  const y2 = h1 + 0.07;
  b.box(W - 0.04, h2, d - 0.04, TEAL, 0, y2 + h2 / 2, zc);
  const top = y2 + h2;
  b.box(W + 0.12, 0.12, d + 0.12, CREAM, 0, top + 0.06, zc);
  b.box(W - 0.1, 0.03, d - 0.1, "#4a6b70", 0, top + 0.13, zc);
  bulbs(b, -W / 2 + 0.1, W / 2 - 0.1, top - 0.04, zf + 0.06, 11, ["#fff3b8", "#ffb3a6", "#9ff0e2"]);
  for (const s of [-1, 1]) b.box(0.12, top, 0.08, "#ffa594", s * (W / 2 - 0.04), top / 2, zf + 0.01);
  // rez-de-chaussée : porte en bois et vitrines
  b.shape(archShape(0.42, 0.72), 0.06, CREAM, 0, 0.02, zf + 0.01);
  b.shape(archShape(0.34, 0.66), 0.06, "#8a4b2a", 0, 0.02, zf + 0.03);
  b.box(0.2, 0.2, 0.02, "#ffe3a8", 0, 0.4, zf + 0.065, { glow: true });
  b.sphere(0.02, GOLD, 0.1, 0.25, zf + 0.07, { seg: 5, rings: 3 });
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.45);
    b.window(0.5, 0.52, WARM, CREAM, x, 0.42, zf + 0.01);
    b.box(0.4, 0.015, 0.02, "#8a4b2a", x, 0.6, zf + 0.06); // portant
    for (let i = 0; i < 4; i++) b.box(0.07, 0.2, 0.03, ["#ff7ac4", "#3d6fd9", "#ffd24d", "#1c1420"][(i + (s > 0 ? 1 : 0)) % 4], x - 0.14 + i * 0.09, 0.48, zf + 0.06);
    b.box(0.1, 0.1, 0.06, s < 0 ? "#3fc1b0" : "#c9a37a", x + 0.1, 0.25, zf + 0.06);
  }
  b.awning(W + 0.04, 0.3, TEAL, CREAM, 0, h1 - 0.04, zf, 10);
  // étage : deux fenêtres en arche et un losange
  for (const s of [-1, 1]) {
    b.archWindow(0.46, 0.5, WARM, CORAL, s * 0.5, y2 + 0.16, zf + 0.03);
    b.box(0.3, 0.012, 0.02, "#8a4b2a", s * 0.5, y2 + 0.5, zf + 0.07);
    for (let i = 0; i < 3; i++) b.box(0.07, 0.17, 0.03, ["#ff9fd0", "#e0a13a", "#5b4bff"][(i + (s > 0 ? 1 : 0)) % 3], s * 0.5 - 0.09 + i * 0.09, y2 + 0.4, zf + 0.07);
  }
  b.gem(0.08, CORAL, 0, y2 + 0.42, zf + 0.04, { sy: 1.6, sz: 0.3 });
  // toit : disque vinyle, lunettes de soleil, poste radio
  const ry = top + 0.15;
  b.cyl(0.42, 0.42, 0.05, "#16121f", -0.3, ry + 0.4, zc - 0.1, { rx: PI / 2, rz: 0.2, seg: 20 });
  b.cyl(0.15, 0.15, 0.06, CORAL, -0.3, ry + 0.4, zc - 0.1, { rx: PI / 2, rz: 0.2, seg: 14 });
  b.cyl(0.03, 0.03, 0.07, CREAM, -0.3, ry + 0.4, zc - 0.1, { rx: PI / 2, seg: 8 });
  b.torus(0.3, 0.012, "#3a3350", -0.3, ry + 0.4, zc - 0.07, { seg: 18 });
  for (const s of [-1, 1]) {
    const lx = 0.16 + s * 0.22;
    b.cyl(0.19, 0.19, 0.06, CORAL, lx, ry + 0.2, zc + 0.16, { rx: PI / 2, seg: 14, sx: 1.15, sy: 0.75 });
    b.cyl(0.14, 0.14, 0.07, "#1c1420", lx, ry + 0.2, zc + 0.165, { rx: PI / 2, seg: 14, sx: 1.15, sy: 0.75 });
    b.box(0.14, 0.06, 0.06, CORAL, lx + s * 0.22, ry + 0.3, zc + 0.16, { rz: s * 0.5 });
  }
  b.box(0.12, 0.05, 0.06, CORAL, 0.16, ry + 0.24, zc + 0.16);
  b.box(0.34, 0.22, 0.16, "#8f8aa3", W / 2 - 0.3, ry + 0.11, zc - 0.2);
  for (const s of [-1, 1]) b.cyl(0.06, 0.06, 0.02, "#2a2438", W / 2 - 0.3 + s * 0.09, ry + 0.11, zc - 0.115, { rx: PI / 2, seg: 10 });
  b.box(0.012, 0.3, 0.012, "#8f8aa3", W / 2 - 0.18, ry + 0.36, zc - 0.2, { rz: -0.3 });
  return { height: ry + 0.95, lights };
}

/* ---------- Palais des Défilés ---------- */

function defile(b, W, D) {
  const lights = [];
  const zf = -0.52;
  const d = D - 0.52;
  const zc = zf - d / 2;
  const PUR = "#6b2fc0";
  const DARK = "#5425a3";
  const cw = W * 0.46; // largeur du corps central
  const sw = (W - cw) / 2;
  const hc = 1.5;
  const hs = 1.12;
  b.box(W + 0.06, 0.14, d + 0.06, GOLD, 0, 0.07, zc);
  b.box(cw, hc, d + 0.08, PUR, 0, hc / 2, zc + 0.04);
  b.box(cw + 0.08, 0.08, d + 0.16, GOLD, 0, hc + 0.04, zc + 0.04);
  for (const s of [-1, 1]) {
    const x = s * (cw / 2 + sw / 2);
    b.box(sw, hs, d - 0.1, DARK, x, hs / 2, zc - 0.05);
    b.box(sw + 0.06, 0.07, d - 0.04, GOLD, x, hs + 0.035, zc - 0.05);
    b.box(sw + 0.04, 0.05, d - 0.06, GOLD, x, hs / 2 + 0.03, zc - 0.05);
    const zw = zc - 0.05 + (d - 0.1) / 2;
    for (let f = 0; f < 2; f++) {
      for (const k of [-1, 1]) b.archWindow(0.2, 0.34, "#ffe08a", GOLD, x + k * sw * 0.24, 0.16 + f * 0.56, zw + 0.02);
    }
    bulbs(b, x - sw / 2 + 0.05, x + sw / 2 - 0.05, hs - 0.03, zw + 0.05, 7);
    // tourelle à petit dôme
    b.cyl(sw * 0.36, sw * 0.36, 0.1, GOLD, x, hs + 0.12, zc - 0.05, { seg: 14 });
    b.sphere(sw * 0.34, "#7a3ad6", x, hs + 0.17, zc - 0.05, { thetaLength: PI / 2 });
    b.cone(0.03, 0.2, GOLD, x, hs + 0.17 + sw * 0.34 + 0.08, zc - 0.05, { seg: 6 });
    // projecteur vers le ciel
    b.cyl(0.07, 0.05, 0.12, "#2a1b3d", x + s * sw * 0.3, hs + 0.14, zc - 0.05 + (d - 0.1) / 2 - 0.1, { seg: 8, rz: -s * 0.3 });
    b.sphere(0.055, "#d9ffb8", x + s * sw * 0.3 + s * 0.02, hs + 0.21, zc - 0.05 + (d - 0.1) / 2 - 0.1, { seg: 8, rings: 5, glow: true });
    lights.push({ x: x + s * sw * 0.3, y: hs + 0.3, z: zc + 0.2, color: 0xd9ffb8, size: 0.9, opacity: 0.6 });
    // bannière
    b.box(0.16, 0.7, 0.03, "#7a3ad6", s * (cw / 2 - 0.14), 0.86, zc + 0.04 + (d + 0.08) / 2 + 0.02);
    b.shape(starShape(0.12), 0.02, GOLD, s * (cw / 2 - 0.14), 0.96, zc + 0.04 + (d + 0.08) / 2 + 0.05);
  }
  const zfc = zc + 0.04 + (d + 0.08) / 2; // façade du corps central
  bulbs(b, -cw / 2 + 0.06, cw / 2 - 0.06, hc - 0.04, zfc + 0.05, 11);
  // grande arche dorée et porte
  b.shape(archShape(0.7, 1.02), 0.1, GOLD, 0, 0.14, zfc);
  b.shape(archShape(0.54, 0.9), 0.1, "#3d1a7a", 0, 0.14, zfc + 0.02);
  b.shape(archShape(0.36, 0.66), 0.08, "#ffd36b", 0, 0.14, zfc + 0.05, { glow: true });
  b.box(0.012, 0.5, 0.02, "#c9973a", 0, 0.4, zfc + 0.1);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * PI;
    b.sphere(0.022, "#fff3b8", Math.cos(a) * 0.31, 0.14 + 0.59 + Math.sin(a) * 0.31, zfc + 0.08, { seg: 5, rings: 3, glow: true });
  }
  lights.push({ x: 0, y: 0.5, z: zfc + 0.2, color: 0xffd36b, size: 1.3, opacity: 0.5 });
  b.gem(0.1, "#ff5fd0", 0, hc - 0.2, zfc + 0.05, { glow: true, sx: 1.3 });
  // escalier et tapis rouge
  for (let i = 0; i < 3; i++) b.box(1.1 - i * 0.14, 0.047, 0.5 - i * 0.13, "#f3e6c8", 0, 0.023 + i * 0.047, zfc + 0.25 - i * 0.065);
  b.box(0.36, 0.16, 0.62, "#d12a4a", 0, 0.085, zfc + 0.3);
  b.box(0.36, 0.02, 0.2, "#d12a4a", 0, 0.012, -0.02);
  for (const s of [-1, 1]) {
    for (const z of [zfc + 0.5, -0.02]) {
      b.cyl(0.015, 0.015, 0.2, GOLD, s * 0.3, 0.1, z, { seg: 5 });
      b.sphere(0.03, GOLD, s * 0.3, 0.21, z, { seg: 6, rings: 4 });
    }
    b.box(0.02, 0.02, -0.02 - (zfc + 0.5) + 0.02, "#d12a4a", s * 0.3, 0.16, (zfc + 0.5 - 0.02) / 2);
  }
  // dôme central, couronne et escarpin d'or
  b.cyl(cw * 0.46, cw * 0.46, 0.1, GOLD, 0, hc + 0.13, zc, { seg: 20 });
  const dr = cw * 0.43;
  b.sphere(dr, "#7a3ad6", 0, hc + 0.18, zc, { thetaLength: PI / 2, seg: 16 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    b.torus(dr + 0.005, 0.014, GOLD, 0, hc + 0.18, zc, { ry: a, seg: 10, arc: PI / 2 });
  }
  const cy = hc + 0.18 + dr;
  b.cyl(0.2, 0.17, 0.12, GOLD, 0, cy + 0.04, zc, { seg: 12 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.cone(0.05, 0.16, GOLD, Math.sin(a) * 0.17, cy + 0.17, zc + Math.cos(a) * 0.17, { seg: 5 });
    b.sphere(0.03, "#ff5fd0", Math.sin(a) * 0.17, cy + 0.26, zc + Math.cos(a) * 0.17, { seg: 6, rings: 4, glow: true });
  }
  // escarpin d'or, vu de profil
  const sy = cy + 0.3;
  b.box(0.52, 0.045, 0.16, "#ffd978", -0.02, sy + 0.2, zc + 0.02, { rz: 0.62 });
  b.sphere(0.1, "#ffd978", -0.26, sy + 0.06, zc + 0.02, { sx: 1.5, sy: 0.6, seg: 8, rings: 6 });
  b.cyl(0.04, 0.014, 0.36, "#ffd978", 0.2, sy + 0.18, zc + 0.02, { seg: 6, rz: -0.12 });
  b.box(0.16, 0.14, 0.17, "#ffd978", 0.14, sy + 0.36, zc + 0.02, { rz: 0.62 });
  b.gem(0.05, "#ff5fd0", -0.26, sy + 0.14, zc + 0.02, { glow: true });
  lights.push({ x: 0, y: cy + 0.35, z: zc + 0.2, color: 0xffe08a, size: 1.6, opacity: 0.5 });
  return { height: cy + 0.85, lights };
}

/* ---------- Décor : fontaine, palmier, banc ---------- */

function fontaine(b, W) {
  const lights = [];
  const r = W * 0.43;
  const zc = -r - 0.03;
  b.cyl(r, r + 0.03, 0.2, "#ff9fcf", 0, 0.1, zc, { seg: 22 });
  b.torus(r - 0.02, 0.05, "#fff0f8", 0, 0.2, zc, { rx: PI / 2, seg: 22 });
  b.cyl(r - 0.07, r - 0.07, 0.04, "#62e6f0", 0, 0.19, zc, { seg: 22, glow: true });
  b.cyl(0.09, 0.14, 0.42, "#ffb3d9", 0, 0.38, zc, { seg: 10 });
  b.cyl(r * 0.5, r * 0.22, 0.12, "#ff9fcf", 0, 0.61, zc, { seg: 16 });
  b.torus(r * 0.5, 0.03, "#fff0f8", 0, 0.67, zc, { rx: PI / 2, seg: 16 });
  b.cyl(r * 0.45, r * 0.45, 0.03, "#8ff3ff", 0, 0.665, zc, { seg: 16, glow: true });
  b.cyl(0.05, 0.07, 0.24, "#ffb3d9", 0, 0.78, zc, { seg: 8 });
  b.shape(heartShape(0.26), 0.1, "#ff4fa3", 0, 1.0, zc, { bevel: 0.015 });
  // filets d'eau
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    b.cyl(0.012, 0.02, 0.46, "#d6fbff", Math.sin(a) * r * 0.5, 0.44, zc + Math.cos(a) * r * 0.5, { seg: 4, glow: true });
  }
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i / 4) * PI * 2;
    bush(b, Math.sin(a) * (r + 0.02), 0.16, zc + Math.cos(a) * (r + 0.02), 0.85);
  }
  lights.push({ x: 0, y: 0.5, z: zc + 0.1, color: 0x8ff3ff, size: 2.0, opacity: 0.4 });
  return { height: 1.2, lights };
}

function palmier(b, W) {
  const s = W;
  b.cyl(0.13 * s, 0.11 * s, 0.1 * s, "#ff7fb8", 0, 0.05 * s, 0, { seg: 10 });
  b.cyl(0.1 * s, 0.1 * s, 0.03 * s, "#5a3a2a", 0, 0.1 * s, 0, { seg: 10 });
  let x = 0;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const y = (0.12 + i * 0.2) * s;
    x += Math.sin(i * 0.5) * 0.012 * s;
    b.cyl((0.05 - i * 0.004) * s, (0.062 - i * 0.004) * s, 0.21 * s, i % 2 ? "#b8795a" : "#a56a4e", x, y + 0.1 * s, 0, { seg: 7 });
  }
  const top = (0.12 + segs * 0.2) * s;
  b.sphere(0.07 * s, "#8a5a3e", x, top, 0, { seg: 7, rings: 5 });
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * PI * 2 + 0.3;
    const low = i % 2;
    const len = (low ? 0.6 : 0.5) * s;
    const droop = low ? 0.75 : 0.25;
    const dx = Math.sin(a);
    const dz = Math.cos(a);
    const cx = x + dx * Math.cos(droop) * len * 0.5;
    const cz = dz * Math.cos(droop) * len * 0.5;
    const cy = top + 0.06 * s - Math.sin(droop) * len * 0.5;
    b.cone(0.15 * s, len, low ? "#2f9a5c" : "#46b874", cx, cy, cz, { seg: 4, ry: a, rx: PI / 2 + droop, sz: 0.18 });
  }
  for (const [dx, dz] of [[0.05, 0.04], [-0.05, 0.03], [0, -0.06]]) b.sphere(0.04 * s, "#ff9fd0", x + dx * s, top - 0.06 * s, dz * s, { seg: 6, rings: 4 });
  return { height: top + 0.3 * s, lights: [] };
}

function banc(b, W) {
  const w = W * 0.9;
  for (let i = 0; i < 3; i++) b.box(w, 0.025, 0.07, i % 2 ? "#ffffff" : "#ff9fd0", 0, 0.2, -0.22 + i * 0.08);
  for (let i = 0; i < 2; i++) b.box(w, 0.07, 0.025, i % 2 ? "#ff9fd0" : "#ffffff", 0, 0.3 + i * 0.09, -0.27, { rx: -0.15 });
  for (const s of [-1, 1]) {
    b.box(0.04, 0.2, 0.26, "#e0559f", s * (w / 2 - 0.05), 0.1, -0.14);
    b.box(0.04, 0.26, 0.03, "#e0559f", s * (w / 2 - 0.05), 0.31, -0.27, { rx: -0.15 });
    b.shape(heartShape(0.09), 0.02, "#ff4fa3", s * (w / 2 - 0.05), 0.47, -0.3);
  }
  return { height: 0.5, lights: [] };
}

/* ---------- Catalogue ---------- */

const MODELS = { boutique, cafe, agence, studio, luxe, atelier, appart, friperie, defile, fontaine, palmier, banc };

export function hasModel(id) {
  return id in MODELS;
}

/* Fabrique un modèle. W, D : largeur et profondeur au sol (unités 3D).
   Renvoie un groupe Three.js ; userData : { lit, glow, height }. */
export function buildModel(id, W, D) {
  const b = new Builder();
  const { height, lights } = MODELS[id](b, W, D);
  const group = b.build();
  for (const l of lights) {
    const halo = haloSprite(l.color, l.size, l.opacity);
    halo.position.set(l.x, l.y, l.z);
    group.add(halo);
  }
  group.userData.height = height;
  return group;
}
