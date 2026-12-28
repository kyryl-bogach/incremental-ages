import type { Point } from '../sim/game.ts';
import { mapOf } from './layout.ts';

export const portrait = matchMedia('(orientation: portrait)');
export const landscapeMap = mapOf(0, false);

export class View {
  map = landscapeMap;
  k = 1;
  x = 0;
  y = 0;
  width = 0;
  height = 0;

  fit(width: number, height: number, touch: boolean, zoom: number, land = 0): void {
    this.width = width;
    this.height = height;
    this.map = mapOf(land, touch && portrait.matches);
    const { tall, w, h, town } = this.map;
    const top = touch ? 0 : width <= 1260 ? 150 : 78, bottom = touch ? 0 : 114;
    const available = height - top - bottom;
    // On short phones crop only the forest and the approaches to the outer sites.
    const span = tall ? Math.max(1100, Math.min(h, available / 0.45)) : h;
    this.k = Math.min(width / (w + 24), available / span) * zoom;
    const far = (zoom - 1) / 0.75;
    // The close view of the menus follows the castle.
    this.x = (width - w * this.k) / 2 + (tall ? 0 : far * Math.min(width * 0.2, 340)) + far * (w / 2 - town.x) * this.k;
    this.y = top + (available - h * this.k) / 2 + far * (50 + (tall ? h / 2 : 300) - town.y) * this.k;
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
    const tower = this.map.place.towers.findIndex(t => t.x === at.x && t.y === at.y);
    if (tower >= 0) return this.map.towers[tower];
    const camp = this.map.place.camps.findIndex(c => c.x === at.x && c.y === at.y);
    return this.map.camps[camp] ?? this.map.project(at);
  }

  // The simulation already subtracts the height of the shooter from its ground position.
  arrowOrigin(from: Point): Point {
    const tower = this.map.place.towers.findIndex(t => t.x === from.x && t.y - 20 === from.y);
    const lift = tower >= 0 ? 20 : from.x === this.map.place.town.x && from.y === this.map.place.town.y - 30 ? 30 : 14;
    const at = this.map.towers[tower] ?? this.map.project({ x: from.x, y: from.y + lift });
    return { x: at.x, y: at.y - lift };
  }

  toMap(x: number, y: number): Point {
    return this.map.project({ x: (x - this.x) / this.k, y: (y - this.y) / this.k });
  }
}
