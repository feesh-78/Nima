/* =======================================================================
   Tout ce qui fait de Nini City une « vraie app » sur iPhone :
   - le service worker (fonctionnement hors connexion),
   - les mises à jour automatiques (bandeau seulement si une partie est en cours),
   - l'aide « Ajoute le jeu à ton écran d'accueil »,
   - l'indicateur hors ligne.
   ======================================================================= */

import { toast } from "./toast.js";

const $ = (sel) => document.querySelector(sel);
const A2HS_KEY = "nini-city:a2hs-vu";

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
}

function initServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const firstInstall = !navigator.serviceWorker.controller;

  navigator.serviceWorker.register("sw.js").then((reg) => {
    // Une nouvelle version s'installe toute seule : tout de suite si on est sur l'écran
    // d'accueil, sinon dès qu'on y revient ou qu'on quitte l'app (pour ne pas couper une partie).
    let pending = null;
    const apply = () => {
      const worker = pending;
      pending = null;
      worker?.postMessage("SKIP_WAITING");
    };
    const onTitle = () => $("#screen-title")?.classList.contains("is-active");
    const offerUpdate = (worker) => {
      pending = worker;
      if (onTitle()) {
        toast("Mise à jour de Nini City… ✨");
        apply();
        return;
      }
      $("#update-banner").hidden = false;
      $("#btn-update").onclick = apply;
    };
    setInterval(() => { if (pending && onTitle()) apply(); }, 2500);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && pending) setTimeout(apply, 600); // la partie est déjà enregistrée
    });
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state !== "installed") return;
        if (navigator.serviceWorker.controller) offerUpdate(worker);
        else if (firstInstall) toast("Nini City fonctionne maintenant sans connexion ✨");
      });
    });
    // Vérifie s'il y a une nouvelle version à chaque retour dans l'app.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }).catch((err) => console.warn("[pwa] service worker non enregistré :", err));

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (firstInstall || reloading) return;
    reloading = true;
    location.reload();
  });
}

function initInstallHint() {
  const sheet = $("#a2hs");
  const open = () => { sheet.hidden = false; };
  const close = () => {
    sheet.hidden = true;
    try { localStorage.setItem(A2HS_KEY, "1"); } catch { /* rien */ }
  };
  $("#btn-a2hs-close").addEventListener("click", close);

  if (isStandalone()) return;
  const link = $("#btn-install");
  link.hidden = false;
  link.addEventListener("click", open);

  let seen = false;
  try { seen = localStorage.getItem(A2HS_KEY) === "1"; } catch { /* rien */ }
  if (isIos() && !seen) setTimeout(open, 1200);
}

function initOnlineStatus() {
  const pill = $("#offline-pill");
  const update = () => { pill.hidden = navigator.onLine; };
  addEventListener("online", update);
  addEventListener("offline", update);
  update();
}

export function initPwa() {
  initServiceWorker();
  initInstallHint();
  initOnlineStatus();
}
