// Uso: FOUNDRY_APP="<pasta do Foundry>/resources/app" node testes/unidade.mjs   (usa a grade hexagonal real do Foundry)
// Sem FOUNDRY_APP, os testes de grade são pulados.
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { HexGeometry, keyOf } from "../scripts/geometry.mjs";
import { TERRAINS, TYPES, libraryTable, libraryType } from "../scripts/library.mjs";
import { VERSION, canSeeHex, cleanData, emptyData, hexExtras, parseData, parseEncounters, sameGrid } from "../scripts/model.mjs";

const app = process.env.FOUNDRY_APP;
if (app) await import(pathToFileURL(`${app}/common/primitives/_module.mjs`));
const { default: HexagonalGrid } = app ? await import(pathToFileURL(`${app}/common/grid/hexagonal.mjs`)) : {};
const grids = !app ? [] : [[false, false], [false, true], [true, false], [true, true]].map(([columns, even]) => new HexagonalGrid({ size: 100, columns, even }));

for (const grid of grids) {
  const name = `${grid.columns ? "colunas" : "linhas"} ${grid.even ? "pares" : "ímpares"}`;
  const geometry = new HexGeometry(grid);
  test(`${name}: seis vizinhos, iguais aos do Foundry, e pincel de 1, 7 e 19`, () => {
    for (const offset of [{ i: 5, j: 5 }, { i: 6, j: 6 }, { i: 0, j: 0 }, { i: -1, j: 3 }]) {
      const mine = geometry.sides(keyOf(offset)).map(s => s.neighbor).sort();
      assert.deepEqual(mine, grid.getAdjacentOffsets(offset).map(keyOf).sort());
      assert.deepEqual([0, 1, 2].map(r => geometry.disk(keyOf(offset), r).length), [1, 7, 19]);
    }
  });
  test(`${name}: a borda contorna a região e some entre hexes iguais`, () => {
    const all = Object.fromEntries(geometry.disk("5_5", 1).map(k => [k, "a"]));
    assert.equal(geometry.zoneEdges({ "5_5": "a" }).a.length, 6);
    assert.equal(geometry.zoneEdges(all).a.length, 18);
    const mixed = geometry.zoneEdges({ ...all, "5_5": "b" });
    assert.equal(mixed.b.length, 6);
    assert.equal(mixed.a.length, 24);
  });
}

const zone = (extra = {}) => ({ name: "Costa", color: "#AA00ff", visible: true, values: { f1: "Aliança", x: "fora" }, ...extra });
const valid = () => ({ ...emptyData({ type: 2, size: 100, x: 0, y: 0 }), zones: { a: zone() }, hexes: { "1_2": "a", "-1_3": "a" },
  details: { "1_2": { revealed: "sim", playerText: " oi ", icons: ["fort", "fort", "nada", "constructor"] } } });

test("dados válidos passam, limpos e estáveis", () => {
  const data = cleanData(valid());
  assert.deepEqual(data.zones.a, { name: "Costa", color: "#aa00ff", visible: true, values: { f1: "Aliança" } });
  assert.deepEqual(data.details["1_2"], { revealed: false, playerText: "oi", icons: ["fort"] });
  assert.deepEqual(parseData(JSON.stringify(data)), data);
});

test("arquivos inválidos são recusados com motivo", () => {
  const bad = (change, reason) => { const d = valid(); change(d); assert.throws(() => cleanData(d), reason); };
  bad(d => { d.version = VERSION + 1; }, /mais nova/);
  bad(d => { delete d.version; }, /desconhecida/);
  bad(d => { d.zones = []; }, /não é um arquivo/);
  bad(d => { d.zones.a.color = "red;}"; }, /cor/);
  bad(d => { d.zones.a.name = " "; }, /sem nome/);
  bad(d => { d.zones["<b>"] = zone(); }, /identificador/);
  bad(d => { d.hexes["x"] = "a"; }, /posição/);
  bad(d => { d.hexes["1_1"] = "constructor"; }, /não existe/);
  bad(d => { d.hexes["1_1"] = "b"; }, /não existe/);
  bad(d => { d.details["1_1"] = 3; }, /detalhes/);
  assert.throws(() => parseData("{"), /JSON/);
  assert.throws(() => parseData("null"), /não é um arquivo/);
  assert.throws(() => parseData(" ".repeat(5 * 1024 * 1024 + 1)), /5 MB/);
});

test("imagem e tabela: só valores seguros, e nada quando vazias", () => {
  const extras = more => { const { image, table } = cleanData({ ...valid(), zones: { a: zone(more) } }).zones.a; return [image, table]; };
  assert.deepEqual(extras({ image: "worlds/x/a b.webp", table: "RollTable.abc123" }), ["worlds/x/a b.webp", "RollTable.abc123"]);
  assert.deepEqual(extras({ image: "https://a.b/c.png", table: "Compendium.m.p.RollTable.x" }), ["https://a.b/c.png", "Compendium.m.p.RollTable.x"]);
  assert.deepEqual(extras({ image: "javascript:alert(1)", table: "Actor.abc" }), [undefined, undefined]);
  assert.deepEqual(extras({ image: "data:image/svg+xml,x", table: "" }), [undefined, undefined]);
});

test("o hex troca a imagem e a tabela da região, sem vazar ao jogador", () => {
  const make = detail => cleanData({ ...valid(), zones: { a: zone({ image: "r.png", table: "RollTable.r" }) }, details: { "1_2": detail } });
  const own = { image: "h.png", table: "RollTable.h" };
  assert.deepEqual(hexExtras(make(own), "1_2", true), { image: "h.png", terrain: null, rolls: { encontro: "RollTable.h" } });
  assert.deepEqual(hexExtras(make(own), "1_2", false), { image: "r.png", terrain: null, rolls: {} });
  assert.deepEqual(hexExtras(make({ ...own, revealed: true }), "1_2", false), { image: "h.png", terrain: null, rolls: {} });
  assert.deepEqual(hexExtras(make({}), "1_2", true), { image: "r.png", terrain: null, rolls: { encontro: "RollTable.r" } });
});

test("terreno liga as tabelas da biblioteca, e o hex vence a região", () => {
  const rolls = (more, detail = {}) => hexExtras(cleanData({ ...valid(), zones: { a: zone(more) }, details: { "1_2": detail } }), "1_2", true);
  const lib = (terrain, type) => libraryTable(terrain, type);
  assert.deepEqual(Object.keys(rolls({ terrain: "floresta" }).rolls), Object.keys(TYPES));
  assert.equal(rolls({ terrain: "floresta", tables: { perigo: "RollTable.p" } }).rolls.perigo, "RollTable.p");
  const river = rolls({ terrain: "floresta", table: "RollTable.r" }, { terrain: "riolago", tables: { rastro: "RollTable.x" } });
  assert.deepEqual([river.terrain, river.rolls.encontro, river.rolls.rastro, river.rolls.clima],
    ["riolago", lib("riolago", "encontro"), "RollTable.x", lib("floresta", "clima")]);
  assert.deepEqual(rolls({ terrain: "constructor", tables: { perigo: "Actor.x", nada: "RollTable.x" } }).rolls, {});
});

test("lista colada vira tabela", () => {
  const ranges = list => parseEncounters(list).rows.map(r => [...r.range, r.text]);
  assert.deepEqual(ranges("1-3: Lobos\n\n4: Urso\r\n5–6 Nada"), [[1, 3, "Lobos"], [4, 4, "Urso"], [5, 6, "Nada"]]);
  assert.deepEqual(ranges("01-95 Nada\n96-00 Dragão"), [[1, 95, "Nada"], [96, 100, "Dragão"]]);
  assert.deepEqual(ranges("2-4 lobos\n1-6 goblins"), [[1, 1, "2-4 lobos"], [2, 2, "1-6 goblins"]]);
  assert.deepEqual(ranges("1 urso\n2 lobos"), [[1, 1, "1 urso"], [2, 2, "2 lobos"]]);
  assert.deepEqual(ranges("1-4 goblins"), [[1, 1, "1-4 goblins"]]);
  assert.throws(() => parseEncounters(" \n "), /vazia/);
});

test("cada tabela da biblioteca tem identificador próprio e válido", () => {
  const ids = Object.keys(TERRAINS).flatMap(t => ["encontro", "perigo", "achado", "rastro"].map(type => libraryTable(t, type)));
  for (const type of ["clima", "viagem", "acampamento", "viajantes", "rumores", "complicacao"]) ids.push(libraryTable("floresta", type));
  assert.equal(new Set(ids).size, 30);
  for (const uuid of ids) assert.match(uuid, /RollTable\.[a-z0-9]{16}$/);
  assert.equal(libraryType(libraryTable("montanha", "perigo")), "perigo");
  assert.equal(libraryType(libraryTable("montanha", "rumores")), null);
  assert.equal(libraryType("RollTable.x"), null);
});

test("quem vê o hex", () => {
  const data = cleanData({ ...valid(), zones: { a: zone(), b: zone({ visible: false }) }, hexes: { "1_2": "a", "2_2": "b" } });
  const see = (key, isGM, explored) => canSeeHex(data, key, { isGM, explored });
  assert.deepEqual([see("1_2", false, null), see("2_2", false, null), see("9_9", false, null)], [true, false, false]);
  assert.deepEqual([see("1_2", false, false), see("2_2", false, true)], [false, true]);
  assert.equal(see("2_2", true, false), true);
});

test("mudança de grade é percebida", () => {
  const g = { type: 2, size: 100, x: 0, y: 0 };
  assert.equal(sameGrid(g, { ...g }), true);
  assert.equal(sameGrid(g, { ...g, size: 90 }), false);
  assert.equal(sameGrid(null, g), false);
});

test("5.000 hexes: redesenho cabe em um quadro depois do primeiro", { skip: !app && "precisa do Foundry" }, () => {
  const geometry = new HexGeometry(grids[0]);
  const hexes = {};
  for (let i = 0; i < 50; i++) for (let j = 0; j < 100; j++) hexes[`${i}_${j}`] = `z${Math.floor(j / 10)}`;
  geometry.zoneEdges(hexes);
  const start = performance.now();
  for (let n = 0; n < 10; n++) geometry.zoneEdges(hexes);
  const ms = (performance.now() - start) / 10;
  console.log(`redesenho: ${ms.toFixed(1)} ms`);
  assert.ok(ms < 16);
});
