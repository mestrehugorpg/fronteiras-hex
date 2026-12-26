// Monta packs/biblioteca a partir de biblioteca/*.txt e confere os textos.
// Uso: FOUNDRY_APP="<pasta do Foundry>/resources/app" node ferramentas/compendio.mjs
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { GENERAL, ROLES, TERRAINS, TYPES, libraryId, typeInfo } from "../scripts/library.mjs";

const { ClassicLevel } = createRequire(`${process.env.FOUNDRY_APP}/package.json`)("classic-level");
const root = new URL("..", import.meta.url);
const files = { ...Object.fromEntries(Object.keys(TERRAINS).map(t => [t, t === "riolago" ? "rio-lago" : t])), geral: "gerais" };
const expected = { geral: ["clima", ...Object.keys(GENERAL)] };
const terrainTypes = Object.keys(TYPES).filter(t => t !== "clima");
// Termos de regra e de sistemas: a biblioteca precisa servir a qualquer jogo.
const word = (terms, flags) => new RegExp(`(?<![\\p{L}\\d])(${terms})(?![\\p{L}\\d])`, flags);
const RULES = [word("CD|CA|PV|PF2e?|D&D|5e|XP", "u"), word("testes? de|salvaguardas?|perícias?|iniciativa|rodadas?|pontos de vida|goblins?|orcs?|kobolds?|drag(?:ão|ões)|trolls?|ogros?", "iu")];

const problems = [], seen = new Map(), tables = [];
const escape = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const markup = text => escape(text).replace(/\{([a-z]+):([^}]+)\}/g, "@Papel[$1]{$2}");

for (const [group, file] of Object.entries(files)) {
  let rows = null;
  const found = {};
  for (const line of readFileSync(new URL(`biblioteca/${file}.txt`, root), "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (line.startsWith("# ")) { rows = found[line.slice(2).trim()] = []; continue; }
    const parts = line.split(" | "), where = `${file}: ${line.slice(0, 60)}`;
    if (parts.length !== 2 || parts.some(p => !p.trim())) { problems.push(`sem cena ou nota: ${where}`); continue; }
    for (const [, role] of line.matchAll(/\{([a-z]+):/g)) if (!Object.hasOwn(ROLES, role)) problems.push(`papel desconhecido ${role}: ${where}`);
    if ((line.match(/\{/g) ?? []).length !== [...line.matchAll(/\{[a-z]+:[^{}]+\}/g)].length) problems.push(`papel mal escrito: ${where}`);
    for (const rule of RULES) if (rule.test(line)) problems.push(`termo de sistema "${line.match(rule)[0]}": ${where}`);
    if (/\[\[1d\d+\]\]/.test(line)) problems.push(`quantidade pode sair 1 com palavra no plural: ${where}`);
    if (/[—–]/.test(line)) problems.push(`travessão: ${where}`);
    for (const part of parts) {
      if (part.length > 260) problems.push(`longo demais (${part.length}): ${where}`);
      if (!/[.!?"]$/.test(part)) problems.push(`sem ponto final: ${where}`);
      const key = part.toLowerCase();
      if (seen.has(key)) problems.push(`repetido: ${where} = ${seen.get(key)}`);
      seen.set(key, where);
    }
    rows.push(parts);
  }
  for (const type of expected[group] ?? terrainTypes) {
    if (found[type]?.length !== 12) problems.push(`${file}: ${type} tem ${found[type]?.length ?? 0} linhas, não 12`);
    else tables.push({ id: libraryId(group, type), name: `${TERRAINS[group] ?? "Geral"}: ${typeInfo(type).label}`, rows: found[type] });
    delete found[type];
  }
  for (const type of Object.keys(found)) problems.push(`${file}: seção desconhecida ${type}`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const path = fileURLToPath(new URL("packs/biblioteca", root));
rmSync(path, { recursive: true, force: true });
mkdirSync(path, { recursive: true });
const db = new ClassicLevel(path, { keyEncoding: "utf8", valueEncoding: "json" });
await db.open();
const _stats = { coreVersion: "13.341", systemId: null, systemVersion: null, createdTime: null, modifiedTime: null, lastModifiedBy: null, compendiumSource: null, duplicateSource: null, exportSource: null };
const batch = db.batch();
tables.forEach(({ id, name, rows }, sort) => {
  const results = rows.map(([scene, note], n) => ({
    _id: `r${String(n + 1).padStart(15, "0")}`, type: "text", name: "", img: null, documentUuid: null, weight: 1, range: [n + 1, n + 1], drawn: false, flags: {}, _stats,
    description: `<p>${markup(scene)}</p><section class="secret"><p>${markup(note)}</p></section>`
  }));
  batch.put(`!tables!${id}`, {
    _id: id, name, img: "icons/svg/d20-grey.svg", description: "", formula: `1d${rows.length}`, replacement: true, displayRoll: true,
    folder: null, sort: sort * 1000, ownership: { default: 0 }, flags: {}, results: results.map(r => r._id), _stats
  });
  for (const result of results) batch.put(`!tables.results!${id}.${result._id}`, result);
});
await batch.write();
await db.compactRange("!", "~");
await db.close();
console.log(`${tables.length} tabelas, ${tables.reduce((n, t) => n + t.rows.length, 0)} resultados`);
