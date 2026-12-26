import { canSeeHex, emptyData, parseData, sameGrid } from "./model.mjs";
import { BorderLayer } from "./layer.mjs";
import { HexPanel } from "./panel.mjs";
import { ZoneEditor } from "./editor.mjs";
import { keyOf, offsetOf } from "./geometry.mjs";
import { registerEncounterQuery } from "./encounters.mjs";
import { registerCast } from "./cast.mjs";

export const ID = "fronteiras-hex";
const KINGMAKER = "fronteiras-stolen-lands";

export const store = {
  data: null,
  layer: null,
  panel: null,
  editor: null,
  hover: null,
  notes: new Map(),
  /** Textos gravados por este navegador que ainda vão voltar pelo servidor. */
  sent: new Set(),

  get active() {
    return !!this.layer;
  },

  get explorerActive() {
    return !!canvas.worldExplorer?.enabled;
  },

  get gridChanged() {
    return Object.keys(this.data.hexes).length > 0 && !this.matchesGrid(this.data.grid);
  },

  gridSignature() {
    const { sceneX, sceneY } = canvas.dimensions;
    return { type: canvas.grid.type, size: canvas.grid.size, x: sceneX, y: sceneY };
  },

  matchesGrid(grid) {
    return sameGrid(grid, this.gridSignature());
  },

  canSee(key) {
    return game.user.isGM ? canSeeHex(this.data, key, { isGM: true, explored: null }) : this.playersSee(key);
  },

  playersSee(key) {
    const explored = this.explorerActive ? !!canvas.worldExplorer.isRevealed({ offset: offsetOf(key) }) : null;
    return canSeeHex(this.data, key, { isGM: false, explored });
  },

  inScene(key) {
    const { x, y } = canvas.grid.getCenterPoint(offsetOf(key));
    return canvas.dimensions.rect.contains(x, y);
  },

  disk(key, radius) {
    return this.layer.geometry.disk(key, radius);
  },

  pathBetween(from, to) {
    return canvas.grid.getDirectPath([offsetOf(from), offsetOf(to)]).map(keyOf);
  },

  async save(data) {
    // Traço que terminou depois que as fronteiras saíram da cena: não há o que gravar.
    if (!data) return;
    const scene = canvas.scene;
    const json = JSON.stringify(data);
    this.data = data;
    this.redraw();
    this.editor?.render();
    if (json === scene.getFlag(ID, "data")) return;
    this.sent.add(json);
    try {
      await scene.setFlag(ID, "data", json);
    } catch (error) {
      this.sent.delete(json);
      ui.notifications.error("As fronteiras não foram salvas. Voltei à última versão gravada.");
      console.error(`${ID} |`, error);
      if (scene.id === canvas.scene?.id) attach();
    }
  },

  async remove() {
    await canvas.scene.unsetFlag(ID, "data");
  },

  redraw() {
    if (!this.active) return;
    this.layer.draw();
    if (this.editor || !game.settings.get(ID, "showPanel")) this.panel.unpin();
    else this.panel.refreshPinned();
    this.refreshHover();
  },

  refreshHover() {
    const key = this.hover?.key ?? null;
    const visible = key && this.data.hexes[key] && this.canSee(key);
    this.layer.highlight(visible ? key : this.panel.pinned);
    // Com um card fixo aberto, o rápido não aparece por cima; a região continua acendendo.
    if (visible && !this.panel.pinned && game.settings.get(ID, "showPanel")) this.panel.show(key, this.hover);
    else this.panel.hide();
  }
};

store.panel = new HexPanel(store);

/** Até a 1.0.3 um traço interrompido podia gravar "null"; essa cena conta como vazia e volta a abrir. */
const hasData = scene => {
  const json = scene?.getFlag(ID, "data");
  return typeof json === "string" && json !== "null";
};
const usedByKingmaker = scene =>
  !!game.modules.get(KINGMAKER)?.active && game.settings.get(KINGMAKER, "sceneId") === scene?.id;

/* ---------- Ligar e desligar na cena ---------- */

function detach() {
  store.editor?.retire();
  store.editor?.close();
  store.panel.hide();
  store.panel.unpin();
  if (store.layer && !store.layer.destroyed) store.layer.destroy({ children: true });
  store.layer = store.data = store.hover = null;
}

/** Lê os dados da cena atual e desenha. Sem dados válidos, fica desligado. */
function attach() {
  const scene = canvas.scene;
  if (!hasData(scene) || usedByKingmaker(scene)) return detach();
  if (!canvas.grid.isHexagonal) {
    if (game.user.isGM) ui.notifications.warn("Esta cena tem fronteiras, mas a grade não é hexagonal. Elas voltam quando a grade voltar a ser hexagonal.");
    return detach();
  }
  try {
    store.data = parseData(scene.getFlag(ID, "data"));
  } catch (error) {
    if (game.user.isGM) ui.notifications.error(`As fronteiras desta cena não puderam ser lidas: ${error.message}.`);
    return detach();
  }
  if (!store.active) {
    indexNotes();
    store.layer = canvas.interface.addChild(new BorderLayer(store, () => game.settings.get(ID, "showBorders")));
    if (game.user.isGM && store.gridChanged) {
      ui.notifications.warn("A grade mudou depois da pintura. As fronteiras podem estar fora do lugar.");
    }
  }
  store.redraw();
}

/** Botão do editor: abre ou fecha. Em cena ainda sem fronteiras, ativa antes de abrir. */
async function toggleEditor() {
  if (store.editor) return void store.editor.close();
  const scene = canvas.scene;
  const { DialogV2 } = foundry.applications.api;
  if (usedByKingmaker(scene)) {
    return void ui.notifications.warn("Esta cena já usa o módulo Fronteiras das Stolen Lands.");
  }
  if (!canvas.grid.isHexagonal) {
    const open = await DialogV2.confirm({
      window: { title: "Grade hexagonal necessária" },
      content: `<p>Na configuração da cena, aba Grade (Grid), escolha um tipo hexagonal e o tamanho do hex. Depois clique de novo em Editor de fronteiras.</p>
        <p>Trocar a grade pode desalinhar tokens e paredes que já estão na cena. Abrir a configuração?</p>`,
      rejectClose: false
    });
    if (open) scene.sheet.render(true);
    return;
  }
  if (!hasData(scene)) await scene.setFlag(ID, "data", JSON.stringify(emptyData(store.gridSignature())));
  else if (!store.active) attach();
  if (store.active && !store.editor) {
    new ZoneEditor(store).render({ force: true });
    store.redraw();
  }
}

function indexNotes() {
  store.notes.clear();
  for (const note of canvas.scene.notes) {
    if (!note.entry) continue;
    const key = keyOf(canvas.grid.getOffset({ x: note.x, y: note.y }));
    if (!store.notes.has(key)) store.notes.set(key, []);
    store.notes.get(key).push(note);
  }
}

/* ---------- Mouse ---------- */

function hexFromEvent(event) {
  const point = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  return keyOf(canvas.grid.getOffset(point));
}

function onPointerMove(event) {
  if (!store.active || !canvas.ready) return;
  if (event.target !== canvas.app.view) {
    if (store.hover) {
      store.hover = null;
      store.refreshHover();
    }
    return;
  }
  const key = hexFromEvent(event);
  const changed = key !== store.hover?.key;
  store.hover = { key, x: event.clientX, y: event.clientY };
  if (changed) store.refreshHover();
  else store.panel.move(store.hover);
  store.editor?.onHexMove(key);
}

/** Ficha, pin, porta ou outro objeto clicável sob o mouse: o clique é dele. */
function overObject(event) {
  const { x, y } = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
  const point = canvas.stage.worldTransform.apply({ x, y });
  let hit = canvas.app.renderer.events.rootBoundary.hitTest(point.x, point.y);
  for (; hit; hit = hit.parent) {
    if (hit instanceof foundry.canvas.placeables.PlaceableObject || hit instanceof foundry.canvas.containers.DoorControl) return true;
  }
  return false;
}

/** Clique simples no mapa, com a ferramenta de seleção: fixa o card do hex. */
let press = null;
function onMapPress(event) {
  press = null;
  if (event.button !== 0 || event.target !== canvas.app.view || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
  if (!canvas.tokens.active || game.activeTool !== "select" || overObject(event)) return;
  press = { x: event.clientX, y: event.clientY, time: event.timeStamp };
}

function onMapRelease(event) {
  const start = press;
  press = null;
  if (!start || !store.active || store.editor || event.target !== canvas.app.view) return;
  if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5 || event.timeStamp - start.time > 500) return;
  const key = hexFromEvent(event);
  if (key === store.panel.pinned || !store.data.hexes[key] || !store.canSee(key)) store.panel.unpin();
  else if (game.settings.get(ID, "showPanel")) store.panel.pin(key, { x: event.clientX, y: event.clientY });
  store.refreshHover();
}

function onKeyDown(event) {
  if (event.key !== "Escape" || !store.panel.pinned || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
  event.stopImmediatePropagation();
  event.preventDefault();
  store.panel.unpin();
  if (store.active) store.refreshHover();
}

function onPointerDown(event) {
  if (store.active && !store.editor && canvas.ready) return onMapPress(event);
  if (!store.active || !store.editor || event.button !== 0 || event.target !== canvas.app.view) return;
  event.stopImmediatePropagation();
  event.preventDefault();
  store.editor.onHexDown(hexFromEvent(event));
}

function onPointerUp(event) {
  store.editor?.onHexUp();
  if (event.type === "pointerup") onMapRelease(event);
  else press = null;
}

/* ---------- Ganchos ---------- */

Hooks.once("init", () => {
  registerEncounterQuery();
  registerCast();
  for (const key of ["showBorders", "showPanel"]) {
    game.settings.register(ID, key, {
      scope: "client", config: false, type: Boolean, default: true, onChange: () => store.redraw()
    });
  }
});

Hooks.once("ready", () => {
  // Captura na janela: o editor precisa agir antes da seleção padrão do canvas.
  window.addEventListener("pointermove", onPointerMove, true);
  window.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("pointerup", onPointerUp, true);
  window.addEventListener("pointercancel", onPointerUp, true);
  window.addEventListener("keydown", onKeyDown, true);
});

Hooks.on("canvasReady", attach);
Hooks.on("canvasTearDown", detach);

for (const hook of ["createNote", "updateNote", "deleteNote"]) {
  Hooks.on(hook, note => {
    if (!store.active || note.parent?.id !== canvas.scene?.id) return;
    indexNotes();
    store.refreshHover();
  });
}

Hooks.on("updateScene", (scene, changes) => {
  if (scene.id !== canvas.scene?.id || !canvas.ready || !changes.flags) return;
  // Exploração nova muda o que os jogadores podem ver.
  if (changes.flags["world-explorer"] && store.active) setTimeout(() => store.redraw(), 100);
  if (!Object.keys(changes.flags).some(key => key.includes(ID))) return;
  // Eco do que este navegador gravou: a tela já está atualizada, talvez até com um traço mais novo.
  if (store.sent.delete(scene.getFlag(ID, "data"))) return;
  const wasActive = store.active;
  attach();
  store.editor?.forgetHistory();
  store.editor?.render();
  if (store.active !== wasActive) ui.controls.render({ reset: true });
});

Hooks.on("getSceneControlButtons", controls => {
  const scene = canvas.scene;
  if (!scene || !controls.tokens) return;
  const tools = controls.tokens.tools;
  const order = Object.keys(tools).length;
  tools.fhEditor = {
    name: "fhEditor", title: "Editor de fronteiras", icon: "fa-solid fa-paint-roller",
    order: order + 2, button: true, visible: game.user.isGM, onChange: () => toggleEditor()
  };
  if (!hasData(scene) || !canvas.grid?.isHexagonal || usedByKingmaker(scene)) return;
  const toggle = (name, title, icon, setting, n) => {
    tools[name] = {
      name, title, icon, order: order + n, toggle: true, visible: true,
      active: game.settings.get(ID, setting),
      onChange: (_event, active) => game.settings.set(ID, setting, active)
    };
  };
  toggle("fhBorders", "Fronteiras", "fa-solid fa-draw-polygon", "showBorders", 0);
  toggle("fhPanel", "Painel do hex", "fa-solid fa-circle-info", "showPanel", 1);
});
