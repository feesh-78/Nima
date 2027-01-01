/* =======================================================================
   Le chef d'orchestre du jeu : contenu (data/), partie en cours,
   récompenses, grades, histoire, et lien avec la ville (3D avec Three.js,
   ou 2D avec Phaser en secours).
   ======================================================================= */

/* global Phaser */

import { saveManager } from "./systems/save-manager.js";
import { applyReward, dayKey } from "./systems/save-format.js";
import { affinity, levelFor, chattedToday, chat, addAffinity, progress } from "./systems/friends.js";
import { toast } from "./ui/toast.js";
import { buildGrid } from "./systems/pathfinding.js";
import { validPickups, pickupsLeft, collect, discover, isFound, REWARDS } from "./systems/explore.js";
import { currentBeauty, lookOf } from "./systems/beauty.js";
import { newlyDone, claim } from "./systems/achievements.js";
import { rankFor } from "./systems/career.js";
import { currentStep, completedStep, advance, markIntroSeen, fillName, fillBrand } from "./systems/story.js";
import { setBrand } from "./systems/brand.js";
import { playDialogue, showModal, showReward } from "./ui/overlays.js";
import { TitleScene } from "./scenes/TitleScene.js";
import { CityScene } from "./scenes/CityScene.js";
import { City3D } from "./scenes/City3D.js";

const FILES = ["outfits", "characters", "career", "city", "missions", "minigames", "story", "home", "friends", "beauty", "achievements", "brand", "estate"];

async function fetchJson(name) {
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`contenu introuvable : ${name}`);
  return res.json();
}

export const game = {
  content: null,
  phaser: null,
  bridge: null, // rempli par l'interface (js/ui/city.js)

  /* ---------- Démarrage ---------- */

  async loadContent() {
    if (this.content) return this.content;
    const parts = await Promise.all(FILES.map(fetchJson));
    const c = Object.fromEntries(FILES.map((name, i) => [name, parts[i]]));
    this.content = {
      outfits: c.outfits.outfits,
      characters: c.characters.characters,
      career: c.career,
      city: c.city,
      missions: c.missions,
      minigames: c.minigames,
      story: c.story,
      home: c.home,
      friends: c.friends,
      beauty: c.beauty,
      achievements: c.achievements.achievements,
      brand: c.brand,
      estate: c.estate,
    };
    return this.content;
  },

  startPhaser() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.phaser = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game",
      backgroundColor: "#3a0d5c",
      // Canvas à la résolution réelle de l'écran (net sur Retina), affiché à la taille de la page.
      scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr, height: innerHeight * dpr, zoom: 1 / dpr },
      banner: false,
      scene: [TitleScene, CityScene],
    });
    this.phaser.registry.set("dpr", dpr);
    const resize = () => this.phaser.scale.resize(innerWidth * dpr, innerHeight * dpr);
    addEventListener("resize", resize);
    addEventListener("orientationchange", () => setTimeout(resize, 300));
  },

  /* ---------- Partie en cours ---------- */

  get save() {
    return saveManager.save;
  },

  update(fn) {
    return saveManager.update(fn);
  },

  rank(save = this.save) {
    return rankFor(save.xp, this.content.career.ranks);
  },

  step() {
    return currentStep(this.save, this.content.story);
  },

  outfit(id) {
    return this.content.outfits.find((o) => o.id === id);
  },

  place(id) {
    return this.content.city.places.find((p) => p.id === id);
  },

  /* Lieu lié à l'objectif en cours (pour l'étoile sur la carte). */
  targetPlace() {
    const goal = this.step()?.goal;
    if (!goal) return null;
    if (goal.type === "visit") return goal.place;
    if (goal.type === "minigame") return this.content.minigames[goal.game]?.place || null;
    if (goal.type === "mission") return "agence";
    if (goal.type === "own_style") return "boutique";
    if (goal.type === "deliver") return "atelier";
    if (goal.type === "talk") return this.content.friends.people[goal.who]?.home || null;
    if (goal.type === "beauty") return "salon";
    if (goal.type === "brand") return "agence";
    return null;
  },

  /* ---------- Ville ---------- */

  /* La ville est en 3D (Three.js). Si le téléphone ne sait pas l'afficher,
     on revient à la ville en 2D (Phaser). */
  city3d: null,
  use3d: City3D.supported(),

  /* Apparence 3D de l'héroïne : sa base (peau), ses choix au salon (coiffure, maquillage), la tenue portée. */
  heroLook() {
    const beauty = lookOf(currentBeauty(this.save, this.content.beauty), this.content.beauty);
    const outfit = this.outfit(this.save.outfit)?.look || {};
    return { ...this.content.characters.nima?.look, ...beauty, ...outfit, extras: { ...beauty.extras, ...(outfit.extras || {}) } };
  },

  /* ---------- Sa marque ---------- */

  /* On peut créer sa marque dès que l'histoire le propose (et la modifier ensuite). */
  brandUnlocked() {
    return !!this.save.brand || this.step()?.goal.type === "brand";
  },

  async setBrand(brand) {
    this.update((s) => setBrand(s, brand));
    this.syncCity();
    await this.notify({ type: "state" });
  },

  /* ---------- Succès ---------- */

  achievementCtx() {
    return { story: this.content.story, friends: this.content.friends, beauty: this.content.beauty, rankId: this.rank().rank.id };
  },

  /* Débloque les succès atteints : un message discret, et la récompense tout de suite. */
  checkAchievements() {
    if (!this.save || this.checkingAchievements) return;
    this.checkingAchievements = true;
    try {
      for (let guard = 0; guard < 10; guard++) {
        const done = newlyDone(this.content.achievements, this.save, this.achievementCtx());
        if (!done.length) break;
        for (const a of done) {
          this.update((s) => applyReward(claim(s, a.id), a.reward));
          const gift = [a.reward.coins ? `💰 +${a.reward.coins}` : "", a.reward.sparkles ? `💎 +${a.reward.sparkles}` : ""].filter(Boolean).join(" ");
          toast(`🏆 Succès : ${a.title} ${gift}`);
        }
      }
    } finally {
      this.checkingAchievements = false;
    }
  },

  cityState() {
    const goal = this.step()?.goal;
    return {
      rankId: this.rank().rank.id, target: this.targetPlace(), pos: this.save.pos, look: this.heroLook(),
      talkTarget: goal?.type === "talk" ? goal.who : null,
      targetLandmark: goal?.type === "reach" ? goal.landmark : null,
      // une fois la marque créée, l'Atelier porte son nom ; une clé signale les résidences où elle a un logement
      placeLabels: {
        ...(this.save.brand ? { atelier: `${this.save.brand.emblem} ${this.save.brand.name}` } : {}),
        ...Object.fromEntries(this.content.estate.buildings
          .filter((b) => b.units.some((u) => this.save.estate?.units?.[u.id]))
          .map((b) => [b.place, `🔑 ${b.name}`])),
      },
      found: this.save.explore.found,
      pickups: pickupsLeft(this.save, this.pickupSpots(), dayKey()),
    };
  },

  async startCity() {
    this.phaser.scene.stop("title");
    if (this.use3d) {
      try {
        this.city3d ??= new City3D(document.querySelector("#city3d"), document.querySelector("#city-labels"));
        await this.city3d.start(this.content.city, this.bridge, this.cityState(), this.content.characters);
        this.phaser.loop.sleep(); // l'écran titre (Phaser) se repose pendant qu'on est en ville
        document.querySelector("#game").hidden = true;
        return;
      } catch (err) {
        console.error("[ville 3D] indisponible, retour à la ville en 2D :", err);
        this.use3d = false;
        this.city3d?.stop();
      }
    }
    this.phaser.scene.start("city", { city: this.content.city, bridge: this.bridge, state: this.cityState() });
  },

  startTitle() {
    this.city3d?.stop();
    document.querySelector("#game").hidden = false;
    this.phaser.loop.wake();
    this.phaser.scene.stop("city");
    if (!this.phaser.scene.isActive("title")) this.phaser.scene.start("title");
  },

  pauseCity() {
    if (this.use3d) this.city3d?.pause();
    else if (this.phaser.scene.isActive("city")) this.phaser.scene.pause("city");
  },

  resumeCity() {
    if (this.use3d) this.city3d?.resume();
    else if (this.phaser.scene.isPaused("city")) this.phaser.scene.resume("city");
    this.syncCity();
  },

  syncCity() {
    if (this.use3d) {
      if (this.city3d?.built) this.city3d.refresh(this.cityState());
    } else {
      this.phaser?.scene.getScene("city")?.refresh?.(this.cityState());
    }
  },

  /* ---------- Récompenses et grades ---------- */

  /* Donne une récompense { coins, sparkles, xp }. Affiche la promotion s'il y en a une. */
  async give(reward) {
    if (!reward) return;
    const before = this.rank().rank.id;
    this.update((s) => applyReward(s, reward));
    const now = this.rank();
    if (now.rank.id <= before) return;
    const bonus = this.content.career.rankUpBonus;
    this.update((s) => applyReward(s, bonus));
    this.syncCity();
    const unlocked = this.content.city.places.filter((p) => p.minRank > before && p.minRank <= now.rank.id && !p.soon);
    await showModal({
      className: "is-win",
      emoji: "🌟",
      title: "Promotion !",
      html: `<p>Tu deviens <b>${now.rank.title}</b>.</p>
        <div class="reward-row"><span class="chip">💰 +${bonus.coins}</span><span class="chip">💎 +${bonus.sparkles}</span></div>
        ${unlocked.length ? `<p>Nouveau lieu ouvert : <b>${unlocked.map((p) => `${p.emoji} ${p.name}`).join(", ")}</b></p>` : ""}`,
      buttons: [{ label: "Trop bien !", value: true, primary: true }],
    });
    await this.notify({ type: "rank" });
  },

  /* ---------- Histoire ---------- */

  dialogue(id) {
    const lines = this.content.story.dialogues[id] || this.content.friends.dialogues[id];
    if (!lines) return Promise.resolve();
    return playDialogue(fillBrand(lines, this.save.brand?.name || "ta marque"), this.content.characters, this.save.player.name);
  },

  async playIntroIfNeeded() {
    const step = this.step();
    if (this.save.story.introSeen) return;
    this.update(markIntroSeen);
    if (step?.intro) await this.dialogue(step.intro);
  },

  /* ---------- Exploration de la ville ---------- */

  /* Emplacements de trésors que l'on peut vraiment atteindre (calculés une fois). */
  pickupSpots() {
    this.spots ??= validPickups(this.content.city, buildGrid(this.content.city));
    return this.spots;
  },

  /* L'héroïne passe sur un trésor. */
  pickup(pk) {
    const day = dayKey();
    const e = this.save.explore;
    if (e.day === day && e.picked.includes(pk.id)) return; // déjà ramassé
    this.update((s) => collect(s, pk.id, day));
    const reward = REWARDS[pk.kind] || REWARDS.coin;
    this.update((s) => applyReward(s, reward));
    const left = pickupsLeft(this.save, this.pickupSpots(), day).length;
    toast(`${reward.sparkles ? `💎 +${reward.sparkles}` : `💰 +${reward.coins}`}${left ? "" : " · Tous les trésors du jour sont ramassés ! ✨"}`);
    this.checkAchievements();
    this.notify({ type: "state" }).catch((e) => console.error(e)); // l'histoire demande parfois d'en ramasser
  },

  /* L'héroïne arrive près d'un monument : découverte si c'est la première fois, puis l'histoire. */
  async near(item) {
    await this.discover(item);
    await this.notify({ type: "near", landmark: item.id });
  },

  /* L'héroïne s'approche d'un monument pour la première fois. */
  async discover(item) {
    if (isFound(this.save, item.id) || this.discovering) return;
    this.discovering = true;
    try {
      this.city3d?.releaseStick?.();
      this.update((s) => discover(s, item.id));
      this.syncCity();
      const total = this.content.city.landmarks.length;
      const count = this.save.explore.found.length;
      await showReward({ emoji: item.emoji, title: `Découvert : ${item.name}`, text: `${item.text} (${count} / ${total} lieux découverts)`, reward: REWARDS.landmark });
      await this.give(REWARDS.landmark);
      if (count === total) {
        await showReward({ emoji: "🗺️", title: "Grande exploratrice !", text: "Tu connais Nini City par cœur : tous les lieux sont découverts.", reward: REWARDS.allLandmarks });
        await this.give(REWARDS.allLandmarks);
      }
      this.checkAchievements();
    } finally {
      this.discovering = false;
    }
  },

  /* ---------- Relations avec les habitants ---------- */

  /* Où en est-on avec quelqu'un : { pts, level, next, ratio, title } */
  friend(id) {
    const f = this.content.friends;
    const state = progress(this.save, id, f.levels);
    return { ...state, title: f.people[id].titles[state.level] };
  },

  /* Joue la scène et donne le cadeau de chaque palier franchi depuis « before ». */
  async friendLevelUps(id, before) {
    const f = this.content.friends;
    const person = f.people[id];
    const who = this.content.characters[id];
    const now = levelFor(affinity(this.save, id), f.levels);
    for (let level = before + 1; level <= now; level++) {
      const scene = person.scenes[level];
      if (scene?.dialogue) await this.dialogue(scene.dialogue);
      await showReward({ emoji: "💗", title: `${who.name} : ${person.titles[level]}`, text: "Votre relation grandit !", reward: scene?.reward });
      await this.give(scene?.reward);
    }
  },

  /* Ajoute de l'affinité avec quelqu'un (mission réussie pour cette personne, par exemple). */
  async befriend(id, n = 1) {
    const f = this.content.friends;
    if (!f.people[id]) return;
    const before = levelFor(affinity(this.save, id), f.levels);
    this.update((s) => addAffinity(s, id, n));
    toast(`💗 +${n} avec ${this.content.characters[id].name}`);
    await this.friendLevelUps(id, before);
  },

  /* On discute avec un habitant en ville. Renvoie ce qu'il dit dans sa bulle ;
     l'affinité, les scènes et l'histoire suivent juste après. */
  talk(id) {
    const who = this.content.characters[id];
    const f = this.content.friends;
    const goal = this.step()?.goal;
    const wanted = goal?.type === "talk" && goal.who === id;
    const lines = who.lines?.length ? who.lines : ["Coucou !"];
    const line = wanted ? "Ah, {name}, justement ! Il faut que je te parle…" : lines[Math.floor(Math.random() * lines.length)];
    if (f.people[id] && !this.talking) {
      this.talking = true;
      const before = levelFor(affinity(this.save, id), f.levels);
      const today = dayKey();
      const gained = !chattedToday(this.save, id, today);
      if (gained) {
        this.update((s) => chat(s, id, today).save);
        toast(`💗 +1 avec ${who.name}`);
      }
      (async () => {
        await new Promise((resolve) => setTimeout(resolve, 1100)); // le temps de lire la bulle
        await this.friendLevelUps(id, before);
        await this.notify({ type: "talk", who: id });
      })().catch((err) => console.error(err)).finally(() => { this.talking = false; });
    }
    return fillName(line, this.save.player.name);
  },

  /* Signale un événement du jeu ; fait avancer l'histoire si l'objectif est atteint.
     event : { type: "visit" | "minigame" | "mission" | "deliver" | "buy" | "rank" | "talk", … } */
  async notify(event) {
    let current = event;
    for (let guard = 0; guard < 20; guard++) {
      const homes = Object.fromEntries(Object.entries(this.content.friends.people).map(([id, f]) => [id, f.home]));
      const ctx = { save: this.save, outfits: this.content.outfits, rankId: this.rank().rank.id, homes };
      const step = completedStep(this.save, this.content.story, current, ctx);
      if (!step) break;
      this.city3d?.releaseStick?.(); // une fenêtre va s'ouvrir : elle s'arrête de marcher
      this.update(advance);
      this.syncCity();
      if (step.outro) await this.dialogue(step.outro);
      await showReward({ emoji: "🎯", title: "Objectif atteint !", text: step.label, reward: step.reward });
      await this.give(step.reward);
      current = { type: "state" }; // l'objectif suivant est peut-être déjà rempli
    }
    this.syncCity();
    this.checkAchievements();
  },
};
