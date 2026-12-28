import { LANDS, MAP } from '../sim/data.ts';
import { PLACES, type Point } from '../sim/game.ts';
import { isUpright } from '../sim/terrain.ts';

// Decides where the pictures of each land stand: signs, camps, towers, landmarks and houses.
// The simulation knows only the sites and the castle, so this code can move a picture to a free place.

const straight = (p: Point) => p;
const transpose = (p: Point) => ({ x: p.y, y: p.x });

/** Left, top, right and bottom, from the ground point of a picture. */
type Box = [number, number, number, number];
const at = (p: Point, [l, t, r, b]: Box): Box => [p.x + l, p.y + t, p.x + r, p.y + b];
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const CASTLE: Box = [-112, -140, 112, 62], CAMP: Box = [-38, -46, 38, 18], TOWER: Box = [-32, -100, 32, 22];
const LANDMARK: Box = [-58, -104, 58, 14], HOUSE: Box = [-32, -58, 32, 8];
const NODES: Record<'near' | 'rich', Box> = { near: [-48, -58, 48, 30], rich: [-78, -72, 78, 38] };

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}
export const toLine = (p: Point, line: Point[]) => line.slice(1).reduce((d, b, i) => Math.min(d, toSegment(p, line[i], b)), Infinity);
/** How far a point is from the nearest cliff. It is negative inside. */
export const toCliff = (p: Point, land: number) => (LANDS[land].terrain?.cliffs ?? []).reduce((d, c) => {
  const x = Math.max(c.x - p.x, p.x - c.x - c.w), y = Math.max(c.y - p.y, p.y - c.y - c.h);
  return Math.min(d, x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y));
}, Infinity);
/** The roads from the castle to the sites, over the bridges. */
export const roadsOf = (land: number): Point[][] => PLACES[land].sites.map((s) => PLACES[land].paths.route(PLACES[land].town, s));

function layout(land: number, tall: boolean) {
  // Transposition is its own inverse. Place the pictures after the projection, so the art stays upright.
  const project = tall ? transpose : straight;
  const { x: w, y: h } = project({ x: MAP.w, y: MAP.h });
  const place = PLACES[land], sites = place.sites.map(project), town = project(place.town), wonder = project(place.wonder);
  // The footprint lies under the drawing. Keep the spires inside the field and the gate clear of the castle.
  const gate = tall ? { x: wonder.x - 14, y: wonder.y + 50 } : { x: wonder.x, y: wonder.y + 100 };
  const sign: Box = tall ? [-52, -32, 52, 32] : [-82, 6, 82, 74];
  const river = LANDS[land].terrain?.river ?? [], roads = roadsOf(land);
  const bridges = (LANDS[land].terrain?.bridges ?? []).map((p) => at(project(p), isUpright(river, p) !== tall ? [-74, -46, 74, 46] : [-46, -74, 46, 74]));
  const taken: Box[] = [...bridges, at(town, CASTLE), at(gate, [-94, -200, 94, 8]), ...sites.map((s, i) => at(s, NODES[place.sites[i].rich ? 'rich' : 'near']))];

  /** How bad a place is: what it covers, then how far it is from the best place. */
  const cost = (p: Point, box: Box, best: Point, clear: number, weight: number): number => {
    const it = at(p, box), ground = project(p);
    let bad = taken.reduce((sum, other) => sum + overlap(it, other), 0);
    bad += 60 * (Math.max(0, 6 - it[0]) + Math.max(0, it[2] - w + 6) + Math.max(0, (tall ? 90 : 4) - it[1]) + Math.max(0, it[3] - h + (tall ? 40 : 0)));
    if (clear > 0) {
      const spots = [it[0], p.x, it[2]].flatMap((x) => [it[1], (it[1] + it[3]) / 2, it[3]].map((y) => project({ x, y })));
      for (const c of spots) bad += 60 * Math.max(0, 40 - toLine(c, river)) + 60 * Math.max(0, 10 - toCliff(c, land));
      bad += 30 * roads.reduce((sum, road) => sum + Math.max(0, clear - toLine(ground, road)), 0);
    }
    return bad * weight + Math.hypot(p.x - best.x, p.y - best.y);
  };
  const settle = (options: Point[], box: Box, best: Point, clear = 0, weight = 10): Point => {
    let pick = options[0], least = Infinity;
    for (const p of options) { const c = cost(p, box, best, clear, weight); if (c < least) { least = c; pick = p; } }
    taken.push(at(pick, box));
    return pick;
  };
  const around = (s: Point, list: number[][]) => list.map(([x, y]) => ({ x: s.x + x, y: s.y + y }));

  const signs = sites.map((s, i) => {
    const low = tall ? (place.sites[i].rich ? 86 : 78) : place.sites[i].rich ? 50 : 46, wide = tall ? 118 : 172;
    return settle(around(s, [[0, low], [30, low], [-30, low], [60, low], [-60, low], [0, tall ? -106 : -150], [wide, 0], [-wide, 0], [wide, -40], [-wide, -40]]), sign, { x: s.x, y: s.y + low }, 0, 0.1);
  });
  const camps: Point[] = [], towers: Point[] = [];
  sites.forEach((s, i) => {
    const r = place.sites[i].rich ? 112 : 84, spots = around(s, [[-r, -4], [r, -4], [-r, -40], [r, -40], [0, -76], [-r, 30], [r, 30], [-60, -80], [60, -80]]);
    camps.push(settle(spots, CAMP, project(place.camps[i])));
    towers.push(settle(spots, TOWER, project(place.towers[i])));
  });
  const free: Point[] = [];
  for (let y = town.y - 420; y <= town.y + 420; y += 14) for (let x = town.x - 420; x <= town.x + 420; x += 14) free.push({ x, y });
  // The landmarks stand at three sides of the castle, and the houses fill what is left.
  const monuments = around(town, [[-190, 60], [190, 60], [150, 240]]).map((best) => settle(free, LANDMARK, best, 46));
  const houses = around(town, [[-150, 110], [-190, 150], [150, 110], [-120, 180], [200, 140], [120, 180], [-240, 110]]).map((best) => settle(free, HOUSE, best, 36));
  return { land, place, tall, project, w, h, town, wonder, gate, sites, houses, monuments, camps, towers, signs };
}

const maps = new Map<string, ReturnType<typeof layout>>();
export function mapOf(land: number, tall: boolean): ReturnType<typeof layout> {
  const key = `${land}${tall}`;
  if (!maps.has(key)) maps.set(key, layout(land, tall));
  return maps.get(key)!;
}
