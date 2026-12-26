/** Funções puras: dependem só de uma grade com getOffset, getCenterPoint e getVertices. */
export const keyOf = ({ i, j }) => `${i}_${j}`;
export const offsetOf = key => {
  const [i, j] = key.split("_").map(Number);
  return { i, j };
};

/** Lados de cada hex e o vizinho do outro lado. O cache evita recalcular a cada pincelada. */
export class HexGeometry {
  #sides = new Map();

  constructor(grid) {
    this.grid = grid;
  }

  sides(key) {
    let sides = this.#sides.get(key);
    if (sides) return sides;
    const offset = offsetOf(key);
    const c = this.grid.getCenterPoint(offset);
    const v = this.grid.getVertices(offset);
    sides = v.map((a, n) => {
      const b = v[(n + 1) % v.length];
      const neighbor = keyOf(this.grid.getOffset({ x: a.x + b.x - c.x, y: a.y + b.y - c.y }));
      return { neighbor, points: [a.x, a.y, b.x, b.y] };
    });
    this.#sides.set(key, sides);
    return sides;
  }

  /** Hex central e todos a até `radius` passos: 1, 7 ou 19 hexes para raio 0, 1 ou 2. */
  disk(key, radius) {
    const found = new Set([key]);
    let ring = [key];
    for (let step = 0; step < radius; step++) {
      const next = [];
      for (const hex of ring) {
        for (const { neighbor } of this.sides(hex)) {
          if (found.has(neighbor)) continue;
          found.add(neighbor);
          next.push(neighbor);
        }
      }
      ring = next;
    }
    return [...found];
  }

  /** Agrupa por região os lados que separam hexes de regiões diferentes. */
  zoneEdges(hexes) {
    const edges = {};
    for (const [key, zone] of Object.entries(hexes)) {
      for (const { neighbor, points } of this.sides(key)) {
        if (hexes[neighbor] !== zone) (edges[zone] ??= []).push({ hex: key, points });
      }
    }
    return edges;
  }
}
