/* La déco de l'appartement : on achète des meubles, on les pose dans la
   pièce, on les déplace au doigt, on les retourne ou on les range. */

import { game } from "../../game.js";
import * as homeSys from "../../systems/home.js";
import { spendCoins } from "../../systems/save-format.js";
import { buzz, escapeHtml } from "../dom.js";
import { toast } from "../toast.js";

const CELL_H = 0.8; // hauteur d'une case par rapport à sa largeur (vue légèrement plongeante)
const WALL_H = 1.5; // hauteur du mur, en largeurs de case

/* options (pour décorer un autre logement que « chez toi », voir places/estate.js) :
     cfg    : réglages de la pièce (taille, catalogue)
     read   : () => déco enregistrée ; write : (déco) => l'enregistre
     title  : titre de l'écran ; status : (déco) => texte affiché au-dessus de la pièce */
export function openDeco(view, onBack, options = {}) {
  const cfg = options.cfg || game.content.home;
  const read = options.read || (() => game.save.home);
  const write = options.write || ((next) => game.update((s) => ({ ...s, home: next })));
  let home = homeSys.isValidHome(read(), cfg) ? read() : homeSys.createHome(cfg);
  let selected = -1;
  let tab = "stock";
  let drag = null;

  const def = (id) => homeSys.furnitureDef(cfg, id);
  const commit = (next) => {
    home = next;
    write(home);
    renderStatus();
  };

  view.setTitle(options.title || "🛋️ Ma déco");
  view.setBack(onBack);
  view.body.classList.remove("place-body--scroll");
  const root = document.createElement("div");
  root.className = "game-root deco";
  view.body.replaceChildren(root);
  root.innerHTML = `
    <div class="deco-status" id="deco-status" hidden></div>
    <div class="fit-area"><div class="room" id="room"></div></div>
    <div class="deco-tools" id="deco-tools"></div>
    <div class="deco-tabs">
      <button class="tab" data-tab="stock">Mes meubles</button>
      <button class="tab" data-tab="shop">Catalogue</button>
      <button class="tab" data-tab="style">Murs & sol</button>
    </div>
    <div class="deco-tray" id="deco-tray"></div>`;

  const room = root.querySelector("#room");
  const tools = root.querySelector("#deco-tools");
  const tray = root.querySelector("#deco-tray");
  const statusEl = root.querySelector("#deco-status");
  function renderStatus() {
    if (!options.status) return;
    statusEl.hidden = false;
    statusEl.innerHTML = options.status(home);
  }
  const { cols, rows } = cfg.room;
  const totalH = WALL_H + rows * CELL_H; // hauteur de la pièce, en largeurs de case
  room.style.aspectRatio = `${cols} / ${totalH}`;

  /* Position d'un meuble, en pourcentage de la pièce (ancré en bas au centre de sa zone). */
  function place(el, item, x, y) {
    el.style.left = `${((x + item.w / 2) / cols) * 100}%`;
    el.style.top = `${((WALL_H + (y + item.h) * CELL_H) / totalH) * 100}%`;
    el.style.zIndex = item.flat ? 1 : 10 + (y + item.h) * 10;
  }

  function renderRoom() {
    const wall = cfg.walls.find((w) => w.id === home.wall) || cfg.walls[0];
    const floor = cfg.floors.find((f) => f.id === home.floor) || cfg.floors[0];
    room.style.setProperty("--wall", wall.color);
    room.style.setProperty("--trim", wall.trim);
    room.style.setProperty("--floor", floor.color);
    room.style.setProperty("--floor-alt", floor.alt);
    room.style.setProperty("--wall-h", `${(WALL_H / totalH) * 100}%`);
    room.style.setProperty("--cell-w", `${100 / cols}%`);
    room.style.setProperty("--cell-h", `${(CELL_H / (rows * CELL_H)) * 100}%`);
    room.innerHTML = `
      <div class="room-wall"><span class="room-window"></span></div>
      <div class="room-floor"></div>
      ${home.placed.map((p, i) => {
        const item = def(p.item);
        return `<img class="room-item${i === selected ? " is-selected" : ""}${p.flip ? " is-flip" : ""}" data-index="${i}"
          src="${item.image}" alt="${escapeHtml(item.name)}" draggable="false" style="width:${(item.size / cols) * 100}%" />`;
      }).join("")}`;
    room.querySelectorAll(".room-item").forEach((el) => {
      const p = home.placed[Number(el.dataset.index)];
      place(el, def(p.item), p.x, p.y);
    });
  }

  function renderTools() {
    const p = home.placed[selected];
    tools.innerHTML = p
      ? `<b>${escapeHtml(def(p.item).name)}</b>
         <button class="btn btn--small" data-tool="flip">↔️ Retourner</button>
         <button class="btn btn--small" data-tool="store">📦 Ranger</button>`
      : `<span>Touche un meuble pour le sélectionner, glisse-le pour le déplacer.</span>`;
  }

  function card(item, action, label, extra = "") {
    return `
      <button class="deco-card ${extra}" data-${action}="${item.id}">
        <span class="deco-card-img"><img src="${item.image}" alt="" /></span>
        <span class="deco-card-name">${escapeHtml(item.name)}</span>
        <span class="deco-card-action">${label}</span>
      </button>`;
  }

  function renderTray() {
    root.querySelectorAll("[data-tab]").forEach((el) => el.classList.toggle("is-active", el.dataset.tab === tab));
    const coins = game.save.wallet.coins;
    if (tab === "stock") {
      const items = homeSys.stored(home).map(def);
      tray.innerHTML = items.length
        ? items.map((it) => card(it, "put", "Poser")).join("")
        : `<p class="deco-empty">Tous tes meubles sont déjà dans la pièce. Passe au catalogue pour en acheter d'autres !</p>`;
    } else if (tab === "shop") {
      const items = cfg.furniture.filter((f) => !home.owned.includes(f.id));
      tray.innerHTML = items.length
        ? items.map((it) => card(it, "buy", `💰 ${it.price}`, coins >= it.price ? "" : "is-locked")).join("")
        : `<p class="deco-empty">Tu as tout acheté ! De nouveaux meubles arriveront bientôt. 💕</p>`;
    } else {
      const swatch = (kind, s, owned, current) => `
        <button class="deco-swatch${current ? " is-selected" : ""}" data-style="${kind}:${s.id}">
          <i style="background:${kind === "wall" ? s.color : `repeating-conic-gradient(${s.color} 0 25%, ${s.alt} 0 50%) 0 0 / 50% 50%`}"></i>
          <span>${escapeHtml(s.name)}</span>
          <small>${current ? "Choisi" : owned ? "Mettre" : `💰 ${s.price}`}</small>
        </button>`;
      tray.innerHTML =
        cfg.walls.map((w) => swatch("wall", w, home.walls.includes(w.id), home.wall === w.id)).join("") +
        cfg.floors.map((f) => swatch("floor", f, home.floors.includes(f.id), home.floor === f.id)).join("");
    }
  }

  function renderAll() {
    renderRoom();
    renderTools();
    renderTray();
  }

  /* ---------- Déplacement au doigt ---------- */

  function cellFromPointer(e, item) {
    const r = room.getBoundingClientRect();
    const cw = r.width / cols;
    const ch = cw * CELL_H;
    const floorTop = r.top + cw * WALL_H;
    const x = Math.round((e.clientX - r.left) / cw - item.w / 2);
    const y = Math.round((e.clientY - floorTop) / ch - item.h / 2);
    return {
      x: Math.max(0, Math.min(cols - item.w, x)),
      y: Math.max(0, Math.min(rows - item.h, y)),
    };
  }

  room.addEventListener("pointerdown", (e) => {
    const el = e.target.closest(".room-item");
    if (!el) {
      if (selected !== -1) { selected = -1; renderRoom(); renderTools(); }
      return;
    }
    const index = Number(el.dataset.index);
    selected = index;
    drag = { index, el, startX: e.clientX, startY: e.clientY, moved: false, cell: null, ok: true };
    room.setPointerCapture(e.pointerId);
    room.querySelectorAll(".room-item").forEach((n) => n.classList.toggle("is-selected", n === el));
    renderTools();
  });

  room.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 8) return;
    drag.moved = true;
    const p = home.placed[drag.index];
    const item = def(p.item);
    const cell = cellFromPointer(e, item);
    drag.cell = cell;
    drag.ok = homeSys.canPlace(home, cfg, p.item, cell.x, cell.y, drag.index);
    place(drag.el, item, cell.x, cell.y);
    drag.el.classList.add("is-dragging");
    drag.el.classList.toggle("is-blocked", !drag.ok);
  });

  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.moved && d.cell && d.ok) {
      commit(homeSys.moveItem(home, cfg, d.index, d.cell.x, d.cell.y).home);
      buzz(8);
    } else if (d.moved) {
      toast("Pas de place ici : il y a déjà un meuble.");
    }
    renderRoom();
  };
  room.addEventListener("pointerup", endDrag);
  room.addEventListener("pointercancel", endDrag);

  /* ---------- Boutons ---------- */

  tools.addEventListener("click", (e) => {
    const tool = e.target.closest("[data-tool]")?.dataset.tool;
    if (!tool || selected < 0) return;
    if (tool === "flip") commit(homeSys.flipItem(home, selected));
    if (tool === "store") {
      commit(homeSys.storeItem(home, selected));
      selected = -1;
      tab = "stock";
    }
    renderAll();
  });

  root.querySelector(".deco-tabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]")?.dataset.tab;
    if (!t) return;
    tab = t;
    renderTray();
  });

  function putInRoom(itemId) {
    const r = homeSys.placeItem(home, cfg, itemId);
    if (r.error === "full") {
      toast("La pièce est pleine : range un meuble pour faire de la place.");
      return false;
    }
    if (r.error) return false;
    commit(r.home);
    selected = r.index;
    return true;
  }

  tray.addEventListener("click", async (e) => {
    // (« data-place » est déjà utilisé par l'écran du lieu : ici c'est « data-put »)
    const placeBtn = e.target.closest("[data-put]");
    const buyBtn = e.target.closest("[data-buy]");
    const styleBtn = e.target.closest("[data-style]");
    if (placeBtn) {
      putInRoom(placeBtn.dataset.put);
      return renderAll();
    }
    if (buyBtn) {
      const item = def(buyBtn.dataset.buy);
      if (game.save.wallet.coins < item.price) {
        return toast(`Il te manque ${item.price - game.save.wallet.coins} pièces pour « ${item.name} ».`);
      }
      game.update((s) => spendCoins(s, item.price));
      commit(homeSys.addFurniture(home, item.id));
      buzz(25);
      const inRoom = putInRoom(item.id);
      tab = inRoom ? tab : "stock";
      renderAll();
      toast(`« ${item.name} » est à toi ! ⭐ +1`);
      await game.give({ xp: 1 }); // chaque meuble acheté rapporte une étoile de style
      view.refreshHud();
      return renderTray();
    }
    if (styleBtn) {
      const [kind, id] = styleBtn.dataset.style.split(":");
      const list = kind === "wall" ? cfg.walls : cfg.floors;
      const style = list.find((s) => s.id === id);
      const owned = (kind === "wall" ? home.walls : home.floors).includes(id);
      if (!owned) {
        if (game.save.wallet.coins < style.price) {
          return toast(`Il te manque ${style.price - game.save.wallet.coins} pièces pour « ${style.name} ».`);
        }
        game.update((s) => spendCoins(s, style.price));
        buzz(25);
      }
      commit(homeSys.applyStyle(home, kind, id));
      view.refreshHud();
      renderAll();
    }
  });

  if (!homeSys.isValidHome(read(), cfg)) commit(home);
  renderStatus();
  renderAll();
}
