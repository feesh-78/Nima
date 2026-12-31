/* =======================================================================
   Boîte à outils de modélisation 3D pour Nini City (Three.js).

   Tout le décor est fabriqué en code, à partir de formes simples (boîtes,
   cylindres, sphères, formes extrudées). Pour rester fluide sur téléphone,
   les formes d'un même objet sont fusionnées : un bâtiment = 2 objets à
   dessiner (les volumes éclairés, et ce qui brille : fenêtres, néons).

   Usage :
     const b = new Builder();
     b.box(2, 1, 1, "#ff8fc7", 0, 0.5, 0);          // largeur, hauteur, profondeur, couleur, x, y, z
     b.box(0.5, 0.4, 0.02, "#fff3c4", 0, 0.5, 0.51, { glow: true });  // une fenêtre allumée
     scene.add(b.build());
   ======================================================================= */

import * as THREE from "../../vendor/three-0.160.0.module.min.js";

/* Dégradés en paliers pour un rendu « dessin animé ».
   "decor" : ombres franches (bâtiments) ; "doux" : ombres légères (personnages). */
const gradients = {};
function gradientMap(kind = "decor") {
  if (!gradients[kind]) {
    const steps = kind === "doux" ? [196, 232, 255] : [110, 185, 255];
    const data = new Uint8Array(steps.flatMap((v) => [v, v, v, 255]));
    const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    gradients[kind] = tex;
  }
  return gradients[kind];
}

/* Matière éclairée, aux couleurs portées par les sommets. */
export function litMaterial({ soft = false, ...options } = {}) {
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap(soft ? "doux" : "decor"), ...options });
}

/* Matière d'une seule couleur (personnages, objets animés). */
export function colorMaterial(color, options = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...options });
}

/* Matière qui brille toute seule (fenêtres, néons), insensible à la lumière. */
export function glowMaterial(options = {}) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...options });
}

export function heartShape(size = 1) {
  const s = size;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5 * s);
  shape.bezierCurveTo(-0.1 * s, -0.38 * s, -0.55 * s, -0.12 * s, -0.55 * s, 0.2 * s);
  shape.bezierCurveTo(-0.55 * s, 0.48 * s, -0.2 * s, 0.6 * s, 0, 0.32 * s);
  shape.bezierCurveTo(0.2 * s, 0.6 * s, 0.55 * s, 0.48 * s, 0.55 * s, 0.2 * s);
  shape.bezierCurveTo(0.55 * s, -0.12 * s, 0.1 * s, -0.38 * s, 0, -0.5 * s);
  return shape;
}

export function starShape(size = 1, points = 5, inner = 0.45) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = (i % 2 === 0 ? 1 : inner) * size * 0.5;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/* Arche : rectangle surmonté d'un demi-cercle (fenêtres et portes). */
export function archShape(w, h) {
  const shape = new THREE.Shape();
  const r = w / 2;
  shape.moveTo(-r, 0);
  shape.lineTo(r, 0);
  shape.lineTo(r, h - r);
  shape.absarc(0, h - r, r, 0, Math.PI, false);
  shape.lineTo(-r, 0);
  return shape;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

export class Builder {
  constructor() {
    this.lit = { positions: [], normals: [], colors: [] };
    this.glow = { positions: [], normals: [], colors: [] };
  }

  /* Ajoute une géométrie. o : { rx, ry, rz (rotations), sx, sy, sz (échelles), glow } */
  add(geometry, color, x = 0, y = 0, z = 0, o = {}) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    tmpEuler.set(o.rx || 0, o.ry || 0, o.rz || 0, "YXZ");
    tmpQuat.setFromEuler(tmpEuler);
    tmpMatrix.compose(new THREE.Vector3(x, y, z), tmpQuat, new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    geo.applyMatrix4(tmpMatrix);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const target = o.glow ? this.glow : this.lit;
    const c = new THREE.Color(color);
    const pos = geo.attributes.position.array;
    const nor = geo.attributes.normal.array;
    for (let i = 0; i < pos.length; i += 3) {
      target.positions.push(pos[i], pos[i + 1], pos[i + 2]);
      target.normals.push(nor[i], nor[i + 1], nor[i + 2]);
      target.colors.push(c.r, c.g, c.b);
    }
    geo.dispose();
    if (geo !== geometry) geometry.dispose();
    return this;
  }

  box(w, h, d, color, x, y, z, o) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, o);
  }

  /* Cylindre ou cône tronqué (rayon haut, rayon bas). o.seg : nombre de côtés */
  cyl(rTop, rBottom, h, color, x, y, z, o = {}) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, o.seg || 14, 1, false, o.thetaStart || 0, o.thetaLength ?? Math.PI * 2), color, x, y, z, o);
  }

  sphere(r, color, x, y, z, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.rings || 9, 0, Math.PI * 2, 0, o.thetaLength ?? Math.PI), color, x, y, z, o);
  }

  cone(r, h, color, x, y, z, o = {}) {
    return this.add(new THREE.ConeGeometry(r, h, o.seg || 10), color, x, y, z, o);
  }

  torus(r, tube, color, x, y, z, o = {}) {
    return this.add(new THREE.TorusGeometry(r, tube, 6, o.seg || 14, o.arc ?? Math.PI * 2), color, x, y, z, o);
  }

  gem(r, color, x, y, z, o = {}) {
    return this.add(new THREE.OctahedronGeometry(r, 0), color, x, y, z, o);
  }

  /* Boule à facettes (feuillages, buissons). */
  ico(r, color, x, y, z, o = {}) {
    return this.add(new THREE.IcosahedronGeometry(r, o.detail || 0), color, x, y, z, o);
  }

  /* Tronc de pyramide à base rectangulaire (toits mansardés), posé sur y.
     wb, db : largeur et profondeur en bas ; wt, dt : en haut. */
  frustum(wb, db, wt, dt, h, color, x, y, z, o = {}) {
    const B = [[-wb / 2, 0, -db / 2], [wb / 2, 0, -db / 2], [wb / 2, 0, db / 2], [-wb / 2, 0, db / 2]];
    const T = [[-wt / 2, h, -dt / 2], [wt / 2, h, -dt / 2], [wt / 2, h, dt / 2], [-wt / 2, h, dt / 2]];
    const p = [];
    const quad = (a, b2, c, d) => p.push(...a, ...b2, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(B[j], B[i], T[i], T[j]);
    }
    quad(T[3], T[2], T[1], T[0]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geo.computeVertexNormals();
    return this.add(geo, color, x, y, z, o);
  }

  /* Forme 2D extrudée (cœur, étoile, arche), centrée en profondeur. */
  shape(shape, depth, color, x, y, z, o = {}) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2);
    return this.add(geo, color, x, y, z, o);
  }

  /* Store rayé : bandes de deux couleurs, incliné vers l'avant. */
  awning(w, depth, a, b2, x, y, z, stripes = 8) {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      const px = x - w / 2 + sw * (i + 0.5);
      this.box(sw, 0.04, depth, i % 2 ? b2 : a, px, y, z + depth / 2 - 0.02, { rx: 0.5 });
      this.cyl(sw / 2, sw / 2, 0.03, i % 2 ? b2 : a, px, y - depth * 0.26, z + depth * 0.9, { rx: Math.PI / 2, seg: 10, thetaStart: Math.PI / 2, thetaLength: Math.PI });
    }
    return this;
  }

  /* Fenêtre allumée avec son cadre, sur une façade tournée vers +Z. */
  window(w, h, light, frame, x, y, z) {
    this.box(w + 0.07, h + 0.07, 0.05, frame, x, y, z);
    return this.box(w, h, 0.02, light, x, y, z + 0.025, { glow: true });
  }

  /* Fenêtre en arche. */
  archWindow(w, h, light, frame, x, y, z) {
    this.shape(archShape(w + 0.08, h + 0.04), 0.05, frame, x, y - 0.02, z);
    return this.shape(archShape(w, h), 0.02, light, x, y, z + 0.025, { glow: true });
  }

  geometry(part) {
    if (!part.positions.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(part.normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(part.colors, 3));
    return geo;
  }

  /* Assemble l'objet. Renvoie un groupe avec userData.lit et userData.glow (les deux maillages). */
  build({ shadows = true } = {}) {
    const group = new THREE.Group();
    const lit = this.geometry(this.lit);
    if (lit) {
      const mesh = new THREE.Mesh(lit, litMaterial());
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      group.add(mesh);
      group.userData.lit = mesh;
    }
    const glow = this.geometry(this.glow);
    if (glow) {
      const mesh = new THREE.Mesh(glow, glowMaterial());
      group.add(mesh);
      group.userData.glow = mesh;
    }
    return group;
  }
}

/* Halo lumineux (texture partagée), à poser sur les néons et les lampes. */
let haloTexture = null;
export function haloSprite(color, size, opacity = 0.8) {
  if (!haloTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.3, "rgba(255,255,255,0.45)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    haloTexture = new THREE.CanvasTexture(c);
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false,
  }));
  sprite.scale.setScalar(size);
  sprite.renderOrder = 9000;
  return sprite;
}
