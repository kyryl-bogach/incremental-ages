import { LANDS, MAP } from '../sim/data.ts';
import { BRIDGE, isUpright, type Point } from '../sim/terrain.ts';
import { toCliff, toLine } from './layout.ts';

// The simulation lets many units share one point. This code moves only their pictures, so that a fight reads as a crowd.

export interface Body {
  id: number;
  /** The point of the simulation, on the screen map. */
  x: number; y: number;
  /** How far the picture stands from that point. */
  ox: number; oy: number;
  /** Half of the ground that it needs. */
  room: number;
}

const CELL = 64, COLS = Math.ceil(MAP.w / CELL) + 4, SIZE = COLS * COLS;
/** The ground lies flat, so two units need less room from top to bottom than from side to side. */
const FLAT = 1.7;
/** How far a picture can stand from its unit. A click on a unit must still work. */
const LIMIT = 58;
const head = new Int32Array(SIZE);
let next = new Int32Array(256);
const cellOf = (v: number) => Math.max(0, Math.min(COLS - 1, Math.floor(v / CELL) + 2));

/** Pushes the pictures apart a little on each frame, and lets them come back when there is room. */
export function spread(bodies: readonly Body[], dt: number, dry: (x: number, y: number) => boolean): void {
  if (dt <= 0) return;
  if (next.length < bodies.length) next = new Int32Array(bodies.length * 2);
  head.fill(-1);
  const back = Math.exp(-dt * 0.9), push = Math.min(0.5, dt * 9);
  bodies.forEach((b, i) => {
    b.ox *= back;
    b.oy *= back;
    const cell = cellOf(b.y + b.oy) * COLS + cellOf(b.x + b.ox);
    next[i] = head[cell];
    head[cell] = i;
  });
  bodies.forEach((a, i) => {
    const ax = a.x + a.ox, ay = a.y + a.oy, col = cellOf(ax), row = cellOf(ay);
    for (let r = Math.max(0, row - 1); r <= Math.min(COLS - 1, row + 1); r++) for (let c = Math.max(0, col - 1); c <= Math.min(COLS - 1, col + 1); c++) {
      for (let j = head[r * COLS + c]; j >= 0; j = next[j]) {
        if (j <= i) continue;
        const b = bodies[j], room = a.room + b.room;
        let dx = b.x + b.ox - ax, dy = (b.y + b.oy - ay) * FLAT;
        const square = dx * dx + dy * dy;
        if (square >= room * room) continue;
        let d = Math.sqrt(square);
        // Two units on the same point leave it in a direction of their own.
        if (d < 0.5) { const angle = (a.id * 7 + b.id) * 2.4; dx = Math.cos(angle); dy = Math.sin(angle); d = 1; }
        const k = ((room - d) * push) / d, heavy = b.room ** 2 / (a.room ** 2 + b.room ** 2);
        a.ox -= dx * k * heavy; a.oy -= (dy * k * heavy) / FLAT;
        b.ox += dx * k * (1 - heavy); b.oy += (dy * k * (1 - heavy)) / FLAT;
      }
    }
  });
  for (const b of bodies) {
    const d = Math.hypot(b.ox, b.oy);
    if (d > LIMIT) { b.ox *= LIMIT / d; b.oy *= LIMIT / d; }
    // Nobody stands on the lava or on a rock because of the crowd.
    for (let i = 0; i < 3 && !dry(b.x + b.ox, b.y + b.oy); i++) { b.ox *= 0.6; b.oy *= 0.6; }
  }
}

const GRID = 10, WIDE = Math.ceil(MAP.w / GRID), HIGH = Math.ceil(MAP.h / GRID);
const grounds = new Map<number, Uint8Array>();
/** Tells if a unit can stand at this point of the map of the land. */
export function isDry(land: number, p: Point): boolean {
  const { terrain } = LANDS[land];
  if (!terrain) return true;
  let grid = grounds.get(land);
  if (!grid) {
    const { river = [], bridges = [] } = terrain;
    grid = new Uint8Array(WIDE * HIGH);
    for (let i = 0; i < grid.length; i++) {
      const at = { x: (i % WIDE + 0.5) * GRID, y: (Math.floor(i / WIDE) + 0.5) * GRID };
      const over = bridges.some((b) => {
        const [along, across] = isUpright(river, b) ? [at.x - b.x, at.y - b.y] : [at.y - b.y, at.x - b.x];
        return Math.abs(along) < BRIDGE.reach && Math.abs(across) < 24;
      });
      grid[i] = Number(over || ((!river.length || toLine(at, river) > 36) && toCliff(at, land) > 0));
    }
    grounds.set(land, grid);
  }
  const x = Math.floor(p.x / GRID), y = Math.floor(p.y / GRID);
  return x < 0 || y < 0 || x >= WIDE || y >= HIGH || grid[y * WIDE + x] === 1;
}
