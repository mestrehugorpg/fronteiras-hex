/** Ícones do Font Awesome que acompanha o Foundry; nenhuma imagem externa. */
const icon = (label, glyph, group = "Local") => ({ label, glyph, group });

export const ICONS = {
  settlement: icon("Assentamento", "fa-house-chimney"),
  fort: icon("Fortificação", "fa-chess-rook"),
  camp: icon("Acampamento", "fa-campground"),
  structure: icon("Construção", "fa-landmark"),
  refuge: icon("Refúgio", "fa-tent"),
  temple: icon("Templo", "fa-place-of-worship"),
  landmark: icon("Marco", "fa-monument"),
  ruin: icon("Ruína", "fa-house-crack"),
  tomb: icon("Túmulo", "fa-skull"),
  cave: icon("Caverna", "fa-dungeon"),
  bridge: icon("Ponte", "fa-bridge"),
  ford: icon("Vau", "fa-water"),
  pass: icon("Passo de montanha", "fa-mountain"),
  creature: icon("Criatura", "fa-paw"),
  hazard: icon("Perigo", "fa-triangle-exclamation"),
  magic: icon("Fenômeno mágico", "fa-wand-sparkles"),
  treasure: icon("Tesouro", "fa-coins"),
  food: icon("Comida", "fa-wheat-awn", "Recurso"),
  ore: icon("Minério", "fa-hammer", "Recurso"),
  lumber: icon("Madeira", "fa-tree", "Recurso"),
  stone: icon("Pedra", "fa-cubes", "Recurso"),
  luxuries: icon("Luxo", "fa-gem", "Recurso")
};

export const pageOf = note => note.page ?? note.entry?.pages.contents[0];

const TERRAIN = [
  [/floresta/i, "fa-tree"], [/p[âa]ntano/i, "fa-frog"], [/montanha/i, "fa-mountain"],
  [/lago|rio|[áa]gua/i, "fa-water"], [/colina/i, "fa-mound"], [/plan[íi]cie/i, "fa-wheat-awn"]
];
/** Um terreno misto recebe um ícone para cada parte. */
export const terrainIcons = terrain =>
  TERRAIN.filter(([pattern]) => pattern.test(terrain ?? "")).map(([, glyph]) => glyph);
