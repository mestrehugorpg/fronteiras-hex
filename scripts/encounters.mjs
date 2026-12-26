import { parseEncounters } from "./model.mjs";
import { plainText } from "./text.mjs";
import { ROLES, typeInfo } from "./library.mjs";
import { CastEditor, openActor, pickActor } from "./cast.mjs";

const QUERY = "fronteiras-hex.encounter";
const { ApplicationV2, DialogV2 } = foundry.applications.api;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const make = (tag, className = "", text) => Object.assign(document.createElement(tag), { className }, text === undefined ? {} : { textContent: text });

/** Cria uma tabela do Foundry a partir de uma lista colada. Jogadores não a veem. */
export async function createTable(name, list) {
  const { rows, max } = parseEncounters(list);
  return foundry.documents.RollTable.implementation.create({
    name, formula: `1d${max}`, ownership: { default: 0 },
    results: rows.map(({ range, text }) => ({ type: "text", name: "", description: esc(text), range, weight: range[1] - range[0] + 1 }))
  });
}

export const tableName = uuid => {
  try { return fromUuidSync(uuid, { strict: false })?.name ?? null; } catch { return null; }
};

/** Os jogadores só recebem texto puro e a imagem do resultado, nunca HTML. */
export function registerEncounterQuery() {
  CONFIG.queries[QUERY] = data => {
    if (!Array.isArray(data?.results)) return false;
    const content = document.createElement("div");
    const box = make("div", "fh-encounter");
    for (const { text, img } of data.results.slice(0, 20)) box.append(resultRow(make("div", "", String(text ?? "").slice(0, 5000)), img));
    content.append(box);
    new DialogV2({
      window: { title: typeInfo(data.type).label, icon: `fa-solid ${typeInfo(data.type).icon}` }, position: { width: 420 }, content,
      buttons: [{ action: "ok", label: "Fechar", default: true }]
    }).render({ force: true });
    return true;
  };
}

function resultRow(body, img) {
  const row = make("div", "fh-result");
  if (typeof img === "string" && img) row.append(Object.assign(make("img"), { src: img, alt: "" }));
  row.append(body);
  return row;
}

/**
 * Sorteia e mostra só ao mestre, que decide o que fazer com o resultado.
 * @param {{ type: string, terrain: string }} context  Tipo da tabela e terreno do hex, para o elenco.
 */
export async function rollEncounter(uuid, place, context) {
  const table = await fromUuid(uuid).catch(() => null);
  if (!table) return void ui.notifications.warn("A tabela não existe mais neste mundo. Escolha outra ao editar a região ou os detalhes do hex.");
  const draw = await drawFrom(table, context.terrain);
  if (!draw) return;
  await EncounterView.current?.close({ animate: false });
  new EncounterView(table, place, context, draw).render({ force: true, position: besideCard() });
}

/** Ao lado do card fixo, para não cobrir os botões dele. Sem espaço dos dois lados, fica no centro. */
function besideCard() {
  const card = document.querySelector(".fh-pinned")?.getBoundingClientRect();
  const width = EncounterView.DEFAULT_OPTIONS.position.width, gap = 12;
  if (!card) return {};
  const top = Math.max(8, Math.min(card.top, window.innerHeight - 400));
  if (card.left >= width + gap) return { left: card.left - width - gap, top };
  if (window.innerWidth - card.right >= width + gap) return { left: card.right + gap, top };
  return {};
}

/**
 * Sorteia sem gastar o resultado. O texto é preparado uma vez só: um [[1d4]] não muda entre a tela e o chat.
 * Blocos secretos viram nota do mestre e nunca saem desta janela.
 */
async function drawFrom(table, terrain) {
  const { roll, results } = await table.roll();
  if (!results.length) return null;
  const items = [], cast = new Map();
  for (const result of results) {
    const html = make("div");
    html.innerHTML = await result.getHTML();
    for (const { dataset: { role } } of html.querySelectorAll(".fh-role")) {
      if (Object.hasOwn(ROLES, role) && !cast.has(role)) cast.set(role, pickActor(role, terrain));
    }
    const note = make("div", "fh-note");
    for (const secret of html.querySelectorAll("section.secret")) {
      note.append(...secret.childNodes);
      // O Foundry embrulha o bloco em <secret-block>, que dá erro se ficar vazio.
      (secret.closest("secret-block") ?? secret).remove();
    }
    items.push({ html, note, img: result.img || null });
  }
  return { roll, results, items, cast, used: false };
}

class EncounterView extends ApplicationV2 {
  static current = null;

  static DEFAULT_OPTIONS = {
    id: "fh-encounter",
    window: { title: "Encontro (só você vê)", icon: "fa-solid fa-dice-d20" },
    position: { width: 440, height: "auto" },
    actions: {
      chat: EncounterView.#onChat, screen: EncounterView.#onScreen, again: EncounterView.#onAgain,
      openActor: EncounterView.#onOpenActor, swap: EncounterView.#onSwap, cast: EncounterView.#onCast
    }
  };

  #busy = false;

  constructor(table, place, context, draw) {
    super({ window: { title: `${typeInfo(context.type).label} (só você vê)`, icon: `fa-solid ${typeInfo(context.type).icon}` } });
    Object.assign(this, { table, place, context, draw });
    EncounterView.current = this;
  }

  async _renderHTML() {
    const box = make("div", "fh-encounter");
    box.append(make("p", "fh-encounter-from", `${this.place} · ${this.table.name} · dado: ${this.draw.roll.total}`));
    for (const { html, note, img } of this.draw.items) {
      box.append(resultRow(html.cloneNode(true), img));
      if (note.textContent.trim()) box.append(note.cloneNode(true));
    }
    if (this.draw.cast.size) box.append(this.#castList());
    const footer = make("footer");
    for (const [action, icon, label] of [["chat", "fa-comment", "Enviar ao chat"], ["screen", "fa-display", "Mostrar na tela de todos"], ["again", "fa-dice-d20", "Sortear de novo"]]) {
      const button = Object.assign(make("button"), { type: "button" });
      button.dataset.action = action;
      button.append(make("i", `fa-solid ${icon}`), ` ${label}`);
      footer.append(button);
    }
    box.append(footer);
    return box;
  }

  /** Quem faz cada papel citado no resultado. */
  #castList() {
    const list = make("ul", "fh-cast-list");
    const button = (action, role, icon, label, hint) => {
      const element = Object.assign(make("button"), { type: "button", title: hint });
      Object.assign(element.dataset, { action, role });
      element.append(make("i", `fa-solid ${icon}`), ...(label ? [` ${label}`] : []));
      if (!label) element.setAttribute("aria-label", hint);
      return element;
    };
    for (const [role, actor] of this.draw.cast) {
      const row = make("li");
      row.append(make("span", "", ROLES[role]));
      if (actor) row.append(button("openActor", role, "fa-address-card", actor.name, "Abrir a ficha"));
      else row.append(button("cast", role, "fa-masks-theater", "Escolher no Elenco", "Nenhuma criatura faz este papel ainda"));
      if (actor && !actor.alone) row.append(button("swap", role, "fa-shuffle", "", "Trocar por outra do elenco"));
      list.append(row);
    }
    return list;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onClose(options) {
    super._onClose(options);
    if (EncounterView.current === this) EncounterView.current = null;
  }

  /** Um clique de cada vez, para não mandar duas mensagens. */
  async #once(work) {
    if (this.#busy) return;
    this.#busy = true;
    try { await work(); } finally { this.#busy = false; }
  }

  /** Tabela "sem reposição": o resultado só é gasto quando o mestre o usa. */
  async #spend(draw) {
    if (draw.used) return;
    draw.used = true;
    await this.table.draw({ roll: draw.roll, results: draw.results, displayChat: false });
  }

  static #onChat() {
    return this.#once(async () => {
      const content = make("div", "fh-encounter");
      for (const { html, img } of this.draw.items) content.append(resultRow(html.cloneNode(true), img));
      await foundry.documents.ChatMessage.implementation.create({ flavor: typeInfo(this.context.type).label, content: content.outerHTML, sound: CONFIG.sounds.dice });
      await this.#spend(this.draw);
    });
  }

  /** Fora do #once: quem não responde (aba em repouso) segura a espera, mas não os outros botões. */
  static async #onScreen() {
    const draw = this.draw;
    if (this.#busy || draw.showing) return;
    const users = game.users.filter(u => u.active && !u.isSelf);
    if (!users.length) return void ui.notifications.warn("Ninguém mais está conectado.");
    draw.showing = true;
    try {
      const results = draw.items.map(({ html, img }) => ({ text: plainText(html.innerHTML, false), img }));
      const replies = await Promise.allSettled(users.map(u => u.query(QUERY, { type: this.context.type, results }, { timeout: 5000 })));
      const seen = replies.filter(r => r.status === "fulfilled" && r.value === true).length;
      ui.notifications[seen === users.length ? "info" : "warn"](`Resultado mostrado para ${seen} de ${users.length} conectados.`);
      if (seen) await this.#spend(draw);
    } finally { draw.showing = false; }
  }

  static #onAgain() {
    return this.#once(async () => {
      const draw = await drawFrom(this.table, this.context.terrain);
      if (!draw) return;
      this.draw = draw;
      await this.render();
    });
  }

  static #onOpenActor(_event, target) {
    return openActor(this.draw.cast.get(target.dataset.role).uuid);
  }

  static #onSwap(_event, target) {
    const { role } = target.dataset;
    this.draw.cast.set(role, pickActor(role, this.context.terrain, this.draw.cast.get(role).uuid));
    return this.render();
  }

  static #onCast() {
    return CastEditor.open(this.context.terrain);
  }
}
