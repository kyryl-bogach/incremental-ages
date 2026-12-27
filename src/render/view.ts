import { MAP, TC, WONDER_AT } from '../sim/data.ts';
import { PLACES, type Point } from '../sim/game.ts';

export const portrait = matchMedia('(orientation: portrait)');
const straight = (p: Point) => p;
const transpose = (p: Point) => ({ x: p.y, y: p.x });

// Offsets are in screen axes. Each row gives the camp, tower and sign for one site.
const WEST = [108, -12, -104, 0, 0, 50], EAST = [-108, -12, 104, 0, 0, 50];
const SOUTH = [-86, 0, 84, 0, 0, 46];
const LEFT = [0, -76, -82, 0, -32, 46], RIGHT = [0, -94, 82, 0, 32, 46];
const wide = [
  [LEFT, SOUTH, RIGHT, WEST, EAST, WEST],
  [LEFT, RIGHT, SOUTH, WEST, EAST, WEST],
  [[0, -72, -82, 0, -58, 46], [0, -94, 82, 0, 58, 46], SOUTH, WEST, EAST, [-108, -12, 104, 10, 0, 50]],
  [[-85, 0, 0, -72, 0, 46], [85, 0, 0, -98, 0, 46], [0, -76, -82, 0, -78, 46], WEST, EAST, EAST],
  [[0, -76, 82, 0, 18, 46], [0, -96, -82, 0, -26, 46], SOUTH, WEST, EAST, [0, -80, 104, 0, 0, 50]],
];
const LOW = [-108, 0, 104, 0, 0, 86], HIGH = [108, 0, -96, 0, 0, 86];
const BELOW = [-86, 0, 84, 0, 0, 80];
const SIDE = [0, -94, 82, 0, 16, 86];
const upright = [
  [[84, -8, -82, -20, 20, -106], SIDE, [84, 0, -82, 0, 0, 80], LOW, LOW, [108, 0, -70, -82, 0, 86]],
  [[-86, 0, 76, -55, 180, 0], BELOW, SIDE, HIGH, HIGH, LOW],
  [[86, -42, -102, -22, 190, -48], BELOW, SIDE, HIGH, HIGH, [-108, 0, 104, 0, 12, 86]],
  [[-84, -26, 90, 0, 88, 82], BELOW, [-84, 0, 76, -78, -115, -88], HIGH, HIGH, LOW],
  [[-86, 0, 84, 40, -12, 82], [-86, -8, 84, -32, 172, 0], [0, -96, 82, 0, 16, 82], HIGH, HIGH, LOW],
];

function layout(land: number, tall: boolean) {
  // Transposition is its own inverse. Apply sprite offsets after projection so the art stays upright.
  const project = tall ? transpose : straight;
  const { x: w, y: h } = project({ x: MAP.w, y: MAP.h });
  const place = PLACES[land], sites = place.sites.map(project), town = project(TC), wonder = project(WONDER_AT);
  // The footprint lies under the drawing. Keep the spires inside the field and the gate clear of the castle.
  const gate = tall ? { x: wonder.x - 14, y: wonder.y + 50 } : { x: wonder.x, y: wonder.y + 100 };
  const around = (center: Point | Point[], offsets: number[][]) => offsets.map(([x, y], i) => {
    const at = Array.isArray(center) ? center[i] : center;
    return { x: at.x + x, y: at.y + y };
  });
  const offsets = (tall ? upright : wide)[land];
  const positions = (i: number) => around(sites, offsets.map(row => row.slice(i, i + 2)));
  const resources = sites.slice();
  if (tall && land === 2) resources[0] = { x: sites[0].x - 22, y: sites[0].y - 14 };
  if (tall && land === 3) resources[0] = { x: sites[0].x + 8, y: sites[0].y };
  const camps = positions(0), towers = positions(2), signs = positions(4);
  const houses = around(town, (tall ? vertical : horizontal)[land].slice(3));
  const monuments = around(town, (tall ? vertical : horizontal)[land].slice(0, 3));
  return { land, place, tall, project, w, h, town, wonder, gate, sites, resources, houses, monuments, camps, towers, signs };
}

// The three landmarks come first, then the houses. All offsets start at the castle.
const horizontal = [
  [[-365, 24], [355, -172], [199, 204], [-140, 100], [-204, 128], [-156, 192], [-232, 192], [148, 96], [212, 88], [276, 92]],
  [[-161, -104], [163, -112], [207, 244], [-248, -96], [-248, -160], [260, -92], [336, 16], [-156, 212], [-220, 228], [20, 132]],
  [[-201, 168], [179, 140], [-313, 156], [-140, 60], [-112, 140], [-168, 232], [268, 48], [268, 112], [196, 268], [132, 272]],
  [[-409, 48], [167, -92], [299, 96], [-204, 72], [-268, 72], [-332, 112], [204, -28], [212, 36], [288, -12], [276, 256]],
  [[-161, -100], [163, -100], [-357, 228], [-248, -84], [-256, -20], [-332, 44], [252, -88], [256, -24], [332, 44], [188, 256]],
];
const vertical = [
  [[163, -200], [-205, 312], [179, 292], [60, 108], [100, 172], [68, 236], [92, 300], [-200, 376], [-136, 376], [-216, 440]],
  [[-177, -188], [-161, 156], [211, 240], [-196, 224], [-148, 288], [-216, 288], [232, -232], [40, -248], [136, 304], [200, 304]],
  [[179, -220], [43, 152], [-1, 328], [132, 192], [204, 192], [68, 216], [-232, 268], [-160, 348], [-236, 332], [-176, 412]],
  [[-201, 156], [-53, 284], [171, -280], [-164, 232], [-236, 244], [-184, 308], [-248, 328], [-12, 128], [36, 220], [48, 284]],
  [[-189, -200], [-181, 172], [255, 308], [-196, 240], [-124, 248], [-220, 304], [-148, 312], [-24, 324], [56, 108], [232, -228]],
];

const maps = PLACES.map((_, land) => [layout(land, false), layout(land, true)]);
export const mapOf = (land: number, tall: boolean) => maps[land][tall ? 1 : 0];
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
    const { tall, w, h } = this.map;
    const top = touch ? 0 : width <= 1260 ? 150 : 78, bottom = touch ? 0 : 114;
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
    const tower = this.map.place.towers.findIndex(t => t.x === at.x && t.y === at.y);
    if (tower >= 0) return this.map.towers[tower];
    const camp = this.map.place.camps.findIndex(c => c.x === at.x && c.y === at.y);
    return this.map.camps[camp] ?? this.map.project(at);
  }

  // The simulation already subtracts the height of the shooter from its ground position.
  arrowOrigin(from: Point): Point {
    const tower = this.map.place.towers.findIndex(t => t.x === from.x && t.y - 20 === from.y);
    const lift = tower >= 0 ? 20 : from.x === TC.x && from.y === TC.y - 30 ? 30 : 14;
    const at = this.map.towers[tower] ?? this.map.project({ x: from.x, y: from.y + lift });
    return { x: at.x, y: at.y - lift };
  }

  toMap(x: number, y: number): Point {
    return this.map.project({ x: (x - this.x) / this.k, y: (y - this.y) / this.k });
  }
}
