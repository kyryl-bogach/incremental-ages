import { LANDS, MAP } from '../sim/data.ts';
import { BRIDGE, isUpright, type Point } from '../sim/terrain.ts';
import { roadsOf, toCliff, toLine } from './layout.ts';
import type { View } from './view.ts';
import { sequence } from './pixels.ts';
import { image, PIXEL } from './sprites.ts';

/** The landscape around the map. It fills the screen at any window shape. */
export const MARGIN = { x: 720, y: 460 };

const terrain = {
  valley: ['#3c7a42', '#468642', '#549445', '#66a34a', '#7cb453', '#8d6a45', '#ab8353', '#c49c66', '#d8b67e', '#1f4a3a'],
  steppe: ['#98733a', '#ad893f', '#c59f4f', '#d3b352', '#e3c667', '#855538', '#a16e41', '#b7824c', '#d09c64', '#907039'],
  north: ['#86a7bc', '#a7c7d7', '#bfd9e7', '#d8ebef', '#eaf7fa', '#59768a', '#85959f', '#9fa9aa', '#b6c4c6', '#264364'],
  desert: ['#cd813d', '#df994a', '#ecae5a', '#f3bd6c', '#ffcf80', '#a45a36', '#bb6b37', '#d38243', '#e59b52', '#a35232'],
  horde: ['#44323c', '#554049', '#654b4f', '#795952', '#926458', '#352532', '#47303a', '#51353a', '#654141', '#271c2b'],
};
/** From the bank to the deep middle. */
const water = {
  ice: ['#e8faff', '#a0d4e4', '#759dbb', '#4d7c9c', '#3b678b', '#2f547a'],
  lava: ['#1b1218', '#7a2417', '#c43d17', '#ef7b2f', '#ffb340', '#ffe07a'],
};
const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function noise(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function smooth(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = (x - xi) ** 2 * (3 - 2 * (x - xi)), fy = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const top = noise(xi, yi) * (1 - fx) + noise(xi + 1, yi) * fx, low = noise(xi, yi + 1) * (1 - fx) + noise(xi + 1, yi + 1) * fx;
  return top * (1 - fy) + low * fy;
}

/** The river in motion: pictures that follow each other in a loop, and their place on the ground, in art pixels. */
export interface Flow { frames: HTMLCanvasElement[]; x: number; y: number }
/** One point of the river. `along` is the way from its spring, and `across` the way from its middle line. */
interface Wet { at: number; depth: number; along: number; across: number }

/** The point of the river line that is nearest, as a way along the line and a way across it. */
function onLine(p: Point, line: Point[]): [number, number] {
  let best = Infinity, along = 0, across = 0, before = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy);
    const k = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (long * long)));
    const d = Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
    if (d < best) { best = d; along = before + long * k; across = d * Math.sign(dx * (p.y - a.y) - dy * (p.x - a.x)); }
    before += long;
  }
  return [along, across];
}

const FRAMES = 14, WAVE = 7, WAVES_IN_LOOP = 6;
/** Paints the river again for each moment of the loop. What stands over the river, like a bridge, stays as it is. */
function paintFlow(canvas: HTMLCanvasElement, wet: Wet[], colors: number[][], lava: boolean): Flow {
  const { width } = canvas, now = canvas.getContext('2d')!.getImageData(0, 0, width, canvas.height).data;
  const free = wet.filter(({ at, depth }) => {
    const c = colors[Math.max(0, Math.min(5, Math.floor(depth)))];
    return c.every((v, i) => Math.abs(now[at * 4 + i] - v) < 3);
  });
  const xs = free.map((p) => p.at % width), ys = free.map((p) => Math.floor(p.at / width));
  const min = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity), max = (list: number[]) => list.reduce((a, b) => Math.max(a, b), 0);
  const x = min(xs), y = min(ys), w = max(xs) - x + 1, h = max(ys) - y + 1;
  // The noise repeats along the river, so the last picture joins the first one.
  const noiseAt = (along: number, across: number, seed: number) => {
    const u = ((along % WAVES_IN_LOOP) + WAVES_IN_LOOP) % WAVES_IN_LOOP, i = Math.floor(u), k = (u - i) ** 2 * (3 - 2 * (u - i));
    const at = (n: number) => smooth(((n % WAVES_IN_LOOP) + 0.5) * 7 + seed, across);
    return at(i) + (at(i + 1) - at(i)) * k;
  };
  const frames = Array.from({ length: FRAMES }, (_, f) => {
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    c.width = w;
    c.height = h;
    const img = ctx.createImageData(w, h), shift = (f / FRAMES) * WAVES_IN_LOOP;
    free.forEach(({ depth, along, across }, n) => {
      const far = along / PIXEL / WAVE, side = across / PIXEL / 5 + 40;
      let value = depth;
      if (lava) value += (noiseAt(far - shift, side, 0) - 0.42) * 3.2 * Math.min(1, depth / 2);
      else if (depth > 2.4) {
        const crest = noiseAt(far - shift, side * 1.5, 90);
        value = crest > 0.76 ? 1 : crest > 0.66 ? 2 : depth + (crest - 0.5) * 2;
      }
      const color = colors[Math.max(0, Math.min(5, Math.floor(value)))], at = ((ys[n] - y) * w + xs[n] - x) * 4;
      for (let i = 0; i < 3; i++) img.data[at + i] = color[i];
      img.data[at + 3] = 255;
    });
    ctx.putImageData(img, 0, 0);
    return c;
  });
  return { frames, x, y };
}

export function paintGround(map: View['map']): { canvas: HTMLCanvasElement; flow: Flow | null } {
  const { sites, town, wonder } = map.place, { id, passes, terrain: { river = [], bridges = [], cliffs } = {} } = LANDS[map.land];
  const margin = map.project(MARGIN);
  const canvas = document.createElement('canvas');
  canvas.width = (map.w + margin.x * 2) / PIXEL;
  canvas.height = (map.h + margin.y * 2) / PIXEL;
  const ctx = canvas.getContext('2d')!;
  const width = (MAP.w + 80) / PIXEL, height = (MAP.h + 80) / PIXEL;
  const data = ctx.createImageData(map.tall ? height : width, map.tall ? width : height), wet: Wet[] = [];
  const grass = terrain[id].map(hexToRgb), path = grass.slice(5, 9), floor = grass[9];
  // Many roads share the way to a bridge, so each piece appears once.
  const roads = new Map<string, { a: Point; dx: number; dy: number; l2: number; ux: number; uy: number }>();
  for (const road of roadsOf(map.land)) for (let i = 1; i < road.length; i++) {
    const a = road[i - 1], b = road[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    roads.set([a.x, a.y, b.x, b.y].join(), { a, dx, dy, l2, ux: dx / Math.sqrt(l2), uy: dy / Math.sqrt(l2) });
  }
  const pieces = [...roads.values()], flow = water[id === 'horde' ? 'lava' : 'ice'].map(hexToRgb);
  // Beyond the fringe the forest floor is solid. Skip the noise and distance tests.
  ctx.fillStyle = terrain[id][9];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let j = (MARGIN.y - 40) / PIXEL; j < (MARGIN.y + MAP.h + 40) / PIXEL; j++) {
    for (let i = (MARGIN.x - 40) / PIXEL; i < (MARGIN.x + MAP.w + 40) / PIXEL; i++) {
      const x = i * PIXEL - MARGIN.x, y = j * PIXEL - MARGIN.y;
      const inside = Math.min(x, MAP.w - x, y, MAP.h - y, cliffs ? toCliff({ x, y }, map.land) : Infinity);
      const speck = noise(i, j);
      let color: number[], shade = 0;
      let dirt = Infinity;
      if (inside > 0) {
        dirt = Math.sqrt((x - town.x) ** 2 + ((y - town.y - 24) * 1.45) ** 2) - 104;
        for (const s of sites) if (Math.abs(x - s.x) < 80 && Math.abs(y - s.y) < 80) {
          dirt = Math.min(dirt, Math.sqrt((x - s.x) ** 2 + ((y - s.y - 4) * 1.35) ** 2) - (s.rich ? 58 : 46));
        }
        for (let n = 0; n < pieces.length; n++) {
          const { a, dx, dy, l2, ux, uy } = pieces[n];
          // A path bends at most ten units away from its straight line.
          if (Math.abs((x - a.x) * uy - (y - a.y) * ux) > 42) continue;
          const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l2));
          const bend = Math.sin(k * Math.PI * 2 + n) * 10 * Math.sin(k * Math.PI);
          dirt = Math.min(dirt, Math.sqrt((x - a.x - dx * k + bend * uy) ** 2 + (y - a.y - dy * k - bend * ux) ** 2) - 11);
        }
        dirt += (smooth(i / 7, j / 7) - 0.5) * 20 + (speck - 0.5) * 4;
      }
      const bank = river.length ? toLine({ x, y }, river) + (smooth(i / 11, j / 11) - 0.5) * 16 : Infinity;
      if (bank < 32) {
        const depth = (32 - bank) / 32 * 5.2 + (smooth(i / 6 + 20, j / 6) - 0.5) * 1.6;
        color = flow[Math.max(0, Math.min(5, Math.floor(depth)))];
        shade = Math.min(1, Math.max(0, -inside / 40));
        if (shade === 0) {
          const [along, across] = onLine({ x, y }, river), [px, py] = map.tall ? [j, i] : [i, j];
          wet.push({ at: py * canvas.width + px, depth, along, across });
        }
      } else if (dirt < 0) {
        const tone = dirt > -4 ? 0 : smooth(i / 9 + 40, j / 9) * 2.2 + speck * 1.1;
        color = path[Math.min(3, Math.floor(tone) + (dirt > -4 ? 0 : 1))];
        if (speck > 0.985) color = path[0];
      } else {
        const broad = smooth(i / 46, j / 46);
        const grain = id === 'steppe' ? smooth(i / 25, j / 6) : smooth(i / 13, j / 13);
        const tone = broad * 3 + grain * 1.5 + (speck - 0.5) * 0.7 + (dirt < 7 ? -1 : 0);
        color = grass[Math.min(4, Math.max(0, Math.floor(tone)))];
        // Blades of grass catch the light.
        if (noise(i, j >> 1) > 0.965 && inside > 0) color = grass[Math.min(4, Math.max(1, Math.floor(tone) + 1))];
        if (id === 'desert') {
          const ridge = (j + broad * 38 + i * 0.16 + grain * 3) % 46;
          if (ridge < 9) color = grass[ridge < 2 ? 4 : ridge < 5 ? 0 : 1];
        }
        shade = Math.min(1, Math.max(0, (30 - inside) / 70));
      }
      const col = i - (MARGIN.x - 40) / PIXEL, row = j - (MARGIN.y - 40) / PIXEL;
      const at = (map.tall ? col * height + row : row * width + col) * 4;
      for (let c = 0; c < 3; c++) data.data[at + c] = color[c] + (floor[c] - color[c]) * shade;
      data.data[at + 3] = 255;
    }
  }
  ctx.putImageData(data, (margin.x - 40) / PIXEL, (margin.y - 40) / PIXEL);

  const next = sequence(77);
  const free = (x: number, y: number, room: number) =>
    Math.hypot(x - town.x, y - town.y) > 150 && Math.hypot(x - wonder.x, y - wonder.y) > room + 62 && sites.every((s) => Math.hypot(x - s.x, y - s.y) > 95 + room)
    && pieces.every(({ a, dx, dy, l2 }) => {
      const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l2));
      return Math.hypot(x - a.x - dx * k, y - a.y - dy * k) > room + 12;
    });

  // Flowers grow in groups.
  if (map.tall) ctx.setTransform(0, 1, 1, 0, 0, 0);
  if (id === 'valley') for (let g = 0; g < 46; g++) {
    const gx = next() * MAP.w, gy = next() * MAP.h, color = ['#ffe88a', '#f6f1e2', '#f0a3b8', '#c4b2f0'][Math.floor(next() * 4)];
    for (let n = 0; n < 9; n++) {
      const x = gx + (next() - 0.5) * 60, y = gy + (next() - 0.5) * 34;
      if (!free(x, y, 6)) continue;
      const px = Math.round((x + MARGIN.x) / PIXEL), py = Math.round((y + MARGIN.y) / PIXEL);
      ctx.fillStyle = '#2f6a3a';
      ctx.fillRect(px, py + 1, 1, 2);
      ctx.fillStyle = color;
      ctx.fillRect(px - 1, py, 3, 1);
      ctx.fillRect(px, py - 1, 1, 1);
    }
  }

  for (const at of bridges) bridge(ctx, at, isUpright(river, at), id === 'horde');
  if (id === 'desert') for (const pass of passes ?? []) {
    const x = (pass.x + MARGIN.x) / PIXEL, y = (pass.y + MARGIN.y) / PIXEL;
    for (let i = 0; i < 95; i++) {
      const w = 34 - i * 0.34 + next() * 4;
      const px = x + (pass.x === 0 ? i : -i);
      ctx.fillStyle = '#d99045';
      ctx.fillRect(px, y - w, 1, w * 2);
      ctx.fillStyle = '#ffc76a';
      ctx.fillRect(px, y + w * (next() - 0.5), 2, 1);
      if (i % 7 < 5) {
        ctx.fillStyle = '#b16a3b';
        ctx.fillRect(px, y - 6, 1, 2);
        ctx.fillRect(px, y + 6, 1, 2);
      }
    }
  }
  ctx.resetTransform();

  // Project before the depth sort so all props stand upright after rotation.
  const props: { x: number; y: number; name: string }[] = [];
  const prop = (x: number, y: number, name: string) => {
    if (river.length && toLine({ x, y }, river) < 50) return;
    const at = map.project({ x, y });
    if (at.x > 0 && at.y > 0 && at.x < map.w && at.y < map.h && name !== 'bluff') {
      if (map.signs.some(s => Math.abs(s.x - at.x) < 70 && Math.abs(s.y - at.y) < 60)) return;
      if (map.houses.some(h => Math.abs(h.x - at.x) < 52 && Math.abs(h.y - at.y) < 52)) return;
      if (map.monuments.some(m => Math.abs(m.x - at.x) < 76 && Math.abs(m.y - at.y) < 80)) return;
    }
    props.push({ x: (at.x + margin.x) / PIXEL, y: (at.y + margin.y) / PIXEL, name: `${name}-${Math.floor(next() * 4)}` });
  };
  const step = id === 'desert' ? 56 : 42;
  for (let y = -MARGIN.y; y < MAP.h + MARGIN.y + 80; y += step * 0.72) {
    for (let x = -MARGIN.x; x < MAP.w + MARGIN.x; x += step) {
      const tx = x + next() * step, ty = y + next() * step * 0.6;
      const inside = Math.min(tx, MAP.w - tx, ty - 26, MAP.h + 22 - ty);
      const chance = inside < -26 ? 1 : inside < 6 ? 0.72 : inside < 44 ? 0.16 : 0.015;
      const roll = next();
      if (id === 'desert') {
        if (passes?.some(p => Math.abs(p.y - ty) < 82 && Math.abs(p.x - tx) < 180)) continue;
        // The top of a rock must not reach into the canyon.
        const foot = map.project({ x: tx, y: ty }), top = map.project({ x: foot.x, y: foot.y - 66 });
        const deep = Math.max(toCliff({ x: tx, y: ty }, map.land), toCliff(top, map.land));
        if (inside < 0 || deep < -14) prop(tx, ty, 'bluff');
        else if (roll < 0.026 && free(tx, ty, 25)) prop(tx, ty, 'dates');
      } else if (id === 'steppe') {
        if (roll > (inside < 0 ? 0.35 : 0.27) || !free(tx, ty, 14)) continue;
        prop(tx, ty, roll < 0.012 ? 'willow' : roll < 0.04 ? 'scree' : 'tuft');
      } else if (id === 'horde') {
        if (roll > chance * 0.62 + 0.048 || !free(tx, ty, 22)) continue;
        prop(tx, ty, roll < 0.03 ? 'bones' : roll < 0.12 ? 'snag' : roll < 0.16 ? 'bonfire' : roll < 0.2 ? 'standard' : 'basalt');
      } else {
        if (roll > chance || (inside > 0 && !free(tx, ty, 34))) continue;
        prop(tx, ty, id === 'north' ? 'spruce' : smooth(tx / 210 + 9, ty / 210) > 0.5 ? 'fir' : 'tree');
      }
    }
  }
  if (id === 'horde') for (const [x, y] of [[78, 340], [250, 60], [990, 60], [1190, 320], [242, 570], [880, 600]]) {
    prop(x, y, 'standard');
    prop(x + 38, y + 10, 'bonfire');
  }
  props.sort((a, b) => a.y - b.y);
  ctx.fillStyle = 'rgb(16 34 48 / .3)';
  for (const { x, y, name } of props) {
    const art = image(name);
    if (art.height < 16) continue;
    ctx.beginPath();
    ctx.ellipse(x + 7, y - 1, art.width * 0.45, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const { x, y, name } of props) {
    const art = image(name);
    ctx.drawImage(art, Math.round(x - art.width / 2), Math.round(y - art.height + 2));
  }
  return { canvas, flow: wet.length ? paintFlow(canvas, wet, flow, id === 'horde') : null };
}

/** A bridge of planks. In a river that goes from top to bottom it is horizontal. */
function bridge(ctx: CanvasRenderingContext2D, at: Point, upright: boolean, dark: boolean): void {
  const [rail, edge, plank, light] = dark ? ['#14101c', '#3a2a33', '#6b5257', '#8f7270'] : ['#4a2f2a', '#80543b', '#b07f55', '#d9ab78'];
  const x = Math.round((at.x + MARGIN.x) / PIXEL), y = Math.round((at.y + MARGIN.y) / PIXEL), long = (BRIDGE.reach - 6) / PIXEL, wide = 15;
  const put = (along: number, across: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    if (upright) ctx.fillRect(x + along, y + across, w, h);
    else ctx.fillRect(x + across, y + along, h, w);
  };
  put(-long, -wide + 3, long * 2, wide * 2, 'rgb(11 22 28 / .45)');
  put(-long, -wide, long * 2, wide * 2, plank);
  for (let i = -long; i < long; i += 4) { put(i, -wide, 1, wide * 2, edge); put(i + 1, -wide, 1, wide * 2, light); }
  for (const across of [-wide - 1, wide - 1]) {
    put(-long, across, long * 2, 2, rail);
    for (const along of [-long, -long / 2, 0, long / 2, long - 2]) put(along, across - 1, 3, 4, rail);
  }
}
