/* =======================================================================
   Le chef d'orchestre du jeu : contenu (data/), partie en cours,
   récompenses, grades, histoire, et lien avec la ville (3D avec Three.js,
   ou 2D avec Phaser en secours).
   ======================================================================= */

/* global Phaser */

import { saveManager } from "./systems/save-manager.js";
import { applyReward } from "./systems/save-format.js";
import { rankFor } from "./systems/career.js";
import { currentStep, completedStep, advance, markIntroSeen } from "./systems/story.js";
import { playDialogue, showModal, showReward } from "./ui/overlays.js";
import { TitleScene } from "./scenes/TitleScene.js";
import { CityScene } from "./scenes/CityScene.js";
import { City3D } from "./scenes/City3D.js";

const FILES = ["outfits", "characters", "career", "city", "missions", "minigames", "story", "home"];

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
    return null;
  },

  /* ---------- Ville ---------- */

  /* La ville est en 3D (Three.js). Si le téléphone ne sait pas l'afficher,
     on revient à la ville en 2D (Phaser). */
  city3d: null,
  use3d: City3D.supported(),

  /* Apparence 3D de l'héroïne : sa base (peau, cheveux) + la tenue portée. */
  heroLook() {
    return { ...this.content.characters.nima?.look, ...this.outfit(this.save.outfit)?.look };
  },

  cityState() {
    return { rankId: this.rank().rank.id, target: this.targetPlace(), pos: this.save.pos, look: this.heroLook() };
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
    const lines = this.content.story.dialogues[id];
    if (!lines) return Promise.resolve();
    return playDialogue(lines, this.content.characters, this.save.player.name);
  },

  async playIntroIfNeeded() {
    const step = this.step();
    if (this.save.story.introSeen) return;
    this.update(markIntroSeen);
    if (step?.intro) await this.dialogue(step.intro);
  },

  /* Signale un événement du jeu ; fait avancer l'histoire si l'objectif est atteint.
     event : { type: "visit" | "minigame" | "mission" | "deliver" | "buy" | "rank", … } */
  async notify(event) {
    let current = event;
    for (let guard = 0; guard < 20; guard++) {
      const ctx = { save: this.save, outfits: this.content.outfits, rankId: this.rank().rank.id };
      const step = completedStep(this.save, this.content.story, current, ctx);
      if (!step) break;
      this.update(advance);
      this.syncCity();
      if (step.outro) await this.dialogue(step.outro);
      await showReward({ emoji: "🎯", title: "Objectif atteint !", text: step.label, reward: step.reward });
      await this.give(step.reward);
      current = { type: "state" }; // l'objectif suivant est peut-être déjà rempli
    }
    this.syncCity();
  },
};
