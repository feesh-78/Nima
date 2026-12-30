/* =======================================================================
   Démarrage de Nini City.
   ======================================================================= */

import "./ui/toast.js";
import { game } from "./game.js";
import { initApp } from "./ui/app.js";
import { initPwa } from "./ui/pwa.js";
import { GAME_VERSION } from "./version.js";

game.startPhaser();
window.niniCity = game; // accès pratique pour les tests et le dépannage

document.querySelectorAll("[data-version]").forEach((el) => { el.textContent = `v${GAME_VERSION}`; });

initPwa();
initApp();

// Empêche le zoom par pincement de Safari (iOS ignore user-scalable=no).
document.addEventListener("gesturestart", (e) => e.preventDefault());
