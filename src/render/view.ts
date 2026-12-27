import { MAP, SITES, TC } from '../sim/data.ts';
import { CAMP_AT, TOWER_AT, type Point } from '../sim/game.ts';

export const portrait = matchMedia('(orientation: portrait)');
const straight = (p: Point) => p;
const transpose = (p: Point) => ({ x: p.y, y: p.x });

function layout(tall: boolean) {
  // Transposition is its own inverse. Apply sprite offsets after projection so the art stays upright.
  const project = tall ? transpose : straight;
  const { x: w, y: h } = project({ x: MAP.w, y: MAP.h });
  const town = project(TC), sites = SITES.map(project);
  const around = (center: Point | Point[], offsets: number[][]) => offsets.map(([x, y], i) => {
    const at = Array.isArray(center) ? center[i] : center;
    return { x: at.x + x, y: at.y + y };
  });
  const houses = around(town, tall
    ? [[-146, 45], [-196, 60], [-120, 100], [95, 98], [139, 158], [78, 171], [142, 210]]
    : [[-120, 104], [122, 106], [-92, 148], [-176, 120], [94, 150], [-152, 164], [-210, 150]]);
  const monuments = around(town, tall ? [[-185, -13], [155, -122], [187, 300]] : [[-112, -116], [112, -116], [192, 182]]);
  const camps = tall ? around(sites, [[56, 12], [-48, 32], [56, -10], [-65, 26], [-68, 0], [65, 26]]) : CAMP_AT;
  const towers = tall ? around(sites, [[-58, -28], [64, -8], [-64, 0], [76, 8], [76, 24], [-68, 8]]) : TOWER_AT;
  const signs = tall ? around(sites, [[-129, 10], [18, 82], [0, 76], [0, 88], [0, 57], [0, 88]])
    : SITES.map(s => ({ x: s.x, y: s.y + (s.rich ? 48 : s.y > TC.y ? 30 : 40) }));
  return { tall, project, w, h, town, sites, houses, monuments, camps, towers, signs };
}

export const landscapeMap = layout(false);
const portraitMap = layout(true);

export class View {
  map = landscapeMap;
  k = 1;
  x = 0;
  y = 0;
  width = 0;
  height = 0;

  fit(width: number, height: number, touch: boolean, zoom: number): void {
    this.width = width;
    this.height = height;
    this.map = touch && portrait.matches ? portraitMap : landscapeMap;
    const { tall, w, h } = this.map;
    const top = touch ? 0 : 62, bottom = touch ? 0 : 114;
    const available = height - top - bottom;
    // On short phones crop only the forest and the approaches to the outer sites.
    const span = tall ? Math.max(1100, Math.min(h, available / 0.45)) : h;
    this.k = Math.min(width / (w + 24), available / span) * zoom;
    const far = (zoom - 1) / 0.75;
    this.x = (width - w * this.k) / 2 + (tall ? 0 : far * Math.min(width * 0.2, 340));
    this.y = top + (available - h * this.k) / 2 + far * 50 * this.k;
  }

  marker(site: number): Point {
    const sign = this.map.signs[site];
    const y = sign.y + (this.map.tall ? 0 : 10 / this.k);
    return { x: sign.x, y: Math.min((this.height - this.y - 23) / this.k, y) };
  }

  // A chest can spawn behind a marker. Shift the picture and its tap target together.
  chest(at: Point): Point {
    const p = this.map.project(at);
    const top = (22 - this.y) / this.k, bottom = (this.height - 22 - this.y) / this.k;
    let y = Math.max(top, Math.min(bottom, p.y));
    for (let i = 0; i < this.map.signs.length; i++) {
      const m = this.marker(i);
      if (Math.abs(m.x - p.x) * this.k > 48 || Math.abs(m.y - y) * this.k > 40) continue;
      const gap = 44 / this.k;
      y = m.y + gap > bottom || (y < m.y && m.y - gap >= top) ? m.y - gap : m.y + gap;
    }
    return { x: p.x, y };
  }

  building(at: Point): Point {
    const tower = TOWER_AT.findIndex(t => t.x === at.x && t.y === at.y);
    if (tower >= 0) return this.map.towers[tower];
    const camp = CAMP_AT.findIndex(c => c.x === at.x && c.y === at.y);
    return this.map.camps[camp] ?? this.map.project(at);
  }

  // The simulation already subtracts the height of the shooter from its ground position.
  arrowOrigin(from: Point): Point {
    if (!this.map.tall) return from;
    const tower = TOWER_AT.findIndex(t => t.x === from.x && t.y - 20 === from.y);
    const lift = tower >= 0 ? 20 : from.x === TC.x && from.y === TC.y - 30 ? 30 : 14;
    const at = this.map.towers[tower] ?? this.map.project({ x: from.x, y: from.y + lift });
    return { x: at.x, y: at.y - lift };
  }

  toMap(x: number, y: number): Point {
    return this.map.project({ x: (x - this.x) / this.k, y: (y - this.y) / this.k });
  }
}
