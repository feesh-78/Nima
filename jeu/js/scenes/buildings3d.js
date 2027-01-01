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

/* ---------- Salon Bulle : coiffure et maquillage ---------- */

function salon(b, W, D) {
  const lights = [];
  const zf = -0.22;
  const d = D - 0.22;
  const zc = zf - d / 2;
  const h = 1.5;
  const MINT = "#a8ecd9";
  const ROSE = "#ff7fb5";
  b.box(W + 0.04, 0.1, d + 0.04, ROSE, 0, 0.05, zc);
  b.box(W, h, d, MINT, 0, h / 2 + 0.05, zc);
  b.box(W + 0.08, 0.1, d + 0.08, "#fff0f8", 0, h + 0.1, zc);
  parapet(b, W + 0.04, d + 0.04, h + 0.15, zc, "#fff0f8", 0.1);
  // grande vitrine ronde, façon miroir de loge, et porte
  b.cyl(0.5, 0.5, 0.06, "#fff0f8", -W / 4 - 0.05, 0.78, zf + 0.01, { rx: PI / 2, seg: 24 });
  b.cyl(0.43, 0.43, 0.04, "#ffe9f6", -W / 4 - 0.05, 0.78, zf + 0.04, { rx: PI / 2, seg: 24, glow: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    b.sphere(0.03, "#fff3b8", -W / 4 - 0.05 + Math.cos(a) * 0.5, 0.78 + Math.sin(a) * 0.5, zf + 0.06, { seg: 6, rings: 4, glow: true });
  }
  b.sphere(0.1, "#c98d63", -W / 4 - 0.05, 0.82, zf + 0.07, { seg: 8, rings: 6 });
  b.sphere(0.13, "#5c2c14", -W / 4 - 0.05, 0.88, zf + 0.05, { seg: 8, rings: 6 });
  b.shape(archShape(0.42, 0.84), 0.06, "#fff0f8", W / 4, 0.08, zf + 0.01);
  b.shape(archShape(0.34, 0.78), 0.06, ROSE, W / 4, 0.08, zf + 0.03);
  b.shape(heartShape(0.13), 0.03, "#fff0f8", W / 4, 0.56, zf + 0.08);
  b.awning(W + 0.04, 0.26, ROSE, WHITE, 0, h - 0.08, zf, 10);
  plant(b, W / 4 - 0.34, 0, zf + 0.12, 1, "#fff0f8");
  plant(b, W / 4 + 0.34, 0, zf + 0.12, 1, "#fff0f8");
  // toit : rouge à lèvres géant, peigne et sèche-cheveux
  const ry = h + 0.16;
  b.cyl(0.2, 0.2, 0.5, GOLD, -0.5, ry + 0.25, zc, { seg: 14, gloss: 1 });
  b.cyl(0.17, 0.17, 0.14, "#fff0f8", -0.5, ry + 0.57, zc, { seg: 14 });
  b.cyl(0.14, 0.14, 0.3, "#ff2e63", -0.5, ry + 0.79, zc, { seg: 14 });
  b.cyl(0.02, 0.14, 0.16, "#ff2e63", -0.5, ry + 1.0, zc + 0.03, { seg: 14, rx: 0.5 });
  b.box(0.7, 0.2, 0.05, "#b58ee8", 0.25, ry + 0.5, zc + 0.2, { rz: 0.35 });
  for (let i = 0; i < 8; i++) b.box(0.035, 0.26, 0.04, "#b58ee8", 0.02 + i * 0.075, ry + 0.3 + i * 0.027, zc + 0.2, { rz: 0.35 });
  b.cyl(0.19, 0.16, 0.5, ROSE, 0.55, ry + 0.34, zc - 0.15, { rz: PI / 2, seg: 14 });
  b.box(0.12, 0.34, 0.14, ROSE, 0.62, ry + 0.14, zc - 0.15, { rz: 0.2 });
  b.cyl(0.15, 0.15, 0.03, "#3a2a66", 0.29, ry + 0.34, zc - 0.15, { rz: PI / 2, seg: 14 });
  lights.push({ x: -W / 4 - 0.05, y: 0.78, z: zf + 0.2, color: 0xfff3b8, size: 1.5, opacity: 0.45 });
  return { height: ry + 1.2, lights };
}

/* ---------- Monuments à découvrir ---------- */
/* spin(pivot, axe, vitesse, dessin) ajoute une partie qui tourne (grande roue, carrousel, phare). */

function observatoire(b, W, D) {
  const zc = -D / 2;
  b.cyl(0.78, 0.84, 0.12, "#d9cfe8", 0, 0.06, zc, { seg: 20 });
  b.cyl(0.62, 0.66, 1.25, "#f3ecff", 0, 0.74, zc, { seg: 20 });
  b.cyl(0.68, 0.68, 0.08, "#b9a0ec", 0, 1.4, zc, { seg: 20 });
  b.sphere(0.62, "#c9c6e0", 0, 1.42, zc, { thetaLength: PI / 2, seg: 20, gloss: 0.6 });
  b.box(0.16, 0.5, 0.7, "#3a2a66", 0, 1.78, zc + 0.2, { rx: -0.6 });
  b.cyl(0.07, 0.09, 0.7, "#8f8aa3", 0, 1.98, zc + 0.36, { rx: 0.95, seg: 8 });
  b.sphere(0.07, "#cfe6ff", 0, 2.2, zc + 0.66, { seg: 8, rings: 5, glow: true });
  for (let i = 0; i < 6; i++) {
    const a = -1.0 + i * 0.4;
    b.box(0.16, 0.3, 0.03, "#ffeec2", Math.sin(a) * 0.66, 0.8, zc + Math.cos(a) * 0.66, { ry: a, glow: true });
  }
  b.shape(archShape(0.3, 0.52), 0.06, "#8f5fd6", 0, 0.12, zc + 0.66);
  for (let i = 0; i < 3; i++) b.box(0.6 - i * 0.1, 0.04, 0.3, "#d9cfe8", 0, 0.02 + i * 0.04, zc + 0.86 - i * 0.05);
  return { height: 2.5, lights: [{ x: 0, y: 2.2, z: zc + 0.7, color: 0xcfe6ff, size: 0.9, opacity: 0.6 }] };
}

function universite(b, W, D) {
  const lights = [];
  const zf = -0.4;
  const d = D - 0.4;
  const zc = zf - d / 2;
  const BRICK = "#c9805e";
  const CREAM = "#fff1d6";
  b.box(W, 0.12, d + 0.3, CREAM, 0, 0.06, zc + 0.1);
  b.box(W, 1.5, d, BRICK, 0, 0.87, zc);
  b.box(W + 0.08, 0.1, d + 0.08, CREAM, 0, 1.67, zc);
  b.frustum(W + 0.04, d + 0.04, W - 0.3, d - 0.4, 0.3, "#8a4b3a", 0, 1.72, zc);
  // fronton et colonnes
  b.box(1.5, 1.55, 0.3, CREAM, 0, 0.9, zf + 0.05);
  b.frustum(1.6, 0.36, 1.6, 0.02, 0.42, CREAM, 0, 1.67, zf + 0.05, { ry: 0 });
  for (let i = 0; i < 5; i++) b.cyl(0.07, 0.08, 1.4, "#fffaf0", -0.6 + i * 0.3, 0.82, zf + 0.26, { seg: 10 });
  b.cyl(0.2, 0.2, 0.05, "#fffaf0", 0, 1.9, zf + 0.22, { rx: PI / 2, seg: 16 });
  b.box(0.02, 0.14, 0.02, "#3a2a66", 0, 1.94, zf + 0.26, { rz: 0.5 });
  b.box(0.02, 0.1, 0.02, "#3a2a66", 0.03, 1.9, zf + 0.26, { rz: -1.2 });
  b.shape(archShape(0.34, 0.66), 0.04, "#6b3a2a", 0, 0.14, zf + 0.21);
  for (const s of [-1, 1]) {
    for (let f = 0; f < 2; f++) for (let i = 0; i < 2; i++) b.archWindow(0.2, 0.34, WARM, CREAM, s * (W / 2 - 0.3 - i * 0.36), 0.3 + f * 0.66, zf + 0.42);
    b.box(0.02, 0.7, 0.02, "#8f8aa3", s * (W / 2 - 0.12), 2.1, zc);
    b.box(0.26, 0.16, 0.02, s < 0 ? "#ff5fa8" : "#b58ee8", s * (W / 2 - 0.12) + 0.14, 2.36, zc);
  }
  for (let i = 0; i < 3; i++) b.box(1.7 - i * 0.12, 0.045, 0.34, CREAM, 0, 0.022 + i * 0.045, zf + 0.42 - i * 0.05);
  return { height: 2.6, lights };
}

function tourMiroir(b, W, D) {
  const lights = [];
  const zc = -D / 2;
  const H = 6.4;
  const GLASS = ["#9fd0ff", "#b8b6ff", "#8fe3f0"];
  b.box(W + 0.1, 0.2, D + 0.1, "#3a3f66", 0, 0.1, zc);
  let y = 0.2;
  let w = W;
  let d = D;
  for (let i = 0; i < 4; i++) {
    const h = [2.2, 1.9, 1.4, 0.9][i];
    b.box(w, h, d, "#5d6aa8", 0, y + h / 2, zc);
    const cols = Math.max(2, Math.round(w / 0.3));
    const rows = Math.round(h / 0.36);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = (r * 7 + c * 3 + i) % 5 !== 0;
        b.box(w / cols - 0.05, h / rows - 0.07, 0.02, lit ? GLASS[(r + c + i) % 3] : "#3a4580", -w / 2 + (c + 0.5) * (w / cols), y + (r + 0.5) * (h / rows), zc + d / 2 + 0.01, { glow: true });
      }
      b.box(0.02, h / rows - 0.07, d - 0.1, GLASS[(r + i) % 3], w / 2 + 0.01, y + (r + 0.5) * (h / rows), zc, { glow: true });
      b.box(0.02, h / rows - 0.07, d - 0.1, GLASS[(r + i + 1) % 3], -w / 2 - 0.01, y + (r + 0.5) * (h / rows), zc, { glow: true });
    }
    b.box(w + 0.06, 0.06, d + 0.06, "#e4e3f4", 0, y + h + 0.03, zc);
    y += h + 0.06;
    w -= 0.24;
    d -= 0.14;
  }
  b.cyl(0.02, 0.04, 0.9, "#e4e3f4", 0, y + 0.45, zc, { seg: 6 });
  b.sphere(0.06, "#ff5fa8", 0, y + 0.92, zc, { seg: 8, rings: 5, glow: true });
  lights.push({ x: 0, y: y + 0.92, z: zc, color: 0xff5fa8, size: 1.1, opacity: 0.7 });
  b.box(0.7, 0.24, 0.05, "#ff2e93", 0, 0.48, zc + D / 2 + 0.04, { glow: true });
  return { height: Math.max(H, y + 1), lights };
}

function musee(b, W, D) {
  const lights = [];
  const zf = -0.46;
  const d = D - 0.46;
  const zc = zf - d / 2;
  const STONE = "#fbf6ee";
  for (let i = 0; i < 4; i++) b.box(W - i * 0.14, 0.05, 0.5 - i * 0.1 + d, i % 2 ? "#efe6d6" : STONE, 0, 0.025 + i * 0.05, zc + 0.23 - i * 0.05);
  b.box(W - 0.5, 1.45, d, STONE, 0, 0.92, zc);
  b.box(W - 0.36, 0.12, d + 0.3, STONE, 0, 1.7, zc + 0.1);
  b.frustum(W - 0.4, 0.5, W - 0.4, 0.02, 0.44, "#efe6d6", 0, 1.76, zf + 0.12);
  for (let i = 0; i < 6; i++) {
    const x = -(W - 0.8) / 2 + (i * (W - 0.8)) / 5;
    b.cyl(0.075, 0.085, 1.42, "#ffffff", x, 0.92, zf + 0.22, { seg: 10 });
    b.box(0.2, 0.05, 0.2, "#efe6d6", x, 1.63, zf + 0.22);
  }
  b.shape(archShape(0.42, 0.8), 0.04, "#c2187a", 0, 0.2, zf + 0.03);
  for (const s of [-1, 1]) {
    b.box(0.24, 0.9, 0.03, s < 0 ? "#ff5fa8" : "#8f5fd6", s * 0.62, 1.0, zf + 0.05);
    b.shape(starShape(0.14), 0.02, GOLD, s * 0.62, 1.22, zf + 0.08);
    b.window(0.3, 0.5, WARM, "#efe6d6", s * 1.02, 0.86, zf + 0.02);
  }
  b.cyl(0.5, 0.56, 0.16, "#efe6d6", 0, 2.05, zc, { seg: 18 });
  b.sphere(0.48, "#f2c7df", 0, 2.12, zc, { thetaLength: PI / 2, seg: 18, gloss: 0.5 });
  b.cone(0.04, 0.24, GOLD, 0, 2.7, zc, { seg: 6 });
  lights.push({ x: 0, y: 0.7, z: zf + 0.3, color: 0xffd9a0, size: 1.3, opacity: 0.45 });
  return { height: 2.9, lights };
}

function cinema(b, W, D) {
  const lights = [];
  const zf = -0.3;
  const d = D - 0.3;
  const zc = zf - d / 2;
  b.box(W, 1.9, d, "#3a1f6e", 0, 0.95, zc);
  b.box(W + 0.06, 0.1, d + 0.06, "#ff5fb7", 0, 1.95, zc);
  for (const s of [-1, 1]) b.box(0.3, 2.3, d - 0.1, "#5425a3", s * (W / 2 - 0.15), 1.15, zc);
  // marquise lumineuse
  b.box(W - 0.5, 0.36, 0.5, "#ff2e93", 0, 0.98, zf + 0.2);
  b.box(W - 0.6, 0.24, 0.02, "#fff6ea", 0, 0.98, zf + 0.46, { glow: true });
  for (let i = 0; i < 7; i++) b.box(0.14, 0.03, 0.03, "#3a1f6e", -0.9 + i * 0.3, 0.98 + ((i % 2) * 0.06 - 0.03), zf + 0.475);
  bulbs(b, -(W - 0.56) / 2, (W - 0.56) / 2, 0.78, zf + 0.46, 13, ["#fff3b8", "#ff9fd0"]);
  bulbs(b, -(W - 0.56) / 2, (W - 0.56) / 2, 1.2, zf + 0.46, 13, ["#ff9fd0", "#fff3b8"]);
  // enseigne verticale
  b.box(0.34, 1.5, 0.14, "#ff2e93", 0, 2.1, zf + 0.06);
  for (let i = 0; i < 4; i++) b.box(0.2, 0.24, 0.02, "#fff3b8", 0, 2.66 - i * 0.36, zf + 0.14, { glow: true });
  b.shape(starShape(0.5), 0.08, "#ffe066", 0, 3.06, zf + 0.06, { glow: true });
  lights.push({ x: 0, y: 3.0, z: zf + 0.2, color: 0xffe066, size: 1.4, opacity: 0.6 });
  // portes et affiches
  b.box(0.7, 0.62, 0.04, "#1c1038", 0, 0.37, zf + 0.02);
  b.box(0.3, 0.5, 0.02, "#ffe9f6", -0.17, 0.36, zf + 0.045, { glow: true });
  b.box(0.3, 0.5, 0.02, "#ffe9f6", 0.17, 0.36, zf + 0.045, { glow: true });
  for (const s of [-1, 1]) {
    b.box(0.34, 0.5, 0.03, GOLD, s * 0.72, 0.42, zf + 0.02);
    b.box(0.28, 0.44, 0.02, s < 0 ? "#ff9fd0" : "#9fe6ff", s * 0.72, 0.42, zf + 0.04, { glow: true });
  }
  carpet(b, 0.6, zf, "#d12a4a");
  return { height: 3.5, lights };
}

function theatre(b, W, D) {
  const lights = [];
  const zf = -0.36;
  const d = D - 0.36;
  const zc = zf - d / 2;
  const RED = "#c2385c";
  b.box(W, 0.14, d + 0.4, "#f3e6c8", 0, 0.07, zc + 0.14);
  b.box(W - 0.2, 1.7, d, "#fbefe0", 0, 0.99, zc);
  b.box(W - 0.1, 0.1, d + 0.1, GOLD, 0, 1.89, zc);
  b.frustum(W - 0.16, d + 0.04, W - 0.7, d - 0.5, 0.36, "#8a1f44", 0, 1.94, zc);
  // trois grandes arches à rideaux rouges
  for (const x of [-0.82, 0, 0.82]) {
    b.shape(archShape(0.62, 1.2), 0.06, GOLD, x, 0.16, zf + 0.01);
    b.shape(archShape(0.5, 1.1), 0.06, RED, x, 0.16, zf + 0.03);
    b.box(0.16, 0.9, 0.03, "#8a1f44", x - 0.15, 0.62, zf + 0.07, { rz: 0.12 });
    b.box(0.16, 0.9, 0.03, "#8a1f44", x + 0.15, 0.62, zf + 0.07, { rz: -0.12 });
    b.box(0.18, 0.5, 0.02, "#ffd36b", x, 0.42, zf + 0.065, { glow: true });
  }
  for (const x of [-1.24, -0.41, 0.41, 1.24]) b.cyl(0.06, 0.07, 1.6, "#fffaf0", x, 0.96, zf + 0.12, { seg: 10 });
  bulbs(b, -(W - 0.4) / 2, (W - 0.4) / 2, 1.8, zf + 0.08, 15, ["#fff3b8"]);
  b.cyl(0.46, 0.5, 0.12, GOLD, 0, 2.36, zc, { seg: 18 });
  b.sphere(0.44, "#d9506e", 0, 2.42, zc, { thetaLength: PI / 2, seg: 18, gloss: 0.5 });
  b.shape(starShape(0.3), 0.05, GOLD, 0, 3.0, zc, { glow: true });
  lights.push({ x: 0, y: 3.0, z: zc + 0.1, color: 0xffe08a, size: 1.1, opacity: 0.55 });
  for (let i = 0; i < 3; i++) b.box(2.2 - i * 0.14, 0.045, 0.4, "#f3e6c8", 0, 0.16 + i * 0.045, zf + 0.36 - i * 0.06);
  carpet(b, 0.5, zf + 0.2, "#d12a4a", 0.3);
  return { height: 3.3, lights };
}

function marche(b, W, D) {
  const zc = -D / 2;
  const COLORS2 = [["#ff7fb5", WHITE], ["#8fe6bd", WHITE], ["#ffd24d", WHITE], ["#b58ee8", WHITE], ["#ff8f7d", WHITE], ["#7af3ff", WHITE]];
  const FL = ["#ff5fa8", "#ffd24d", "#ffffff", "#c9a6f2", "#ff8f7d", "#ff2e93"];
  let k = 0;
  for (const row of [0, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = -W / 2 + 0.45 + i * ((W - 0.9) / 2);
      const z = zc + (row ? 0.42 : -0.42);
      const [a, c] = COLORS2[k % COLORS2.length];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(0.015, 0.015, 0.72, "#fffaf0", x + sx * 0.3, 0.36, z + sz * 0.2, { seg: 5 });
      b.awning(0.74, 0.3, a, c, x, 0.82, z - 0.24, 6);
      b.box(0.7, 0.03, 0.5, a, x, 0.74, z - 0.02);
      b.box(0.62, 0.24, 0.34, "#c9a37a", x, 0.2, z);
      for (let f = 0; f < 6; f++) b.sphere(0.055, FL[(k + f) % FL.length], x - 0.24 + (f % 3) * 0.24, 0.36 + (f > 2 ? 0.04 : 0), z + (f > 2 ? -0.08 : 0.08), { seg: 6, rings: 4, glow: true });
      k++;
    }
  }
  for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) {
    b.cyl(0.02, 0.02, 1.2, "#8f5fd6", x, 0.6, zc + D / 2 - 0.1, { seg: 5 });
    b.cyl(0.02, 0.02, 1.2, "#8f5fd6", x, 0.6, zc - D / 2 + 0.1, { seg: 5 });
  }
  for (const z of [zc + D / 2 - 0.1, zc - D / 2 + 0.1]) bulbs(b, -W / 2 + 0.1, W / 2 - 0.1, 1.18, z, 12, ["#fff3b8", "#ff9fd0", "#9ff0e2"]);
  return { height: 1.35, lights: [] };
}

function carrousel(b, W, D, spin) {
  const r = Math.min(W, D) / 2 - 0.05;
  const zc = -D / 2;
  b.cyl(r + 0.08, r + 0.12, 0.1, "#ff9fd0", 0, 0.05, zc, { seg: 24 });
  b.cyl(r, r, 0.06, "#fff0f8", 0, 0.13, zc, { seg: 24 });
  b.cyl(0.12, 0.14, 1.5, GOLD, 0, 0.9, zc, { seg: 10 });
  spin([0, 0, zc], "y", 0.45, (p) => {
    const C = ["#ff5fa8", "#b58ee8", "#7af3ff", "#ffd24d", "#ff8f7d", "#8fe6bd"];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      const x = Math.sin(a) * r * 0.68;
      const z = Math.cos(a) * r * 0.68;
      p.cyl(0.012, 0.012, 1.2, GOLD, x, 0.76, z, { seg: 5 });
      const y = 0.5 + (i % 2) * 0.16;
      p.sphere(0.13, WHITE, x, y, z, { sx: 0.7, sz: 1.5, sy: 0.9, ry: a + PI / 2, seg: 10, rings: 7 });
      p.sphere(0.07, WHITE, x + Math.cos(a) * 0.17, y + 0.14, z - Math.sin(a) * 0.17, { seg: 8, rings: 6 });
      p.box(0.1, 0.03, 0.2, C[i], x, y + 0.1, z, { ry: a + PI / 2 });
      for (const s of [-1, 1]) p.box(0.02, 0.2, 0.02, WHITE, x + Math.cos(a) * 0.08 * s, y - 0.18, z - Math.sin(a) * 0.08 * s);
    }
    // chapiteau rayé
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      p.cyl(r + 0.1, r + 0.1, 0.16, i % 2 ? "#ff5fa8" : WHITE, 0, 1.42, 0, { seg: 3, thetaStart: a, thetaLength: PI / 6 });
    }
    p.cone(r + 0.12, 0.5, "#ff9fd0", 0, 1.75, 0, { seg: 12 });
    p.sphere(0.08, GOLD, 0, 2.04, 0, { seg: 8, rings: 6, gloss: 1 });
    bulbs(p, -r, r, 1.34, r * 0.72, 7);
    bulbs(p, -r, r, 1.34, -r * 0.72, 7);
  });
  return { height: 2.2, lights: [{ x: 0, y: 1.2, z: zc + r, color: 0xffd9a0, size: 1.8, opacity: 0.4 }] };
}

function kiosque(b, W, D) {
  const r = Math.min(W, D) / 2 - 0.08;
  const zc = -D / 2;
  b.cyl(r + 0.06, r + 0.1, 0.26, "#f3ecff", 0, 0.13, zc, { seg: 8 });
  b.cyl(r, r, 0.04, "#d9c4ee", 0, 0.28, zc, { seg: 8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    b.cyl(0.03, 0.035, 1.0, WHITE, Math.sin(a) * r * 0.92, 0.8, zc + Math.cos(a) * r * 0.92, { seg: 6 });
    if (i !== 7 && i !== 0) b.box(r * 0.72, 0.04, 0.03, "#b9a0ec", Math.sin(a + PI / 8) * r * 0.85, 0.5, zc + Math.cos(a + PI / 8) * r * 0.85, { ry: a + PI / 8 });
  }
  b.cyl(r + 0.12, r + 0.12, 0.06, "#b9a0ec", 0, 1.32, zc, { seg: 8 });
  b.cone(r + 0.1, 0.5, "#8f5fd6", 0, 1.6, zc, { seg: 8 });
  b.sphere(0.07, GOLD, 0, 1.9, zc, { seg: 8, rings: 6, gloss: 1 });
  for (let i = 0; i < 3; i++) b.box(0.5, 0.08, 0.16, "#f3ecff", 0, 0.04 + i * 0.08, zc + r + 0.26 - i * 0.08);
  bulbs(b, -r * 0.8, r * 0.8, 1.26, zc + r * 0.86, 7, ["#fff3b8", "#ff9fd0"]);
  return { height: 2.0, lights: [] };
}

/* Le lac lui-même est dessiné par la ville (data : waters) ; ici, les cygnes, les nénuphars et le petit ponton. */
function lac(b) {
  for (const [x, z, a] of [[-0.5, -1.5, 0.4], [0.5, -2.1, -2.2]]) {
    b.sphere(0.13, WHITE, x, 0.15, z, { sx: 0.8, sz: 1.5, sy: 0.75, ry: a, seg: 10, rings: 7 });
    b.cyl(0.03, 0.04, 0.24, WHITE, x + Math.sin(a) * 0.14, 0.28, z + Math.cos(a) * 0.14, { seg: 6, rx: 0.3, ry: a });
    b.sphere(0.045, WHITE, x + Math.sin(a) * 0.19, 0.41, z + Math.cos(a) * 0.19, { seg: 6, rings: 5 });
    b.cone(0.018, 0.06, "#ff8f3d", x + Math.sin(a) * 0.25, 0.4, z + Math.cos(a) * 0.25, { rx: PI / 2, ry: a, seg: 5 });
  }
  for (const [x, z] of [[-1.1, -1.0], [1.0, -1.3], [0.1, -2.6], [-0.9, -2.3], [1.3, -2.2]]) {
    b.cyl(0.11, 0.11, 0.012, "#3fae6a", x, 0.07, z, { seg: 8 });
    b.sphere(0.04, "#ff9fd0", x + 0.03, 0.1, z, { seg: 6, rings: 4, glow: true });
  }
  b.box(0.5, 0.04, 0.7, "#c9a37a", 0, 0.1, -0.4);
  for (const s of [-1, 1]) b.cyl(0.03, 0.03, 0.3, "#8a5a3e", s * 0.22, 0.1, -0.72, { seg: 6 });
  return { height: 0.5, lights: [] };
}

function grandeRoue(b, W, D, spin) {
  const zc = -D / 2;
  const R = 1.55;
  const hub = R + 0.5;
  b.box(W * 0.8, 0.12, D, "#f3ecff", 0, 0.06, zc);
  for (const s of [-1, 1]) {
    for (const z of [zc - 0.22, zc + 0.22]) b.box(0.07, hub + 0.2, 0.07, "#e4e3f4", s * 0.5, hub / 2, z, { rz: s * 0.24 });
  }
  b.cyl(0.14, 0.14, 0.6, "#ff5fa8", 0, hub, zc, { rx: PI / 2, seg: 12 });
  b.box(0.5, 0.3, 0.4, "#ff9fd0", 0, 0.27, zc + D / 2 - 0.2);
  b.awning(0.56, 0.2, "#ff5fa8", WHITE, 0, 0.46, zc + D / 2, 5);
  spin([0, hub, zc], "z", 0.22, (p) => {
    const C = ["#ff5fa8", "#b58ee8", "#7af3ff", "#ffd24d", "#ff8f7d", "#8fe6bd"];
    for (const z of [-0.14, 0.14]) {
      p.torus(R, 0.03, "#e4e3f4", 0, 0, z, { seg: 40 });
      p.torus(R * 0.55, 0.02, "#e4e3f4", 0, 0, z, { seg: 30 });
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      p.box(0.025, R, 0.025, "#f3ecff", Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, { rz: a - PI / 2 });
      p.sphere(0.15, C[i % C.length], Math.cos(a) * R, Math.sin(a) * R, 0, { seg: 10, rings: 7, gloss: 0.5 });
      p.sphere(0.04, "#fff3b8", Math.cos(a + 0.26) * R, Math.sin(a + 0.26) * R, 0.16, { seg: 5, rings: 3, glow: true });
    }
    p.shape(heartShape(0.5), 0.06, "#ff2e93", 0, 0, 0.2, { glow: true });
  });
  return { height: hub + R + 0.3, lights: [{ x: 0, y: hub, z: zc + 0.4, color: 0xff7ac4, size: 2.6, opacity: 0.35 }] };
}

/* Les voiliers et les bouées, dans la mer de part et d'autre du ponton. */
function marina(b) {
  const sail = ["#ffffff", "#ffd9e8", "#fff3c4", "#d9f6ff"];
  const hull = ["#ff5fa8", "#7af3ff", "#b58ee8", "#ffd24d"];
  [[-1.25, 0.9, 0.3], [1.3, 0.7, -0.2], [-1.4, 2.0, 0.1], [1.2, 1.9, 0.4]].forEach(([x, z, a], i) => {
    b.sphere(0.3, hull[i], x, 0.1, z, { sx: 0.5, sy: 0.4, sz: 1.5, ry: a, seg: 10, rings: 6 });
    b.box(0.26, 0.04, 0.8, "#fff6ea", x, 0.2, z, { ry: a });
    b.cyl(0.015, 0.015, 1.1, "#8a5a3e", x, 0.75, z, { seg: 5 });
    b.cone(0.3, 0.95, sail[i], x + Math.sin(a) * 0.14, 0.78, z + Math.cos(a) * 0.14, { seg: 3, ry: a, sx: 0.12 });
  });
  for (const [x, z] of [[0.75, 1.4], [-0.8, 2.7], [2.0, 2.6]]) {
    b.sphere(0.08, "#ff5466", x, 0.1, z, { seg: 8, rings: 6 });
    b.sphere(0.03, "#fff3b8", x, 0.2, z, { seg: 5, rings: 3, glow: true });
  }
  return { height: 1.4, lights: [] };
}

function phare(b, W, D, spin) {
  const zc = -D / 2;
  b.cyl(0.5, 0.55, 0.16, "#f3e6c8", 0, 0.08, zc, { seg: 16 });
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const r0 = 0.4 - i * 0.035;
    b.cyl(r0 - 0.035, r0, 0.36, i % 2 ? WHITE : "#ff5466", 0, 0.34 + i * 0.36, zc, { seg: 16 });
  }
  const top = 0.16 + stripes * 0.36;
  b.cyl(0.34, 0.34, 0.06, "#3a3f66", 0, top + 0.03, zc, { seg: 16 });
  b.torus(0.33, 0.012, "#3a3f66", 0, top + 0.2, zc, { rx: PI / 2, seg: 16 });
  b.cyl(0.19, 0.19, 0.34, "#fff3b8", 0, top + 0.23, zc, { seg: 12, glow: true });
  b.cone(0.26, 0.26, "#ff5466", 0, top + 0.53, zc, { seg: 12 });
  b.sphere(0.04, GOLD, 0, top + 0.68, zc, { seg: 6, rings: 4 });
  b.shape(archShape(0.2, 0.36), 0.04, "#3a3f66", 0, 0.16, zc + 0.4);
  spin([0, top + 0.23, zc], "y", 0.9, (p) => {
    p.box(0.1, 0.1, 3.2, "#fff3b8", 0, 0, 1.7, { glow: true, sx: 1 });
    p.box(0.26, 0.16, 0.3, "#fffbe0", 0, 0, 3.3, { glow: true });
  });
  return { height: top + 0.9, lights: [{ x: 0, y: top + 0.23, z: zc, color: 0xfff3b8, size: 2.2, opacity: 0.7 }] };
}

/* ---------- Immeubles du décor (data/city.json : buildings) ---------- */

const PALETTES = { // [mur, bordures, accent]
  centre: [["#ffb3d9", "#fff0f8", "#ff5fa8"], ["#ffe6a3", "#fff6d0", "#ff8fbf"], ["#c9b3f2", "#f3ecff", "#8f5fd6"], ["#a8e6d6", "#f0fff9", "#3fc1b0"], ["#ffc9a8", "#fff1e6", "#ff8f7d"], ["#f7c6e8", "#fff0fa", "#d4147a"]],
  chic: [["#f6f0e4", "#fffaf0", "#1d1626"], ["#efe3f5", "#fff7ff", "#6b2fc0"], ["#f3e6d0", "#fffaf0", "#b3167a"], ["#e9eef7", "#ffffff", "#3a3f66"], ["#f7e9ee", "#fffafc", "#c2385c"], ["#f1ecd9", "#fffbea", "#8a6b1f"]],
  campus: [["#c9805e", "#fff1d6", "#6b3a2a"], ["#d99a6c", "#fff1d6", "#8a4b3a"], ["#b86f5a", "#fbe9d0", "#5a2d1a"], ["#e0b48a", "#fff6e0", "#8a4b3a"], ["#c98f6b", "#fff1d6", "#3a5f4a"], ["#d6a07a", "#fff1d6", "#6b3a2a"]],
  office: [["#8fa8d9", "#e4e9f7", "#5d6aa8"], ["#a9a3e0", "#ecebfa", "#6a5cc0"], ["#8fc9d9", "#e6f6fa", "#4a8fa8"], ["#b3b9d6", "#f1f2fa", "#5d6aa8"], ["#9fb6e8", "#eaf0fc", "#3a4f96"], ["#a8c6d6", "#eef6fa", "#4a7f96"]],
  arts: [["#ff9f5a", "#fff1d6", "#3fc1b0"], ["#3fc1b0", "#eafff9", "#ff8f7d"], ["#8f5fd6", "#f3ecff", "#ffd24d"], ["#ff6f91", "#fff0f4", "#3a3f66"], ["#ffd24d", "#fff9d6", "#8f5fd6"], ["#5fb0e8", "#eaf6ff", "#ff9f5a"]],
  house: [["#ffe0ec", "#ffffff", "#ff8fbf"], ["#e6dcff", "#ffffff", "#8f5fd6"], ["#dff5ea", "#ffffff", "#3fae8f"], ["#fff1c9", "#ffffff", "#e0902a"], ["#dcecff", "#ffffff", "#5f8fd6"], ["#ffe3d3", "#ffffff", "#ff8f7d"]],
  beach: [["#ffffff", "#e6fbff", "#3fc1d6"], ["#fff6e6", "#ffffff", "#ff8f7d"], ["#e6fbff", "#ffffff", "#ff5fa8"], ["#fffbe0", "#ffffff", "#3fae8f"], ["#fdeef5", "#ffffff", "#7af3ff"], ["#ffffff", "#fff1e6", "#ffb300"]],
  tower: [["#5d6aa8", "#e4e3f4", "#9fd0ff"], ["#6a5cc0", "#ecebfa", "#c9b8ff"], ["#4a7fa8", "#e6f6fa", "#8fe3f0"], ["#7a5cb0", "#f3ecff", "#ffb8e6"], ["#4f5f96", "#e4e9f7", "#a8c8ff"], ["#5a6fb8", "#eaf0fc", "#b8ffe9"]],
};

/* Dessine un immeuble du décor aux coordonnées du monde.
   spec : { x, z (façade sud), w, d, h, style, tint } en unités 3D. */
export function drawBuilding(b, { x, z, w, d, h, style, tint }) {
  const [wall, trim, accent] = (PALETTES[style] || PALETTES.centre)[tint % 6];
  const zc = z - d / 2;
  const rnd = (n) => { // petit hasard stable, propre à chaque immeuble
    const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const shop = style === "centre" || style === "arts" || style === "beach";
  const tower = style === "tower" || style === "office";
  b.box(w + 0.04, 0.08, d + 0.04, accent, x, 0.04, zc);
  b.box(w, h, d, wall, x, h / 2 + 0.04, zc);
  const floors = Math.max(1, Math.round(h / (tower ? 0.46 : 0.66)));
  const fh = h / floors;
  const cols = Math.max(2, Math.round(w / (tower ? 0.26 : 0.36)));
  const cw = w / cols;
  for (let f = 0; f < floors; f++) {
    const y = 0.04 + (f + 0.52) * fh;
    for (let c = 0; c < cols; c++) {
      const cx = x - w / 2 + (c + 0.5) * cw;
      if (f === 0 && !tower && Math.abs(cx - x) < cw * 0.6) continue; // place de la porte
      const lit = rnd(f * 17 + c) > 0.28;
      const light = tower ? (lit ? accent : "#39437a") : lit ? WARM : "#6a5a8a";
      if (f === 0 && shop) b.box(cw - 0.06, fh * 0.56, 0.02, WARM, cx, 0.04 + fh * 0.44, z + 0.012, { glow: true });
      else b.box(cw * (tower ? 0.8 : 0.5), fh * (tower ? 0.7 : 0.5), 0.02, light, cx, y, z + 0.012, { glow: true });
    }
    if (!tower && f > 0) b.box(w + 0.03, 0.03, d + 0.03, trim, x, 0.04 + f * fh, zc);
    for (const s of [-1, 1]) {
      const lit = rnd(f * 5 + s) > 0.4;
      b.box(0.02, fh * 0.5, d * 0.36, lit ? (tower ? accent : WARM) : "#6a5a8a", x + s * (w / 2 + 0.006), y, zc, { glow: true });
    }
  }
  if (!tower) {
    b.box(cw * 0.7, fh * 0.72, 0.03, accent, x, 0.04 + fh * 0.36, z + 0.012);
    b.sphere(0.014, GOLD, x + cw * 0.2, 0.04 + fh * 0.36, z + 0.035, { seg: 5, rings: 3 });
  } else {
    b.box(w * 0.4, 0.3, 0.03, "#2a2f55", x, 0.19, z + 0.012);
    b.box(w * 0.34, 0.24, 0.02, "#dff3ff", x, 0.19, z + 0.03, { glow: true });
  }
  if (shop) b.awning(w - 0.04, 0.2, accent, WHITE, x, 0.04 + fh * 0.92, z, Math.max(4, Math.round(w / 0.16)));
  const top = h + 0.04;
  if (style === "house") {
    b.frustum(w + 0.1, d + 0.1, w + 0.1, 0.03, 0.38 + rnd(3) * 0.14, accent, x, top, zc);
    b.box(0.1, 0.3, 0.1, trim, x + w * 0.28, top + 0.28, zc - d * 0.18);
  } else if (style === "chic" || style === "campus") {
    b.box(w + 0.06, 0.06, d + 0.06, trim, x, top + 0.03, zc);
    b.frustum(w + 0.04, d + 0.04, w - 0.24, d - 0.24, 0.3, accent, x, top + 0.06, zc);
    if (rnd(4) > 0.5) b.box(0.1, 0.26, 0.1, trim, x - w * 0.25, top + 0.42, zc);
  } else {
    b.box(w + 0.05, 0.07, d + 0.05, trim, x, top + 0.035, zc);
    const pick = rnd(5);
    if (tower) {
      b.box(w * 0.5, 0.2, d * 0.5, wall, x, top + 0.17, zc);
      b.cyl(0.015, 0.02, 0.5, trim, x, top + 0.5, zc, { seg: 5 });
      b.box(w + 0.07, 0.03, 0.03, accent, x, top + 0.085, z + 0.02, { glow: true });
    } else if (pick < 0.34) {
      b.box(0.24, 0.16, 0.2, "#c9c4d6", x + w * 0.2, top + 0.15, zc);
    } else if (pick < 0.67) {
      b.ico(0.1, GREEN, x - w * 0.22, top + 0.2, zc + d * 0.2);
      b.cyl(0.06, 0.05, 0.1, accent, x - w * 0.22, top + 0.12, zc + d * 0.2, { seg: 8 });
    } else {
      b.cyl(0.12, 0.12, 0.2, trim, x + w * 0.18, top + 0.17, zc - d * 0.12, { seg: 10 });
      b.cone(0.14, 0.1, accent, x + w * 0.18, top + 0.32, zc - d * 0.12, { seg: 10 });
    }
  }
}

/* ---------- Résidences où l'on achète des logements : un même plan, quatre allures ---------- */

/* o : { floors, floorH, cols, base, wall, trim, accent, door, glass (couleurs des baies vitrées, sinon
   fenêtres en arche), balcony, roof: "mansard" | "flat" | "tower" | "villa" } */
function residence(b, W, D, o) {
  const lights = [];
  const zf = -0.16;
  const d = D - 0.16;
  const zc = zf - d / 2;
  const hf = o.floorH || 0.58;
  const top = hf * o.floors + 0.1;
  const cols = o.cols || 3;
  b.box(W + 0.04, 0.1, d + 0.04, o.base, 0, 0.05, zc);
  b.box(W, top, d, o.wall, 0, top / 2, zc);
  for (let f = 1; f < o.floors; f++) b.box(W + 0.05, 0.04, d + 0.05, o.trim, 0, f * hf + 0.1, zc);
  b.box(W + 0.1, 0.08, d + 0.1, o.trim, 0, top + 0.04, zc);
  const cw = W / cols;
  const mid = (cols - 1) / 2;
  for (let f = 0; f < o.floors; f++) {
    for (let i = 0; i < cols; i++) {
      if (f === 0 && Math.abs(i - mid) < 0.6) continue; // place de la porte
      const x = -W / 2 + (i + 0.5) * cw;
      const y = f * hf + 0.1;
      const lit = (f * 5 + i * 3) % 7 !== 0;
      if (o.glass) {
        b.box(cw - 0.07, hf - 0.14, 0.02, lit ? o.glass[(f + i) % o.glass.length] : "#3a4580", x, y + hf / 2, zf + 0.012, { glow: true });
      } else {
        b.archWindow(Math.min(0.26, cw - 0.14), 0.34, lit ? WARM : "#ffd3ea", o.trim, x, y + 0.12, zf + 0.02);
      }
      if (o.balcony && f > 0) {
        b.box(cw - 0.08, 0.03, 0.13, o.trim, x, y + 0.05, zf + 0.07);
        b.box(cw - 0.08, 0.09, 0.015, o.accent, x, y + 0.11, zf + 0.13);
      }
    }
    // fenêtres sur les côtés
    for (const side of [-1, 1]) b.box(0.02, hf * 0.45, d * 0.4, o.glass ? o.glass[f % o.glass.length] : WARM, side * (W / 2 + 0.006), f * hf + 0.1 + hf / 2, zc, { glow: true });
  }
  // porte, et son auvent
  b.shape(archShape(0.36, 0.56), 0.06, o.trim, 0, 0.08, zf + 0.01);
  b.shape(archShape(0.28, 0.5), 0.06, o.door, 0, 0.08, zf + 0.03);
  b.sphere(0.018, GOLD, 0.08, 0.28, zf + 0.07, { seg: 5, rings: 3 });
  b.box(0.5, 0.04, 0.2, o.accent, 0, 0.68, zf + 0.09);
  b.box(0.42, 0.04, 0.14, o.trim, 0, 0.06, zf + 0.07);
  for (const side of [-1, 1]) {
    bush(b, side * 0.36, 0, zf + 0.09, 0.9);
    lantern(b, side * 0.26, 0.46, zf, lights);
  }
  // panneau « à vendre » : une clé dorée sur un panneau lumineux
  const sx = Math.min(W / 2 - 0.2, 0.75);
  b.box(0.025, 0.46, 0.025, WHITE, sx, 0.23, zf + 0.2);
  b.box(0.3, 0.22, 0.03, o.accent, sx, 0.55, zf + 0.2, { glow: true });
  b.cyl(0.05, 0.05, 0.02, GOLD, sx - 0.06, 0.55, zf + 0.225, { rx: PI / 2, seg: 10 });
  b.box(0.13, 0.025, 0.02, GOLD, sx + 0.035, 0.55, zf + 0.225);
  b.box(0.025, 0.05, 0.02, GOLD, sx + 0.08, 0.525, zf + 0.225);
  lights.push({ x: sx, y: 0.55, z: zf + 0.3, color: 0xffe38a, size: 0.6, opacity: 0.45 });

  let height = top + 0.3;
  if (o.roof === "mansard") {
    b.frustum(W + 0.08, d + 0.08, W - 0.26, d - 0.26, 0.4, o.accent, 0, top + 0.08, zc);
    parapet(b, W - 0.26, d - 0.26, top + 0.5, zc, o.trim, 0.07, 0.03);
    b.box(0.4, 0.36, 0.2, o.trim, 0, top + 0.28, zc + d / 2 - 0.06);
    b.shape(heartShape(0.22), 0.04, o.door, 0, top + 0.34, zc + d / 2 + 0.05, { glow: true });
    plant(b, -W / 2 + 0.4, top + 0.5, zc, 1.1, o.trim);
    height = top + 0.9;
  } else if (o.roof === "flat") {
    parapet(b, W, d, top + 0.08, zc, o.trim, 0.09, 0.04);
    // terrasse : parasol, transat, palmier en pot
    b.cyl(0.012, 0.012, 0.4, WHITE, -W / 4, top + 0.28, zc, { seg: 5 });
    b.cone(0.26, 0.12, o.accent, -W / 4, top + 0.52, zc, { seg: 10 });
    b.box(0.18, 0.03, 0.36, o.door, -W / 4 + 0.3, top + 0.14, zc + 0.04, { rx: -0.3 });
    plant(b, W / 4, top + 0.08, zc - 0.05, 1.4, o.trim);
    bulbs(b, -W / 2 + 0.1, W / 2 - 0.1, top + 0.3, zc + d / 2 - 0.05, 9, ["#fff3b8", o.accent]);
    height = top + 0.8;
  } else if (o.roof === "tower") {
    b.box(W - 0.3, 0.5, d - 0.2, o.wall, 0, top + 0.33, zc);
    b.box(W - 0.36, 0.34, 0.02, o.glass[0], 0, top + 0.33, zc + (d - 0.2) / 2 + 0.01, { glow: true });
    b.box(W - 0.24, 0.05, d - 0.14, o.trim, 0, top + 0.6, zc);
    b.box(W + 0.12, 0.03, 0.03, o.accent, 0, top + 0.1, zf + 0.02, { glow: true });
    b.cyl(0.015, 0.03, 0.7, o.trim, 0, top + 0.97, zc, { seg: 6 });
    b.sphere(0.05, o.accent, 0, top + 1.34, zc, { seg: 8, rings: 5, glow: true });
    lights.push({ x: 0, y: top + 1.34, z: zc, color: 0x7af3ff, size: 1, opacity: 0.7 });
    height = top + 1.5;
  } else { // villa : toit de tuiles, cheminée, et une aile basse avec piscine sur la terrasse
    b.frustum(W + 0.14, d + 0.14, W * 0.45, d * 0.3, 0.42, o.accent, 0, top + 0.08, zc);
    b.box(0.14, 0.34, 0.14, o.trim, W / 4, top + 0.42, zc - 0.1);
    const wx = -W / 2 - 0.02;
    const ww = 0.62;
    b.box(ww, hf + 0.1, d * 0.7, o.wall, wx - ww / 2, (hf + 0.1) / 2, zc + d * 0.15);
    b.box(ww + 0.06, 0.05, d * 0.7 + 0.06, o.trim, wx - ww / 2, hf + 0.12, zc + d * 0.15);
    b.box(ww - 0.16, 0.03, d * 0.7 - 0.2, "#6fe3ff", wx - ww / 2, hf + 0.16, zc + d * 0.15, { glow: true });
    b.archWindow(0.24, 0.32, WARM, o.trim, wx - ww / 2, 0.2, zf + d * 0.15 - d * 0.2 + 0.36);
    lights.push({ x: wx - ww / 2, y: hf + 0.3, z: zc + d * 0.15, color: 0x6fe3ff, size: 0.9, opacity: 0.4 });
    height = top + 0.7;
  }
  return { height, lights };
}

const resLilas = (b, W, D) => residence(b, W, D, { floors: 3, cols: 3, base: "#b592d6", wall: "#e2cdf7", trim: "#fff5fd", accent: "#a77be8", door: "#ff8cc6", balcony: true, roof: "mansard" });
const resVoiles = (b, W, D) => residence(b, W, D, { floors: 3, cols: 4, floorH: 0.56, base: "#8fc7dd", wall: "#fdfaf2", trim: "#ffffff", accent: "#3fb6d9", door: "#ff9f6b", balcony: true, roof: "flat" });
const tourAzur = (b, W, D) => residence(b, W, D, { floors: 6, cols: 4, floorH: 0.5, base: "#2f3a7a", wall: "#4f68c4", trim: "#e6f0ff", accent: "#7af3ff", door: "#9fd0ff", glass: ["#9fd0ff", "#8fe3f0", "#b8c6ff"], roof: "tower" });
const villa = (b, W, D) => residence(b, W, D, { floors: 2, cols: 4, floorH: 0.62, base: "#e0b79a", wall: "#fff3e0", trim: "#ffffff", accent: "#e8795a", door: "#ff6fa8", balcony: true, roof: "villa" });

/* ---------- Catalogue ---------- */

const MODELS = {
  boutique, cafe, agence, studio, luxe, atelier, appart, friperie, defile, salon, fontaine, palmier, banc,
  observatoire, universite, "tour-miroir": tourMiroir, musee, cinema, theatre, marche, carrousel, kiosque, lac,
  "grande-roue": grandeRoue, marina, phare,
  "res-lilas": resLilas, "res-voiles": resVoiles, "tour-azur": tourAzur, villa,
};

export function hasModel(id) {
  return id in MODELS;
}

/* Fabrique un modèle. W, D : largeur et profondeur au sol (unités 3D).
   Renvoie un groupe Three.js ; userData : { lit, glow, height, spinners }. */
export function buildModel(id, W, D) {
  const b = new Builder();
  const moving = [];
  const spin = (pivot, axis, speed, draw) => moving.push({ pivot, axis, speed, draw });
  const { height, lights } = MODELS[id](b, W, D, spin);
  const group = b.build();
  for (const l of lights) {
    const halo = haloSprite(l.color, l.size, l.opacity);
    halo.position.set(l.x, l.y, l.z);
    group.add(halo);
  }
  // parties qui tournent : userData.spinners = [{ object, axis, speed }] (la ville les anime)
  group.userData.spinners = moving.map((m) => {
    const pb = new Builder();
    m.draw(pb);
    const part = pb.build();
    part.position.set(...m.pivot);
    group.add(part);
    return { object: part, axis: m.axis, speed: m.speed };
  });
  group.userData.height = height;
  return group;
}
