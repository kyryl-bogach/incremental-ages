import { MAP, SITES, TC } from '../sim/data.ts';
import type { View } from './view.ts';
import { sequence } from './pixels.ts';
import { image, PIXEL } from './sprites.ts';

/** The forest around the map. It fills the screen at any window shape. */
export const MARGIN = { x: 720, y: 460 };

const GRASS = ['#3c7a42', '#468642', '#549445', '#66a34a', '#7cb453'];
const PATH = ['#8d6a45', '#ab8353', '#c49c66', '#d8b67e'];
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

function terrain() {
  const canvas = document.createElement('canvas');
  canvas.width = (MAP.w + MARGIN.x * 2) / PIXEL;
  canvas.height = (MAP.h + MARGIN.y * 2) / PIXEL;
  const ctx = canvas.getContext('2d')!;
  const data = ctx.createImageData(canvas.width, canvas.height);
  const grass = GRASS.map(hexToRgb), path = PATH.map(hexToRgb), floor = hexToRgb('#1f4a3a');
  const routes = SITES.map((s) => {
    const dx = s.x - TC.x, dy = s.y - TC.y, l2 = dx * dx + dy * dy;
    return { dx, dy, l2, ux: dx / Math.sqrt(l2), uy: dy / Math.sqrt(l2) };
  });
  // Beyond the fringe the forest floor is solid. Skip the noise and distance tests.
  ctx.fillStyle = '#1f4a3a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let j = (MARGIN.y - 40) / PIXEL; j < (MARGIN.y + MAP.h + 40) / PIXEL; j++) {
    for (let i = (MARGIN.x - 40) / PIXEL; i < (MARGIN.x + MAP.w + 40) / PIXEL; i++) {
      const x = i * PIXEL - MARGIN.x, y = j * PIXEL - MARGIN.y;
      const inside = Math.min(x, MAP.w - x, y, MAP.h - y);
      const speck = noise(i, j);
      let color: number[];
      let dirt = Infinity;
      if (inside > 0) {
        dirt = Math.hypot(x - TC.x, (y - TC.y - 24) * 1.45) - 104;
        for (let n = 0; n < routes.length; n++) {
          const s = SITES[n], { dx, dy, l2, ux, uy } = routes[n];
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
        const tone = smooth(i / 46, j / 46) * 3 + smooth(i / 13, j / 13) * 1.5 + (speck - 0.5) * 0.7 + (dirt < 7 ? -1 : 0);
        color = grass[Math.min(4, Math.max(0, Math.floor(tone)))];
        // Blades of grass catch the light.
        if (noise(i, j >> 1) > 0.965 && inside > 0) color = grass[Math.min(4, Math.max(1, Math.floor(tone) + 1))];
        const shade = Math.min(1, Math.max(0, (30 - inside) / 70));
        if (shade > 0) color = color.map((c, n) => c + (floor[n] - c) * shade);
      }
      const at = (j * canvas.width + i) * 4;
      data.data[at] = color[0];
      data.data[at + 1] = color[1];
      data.data[at + 2] = color[2];
      data.data[at + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0, (MARGIN.x - 40) / PIXEL, (MARGIN.y - 40) / PIXEL, (MAP.w + 80) / PIXEL, (MAP.h + 80) / PIXEL);

  const next = sequence(77);
  const free = (x: number, y: number, room: number) =>
    Math.hypot(x - TC.x, y - TC.y) > 150 && SITES.every((s, n) => {
      const { dx, dy, l2 } = routes[n];
      const k = Math.min(1, Math.max(0, ((x - TC.x) * dx + (y - TC.y) * dy) / l2));
      return Math.hypot(x - TC.x - dx * k, y - TC.y - dy * k) > room + 12 && Math.hypot(x - s.x, y - s.y) > 95 + room;
    });

  // Flowers grow in groups.
  for (let g = 0; g < 46; g++) {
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

  // Trees: loose at the border of the map, then a closed forest.
  const trees: { x: number; y: number; name: string }[] = [];
  const step = 42;
  for (let y = -MARGIN.y; y < MAP.h + MARGIN.y + 60; y += step * 0.72) {
    for (let x = -MARGIN.x; x < MAP.w + MARGIN.x; x += step) {
      const tx = x + next() * step, ty = y + next() * step * 0.6;
      const inside = Math.min(tx, MAP.w - tx, ty - 26, MAP.h + 22 - ty);
      const chance = inside < -26 ? 1 : inside < 6 ? 0.72 : inside < 44 ? 0.16 : 0.015;
      if (next() > chance || (inside > 0 && !free(tx, ty, 34))) continue;
      trees.push({ x: tx, y: ty, name: `${smooth(tx / 210 + 9, ty / 210) > 0.5 ? 'fir' : 'tree'}-${Math.floor(next() * 4)}` });
    }
  }
  return { canvas, trees };
}

let base: ReturnType<typeof terrain> | undefined;

/** Reuse the terrain on rotation. Paint the trees upright in their new depth order. */
export function paintGround(map: View['map']): HTMLCanvasElement {
  base ??= terrain();
  const margin = map.project(MARGIN);
  const canvas = document.createElement('canvas');
  canvas.width = (map.w + margin.x * 2) / PIXEL;
  canvas.height = (map.h + margin.y * 2) / PIXEL;
  const ctx = canvas.getContext('2d')!;
  if (map.tall) ctx.setTransform(0, 1, 1, 0, 0, 0);
  ctx.drawImage(base.canvas, 0, 0);
  ctx.resetTransform();
  const trees = base.trees.map(t => ({ ...map.project(t), name: t.name })).sort((a, b) => a.y - b.y);
  ctx.fillStyle = 'rgb(16 34 48 / .3)';
  for (const t of trees) {
    ctx.beginPath();
    ctx.ellipse((t.x + margin.x) / PIXEL + 7, (t.y + margin.y) / PIXEL - 1, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of trees) {
    const art = image(t.name);
    ctx.drawImage(art, Math.round((t.x + margin.x) / PIXEL - art.width / 2), Math.round((t.y + margin.y) / PIXEL - art.height + 2));
  }
  return canvas;
}
