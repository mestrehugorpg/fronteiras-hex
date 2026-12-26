/** Terrenos, tipos de tabela, papéis e fases. Sem dependência do Foundry. */
export const TERRAINS = {
  floresta: "Floresta", planicie: "Planície", colinas: "Colinas", montanha: "Montanha", pantano: "Pântano", riolago: "Rio e lago"
};

/** Tipos com botão próprio no card. Cada região ou hex pode trocar a tabela de qualquer um. */
export const TYPES = {
  encontro: { label: "Encontro", icon: "fa-dice-d20" },
  perigo: { label: "Perigo", icon: "fa-triangle-exclamation" },
  achado: { label: "Achado", icon: "fa-magnifying-glass" },
  rastro: { label: "Rastro", icon: "fa-shoe-prints" },
  clima: { label: "Clima", icon: "fa-cloud-sun-rain" }
};

/** Tabelas gerais, iguais em todo terreno: ficam em "Mais". */
export const GENERAL = {
  viagem: { label: "Viagem", icon: "fa-route" },
  acampamento: { label: "Acampamento", icon: "fa-campground" },
  viajantes: { label: "Viajantes", icon: "fa-person-walking-luggage" },
  rumores: { label: "Rumores", icon: "fa-comments" },
  complicacao: { label: "Complicação", icon: "fa-bolt" }
};

export const typeInfo = type => TYPES[type] ?? GENERAL[type] ?? TYPES.encontro;

export const ROLES = {
  bando: "Predador em bando", fera: "Fera solitária", saqueadores: "Saqueadores", povo: "Povo local",
  morto: "Morto-vivo", magica: "Criatura mágica", praga: "Praga", ameaca: "Ameaça maior"
};

export const PHASES = { inicio: "Início", meio: "Meio", fim: "Fim" };
/** Terreno do elenco usado quando o papel está vazio no terreno do hex. */
export const ANY = "todos";

const PACK = "Compendium.fronteiras-hex.biblioteca.RollTable.";
/** Identificador fixo de 16 letras: o vínculo continua valendo quando a biblioteca é atualizada. */
export const libraryId = (group, type) => `fh${group}${type}`.padEnd(16, "0").slice(0, 16);

const TYPE_BY_ID = {};
for (const terrain of Object.keys(TERRAINS)) for (const type of ["encontro", "perigo", "achado", "rastro"]) TYPE_BY_ID[libraryId(terrain, type)] = type;
for (const type of ["clima", ...Object.keys(GENERAL)]) TYPE_BY_ID[libraryId("geral", type)] = type;

/** Tabela da biblioteca para um tipo, ou null se não há terreno escolhido. */
export function libraryTable(terrain, type) {
  if (!Object.hasOwn(TERRAINS, terrain ?? "")) return null;
  const id = libraryId(terrain, type);
  return PACK + (Object.hasOwn(TYPE_BY_ID, id) ? id : libraryId("geral", type));
}

/** Tipo de uma tabela da biblioteca que tenha botão próprio; nas outras, null. */
export function libraryType(uuid) {
  const type = uuid?.startsWith(PACK) ? TYPE_BY_ID[uuid.slice(PACK.length)] : null;
  return type && Object.hasOwn(TYPES, type) ? type : null;
}
