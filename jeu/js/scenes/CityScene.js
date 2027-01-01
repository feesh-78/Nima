/* =======================================================================
   La ville de Nini City, vue de dessus (Phaser).
   - Le plan (rues, pelouses, lieux, décor) vient de data/city.json.
   - On touche le sol pour s'y rendre, un bâtiment pour y entrer.
   - L'interface (js/ui/) reçoit les événements par le « pont » (bridge) :
       bridge.onEnter(place)   la joueuse arrive à la porte d'un lieu ouvert
       bridge.onLocked(place)  elle touche un lieu encore verrouillé
       bridge.onMove({x, y})   elle s'est déplacée (pour la sauvegarde)
   ======================================================================= */

/* global Phaser */

import { buildGrid, cellOf, nearestFree, findPath, pathToPoints } from "../systems/pathfinding.js";

const GROUND = 0xf4d7f3;
const GROUND_LINES = 0xe6bfe8;
const STREET = 0x5d3a9b;
const STREET_EDGE = 0xffffff;
const STREET_DASH = 0xffc4ec;
const LAWN = 0xb9efd3;
const LAWN_EDGE = 0x8fdcb8;
const PLAZA = 0xfff0dc;
const PLAZA_EDGE = 0xffc9e4;
const FLOWERS = [0xff7ac4, 0xffffff, 0xffe066, 0xc9a6f2];

const SPEED = 250; // pixels du monde par seconde
const PLAYER_HEIGHT = 104;
const VIEW_WIDTH = 600; // largeur de ville visible sur un téléphone

export class CityScene extends Phaser.Scene {
  constructor() {
    super("city");
  }

  init(data) {
    this.city = data.city;
    this.bridge = data.bridge;
    this.state = data.state || { rankId: 1, target: null, pos: null };
    this.path = [];
    this.pendingPlace = null;
    this.placeViews = new Map();
  }

  preload() {
    const urls = new Set(["assets/city/nima-mini.webp"]);
    [...this.city.places, ...this.city.decor, ...this.city.cars].forEach((item) => urls.add(item.sprite));
    urls.forEach((url) => {
      if (!this.textures.exists(url)) this.load.image(url, url);
    });
  }

  create() {
    const { width, height } = this.city.world;
    this.grid = buildGrid(this.city);
    this.dpr = this.registry.get("dpr") || 1;

    this.drawGround();
    this.city.decor.forEach((d) => this.addProp(d));
    this.city.cars.forEach((c) => this.addCar(c));
    this.city.places.forEach((p) => this.addPlace(p));
    this.addPlayer();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, width, height);
    cam.startFollow(this.player, true, 0.12, 0.12);
    this.applyZoom();
    cam.centerOn(this.player.x, this.player.y);
    this.scale.on("resize", this.applyZoom, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.applyZoom, this));

    this.input.on("pointerup", (pointer) => {
      if (pointer.getDistance() > 14 * this.dpr) return; // c'était un glissement, pas un toucher
      this.handleTap(pointer.worldX, pointer.worldY);
    });

    this.refresh(this.state);
  }

  applyZoom() {
    const cssWidth = this.scale.width / this.dpr;
    const z = Phaser.Math.Clamp(cssWidth / VIEW_WIDTH, 0.55, 1.4);
    this.cameras.main.setZoom(this.dpr * z);
  }

  /* ---------- Décor ---------- */

  drawGround() {
    const { width, height } = this.city.world;
    const g = this.add.graphics().setDepth(-10);
    g.fillStyle(GROUND, 1).fillRect(0, 0, width, height);
    // dallage discret
    g.lineStyle(2, GROUND_LINES, 0.5);
    for (let x = 0; x <= width; x += 80) g.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 80) g.lineBetween(0, y, width, y);

    for (const lawn of this.city.lawns) {
      g.fillStyle(lawn.plaza ? PLAZA : LAWN, 1).fillRoundedRect(lawn.x, lawn.y, lawn.w, lawn.h, 28);
      g.lineStyle(5, lawn.plaza ? PLAZA_EDGE : LAWN_EDGE, 1).strokeRoundedRect(lawn.x, lawn.y, lawn.w, lawn.h, 28);
      if (lawn.plaza) continue;
      const rnd = new Phaser.Math.RandomDataGenerator([`${lawn.x}-${lawn.y}`]);
      for (let i = 0; i < 26; i++) {
        g.fillStyle(rnd.pick(FLOWERS), 0.95);
        g.fillCircle(rnd.between(lawn.x + 16, lawn.x + lawn.w - 16), rnd.between(lawn.y + 16, lawn.y + lawn.h - 16), rnd.between(3, 5));
      }
    }

    // grande ville : plage, mer, jetée, lac, immeubles et monuments en formes simples
    const beach = this.city.beach;
    if (beach) {
      g.fillStyle(0xffd9c2, 1).fillRect(0, beach.y0, width, beach.y1 - beach.y0);
      g.fillStyle(0x6fd3f5, 1).fillRect(0, beach.y1, width, height - beach.y1);
    }
    for (const r of this.city.walkways || []) g.fillStyle(0xe7c9a8, 1).fillRect(r.x, r.y, r.w, r.h);
    for (const w of this.city.waters || []) g.fillStyle(0x6fd3f5, 1).fillEllipse(w.x, w.y, w.rx * 2, w.ry * 2);
    const tints = [0xffb3d9, 0xffe6a3, 0xc9b3f2, 0xa8e6d6, 0xffc9a8, 0xf7c6e8];
    for (const b of this.city.buildings || []) {
      g.fillStyle(tints[b.tint % tints.length], 1).fillRoundedRect(b.x - b.w / 2, b.y - b.d, b.w, b.d, 10);
      g.lineStyle(4, 0xffffff, 0.9).strokeRoundedRect(b.x - b.w / 2, b.y - b.d, b.w, b.d, 10);
    }
    for (const l of this.city.landmarks || []) {
      this.add.text(l.x, l.y - 70, l.emoji, { fontSize: "92px" }).setOrigin(0.5).setDepth(l.y);
    }

    for (const s of this.city.streets) {
      g.fillStyle(STREET_EDGE, 0.9).fillRect(s.x - 5, s.y - 5, s.w + 10, s.h + 10);
    }
    for (const s of this.city.streets) {
      g.fillStyle(STREET, 1).fillRect(s.x, s.y, s.w, s.h);
    }
    // pointillés au centre des rues
    g.fillStyle(STREET_DASH, 0.9);
    for (const s of this.city.streets) {
      if (s.w >= s.h) {
        for (let x = s.x + 12; x < s.x + s.w - 20; x += 56) g.fillRoundedRect(x, s.y + s.h / 2 - 3, 30, 6, 3);
      } else {
        for (let y = s.y + 12; y < s.y + s.h - 20; y += 56) g.fillRoundedRect(s.x + s.w / 2 - 3, y, 6, 30, 3);
      }
    }
    // carrefours : on efface les pointillés qui se croisent
    for (const a of this.city.streets) {
      for (const b of this.city.streets) {
        if (a === b || !(a.w >= a.h) || b.w >= b.h) continue;
        const r = Phaser.Geom.Rectangle.Intersection(
          new Phaser.Geom.Rectangle(a.x, a.y, a.w, a.h), new Phaser.Geom.Rectangle(b.x, b.y, b.w, b.h));
        if (r.width > 0 && r.height > 0) g.fillStyle(STREET, 1).fillRect(r.x, r.y, r.width, r.height);
      }
    }
  }

  addSprite(item) {
    const img = this.add.image(item.x, item.y, item.sprite).setOrigin(0.5, 1);
    img.setScale(item.width / img.width);
    img.setDepth(item.y);
    this.add.ellipse(item.x, item.y - 4, item.width * 0.8, item.width * 0.16, 0x4a1466, 0.18).setDepth(item.y - 1);
    return img;
  }

  addProp(d) {
    this.addSprite(d);
  }

  addCar(c) {
    const img = this.add.image(c.from, c.y, c.sprite).setOrigin(0.5, 1);
    img.setScale(c.width / img.width).setFlipX(!!c.flip).setDepth(c.y);
    this.tweens.add({ targets: img, x: c.to, duration: c.duration, repeat: -1, repeatDelay: Phaser.Math.Between(1500, 5000) });
  }

  addPlace(place) {
    const img = this.addSprite(place);
    const top = place.y - img.displayHeight;

    const pill = this.add.graphics().setDepth(4999);
    const label = this.add.text(place.x, top - 12, "", {
      fontFamily: "Nunito, system-ui, sans-serif",
      fontStyle: "900",
      fontSize: "22px",
      color: "#3a0f2e",
      padding: { x: 4, y: 4 },
      resolution: this.dpr * 1.5,
    }).setOrigin(0.5, 1).setDepth(5000);

    const marker = this.add.text(place.x, top - 62, "⭐", {
      fontSize: "44px", resolution: this.dpr * 1.5, padding: { x: 4, y: 6 },
    }).setOrigin(0.5, 1).setDepth(5001).setVisible(false);
    this.tweens.add({ targets: marker, y: marker.y - 12, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });

    this.placeViews.set(place.id, { place, img, label, marker, pill });
  }

  addPlayer() {
    const spawn = this.state.pos || this.city.spawn;
    const start = this.freePoint(spawn.x, spawn.y);
    this.player = this.add.container(start.x, start.y);
    this.playerShadow = this.add.ellipse(0, -2, 46, 14, 0x4a1466, 0.25);
    this.playerSprite = this.add.image(0, 0, "assets/city/nima-mini.webp").setOrigin(0.5, 1);
    this.playerSprite.setScale(PLAYER_HEIGHT / this.playerSprite.height);
    this.player.add([this.playerShadow, this.playerSprite]);
    this.player.setDepth(start.y);
    this.walkTime = 0;
  }

  /* ---------- État venu de l'interface ---------- */

  /* state : { rankId, target (id du lieu de l'objectif en cours ou null) } */
  refresh(state) {
    this.state = { ...this.state, ...state };
    // trésors du jour : de simples gemmes posées au sol
    this.gems?.forEach((g) => g.destroy());
    this.gems = (this.state.pickups || []).map((pk) =>
      this.add.text(pk.x, pk.y, pk.kind === "sparkle" ? "💎" : "🪙", { fontSize: "34px", padding: { x: 4, y: 6 } }).setOrigin(0.5).setDepth(pk.y));
    for (const { place, img, label, marker, pill } of this.placeViews.values()) {
      const locked = this.state.rankId < (place.minRank || 1);
      img.setTint(locked ? 0x9a86b8 : 0xffffff).setAlpha(locked ? 0.9 : 1);
      label.setText(locked ? `🔒 ${place.name}` : `${place.emoji} ${place.name}`);
      // étiquette arrondie derrière le nom
      const b = label.getBounds();
      pill.clear();
      pill.fillStyle(0x4a1466, 0.25).fillRoundedRect(b.x - 10, b.y + 1, b.width + 20, b.height + 4, (b.height + 4) / 2);
      pill.fillStyle(locked ? 0xe9dff0 : 0xffffff, 1).fillRoundedRect(b.x - 10, b.y - 3, b.width + 20, b.height + 4, (b.height + 4) / 2);
      pill.lineStyle(3, locked ? 0xb9a3c9 : 0xff7ac4, 1).strokeRoundedRect(b.x - 10, b.y - 3, b.width + 20, b.height + 4, (b.height + 4) / 2);
      marker.setVisible(this.state.target === place.id && !locked);
    }
  }

  /* ---------- Déplacements ---------- */

  freePoint(x, y) {
    const c = cellOf(this.grid, x, y);
    const free = nearestFree(this.grid, c.cx, c.cy);
    if (free.cx === c.cx && free.cy === c.cy) return { x, y };
    return { x: (free.cx + 0.5) * this.grid.tile, y: (free.cy + 0.5) * this.grid.tile };
  }

  placeAt(x, y) {
    let hit = null;
    for (const view of this.placeViews.values()) {
      const b = view.img.getBounds();
      if (b.contains(x, y) && (!hit || view.place.y > hit.place.y)) hit = view;
    }
    return hit?.place || null;
  }

  handleTap(x, y) {
    const place = this.placeAt(x, y);
    if (place) {
      if (this.state.rankId < (place.minRank || 1)) {
        this.bridge.onLocked?.(place);
        return;
      }
      this.pendingPlace = place;
      this.walkTo(place.x, place.y + 22);
      return;
    }
    this.pendingPlace = null;
    this.walkTo(x, y);
    this.showTapMarker(x, y);
  }

  walkTo(x, y) {
    const from = cellOf(this.grid, this.player.x, this.player.y);
    const start = nearestFree(this.grid, from.cx, from.cy);
    const dest = this.freePoint(Phaser.Math.Clamp(x, 10, this.city.world.width - 10), Phaser.Math.Clamp(y, 10, this.city.world.height - 10));
    const to = cellOf(this.grid, dest.x, dest.y);
    const cells = findPath(this.grid, start, to);
    if (!cells) return;
    const pts = pathToPoints(this.grid, cells);
    pts.shift(); // on part de la position actuelle, pas du centre de la case
    pts.push(dest);
    this.path = pts;
    if (!this.path.length) this.arrive();
  }

  showTapMarker(x, y) {
    const ring = this.add.circle(x, y, 8).setStrokeStyle(4, 0xff2e93, 0.9).setDepth(4000);
    this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
  }

  arrive() {
    this.playerSprite.y = 0;
    this.playerSprite.setScale(PLAYER_HEIGHT / this.playerSprite.height);
    this.bridge.onMove?.({ x: Math.round(this.player.x), y: Math.round(this.player.y) });
    const place = this.pendingPlace;
    this.pendingPlace = null;
    if (place) {
      this.bridge.onEnter?.(place);
      return;
    }
    this.lookAround();
  }

  /* Ville de secours : en arrivant quelque part, on découvre le monument voisin et on ramasse
     les trésors tout proches, pour que l'histoire ne soit jamais bloquée sans la 3D. */
  lookAround() {
    const { x, y } = this.player;
    for (const l of this.city.landmarks || []) {
      const radius = Math.max(l.width || 200, 200) * 0.5 + 170;
      if (Math.hypot(x - l.x, y - (l.y - 60)) < radius) {
        this.bridge.onNear?.(l);
        break;
      }
    }
    for (const pk of this.state.pickups || []) {
      if (!pk.taken && Math.hypot(x - pk.x, y - pk.y) < 90) {
        pk.taken = true;
        this.bridge.onPickup?.(pk);
      }
    }
  }

  update(time, delta) {
    if (!this.path.length) return;
    let budget = (SPEED * delta) / 1000;
    while (budget > 0 && this.path.length) {
      const target = this.path[0];
      const dx = target.x - this.player.x;
      const dy = target.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1) this.playerSprite.setFlipX(dx < 0);
      if (dist <= budget) {
        this.player.setPosition(target.x, target.y);
        this.path.shift();
        budget -= dist;
      } else {
        this.player.x += (dx / dist) * budget;
        this.player.y += (dy / dist) * budget;
        budget = 0;
      }
    }
    this.player.setDepth(this.player.y);
    // petit sautillement de marche
    this.walkTime += delta;
    const hop = Math.abs(Math.sin(this.walkTime / 95));
    this.playerSprite.y = -hop * 7;
    this.playerShadow.setScale(1 - hop * 0.2);
    if (!this.path.length) this.arrive();
  }
}
