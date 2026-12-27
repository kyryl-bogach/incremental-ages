import { LANDS, MAP, TC, WONDER_AT } from '../sim/data.ts';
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

export function paintGround(map: View['map']): HTMLCanvasElement {
  const { sites } = map.place, { id, passes } = LANDS[map.land];
  const margin = map.project(MARGIN);
  const canvas = document.createElement('canvas');
  canvas.width = (map.w + margin.x * 2) / PIXEL;
  canvas.height = (map.h + margin.y * 2) / PIXEL;
  const ctx = canvas.getContext('2d')!;
  const width = (MAP.w + 80) / PIXEL, height = (MAP.h + 80) / PIXEL;
  const data = ctx.createImageData(map.tall ? height : width, map.tall ? width : height);
  const grass = terrain[id].map(hexToRgb), path = grass.slice(5, 9), floor = grass[9];
  const routes = sites.map((s) => {
    const dx = s.x - TC.x, dy = s.y - TC.y, l2 = dx * dx + dy * dy;
    return { dx, dy, l2, ux: dx / Math.sqrt(l2), uy: dy / Math.sqrt(l2) };
  });
  // Beyond the fringe the forest floor is solid. Skip the noise and distance tests.
  ctx.fillStyle = terrain[id][9];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let j = (MARGIN.y - 40) / PIXEL; j < (MARGIN.y + MAP.h + 40) / PIXEL; j++) {
    for (let i = (MARGIN.x - 40) / PIXEL; i < (MARGIN.x + MAP.w + 40) / PIXEL; i++) {
      const x = i * PIXEL - MARGIN.x, y = j * PIXEL - MARGIN.y;
      const inside = Math.min(x, MAP.w - x, y, MAP.h - y);
      const speck = noise(i, j);
      let color: number[], shade = 0;
      let dirt = Infinity;
      if (inside > 0) {
        dirt = Math.sqrt((x - TC.x) ** 2 + ((y - TC.y - 24) * 1.45) ** 2) - 104;
        for (let n = 0; n < routes.length; n++) {
          const s = sites[n], { dx, dy, l2, ux, uy } = routes[n];
          if (Math.abs(x - s.x) < 80 && Math.abs(y - s.y) < 80) {
            dirt = Math.min(dirt, Math.sqrt((x - s.x) ** 2 + ((y - s.y - 4) * 1.35) ** 2) - (s.rich ? 58 : 46));
          }
          // A path bends at most ten units away from its straight line.
          if (Math.abs((x - TC.x) * uy - (y - TC.y) * ux) > 42) continue;
          const k = Math.min(1, Math.max(0, ((x - TC.x) * dx + (y - TC.y) * dy) / l2));
          const bend = Math.sin(k * Math.PI * 2 + n) * 10 * Math.sin(k * Math.PI);
          dirt = Math.min(dirt, Math.sqrt((x - TC.x - dx * k + bend * uy) ** 2 + (y - TC.y - dy * k - bend * ux) ** 2) - 11);
        }
        dirt += (smooth(i / 7, j / 7) - 0.5) * 20 + (speck - 0.5) * 4;
      }
      if (dirt < 0) {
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
    Math.hypot(x - TC.x, y - TC.y) > 150 && Math.hypot(x - WONDER_AT.x, y - WONDER_AT.y) > room + 62 && sites.every((s, n) => {
      const { dx, dy, l2 } = routes[n];
      const k = Math.min(1, Math.max(0, ((x - TC.x) * dx + (y - TC.y) * dy) / l2));
      return Math.hypot(x - TC.x - dx * k, y - TC.y - dy * k) > room + 12 && Math.hypot(x - s.x, y - s.y) > 95 + room;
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

  const ponds = map.tall
    ? [[310, 106, 48, 34], [166, 518, 52, 36], [1180, 106, 30, 34]]
    : [[188, 100, 72, 36], [166, 506, 64, 46], [1088, 112, 82, 44]];
  if (id === 'north') for (const [x, y, w, h] of ponds) pond(ctx, x, y, w, h);
  for (const pass of passes ?? []) {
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
    if (id === 'north' && ponds.some(([cx, cy, w, h]) => ((x - cx) / (w * PIXEL)) ** 2 + ((y - cy) / (h * PIXEL)) ** 2 < 1)) return;
    const at = map.project({ x, y });
    if (at.x > 0 && at.y > 0 && at.x < map.w && at.y < map.h && name !== 'bluff') {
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
        if (inside < 0 || (inside < 48 && roll < 0.54)) prop(tx, ty, 'bluff');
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
  if (id === 'horde') for (const [x, y] of [[78, 340], [355, 88], [908, 100], [1160, 320], [242, 570], [814, 584]]) {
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
  return canvas;
}

function pond(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const cx = (x + MARGIN.x) / PIXEL, cy = (y + MARGIN.y) / PIXEL;
  const ice = ['#e8faff', '#759dbb', '#a0d4e4', '#608fac', '#3b678b', '#2b4d70'];
  for (let j = -h; j <= h; j++) for (let i = -w; i <= w; i++) {
    const d = (i / w) ** 2 + (j / h) ** 2 + 0.34 * smooth(i / 10 + x, j / 7);
    if (d >= 1) continue;
    const k = d > 0.91 ? 0 : d > 0.83 ? 1 : d > 0.7 ? 2 : d > 0.55 ? 3 : d > 0.38 ? 4 : 5;
    ctx.fillStyle = ice[(i + j * 2) % 29 === 0 ? Math.max(0, k - 2) : k];
    ctx.fillRect(cx + i, cy + j, 1, 1);
  }
}
