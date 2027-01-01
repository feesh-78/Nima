/* =======================================================================
   Service worker de Nini City : garde le jeu sur le téléphone pour
   qu'il fonctionne sans connexion.

   ⚠️ À CHAQUE MODIFICATION DU JEU :
     1) augmenter VERSION (et GAME_VERSION dans js/version.js, identique),
     2) ajouter tout nouveau fichier dans PRECACHE.
   Les tests vérifient ces deux points.
   ======================================================================= */

const VERSION = "1.7.2";
const CACHE = `nini-city-${VERSION}`;
const RUNTIME = "nini-city-runtime";

const PRECACHE = [
  "./",
  "assets/characters/colette.webp",
  "assets/characters/ines.webp",
  "assets/characters/nima.webp",
  "assets/characters/sacha.webp",
  "assets/characters/victoire.webp",
  "assets/city/agence.webp",
  "assets/city/appart.webp",
  "assets/city/atelier.webp",
  "assets/city/banc.webp",
  "assets/city/boutique.webp",
  "assets/city/cafe.webp",
  "assets/city/defile.webp",
  "assets/city/fontaine.webp",
  "assets/city/friperie.webp",
  "assets/city/luxe.webp",
  "assets/city/nima-mini.webp",
  "assets/city/palmier.webp",
  "assets/city/studio.webp",
  "assets/city/voiture.webp",
  "assets/home/bibliotheque.webp",
  "assets/home/bureau.webp",
  "assets/home/canape.webp",
  "assets/home/coiffeuse.webp",
  "assets/home/fauteuil-oeuf.webp",
  "assets/home/frigo.webp",
  "assets/home/lampadaire.webp",
  "assets/home/lit.webp",
  "assets/home/mannequin.webp",
  "assets/home/miroir.webp",
  "assets/home/neon-coeur.webp",
  "assets/home/plante.webp",
  "assets/home/portant.webp",
  "assets/home/pouf.webp",
  "assets/home/table-basse.webp",
  "assets/home/tapis-coeur.webp",
  "assets/home/tapis-zebre.webp",
  "assets/home/tele.webp",
  "assets/icons/icon-180.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/outfits/basique-menthe.webp",
  "assets/outfits/basique-noir.webp",
  "assets/outfits/basique-rose.webp",
  "assets/outfits/basique.webp",
  "assets/outfits/classe-lilas.webp",
  "assets/outfits/classe-rose.webp",
  "assets/outfits/classe-rouge.webp",
  "assets/outfits/classe.webp",
  "assets/outfits/preppy-bleu.webp",
  "assets/outfits/preppy-lilas.webp",
  "assets/outfits/preppy-rose.webp",
  "assets/outfits/preppy.webp",
  "assets/outfits/rock-rouge.webp",
  "assets/outfits/signature-ivoire.webp",
  "assets/outfits/signature-or.webp",
  "assets/outfits/soiree-bordeaux.webp",
  "assets/outfits/soiree-emeraude.webp",
  "assets/outfits/soiree-nuit.webp",
  "assets/outfits/soiree-rose.webp",
  "assets/outfits/soiree.webp",
  "css/game.css",
  "data/achievements.json",
  "data/beauty.json",
  "data/brand.json",
  "data/career.json",
  "data/characters.json",
  "data/city.json",
  "data/cloud.json",
  "data/estate.json",
  "data/friends.json",
  "data/home.json",
  "data/minigames.json",
  "data/missions.json",
  "data/outfits.json",
  "data/story.json",
  "index.html",
  "js/game.js",
  "js/main.js",
  "js/scenes/City3D.js",
  "js/scenes/CityScene.js",
  "js/scenes/TitleScene.js",
  "js/scenes/buildings3d.js",
  "js/scenes/character3d.js",
  "js/scenes/kit3d.js",
  "js/systems/achievements.js",
  "js/systems/beauty.js",
  "js/systems/brand.js",
  "js/systems/career.js",
  "js/systems/clients.js",
  "js/systems/cloud.js",
  "js/systems/content.js",
  "js/systems/duel.js",
  "js/systems/estate.js",
  "js/systems/explore.js",
  "js/systems/friends.js",
  "js/systems/home.js",
  "js/systems/match3.js",
  "js/systems/merge.js",
  "js/systems/pathfinding.js",
  "js/systems/rewards.js",
  "js/systems/save-format.js",
  "js/systems/save-manager.js",
  "js/systems/storage.js",
  "js/systems/story.js",
  "js/systems/style.js",
  "js/ui/app.js",
  "js/ui/brand.js",
  "js/ui/cloud-sync.js",
  "js/ui/dom.js",
  "js/ui/games/clients.js",
  "js/ui/games/common.js",
  "js/ui/games/duel.js",
  "js/ui/games/match3.js",
  "js/ui/games/memory.js",
  "js/ui/games/rush.js",
  "js/ui/games/shooting.js",
  "js/ui/overlays.js",
  "js/ui/places/agency.js",
  "js/ui/places/atelier.js",
  "js/ui/places/cafe.js",
  "js/ui/places/deco.js",
  "js/ui/places/defile.js",
  "js/ui/places/estate.js",
  "js/ui/places/home.js",
  "js/ui/places/salon.js",
  "js/ui/places/shop.js",
  "js/ui/places/studio.js",
  "js/ui/plan.js",
  "js/ui/pwa.js",
  "js/ui/screens.js",
  "js/ui/toast.js",
  "js/version.js",
  "manifest.webmanifest",
  "vendor/phaser-3.90.0.min.js",
  "vendor/three-0.160.0.module.min.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

// Le jeu demande la mise à jour (tout seul sur l'écran d'accueil, ou quand on touche « Mettre à jour »).
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Fichiers du jeu : d'abord la copie sur le téléphone (rapide, hors ligne).
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((hit) => {
        if (hit) return hit;
        if (request.mode === "navigate") {
          return fetch(request).catch(() => caches.match("index.html"));
        }
        return fetch(request);
      }),
    );
    return;
  }

  // Polices Google : copie locale, rafraîchie en arrière-plan.
  if (url.hostname.endsWith("googleapis.com") || url.hostname.endsWith("gstatic.com")) {
    event.respondWith(
      caches.open(RUNTIME).then(async (cache) => {
        const hit = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok || res.type === "opaque") cache.put(request, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || network;
      }),
    );
  }
});
