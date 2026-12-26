import { ICONS, pageOf, terrainIcons } from "./icons.mjs";
import { hexExtras } from "./model.mjs";
import { plainText } from "./text.mjs";
import { rollEncounter, tableName } from "./encounters.mjs";
import { GENERAL, libraryTable, typeInfo } from "./library.mjs";

const MAX_TEXT = 450;

/** Começo da página do diário, em texto simples. */
export function pageText(html, isGM) {
  const text = plainText(html, isGM);
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trimEnd()}…` : text;
}

/** Monta o conteúdo do painel; separado do DOM para ser testável. */
export function panelContent(store, key, isGM) {
  const { data } = store;
  const zone = data.zones[data.hexes[key]];
  if (!zone) return null;
  const detail = data.details[key] ?? {};
  const facts = Object.entries(data.fields).map(([id, label]) => [label, zone.values[id]]).filter(([, value]) => value);
  const terrain = facts.filter(([label]) => /terreno/i.test(label)).flatMap(([, value]) => terrainIcons(value));
  const entries = [];
  const notes = store.notes.get(key) ?? [];
  const icons = isGM || detail.revealed ? (detail.icons ?? []).map(id => ICONS[id]) : [];
  if (isGM || detail.revealed) {
    for (const note of notes) {
      const page = pageOf(note);
      const text = !isGM && detail.playerText ? "" : pageText(page?.text?.content, isGM);
      entries.push({ title: note.text || page?.name || note.entry.name, text });
    }
    if (detail.playerText) entries.push({ title: isGM ? "Texto dos jogadores" : "", text: detail.playerText });
  }
  const { terrain: terrainKey, ...extras } = hexExtras(data, key, isGM);
  return { zone, facts, terrain, terrainKey, icons, entries, key, revealed: !!detail.revealed, ...extras };
}

const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};
const glyph = name => {
  const element = make("i", `fa-solid ${name}`);
  element.setAttribute("aria-hidden", "true");
  return element;
};

/** O card: rápido, seguindo o mouse, ou fixo, com imagem maior e botões. */
export class HexPanel {
  #hover = null;
  /** Card fixo: { element, key, position }. */
  #pinned = null;

  constructor(store) {
    this.store = store;
  }

  /** Hex do card fixo, ou null. */
  get pinned() {
    return this.#pinned?.key ?? null;
  }

  show(key, position) {
    const content = panelContent(this.store, key, game.user.isGM);
    if (!content) return this.hide();
    this.#hover ??= document.body.appendChild(make("aside", "fh-panel"));
    this.#fill(this.#hover, content, false);
    this.move(position);
  }

  move(position) {
    if (this.#hover) this.#place(this.#hover, position);
  }

  hide() {
    this.#hover?.remove();
    this.#hover = null;
  }

  pin(key, position) {
    const content = panelContent(this.store, key, game.user.isGM);
    this.unpin();
    if (!content) return;
    this.hide();
    const element = document.body.appendChild(make("aside", "fh-panel fh-pinned"));
    element.setAttribute("aria-label", "Card do hex");
    this.#pinned = { element, key, position };
    this.#fill(element, content, true);
    this.#place(element, position);
  }

  /** Dados mudaram: redesenha o card fixo, ou fecha se o hex deixou de ser visível. */
  refreshPinned() {
    if (!this.#pinned) return;
    const { element, key, position } = this.#pinned;
    const content = this.store.canSee(key) ? panelContent(this.store, key, game.user.isGM) : null;
    if (!content) return this.unpin();
    this.#fill(element, content, true);
    this.#place(element, position);
  }

  unpin() {
    this.#pinned?.element.remove();
    this.#pinned = null;
  }

  #fill(root, content, pinned) {
    root.replaceChildren();
    root.style.setProperty("--fh-color", content.zone.color);
    const header = make("header");
    const terrain = make("span", "fh-terrain");
    terrain.append(...content.terrain.map(glyph));
    header.append(make("h3", "", content.zone.name), terrain);
    if (pinned) header.append(this.#button("fa-xmark", "", () => { this.unpin(); this.store.refreshHover(); }, "Fechar"));
    root.append(header);
    if (content.image) root.append(this.#image(content, pinned));
    for (const [label, value] of content.facts) {
      const row = make("p", "fh-fact");
      row.append(make("span", "", label), make("strong", "", value));
      root.append(row);
    }
    if (content.icons.length) {
      const list = make("ul", "fh-icons");
      for (const { label, glyph: name, group } of content.icons) {
        const item = make("li");
        item.append(glyph(name), make("strong", "", label), make("span", "", group));
        list.append(item);
      }
      root.append(list);
    }
    for (const entry of content.entries) {
      const section = make("section");
      if (entry.title) section.append(make("h4", "", entry.title));
      if (entry.text) section.append(make("p", "", entry.text));
      root.append(section);
    }
    const hex = `Hex ${content.key.replace("_", ".")}`;
    const rolls = Object.entries(content.rolls);
    if (pinned && game.user.isGM && (rolls.length || content.image)) {
      const tools = make("div", "fh-tools");
      const roll = (type, uuid) => {
        const { icon, label } = typeInfo(type), name = tableName(uuid);
        return this.#button(icon, label, () => rollEncounter(uuid, `${content.zone.name}, ${hex}`, { type, terrain: content.terrainKey }),
          name ? `Sortear em: ${name}` : "Tabela não encontrada");
      };
      tools.append(...rolls.map(([type, uuid]) => roll(type, uuid)));
      if (content.terrainKey) {
        const extra = Object.keys(GENERAL).map(type => roll(type, libraryTable(content.terrainKey, type)));
        const more = this.#button("fa-ellipsis", "Mais", () => {
          more.replaceWith(...extra);
          extra[0].focus();
          this.#place(root, this.#pinned.position);
        }, "Viagem, acampamento, viajantes, rumores e complicação");
        tools.append(more);
      }
      if (content.image) tools.append(this.#button("fa-image", "Mostrar imagem", () => this.#popout(content).shareImage(), "Abre a imagem na tela de todos"));
      root.append(tools);
    }
    const notes = [];
    if (game.user.isGM) {
      notes.push(hex);
      if (content.entries.length || content.icons.length) notes.push(content.revealed ? "revelado" : "só GM");
      if (rolls.length && !pinned) notes.push("tem encontros");
    }
    if (!pinned && !this.store.editor) notes.push("clique para fixar");
    if (notes.length) root.append(make("footer", "", notes.join(" · ")));
  }

  #button(icon, label, onClick, hint) {
    const button = make("button");
    button.type = "button";
    button.title = hint;
    if (!label) button.setAttribute("aria-label", hint);
    button.append(glyph(icon), ...(label ? [label] : []));
    button.addEventListener("click", onClick);
    return button;
  }

  #image(content, pinned) {
    const image = make("img", "fh-image");
    image.alt = "";
    image.addEventListener("error", () => {
      if (game.user.isGM) image.replaceWith(make("p", "fh-missing", "Imagem não encontrada"));
      else image.remove();
    });
    if (pinned) {
      image.title = "Clique para ampliar";
      image.addEventListener("load", () => this.#pinned && this.#place(this.#pinned.element, this.#pinned.position));
      image.addEventListener("click", () => this.#popout(content).render({ force: true }));
    }
    image.src = content.image;
    return image;
  }

  /** O nome só vai junto se os jogadores já podem ver a região. */
  #popout({ key, zone, image }) {
    const title = this.store.playersSee(key) ? zone.name : "";
    return new foundry.applications.apps.ImagePopout({ src: image, showTitle: true, window: { title } });
  }

  #place(element, { x, y }) {
    const { offsetWidth: w, offsetHeight: h } = element;
    const left = x + 24 + w > window.innerWidth ? x - w - 24 : x + 24;
    const top = Math.min(y + 12, window.innerHeight - h - 8);
    element.style.left = `${Math.max(8, left)}px`;
    element.style.top = `${Math.max(8, top)}px`;
  }
}
