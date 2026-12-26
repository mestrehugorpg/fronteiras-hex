/** Elenco: quais criaturas do sistema da mesa fazem cada papel, por fase e terreno. Vale para o mundo todo. */
import { ANY, PHASES, ROLES, TERRAINS } from "./library.mjs";
import { acceptDocuments } from "./drop.mjs";

const ID = "fronteiras-hex";
const { ApplicationV2 } = foundry.applications.api;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const actorName = uuid => {
  try { return fromUuidSync(uuid, { strict: false })?.name ?? null; } catch { return null; }
};

export function registerCast() {
  const onChange = () => CastEditor.current?.render();
  game.settings.register(ID, "cast", { scope: "world", config: false, type: Object, default: {}, onChange });
  game.settings.register(ID, "phase", { scope: "world", config: false, type: String, default: "inicio", onChange });
  // @Papel[bando]{lobos} vira texto comum também quando a tabela é sorteada fora do módulo.
  CONFIG.TextEditor.enrichers.push({
    pattern: /@Papel\[([a-z]+)\]\{([^}]+)\}/g,
    enricher: async ([, role, text]) => {
      const span = Object.assign(document.createElement("span"), { className: "fh-role", textContent: text });
      span.dataset.role = role;
      return span;
    }
  });
}

const currentPhase = () => {
  const phase = game.settings.get(ID, "phase");
  return Object.hasOwn(PHASES, phase) ? phase : "inicio";
};
const list = (phase, terrain, role) => {
  const uuids = game.settings.get(ID, "cast")?.[phase]?.[terrain]?.[role];
  return Array.isArray(uuids) ? uuids : [];
};

/** Sorteia quem faz o papel na fase atual. Criatura apagada é ignorada; sem ninguém, devolve null. */
export function pickActor(role, terrain, except) {
  const alive = where => list(currentPhase(), where, role).map(uuid => ({ uuid, name: actorName(uuid) })).filter(a => a.name);
  let options = terrain ? alive(terrain) : [];
  if (!options.length) options = alive(ANY);
  const others = options.filter(a => a.uuid !== except);
  const pool = others.length ? others : options;
  return pool.length ? { ...pool[Math.floor(Math.random() * pool.length)], alone: options.length < 2 } : null;
}

export class CastEditor extends ApplicationV2 {
  static current = null;

  static DEFAULT_OPTIONS = {
    id: "fh-cast",
    classes: ["fh-cast"],
    window: { title: "Elenco: quem aparece nos encontros", icon: "fa-solid fa-masks-theater" },
    position: { width: 460, height: "auto" },
    actions: { phase: CastEditor.#onPhase, use: CastEditor.#onUse, remove: CastEditor.#onRemove, open: CastEditor.#onOpen }
  };

  static open(terrain) {
    const app = CastEditor.current ?? new CastEditor();
    if (terrain) app.#terrain = terrain;
    return app.render({ force: true });
  }

  #terrain = ANY;
  #phase = currentPhase();

  constructor() {
    super();
    CastEditor.current = this;
  }

  async _renderHTML() {
    const inUse = currentPhase();
    const phases = Object.entries(PHASES).map(([id, label]) => `
      <button type="button" data-action="phase" data-phase="${id}" aria-pressed="${id === this.#phase}">${id === inUse ? `<i class="fa-solid fa-check" title="Fase em uso"></i> ` : ""}${label}</button>`);
    const terrains = Object.entries({ [ANY]: "Todos os terrenos", ...TERRAINS }).map(([id, label]) =>
      `<option value="${id}" ${id === this.#terrain ? "selected" : ""}>${label}</option>`);
    const roles = Object.entries(ROLES).map(([role, label]) => {
      const chips = list(this.#phase, this.#terrain, role).map(uuid => {
        const name = actorName(uuid);
        return `<span class="fh-chip"><button type="button" data-action="open" data-uuid="${esc(uuid)}" ${name ? "" : "disabled"}>${esc(name ?? "Não encontrado")}</button>
          <button type="button" data-action="remove" data-role="${role}" data-uuid="${esc(uuid)}" aria-label="Tirar ${esc(name ?? "criatura")}"><i class="fa-solid fa-xmark"></i></button></span>`;
      });
      const fallback = this.#terrain !== ANY && !chips.length && list(this.#phase, ANY, role).length;
      return `<li data-role="${role}"><strong>${label}</strong><div>${chips.join("") || `<em>${fallback ? "Usa o de Todos os terrenos" : "Solte uma criatura aqui"}</em>`}</div></li>`;
    });
    const content = document.createElement("div");
    content.innerHTML = `
      <p class="hint">Arraste criaturas da barra lateral ou de um compêndio até um papel. Com várias no mesmo papel, o módulo sorteia uma.</p>
      <div class="fh-phases"><span>Fase da campanha</span>${phases.join("")}</div>
      ${this.#phase === inUse ? "" : `<button type="button" class="fh-use" data-action="use">Usar esta fase nos sorteios</button>`}
      <label class="fh-cast-terrain"><span>Terreno</span><select>${terrains.join("")}</select></label>
      <ul>${roles.join("")}</ul>`;
    content.querySelector("select").addEventListener("change", event => {
      this.#terrain = event.target.value;
      this.render();
    });
    return content;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    acceptDocuments(this.element, "li[data-role]", "Actor", "Solte aqui uma criatura (Actor).", (actor, row) =>
      this.#change(row.dataset.role, uuids => [...new Set([...uuids, actor.uuid])]));
  }

  _onClose(options) {
    super._onClose(options);
    if (CastEditor.current === this) CastEditor.current = null;
  }

  async #change(role, edit) {
    const cast = foundry.utils.deepClone(game.settings.get(ID, "cast") ?? {});
    const terrain = (cast[this.#phase] ??= {})[this.#terrain] ??= {};
    terrain[role] = edit(Array.isArray(terrain[role]) ? terrain[role] : []);
    await game.settings.set(ID, "cast", cast);
  }

  static #onPhase(_event, target) {
    this.#phase = target.dataset.phase;
    this.render();
  }

  static #onUse() {
    return game.settings.set(ID, "phase", this.#phase);
  }

  static #onRemove(_event, target) {
    return this.#change(target.dataset.role, uuids => uuids.filter(uuid => uuid !== target.dataset.uuid));
  }

  static #onOpen(_event, target) {
    return openActor(target.dataset.uuid);
  }
}

export async function openActor(uuid) {
  const actor = await fromUuid(uuid).catch(() => null);
  if (actor) actor.sheet.render(true);
  else ui.notifications.warn("Essa criatura não existe mais. Escolha outra no Elenco.");
}
