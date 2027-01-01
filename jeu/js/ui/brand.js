/* L'éditeur de marque : nom, emblème et couleur, avec un aperçu de l'étiquette. */

import { game } from "../game.js";
import { makeBrand, suggestions, brandColor, cleanBrandName, MAX_BRAND_NAME } from "../systems/brand.js";
import { $, $$, escapeHtml, buzz } from "./dom.js";
import { showModal } from "./overlays.js";
import { toast } from "./toast.js";

/* L'étiquette de la marque (utilisée aussi dans le profil). */
export function brandBadge(brand, cfg) {
  return `<span class="brand-badge" style="--brand:${brandColor(brand, cfg)}"><i>${brand.emblem}</i>${escapeHtml(brand.name)}</span>`;
}

export async function showBrandEditor() {
  const cfg = game.content.brand;
  const player = game.save.player.name;
  const existing = game.save.brand;
  let draft = makeBrand(cfg, existing || {}, player);
  const ideas = suggestions(cfg, player);

  const done = showModal({
    className: "is-sheet",
    title: existing ? "Ma marque" : "Crée ta marque",
    html: `
      <p class="modal-sub">Ton nom sur l'étiquette : choisis-le bien… tu pourras toujours le changer ici.</p>
      <div class="brand-preview" id="brand-preview"></div>
      <label class="brand-label" for="brand-name">Le nom</label>
      <input class="brand-input" id="brand-name" type="text" maxlength="${MAX_BRAND_NAME}" autocomplete="off" autocapitalize="words" spellcheck="false" value="${escapeHtml(draft.name)}" />
      <div class="brand-ideas">${ideas.map((s) => `<button type="button" class="brand-idea" data-idea="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("")}</div>
      <span class="brand-label">L'emblème</span>
      <div class="brand-grid" id="brand-emblems">${cfg.emblems.map((e) => `<button type="button" class="brand-pick" data-emblem="${e}">${e}</button>`).join("")}</div>
      <span class="brand-label">La couleur</span>
      <div class="brand-grid" id="brand-colors">${cfg.colors.map((c) => `<button type="button" class="brand-pick brand-pick--color" data-color="${c.id}" style="background:${c.hex}" aria-label="${escapeHtml(c.name)}"></button>`).join("")}</div>`,
    buttons: existing
      ? [{ label: "Enregistrer", value: "ok", primary: true }, { label: "Annuler", value: null }]
      : [{ label: "Lancer ma marque ✨", value: "ok", primary: true }],
  });

  const input = $("#brand-name");
  const refresh = () => {
    const shown = { ...draft, name: cleanBrandName(input.value) || "…" };
    $("#brand-preview").innerHTML = brandBadge(shown, cfg);
    $$("#brand-emblems [data-emblem]").forEach((b) => b.classList.toggle("is-on", b.dataset.emblem === draft.emblem));
    $$("#brand-colors [data-color]").forEach((b) => b.classList.toggle("is-on", b.dataset.color === draft.color));
  };
  input.addEventListener("input", refresh);
  $("#modal-card").addEventListener("click", (e) => {
    const idea = e.target.closest("[data-idea]");
    const emblem = e.target.closest("[data-emblem]");
    const color = e.target.closest("[data-color]");
    if (idea) input.value = idea.dataset.idea;
    if (emblem) draft = { ...draft, emblem: emblem.dataset.emblem };
    if (color) draft = { ...draft, color: color.dataset.color };
    if (idea || emblem || color) {
      buzz(6);
      refresh();
    }
  });
  refresh();

  if ((await done) !== "ok") return false;
  const brand = makeBrand(cfg, { ...draft, name: input.value }, player);
  await game.setBrand(brand);
  toast(`${brand.emblem} ${brand.name} : ta marque est enregistrée !`);
  return true;
}
