/* Petites aides pour manipuler la page. */

import { showError } from "./toast.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function showScreen(id) {
  $$(".screen").forEach((el) => el.classList.toggle("is-active", el.id === id));
}

export function activeScreen() {
  return $(".screen.is-active")?.id || null;
}

/* Branche une action sur un élément : bouton désactivé pendant l'action,
   et message visible en cas de problème (jamais de bouton « qui ne fait rien »). */
export function on(target, event, action) {
  const el = typeof target === "string" ? $(target) : target;
  el.addEventListener(event, async (e) => {
    if (event === "submit") e.preventDefault();
    const btn = el.tagName === "FORM" ? el.querySelector("[type=submit]") : el;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await action(e);
    } catch (err) {
      showError(err);
    } finally {
      btn.disabled = false;
    }
  });
}

/* Écoute les clics sur des éléments créés dynamiquement (data-action="…"). */
export function delegate(root, actions) {
  root.addEventListener("click", async (e) => {
    const target = e.target.closest("[data-action]");
    if (!target || !root.contains(target) || target.disabled) return;
    const action = actions[target.dataset.action];
    if (!action) return;
    try {
      await action(target, e);
    } catch (err) {
      showError(err);
    }
  });
}

export function buzz(ms = 12) {
  navigator.vibrate?.(ms);
}

export function stars(n, max = 3) {
  return "★".repeat(n) + "☆".repeat(Math.max(0, max - n));
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
