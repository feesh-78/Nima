/* =======================================================================
   Synchronisation de la partie avec la sauvegarde en ligne.
   - Éteinte tant que data/cloud.json n'est pas rempli.
   - Au lancement : on garde la plus récente des deux parties (téléphone / serveur).
   - Pendant le jeu : envoi discret toutes les 25 secondes s'il y a du nouveau,
     et quand on quitte l'app. Hors connexion, rien ne bloque : ce sera
     envoyé la prochaine fois.
   Les règles sont dans js/systems/cloud.js.
   ======================================================================= */

import { saveManager } from "../systems/save-manager.js";
import { storage } from "../systems/storage.js";
import { migrateSave } from "../systems/save-format.js";
import { createCloud, isEnabled, newCode, normalizeCode, decide, stampOf } from "../systems/cloud.js";

const KEY = "nini-city:cloud-code";
const OLD_KEY = "nini-city:cloud-codes-old";
const MAX_OLD_CODES = 5;
const PUSH_EVERY_MS = 25_000;

const readCode = () => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};
const writeCode = (code) => {
  try { localStorage.setItem(KEY, code); } catch { /* rien */ }
};

/* Les codes des parties précédentes de ce téléphone restent notés (les 5 derniers) :
   une partie remplacée peut ainsi toujours être retrouvée en ligne. */
const readOldCodes = () => {
  try {
    const list = JSON.parse(localStorage.getItem(OLD_KEY) || "[]");
    return Array.isArray(list) ? list.filter((code) => normalizeCode(code) === code) : [];
  } catch { return []; }
};
const rememberCode = (code, current) => {
  if (!code || normalizeCode(code) !== code || code === current) return;
  try {
    const list = [code, ...readOldCodes().filter((c) => c !== code && c !== current)].slice(0, MAX_OLD_CODES);
    localStorage.setItem(OLD_KEY, JSON.stringify(list));
  } catch { /* rien */ }
};

export const cloudSync = {
  enabled: false,
  cloud: null,
  lastSync: null, // date du dernier échange réussi avec le serveur
  lastError: null,
  lastPushed: 0, // date de changement déjà envoyée
  busy: false,

  async init() {
    try {
      const res = await fetch("data/cloud.json");
      const cfg = res.ok ? await res.json() : null;
      this.enabled = isEnabled(cfg);
      if (this.enabled) this.cloud = createCloud(cfg);
    } catch {
      this.enabled = false;
    }
    if (!this.enabled) return;
    setInterval(() => this.push(), PUSH_EVERY_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.push({ keepalive: true });
    });
    addEventListener("online", () => this.push());
  },

  get code() {
    return readCode();
  },

  /* Codes des parties précédentes de ce téléphone, du plus récent au plus ancien. */
  get oldCodes() {
    return readOldCodes().filter((code) => code !== readCode());
  },

  ensureCode() {
    let code = readCode();
    if (!normalizeCode(code)) {
      code = newCode();
      writeCode(code);
    }
    return code;
  },

  /* Nouvelle partie : elle reçoit son propre code, pour ne pas être écrasée par l'ancienne. */
  startFresh() {
    if (!this.enabled) return;
    const fresh = newCode();
    rememberCode(readCode(), fresh);
    writeCode(fresh);
    this.lastPushed = 0;
  },

  /* Envoie la partie si elle a changé depuis le dernier envoi. Ne lève jamais d'erreur. */
  async push(options) {
    const save = saveManager.save;
    if (!this.enabled || !save || this.busy || stampOf(save) === this.lastPushed) return false;
    if (navigator.onLine === false) return false;
    this.busy = true;
    try {
      await this.cloud.push(this.ensureCode(), save, options);
      this.lastPushed = stampOf(save);
      this.lastSync = Date.now();
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = err.message || String(err);
      return false;
    } finally {
      this.busy = false;
    }
  },

  /* Avant de reprendre une partie : si le serveur en a une plus avancée (jouée sur un
     autre téléphone), on la met à la place de celle du téléphone. local = la partie telle
     qu'elle est enregistrée sur le téléphone, avant toute modification.
     Renvoie "pulled", "pushed", "same", "offline" ou "off". */
  async reconcile(local, timeoutMs = 3000) {
    if (!this.enabled || !local) return "off";
    if (navigator.onLine === false) return "offline";
    const work = (async () => {
      const remote = await this.cloud.pull(this.ensureCode());
      const action = decide(local, remote);
      if (action === "pull") {
        const save = migrateSave(remote.data);
        await storage.pushBackup(local); // jamais de perte définitive
        await storage.writeCurrent(save);
        this.lastPushed = stampOf(save);
      }
      if (action === "same") this.lastPushed = stampOf(local);
      this.lastSync = Date.now();
      this.lastError = null;
      return action === "pull" ? "pulled" : action === "push" ? "pushed" : "same";
    })();
    const slow = new Promise((resolve) => setTimeout(() => resolve("offline"), timeoutMs));
    try {
      return await Promise.race([work, slow]);
    } catch (err) {
      this.lastError = err.message || String(err);
      return "offline";
    }
  },

  /* Retrouve une partie grâce à son code (nouveau téléphone, ou ancienne partie).
     La partie déjà présente sur le téléphone n'est jamais perdue : elle est mise en copie
     de secours, envoyée en ligne sous son propre code si possible, et ce code reste noté. */
  async restore(text) {
    const code = normalizeCode(text);
    if (!code) throw new Error("Ce code n'a pas la bonne forme (NINI-XXXX-XXXX-XXXX-XXXX)");
    const remote = await this.cloud.pull(code);
    if (!remote) throw new Error("Aucune partie trouvée avec ce code");
    const save = migrateSave(remote.data);
    const previous = await storage.loadCurrent();
    const currentCode = readCode();
    if (previous && code === currentCode && decide(previous, remote) !== "pull") {
      // c'est déjà la partie de ce téléphone, et elle est au moins aussi avancée : on la garde
      this.lastSync = Date.now();
      return migrateSave(previous);
    }
    if (previous) {
      await storage.pushBackup(previous);
      if (currentCode && code !== currentCode && normalizeCode(currentCode) === currentCode) {
        await this.cloud.push(currentCode, previous).catch(() => {}); // au mieux : la copie de secours existe déjà
      }
    }
    await storage.writeCurrent(save);
    rememberCode(currentCode, code);
    writeCode(code);
    this.lastPushed = stampOf(save);
    this.lastSync = Date.now();
    return save;
  },
};
