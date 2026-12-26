import { HexGeometry, offsetOf } from "./geometry.mjs";

const colorOf = zone => Number.parseInt(zone.color.slice(1), 16);

export class BorderLayer extends PIXI.Container {
  constructor(store, showBorders) {
    super();
    this.store = store;
    this.showBorders = showBorders;
    this.geometry = new HexGeometry(canvas.grid);
    this.eventMode = "none";
    this.zIndex = 1;
    this.borders = this.addChild(new PIXI.Graphics());
    this.hover = this.addChild(new PIXI.Graphics());
    this.edges = {};
  }

  /** Proporcional ao hex (base = hex de 200 px); engrossa em mapa grande com hex pequeno, sem cobrir o hex. */
  #width(base, min) {
    const { size } = canvas.grid;
    const { sceneWidth, sceneHeight } = canvas.dimensions;
    const byMap = Math.min(Math.max(sceneWidth, sceneHeight) / 5000, size / 50);
    return Math.max(min, base * Math.max(size / 200, byMap));
  }

  draw() {
    const { data } = this.store;
    this.visible = this.showBorders();
    this.edges = this.geometry.zoneEdges(data.hexes);
    this.borders.clear();
    for (const [id, edges] of Object.entries(this.edges)) {
      const zone = data.zones[id];
      if (!zone) continue;
      this.borders.lineStyle({ width: this.#width(8, 3), color: colorOf(zone), alpha: 0.75, cap: "round" });
      this.#strokeEdges(this.borders, edges);
    }
  }

  highlight(key) {
    const { data } = this.store;
    this.hover.clear();
    const id = key && data.hexes[key];
    const zone = data.zones[id];
    if (!zone) return;
    const color = colorOf(zone);
    this.hover.lineStyle({ width: this.#width(20, 8), color, alpha: 0.35, cap: "round" });
    this.#strokeEdges(this.hover, this.edges[id] ?? []);
    this.hover.lineStyle({ width: this.#width(10, 4), color: 0xffffff, alpha: 0.9, cap: "round" });
    this.#strokeEdges(this.hover, this.edges[id] ?? []);
    this.hover.lineStyle({ width: this.#width(5, 2), color, alpha: 1 }).beginFill(color, 0.25);
    this.hover.drawPolygon(canvas.grid.getVertices(offsetOf(key)).flatMap(p => [p.x, p.y]));
    this.hover.endFill();
  }

  #strokeEdges(graphics, edges) {
    for (const { hex, points: [ax, ay, bx, by] } of edges) {
      if (this.store.canSee(hex)) graphics.moveTo(ax, ay).lineTo(bx, by);
    }
  }
}
