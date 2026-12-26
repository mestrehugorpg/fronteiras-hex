import { FIELD_IDS, MAX_FILE, cleanExtras, cleanZone, ownTable, parseData } from "./model.mjs";
import { ICONS } from "./icons.mjs";
import { createTable, tableName } from "./encounters.mjs";
import { acceptTables } from "./drop.mjs";
import { CastEditor } from "./cast.mjs";
import { TERRAINS, TYPES, libraryType } from "./library.mjs";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const esc = value => foundry.utils.escapeHTML(String(value ?? ""));
const MAX_UNDO = 20;
const BRUSHES = [[0, 1], [1, 7], [2, 19]];

/** DialogV2 limpa conteúdo em texto e perderia o seletor de arquivo; um <div> passa intacto. */
const trusted = html => Object.assign(document.createElement("div"), { innerHTML: `<div class="fh-form">${html}</div>` });

/** Campos de imagem e tabelas, iguais na região e no hex. `none` é o nome da opção vazia do terreno; tabela "Automática" é a do terreno ou, no hex, a da região. */
function extrasForm(entry, none) {
  const world = game.tables.contents.sort((a, b) => a.name.localeCompare(b.name)).map(t => [t.uuid, t.name]);
  const option = (value, label, selected) => `<option value="${esc(value)}" ${selected ? "selected" : ""}>${esc(label)}</option>`;
  const selects = Object.entries(TYPES).map(([type, { label }]) => {
    const current = ownTable(entry, type);
    const tables = current && !world.some(([uuid]) => uuid === current) ? [[current, tableName(current) ?? "Tabela não encontrada"], ...world] : world;
    return `<div class="form-group" data-type="${type}"><label>${label}</label><div class="form-fields"><select name="table_${type}">
      <option value="">Automática</option>${tables.map(([uuid, name]) => option(uuid, name, uuid === current)).join("")}</select></div></div>`;
  });
  const own = Object.keys(TYPES).some(type => ownTable(entry, type));
  return `
    <fieldset class="fh-extras"><legend>Imagem e tabelas (dá para soltar uma tabela aqui)</legend>
      <div class="form-group"><label>Imagem do card</label>
        <div class="form-fields"><file-picker name="image" type="image" value="${esc(entry.image)}"></file-picker></div></div>
      <div class="form-group"><label>Terreno das tabelas</label>
        <div class="form-fields"><select name="terrain"><option value="">${none}</option>
          ${Object.entries(TERRAINS).map(([id, label]) => option(id, label, id === entry.terrain)).join("")}</select></div></div>
      <details ${own ? "open" : ""}><summary>Usar tabelas próprias</summary>
        ${selects.join("")}
        <label for="fh-list">Ou cole uma lista de encontros para criar a tabela</label>
        <textarea id="fh-list" name="encounters" rows="4" placeholder="Uma linha por encontro.&#10;1-3: Lobos famintos&#10;4: Mercador perdido"></textarea>
        <p class="hint">Com faixas a partir do 1, elas viram o dado. Sem faixas, todas as linhas têm a mesma chance.</p></details>
    </fieldset>`;
}

/** Tabela solta no formulário: entra no menu, já escolhida. Grava só ao salvar. */
acceptTables(document, ".fh-extras", (table, fieldset, dropped) => {
  const type = dropped.closest("[data-type]")?.dataset.type ?? libraryType(table.uuid) ?? "encontro";
  const select = fieldset.querySelector(`[name=table_${type}]`);
  if (![...select.options].some(o => o.value === table.uuid)) select.add(new Option(table.name, table.uuid));
  select.value = table.uuid;
  fieldset.querySelector("details").open = true;
});

/** Abrir as tabelas próprias aumenta a janela: ela sobe para manter o botão Salvar à vista. */
document.addEventListener("toggle", event => {
  if (!event.target.matches?.(".fh-extras details")) return;
  const element = event.target.closest(".application"), app = foundry.applications.instances.get(element?.id);
  const top = Math.max(0, window.innerHeight - (element?.offsetHeight ?? 0) - 8);
  if (app && app.position.top > top) app.setPosition({ top });
}, true);

/** Lê os campos acima; lista colada vira tabela nova e tem prioridade sobre a escolhida. */
async function readExtras(result, name) {
  const { table_encontro: chosen, ...others } = result;
  const tables = Object.fromEntries(Object.keys(TYPES).map(type => [type, others[`table_${type}`]]));
  const table = result.encounters?.trim() ? (await createTable(`Encontros: ${name}`, result.encounters)).uuid : chosen;
  return { image: result.image ?? "", terrain: result.terrain, table: table ?? "", tables };
}

/** Resumo das tabelas de uma região, para a dica do dado na lista. */
function tablesSummary(zone) {
  const own = Object.entries(TYPES).filter(([type]) => ownTable(zone, type))
    .map(([type, { label }]) => `${label}: ${tableName(ownTable(zone, type)) ?? "tabela não encontrada"}`);
  return [...(zone.terrain ? [`Terreno: ${TERRAINS[zone.terrain]}`] : []), ...own].join("; ");
}

export class ZoneEditor extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "fh-editor",
    classes: ["fh-editor"],
    window: { title: "Editor de fronteiras", icon: "fa-solid fa-paint-roller" },
    position: { width: 340, height: "auto", top: 80, left: 140 },
    actions: {
      pick: ZoneEditor.#onPick,
      size: ZoneEditor.#onSize,
      undo: ZoneEditor.#onUndo,
      toggleZone: ZoneEditor.#onToggleZone,
      editZone: ZoneEditor.#onEditZone,
      addZone: ZoneEditor.#onAddZone,
      cast: ZoneEditor.#onCast,
      fields: ZoneEditor.#onFields,
      export: ZoneEditor.#onExport,
      import: ZoneEditor.#onImport,
      acceptGrid: ZoneEditor.#onAcceptGrid,
      remove: ZoneEditor.#onRemove
    }
  };

  /** Pincel atual: id de região, "" para apagar, null para editar detalhes do hex. Sem escolha: a primeira região. */
  #brush = undefined;
  #radius = 0;
  /** Traço em andamento: hex -> região anterior. */
  #stroke = null;
  #last = null;
  #undo = [];
  #retired = false;

  constructor(store) {
    super();
    this.store = store;
    store.editor = this;
  }

  get painting() {
    return this.#stroke !== null;
  }

  async _renderHTML() {
    const { data } = this.store;
    // Nada escolhido ainda, ou a região do pincel deixou de existir.
    if (this.#brush === undefined || (this.#brush && !data.zones[this.#brush])) this.#brush = Object.keys(data.zones)[0] ?? null;
    const row = (brush, label, color, extra = "", badge = "") => `
      <li class="${this.#brush === brush ? "active" : ""}">
        <button type="button" data-action="pick" data-brush="${brush === null ? "@details" : esc(brush)}" aria-pressed="${this.#brush === brush}">
          <i style="background:${esc(color)}"></i>${esc(label)}${badge}
        </button>${extra}
      </li>`;
    const zones = Object.entries(data.zones).map(([id, z]) => row(id, z.name, z.color, `
        <button type="button" class="fh-small" data-action="toggleZone" data-zone="${id}" aria-pressed="${z.visible}"
          data-tooltip="${z.visible ? "Visível aos jogadores" : "Oculta aos jogadores"}" aria-label="${esc(z.name)}: visível aos jogadores">
          <span class="fa-solid ${z.visible ? "fa-eye" : "fa-eye-slash"}"></span></button>
        <button type="button" class="fh-small" data-action="editZone" data-zone="${id}" aria-label="Editar ${esc(z.name)}">
          <span class="fa-solid fa-pen"></span></button>`,
      tablesSummary(z) ? `<span class="fa-solid fa-dice-d20 fh-has-table" data-tooltip="${esc(tablesSummary(z))}"></span>` : ""));
    const sizes = BRUSHES.map(([radius, count]) => `
      <button type="button" data-action="size" data-radius="${radius}" aria-pressed="${this.#radius === radius}"
        aria-label="Pincel de ${count} ${count === 1 ? "hex" : "hexes"}">${count}</button>`);
    const content = document.createElement("div");
    content.innerHTML = `
      ${this.store.gridChanged ? `<div class="fh-notice">A grade mudou depois da pintura. As fronteiras podem estar fora do lugar.
        <button type="button" data-action="acceptGrid">Está certo assim</button></div>` : ""}
      ${this.store.explorerActive ? "<p>World Explorer ativo: jogadores veem só os hexes explorados, e o olho das regiões não vale nesta cena.</p>" : ""}
      <p class="fh-status">${this.#status()}</p>
      <div class="fh-brush"><span>Pincel (hexes)</span>${sizes.join("")}</div>
      ${zones.length ? "<h4>Regiões (clique no nome para pintar)</h4>" : ""}
      <ul class="fh-zones">${zones.join("")}</ul>
      ${zones.length ? `<h4>Outras ferramentas</h4>
      <ul>${row("", "Apagar região do hex", "#000000")}${row(null, "Editar detalhes do hex", "transparent")}</ul>` : ""}
      <footer>
        <button type="button" data-action="addZone">Nova região</button>
        <button type="button" data-action="undo" ${this.#undo.length ? "" : "disabled"}>Desfazer</button>
        <button type="button" data-action="cast">Elenco</button>
        <button type="button" data-action="fields">Campos do painel</button>
        <button type="button" data-action="remove">Remover da cena</button>
        <button type="button" data-action="export">Exportar</button>
        <button type="button" data-action="import">Importar</button>
      </footer>`;
    return content;
  }

  /** Diz o que o clique esquerdo no mapa faz agora. */
  #status() {
    const { zones } = this.store.data;
    if (!Object.keys(zones).length) return "Comece criando uma região.";
    if (this.#brush === null) return "<strong>Editando detalhes:</strong> clique num hex já pintado.";
    const action = this.#brush ? `Pintando: ${esc(zones[this.#brush].name)}.` : "Apagando.";
    return `<strong>${action}</strong> Segure o botão esquerdo e arraste no mapa. O direito move o mapa.`;
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    acceptTables(this.element, ".fh-zones li", (table, row) => this.#linkTable(row.querySelector("[data-zone]").dataset.zone, table));
  }

  /** Tabela solta no nome de uma região: vincula na hora. */
  async #linkTable(id, table) {
    if (!this.store.data?.zones[id]) return;
    const data = foundry.utils.deepClone(this.store.data);
    const type = libraryType(table.uuid) ?? "encontro";
    if (type === "encontro") data.zones[id].table = table.uuid;
    else (data.zones[id].tables ??= {})[type] = table.uuid;
    await this.store.save(data);
    ui.notifications.info(`${data.zones[id].name}: ${TYPES[type].label} agora vem da tabela "${table.name}".`);
  }

  _replaceHTML(result, content) {
    const scroll = content.querySelector(".fh-zones")?.scrollTop ?? 0;
    content.replaceChildren(result);
    content.querySelector(".fh-zones").scrollTop = scroll;
  }

  _onClose(options) {
    super._onClose(options);
    this.onHexUp();
    if (this.store.editor === this) this.store.editor = null;
  }

  /** Dados trocados por fora (outro mestre, importação): o histórico não vale mais. */
  forgetHistory() {
    this.#undo = [];
  }

  /* ---------- Pintura ---------- */

  /** A cena mudou: descarta o traço e não pinta mais enquanto a janela termina de fechar. */
  retire() {
    this.#retired = true;
    this.#stroke = this.#last = null;
  }

  onHexDown(key) {
    if (this.#retired) return;
    if (this.#brush === null) return void this.#editHex(key);
    this.#stroke = new Map();
    this.#last = key;
    this.#paint([key]);
  }

  onHexMove(key) {
    if (!this.painting || key === this.#last) return;
    // O mouse rápido pula hexes: pinta o caminho inteiro.
    this.#paint(this.store.pathBetween(this.#last, key));
    this.#last = key;
  }

  onHexUp() {
    const stroke = this.#stroke;
    this.#stroke = this.#last = null;
    if (!stroke?.size) return;
    this.#undo.push(stroke);
    if (this.#undo.length > MAX_UNDO) this.#undo.shift();
    this.store.save(this.store.data);
  }

  #paint(path) {
    const { hexes } = this.store.data;
    let changed = false;
    for (const key of new Set(path.flatMap(k => this.store.disk(k, this.#radius)))) {
      const before = hexes[key] ?? "";
      if (before === this.#brush || !this.store.inScene(key)) continue;
      if (!this.#stroke.has(key)) this.#stroke.set(key, before);
      if (this.#brush) hexes[key] = this.#brush;
      else delete hexes[key];
      changed = true;
    }
    if (changed) this.store.redraw();
  }

  static async #onUndo() {
    const stroke = this.#undo.pop();
    if (!stroke) return;
    const data = foundry.utils.deepClone(this.store.data);
    for (const [key, zone] of stroke) {
      if (data.zones[zone]) data.hexes[key] = zone;
      else delete data.hexes[key];
    }
    await this.store.save(data);
  }

  /* ---------- Formulários ---------- */

  async #editHex(key) {
    const zone = this.store.data.hexes[key];
    if (!zone) return void ui.notifications.info("Este hex não tem região. Para pintar, clique no nome de uma região no editor e arraste no mapa.");
    const detail = this.store.data.details[key] ?? {};
    const choices = Object.entries(ICONS).map(([id, { label, glyph }]) => `
      <label><input type="checkbox" name="icon_${id}" ${detail.icons?.includes(id) ? "checked" : ""}>
        <i class="fa-solid ${glyph}" aria-hidden="true"></i> ${label}</label>`).join("");
    const result = await DialogV2.input({
      window: { title: `Hex ${key.replace("_", ".")}` },
      position: { width: 720 },
      content: trusted(`
        <div class="form-group"><label>Revelar aos jogadores</label>
          <input type="checkbox" name="revealed" ${detail.revealed ? "checked" : ""}></div>
        <p class="hint">Revelado e sem texto abaixo, os jogadores verão o começo da página do pin, mesmo com o diário fechado. Blocos secretos não aparecem.</p>
        <div class="form-group stacked"><label>Texto para jogadores (substitui o do pin)</label>
          <textarea name="playerText" rows="3" maxlength="5000">${esc(detail.playerText)}</textarea></div>
        ${extrasForm(detail, "O mesmo da região")}
        <fieldset class="fh-icon-choices"><legend>Ícones</legend>${choices}</fieldset>`),
      ok: { label: "Salvar" },
      rejectClose: false
    });
    if (!result) return;
    let extras;
    try {
      extras = await readExtras(result, `${this.store.data.zones[zone]?.name ?? ""} ${key.replace("_", ".")}`.trim());
    } catch (error) {
      return void ui.notifications.error(`Detalhes não salvos: ${error.message}.`);
    }
    const data = foundry.utils.deepClone(this.store.data);
    data.details[key] = {
      ...cleanExtras(extras),
      revealed: !!result.revealed,
      playerText: (result.playerText ?? "").trim(),
      icons: Object.keys(ICONS).filter(id => result[`icon_${id}`])
    };
    await this.store.save(data);
  }

  /** @returns a região, "delete" ou null se o mestre cancelou. */
  async #zoneForm(title, zone, canDelete) {
    const fields = Object.entries(this.store.data.fields).map(([id, label]) => `
      <div class="form-group"><label>${esc(label)}</label>
        <input type="text" name="${id}" maxlength="120" value="${esc(zone.values?.[id])}"></div>`).join("");
    const read = (_event, button) => new foundry.applications.ux.FormDataExtended(button.form).object;
    const result = await DialogV2.wait({
      window: { title },
      content: trusted(`
        <div class="form-group"><label>Nome</label><input type="text" name="name" maxlength="80" value="${esc(zone.name)}" required autofocus></div>
        <div class="form-group"><label>Cor</label><input type="color" name="color" value="${esc(zone.color)}"></div>
        <div class="form-group"><label>Visível aos jogadores</label><input type="checkbox" name="visible" ${zone.visible ? "checked" : ""}></div>
        ${fields}
        ${extrasForm(zone, "Nenhum")}`),
      buttons: [
        { action: "ok", label: "Salvar", default: true, callback: read },
        ...(canDelete ? [{ action: "delete", label: "Excluir região", callback: () => "delete" }] : [])
      ],
      rejectClose: false
    });
    if (!result || result === "delete") return result || null;
    try {
      // Mantém valores de campos que foram retirados do painel.
      const values = { ...zone.values };
      for (const id of Object.keys(this.store.data.fields)) values[id] = result[id];
      const base = { name: result.name, color: result.color, visible: !!result.visible, values };
      cleanZone(base); // Recusa o que for inválido antes de criar uma tabela.
      return cleanZone({ ...base, ...await readExtras(result, result.name.trim()) });
    } catch (error) {
      ui.notifications.error(`Região não salva: ${error.message}.`);
      return null;
    }
  }

  static #onPick(_event, target) {
    const { brush } = target.dataset;
    this.#brush = brush === "@details" ? null : brush;
    this.render();
  }

  static #onSize(_event, target) {
    this.#radius = Number(target.dataset.radius);
    this.render();
  }

  static async #onToggleZone(_event, target) {
    const data = foundry.utils.deepClone(this.store.data);
    const zone = data.zones[target.dataset.zone];
    zone.visible = !zone.visible;
    await this.store.save(data);
  }

  static async #onEditZone(_event, target) {
    const id = target.dataset.zone;
    const old = this.store.data.zones[id];
    const zone = await this.#zoneForm("Editar região", old, true);
    if (!zone) return;
    if (zone === "delete") {
      const count = Object.values(this.store.data.hexes).filter(z => z === id).length;
      const confirmed = await DialogV2.confirm({
        window: { title: "Excluir região" },
        content: `<p>Excluir "${esc(old.name)}" e despintar ${count} hex(es)? Não dá para desfazer.</p>`,
        rejectClose: false
      });
      if (!confirmed) return;
    }
    const data = foundry.utils.deepClone(this.store.data);
    if (zone === "delete") {
      delete data.zones[id];
      for (const [key, z] of Object.entries(data.hexes)) if (z === id) delete data.hexes[key];
      if (this.#brush === id) this.#brush = undefined;
    } else data.zones[id] = zone;
    await this.store.save(data);
  }

  static async #onAddZone() {
    const color = `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, "0")}`;
    const zone = await this.#zoneForm("Nova região", { color });
    if (!zone) return;
    const id = foundry.utils.randomID(8);
    const data = foundry.utils.deepClone(this.store.data);
    data.zones[id] = zone;
    this.#brush = id;
    await this.store.save(data);
  }

  static #onCast() {
    return CastEditor.open(this.store.data.zones[this.#brush]?.terrain);
  }

  static async #onFields() {
    const inputs = FIELD_IDS.map((id, n) => `
      <div class="form-group"><label>Campo ${n + 1}</label>
        <input type="text" name="${id}" maxlength="40" value="${esc(this.store.data.fields[id])}"></div>`).join("");
    const result = await DialogV2.input({
      window: { title: "Campos do painel" },
      content: `<p class="hint">Deixe em branco para não usar. Um campo com "Terreno" no nome ganha ícone.</p>${inputs}`,
      ok: { label: "Salvar" },
      rejectClose: false
    });
    if (!result) return;
    const data = foundry.utils.deepClone(this.store.data);
    data.fields = Object.fromEntries(FIELD_IDS.map(id => [id, String(result[id] ?? "").trim()]).filter(([, label]) => label));
    await this.store.save(data);
  }

  static #onExport() {
    const name = canvas.scene.name.slugify?.() || "cena";
    foundry.utils.saveDataToFile(JSON.stringify(this.store.data, null, 1), "application/json", `fronteiras-${name}.json`);
  }

  static #onImport() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => this.importFile(input.files[0]));
    input.click();
  }

  async importFile(file) {
    if (!file) return;
    let data;
    try {
      if (file.size > MAX_FILE) throw new Error("o arquivo passa de 5 MB");
      data = parseData(await file.text());
    } catch (error) {
      return void ui.notifications.error(`Nada foi importado: ${error.message}.`);
    }
    const count = d => `${Object.keys(d.zones).length} regiões e ${Object.keys(d.hexes).length} hexes`;
    const confirmed = await DialogV2.confirm({
      window: { title: "Importar fronteiras" },
      content: `<p>O arquivo tem ${count(data)}. Vai substituir ${count(this.store.data)} desta cena.</p>
        ${this.store.matchesGrid(data.grid) ? "" : "<p><strong>A grade do arquivo é diferente da grade desta cena.</strong> As fronteiras podem sair do lugar.</p>"}
        <p>Para poder voltar atrás, exporte as atuais antes. Continuar?</p>`,
      rejectClose: false
    });
    if (!confirmed) return;
    data.grid = this.store.gridSignature();
    this.#brush = undefined;
    this.forgetHistory();
    await this.store.save(data);
    const lost = new Set([...Object.values(data.zones), ...Object.values(data.details)].flatMap(e => Object.keys(TYPES).map(type => ownTable(e, type))).filter(t => t && !tableName(t)));
    if (lost.size) ui.notifications.warn(`${lost.size} tabela(s) do arquivo não existem neste mundo. Escolha outras ao editar as regiões.`);
  }

  static async #onAcceptGrid() {
    const data = foundry.utils.deepClone(this.store.data);
    data.grid = this.store.gridSignature();
    await this.store.save(data);
  }

  static async #onRemove() {
    const confirmed = await DialogV2.confirm({
      window: { title: "Remover fronteiras da cena" },
      content: "<p>Apaga todas as regiões, hexes e textos do módulo nesta cena. Não dá para desfazer; exporte antes se quiser guardar. Continuar?</p>",
      rejectClose: false
    });
    if (confirmed) await this.store.remove();
  }
}
