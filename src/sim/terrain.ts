export interface Point { x: number; y: number }

/** What stops a walk. A river needs a bridge, and a cliff needs a way around. */
export interface Terrain {
  /** The middle line of the river. When the last point is the first one, the river is a ring. */
  river?: Point[];
  /** Points on the river. A bridge goes straight across, along one axis. */
  bridges?: Point[];
  cliffs?: { x: number; y: number; w: number; h: number }[];
  /** Points where a walk can turn, apart from the ends of the bridges. */
  turns?: Point[];
}

/** From the middle of a bridge: how far the gap in the banks goes, where the banks are, and where the bridge ends. */
export const BRIDGE = { half: 42, bank: 28, reach: 52 };
/** A unit this near to a turn takes the next one. */
const NEAR = 24;
const CELL = 16;

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const side = (a: Point, b: Point, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const cross = (a: Point, b: Point, c: Point, d: Point) => side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;

/** True when the river goes from top to bottom at this bridge. */
export function isUpright(river: Point[], bridge: Point): boolean {
  let best = Infinity, upright = true;
  for (let i = 1; i < river.length; i++) {
    const a = river[i - 1], b = river[i], d = away(bridge, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    if (d < best) { best = d; upright = Math.abs(b.y - a.y) > Math.abs(b.x - a.x); }
  }
  return upright;
}

/** Finds the way around the terrain of one land. With no terrain each walk is a straight line. */
export class Paths {
  private readonly walls: [Point, Point][] = [];
  private readonly turns: Point[] = [];
  /** The length of the shortest walk between two turns, and the first turn of that walk. */
  private readonly far: number[][] = [];
  /** The turns that each cell of the map sees, as bits. */
  private readonly seen = new Map<number, number>();

  constructor({ river = [], bridges = [], cliffs = [], turns = [] }: Terrain = {}) {
    // Each bank is a wall, so nobody turns on the water. A gap opens at each bridge.
    for (const bank of [-BRIDGE.bank, BRIDGE.bank]) for (let i = 1; i < river.length; i++) {
      const p = river[i - 1], q = river[i], d = away(p, q), dx = (q.y - p.y) / d * bank, dy = (p.x - q.x) / d * bank;
      const n = Math.ceil(d / 8), at = (k: number) => ({ x: p.x + dx + (q.x - p.x) * k / n, y: p.y + dy + (q.y - p.y) * k / n });
      let from: Point | null = null;
      for (let k = 0; k <= n; k++) {
        const here = at(k), open = bridges.some((it) => away(it, here) < BRIDGE.half);
        if (from && (open || k === n)) this.walls.push([from, here]);
        if (open) from = null;
        else from ??= here;
      }
    }
    for (const { x, y, w, h } of cliffs) {
      const [a, b, c, d] = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
      this.walls.push([a, b], [b, c], [c, d], [d, a]);
    }
    for (const { x, y } of bridges) for (const k of [-BRIDGE.reach, BRIDGE.reach]) this.turns.push(isUpright(river, { x, y }) ? { x: x + k, y } : { x, y: y + k });
    this.turns.push(...turns);
    this.far = this.turns.map((a) => this.turns.map((b) => (this.blocked(a, b) ? Infinity : away(a, b))));
    this.turns.forEach((_, k) => this.far.forEach((row) => row.forEach((d, j) => { row[j] = Math.min(d, row[k] + this.far[k][j]); })));
  }

  blocked(a: Point, b: Point): boolean { return this.walls.some(([c, d]) => cross(a, b, c, d)); }

  private view(p: Point): number {
    const i = Math.floor(p.x / CELL), j = Math.floor(p.y / CELL), key = (j + 64) * 512 + i + 64;
    let bits = this.seen.get(key);
    if (bits === undefined) {
      const at = { x: (i + 0.5) * CELL, y: (j + 0.5) * CELL };
      bits = this.turns.reduce((sum, it, n) => sum | (this.blocked(at, it) ? 0 : 1 << n), 0);
      this.seen.set(key, bits);
    }
    return bits;
  }

  /** The point to walk to now: the target when the way is clear, and the next turn when it is not. */
  next(from: Point, to: Point): Point {
    if (this.walls.length === 0 || !this.blocked(from, to)) return to;
    const near = this.view(from), last = this.view(to);
    let best = Infinity, turn = to;
    for (let i = 0; i < this.turns.length; i++) {
      const first = away(from, this.turns[i]);
      if (!(near & (1 << i)) || first < NEAR) continue;
      for (let j = 0; j < this.turns.length; j++) {
        const d = last & (1 << j) ? first + this.far[i][j] + away(this.turns[j], to) : Infinity;
        if (d < best) { best = d; turn = this.turns[i]; }
      }
    }
    return turn;
  }

  /** All the points of the walk, with both ends. */
  route(from: Point, to: Point): Point[] {
    const points = [from];
    for (let i = 0; i <= this.turns.length && points.at(-1) !== to; i++) points.push(this.next(points.at(-1)!, to));
    return points;
  }

  length(from: Point, to: Point): number {
    if (this.walls.length === 0) return away(from, to);
    const points = this.route(from, to);
    return points.reduce((sum, p, i) => sum + (i ? away(points[i - 1], p) : 0), 0);
  }
}
