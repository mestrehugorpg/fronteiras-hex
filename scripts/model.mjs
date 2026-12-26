/** Formato dos dados de uma cena, criação e validação. Sem dependência do Foundry. */
import { ICONS } from "./icons.mjs";
import { TERRAINS, TYPES, libraryTable } from "./library.mjs";

export const VERSION = 1;
export const FIELD_IDS = ["f1", "f2", "f3", "f4", "f5", "f6"];
export const MAX_FILE = 5 * 1024 * 1024;
const LIMITS = { zones: 300, hexes: 200000 };

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, max) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "");

/** Imagem: caminho do Foundry ou endereço http(s). Tabela: identificador (UUID) de RollTable. Vazio quando não serve. */
const imagePath = value => { const path = text(value, 500); return /^(https?:\/\/|[^:]+$)/i.test(path) ? path : ""; };
const tableUuid = value => { const uuid = text(value, 200); return /^[\w.-]*RollTable\.[\w.-]+$/.test(uuid) ? uuid : ""; };
/**
 * Só entram quando preenchidos: cenas sem imagem nem tabelas continuam com os mesmos dados.
 * `table` é a de encontros, desde a 1.1; `tables` guarda as dos outros tipos; `terrain` liga a biblioteca.
 */
export function cleanExtras(raw) {
  const image = imagePath(raw.image), table = tableUuid(raw.table);
  const terrain = typeof raw.terrain === "string" && Object.hasOwn(TERRAINS, raw.terrain) ? raw.terrain : "";
  const tables = {};
  for (const type of OTHER_TYPES) {
    const uuid = tableUuid(raw.tables?.[type]);
    if (uuid) tables[type] = uuid;
  }
  return { ...(image && { image }), ...(terrain && { terrain }), ...(table && { table }), ...(Object.keys(tables).length && { tables }) };
}
const OTHER_TYPES = Object.keys(TYPES).filter(type => type !== "encontro");

/** Tabela escolhida à mão para um tipo, numa região ou num hex. */
export const ownTable = (entry, type) => (type === "encontro" ? entry?.table : entry?.tables?.[type]) ?? null;

export const emptyData = grid => ({
  version: VERSION, grid, fields: { f1: "Governo", f2: "Perigo", f3: "Terreno" }, zones: {}, hexes: {}, details: {}
});

export const sameGrid = (a, b) => !!a && !!b && ["type", "size", "x", "y"].every(k => a[k] === b[k]);

export function cleanZone(raw) {
  const name = text(raw?.name, 80);
  if (!name) throw new Error("há uma região sem nome");
  if (!/^#[0-9a-f]{6}$/i.test(raw.color)) throw new Error(`a cor da região "${name}" é inválida`);
  const values = {};
  for (const id of FIELD_IDS) {
    const value = text(raw.values?.[id], 120);
    if (value) values[id] = value;
  }
  return { name, color: raw.color.toLowerCase(), visible: raw.visible === true, values, ...cleanExtras(raw) };
}

/** Devolve uma cópia limpa ou lança um erro com o motivo, em português. */
export function cleanData(raw) {
  if (!isObject(raw) || !isObject(raw.zones) || !isObject(raw.hexes)) throw new Error("não é um arquivo do Fronteiras por Hex");
  if (!Number.isInteger(raw.version) || raw.version < 1) throw new Error("a versão do arquivo é desconhecida");
  if (raw.version > VERSION) throw new Error("foi feito por uma versão mais nova do módulo");
  const data = { version: VERSION, grid: null, fields: {}, zones: {}, hexes: {}, details: {} };

  if (isObject(raw.grid) && ["type", "size", "x", "y"].every(k => Number.isFinite(raw.grid[k]))) {
    const { type, size, x, y } = raw.grid;
    data.grid = { type, size, x, y };
  }
  for (const id of FIELD_IDS) {
    const label = text(raw.fields?.[id], 40);
    if (label) data.fields[id] = label;
  }
  const zones = Object.entries(raw.zones);
  if (zones.length > LIMITS.zones) throw new Error(`há mais de ${LIMITS.zones} regiões`);
  for (const [id, zone] of zones) {
    if (!/^[A-Za-z0-9]{1,32}$/.test(id)) throw new Error("há uma região com identificador inválido");
    data.zones[id] = cleanZone(zone);
  }
  const hexes = Object.entries(raw.hexes);
  if (hexes.length > LIMITS.hexes) throw new Error(`há mais de ${LIMITS.hexes} hexes`);
  for (const [key, zone] of hexes) {
    if (!isKey(key)) throw new Error("há um hex com posição inválida");
    if (typeof zone !== "string" || !Object.hasOwn(data.zones, zone)) throw new Error(`o hex ${key} usa uma região que não existe`);
    data.hexes[key] = zone;
  }
  for (const [key, detail] of Object.entries(raw.details ?? {})) {
    if (!isKey(key) || !isObject(detail)) throw new Error("há detalhes de hex inválidos");
    data.details[key] = {
      revealed: detail.revealed === true,
      playerText: text(detail.playerText, 5000),
      icons: Array.isArray(detail.icons) ? [...new Set(detail.icons)].filter(id => typeof id === "string" && Object.hasOwn(ICONS, id)) : [],
      ...cleanExtras(detail)
    };
  }
  return data;
}

const isKey = key => /^-?\d{1,5}_-?\d{1,5}$/.test(key);

/** Lê o texto de um arquivo ou do flag da cena. */
export function parseData(json) {
  if (typeof json !== "string" || json.length > MAX_FILE) throw new Error("o arquivo passa de 5 MB");
  let raw;
  try { raw = JSON.parse(json); } catch { throw new Error("o conteúdo não é um JSON válido"); }
  return cleanData(raw);
}

/**
 * O hex pode trocar a imagem, o terreno e as tabelas da região. A imagem do hex só aparece ao jogador depois de revelada.
 * Em cada nível, a tabela escolhida à mão vence a do terreno.
 */
export function hexExtras(data, key, isGM) {
  const zone = data.zones[data.hexes[key]] ?? {}, detail = data.details[key] ?? {};
  const rolls = {};
  for (const type of Object.keys(TYPES)) {
    const uuid = ownTable(detail, type) ?? libraryTable(detail.terrain, type) ?? ownTable(zone, type) ?? libraryTable(zone.terrain, type);
    if (uuid) rolls[type] = uuid;
  }
  return {
    image: ((isGM || detail.revealed) && detail.image) || zone.image || null,
    terrain: isGM ? detail.terrain ?? zone.terrain ?? null : null,
    rolls: isGM ? rolls : {}
  };
}

const RANGED = /^(\d{1,4})(?:\s*[-–]\s*(\d{1,4})\s*[.:)]?|\s*[.:)])\s+(.+)$/;
/**
 * Lista colada, uma linha por encontro. Aceita faixas de dado ("1-3 Lobos", "4: Urso") quando todas as linhas têm
 * faixa e elas se seguem a partir do 1; senão, cada linha vale uma chance igual ("2-4 lobos" pode ser só a quantidade).
 */
export function parseEncounters(list) {
  const lines = String(list ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error("a lista de encontros está vazia");
  if (lines.length > 500) throw new Error("a lista passa de 500 encontros");
  let next = 1;
  const number = value => (/^0+$/.test(value) ? 10 ** value.length : Number(value));
  const ranged = lines.map(line => {
    const match = line.match(RANGED);
    if (!match) return null;
    const from = number(match[1]), to = match[2] ? number(match[2]) : from;
    if (from !== next || to < from) return null;
    next = to + 1;
    return { range: [from, to], text: match[3].slice(0, 1000) };
  });
  const rows = lines.length > 1 && ranged.every(Boolean) ? ranged : lines.map((line, n) => ({ range: [n + 1, n + 1], text: line.slice(0, 1000) }));
  return { rows, max: rows.at(-1).range[1] };
}

/** Quem vê um hex. `explored` é null quando o World Explorer não atua na cena. */
export function canSeeHex(data, key, { isGM, explored }) {
  if (isGM) return true;
  if (explored !== null) return explored;
  return data.zones[data.hexes[key]]?.visible === true;
}
