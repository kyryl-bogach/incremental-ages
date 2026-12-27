import { RAMP } from '../render/pixels.ts';

// The world of the campaign map, painted once at the size of the screen. Three screen pixels make one art pixel.

const SCALE = 3;
export interface Spot { x: number; y: number }
/** Where the five lands and the gate of the New Era stand, in percent. On an upright phone the road climbs. */
const WIDE = [[11, 67], [27, 34], [43, 68], [60, 34], [77, 66], [92.5, 32]], TALL = [[31, 90], [69, 74], [31, 58], [69, 42], [31, 26], [62, 9]];
export const spotsOf = (tall: boolean): Spot[] => (tall ? TALL : WIDE).map(([x, y]) => ({ x, y }));

/** A point of the road between two spots. It bends, so the road is not a zigzag. */
export function roadAt(spots: Spot[], from: number, k: number): Spot {
  const at = (i: number) => spots[Math.max(0, Math.min(spots.length - 1, i))];
  const [a, b, c, d] = [at(from - 1), at(from), at(from + 1), at(from + 2)];
  const mix = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - p - 3 * r + s) * k ** 3);
  return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
}

const { leaf, pine, stone, thatch, linen } = RAMP;
/** From dark to light, one for each land, and the last one for the gate. */
const GROUND = [
  [leaf[1], leaf[2], leaf[3], leaf[4]], [thatch[1], thatch[2], '#d0a24e', thatch[3]], ['#9fb4cf', '#c3d3e4', '#dfe9f2', '#f6fbff'],
  ['#c98f4c', '#e0b066', '#edc67f', '#f7dc9f'], ['#2b2430', '#3a2e3a', '#4b3a44', '#5f4850'], ['#26305e', '#33407a', '#435298', '#5a6cb5'],
];
/** How much the noise moves the border of each land. Two neighbours never have the same number. */
const SWAY = [-0.6, 0.6, 0, -0.6, 0.6, 0];
const SEA = ['#173a5c', '#1c4a70', '#235a82', '#2f7096'], FOAM = '#8fc4d6', SHADE = [11, 22, 28];

const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function paintWorld(canvas: HTMLCanvasElement, tall: boolean, conquered: number, open: boolean): void {
  const w = Math.ceil(canvas.clientWidth / SCALE), h = Math.ceil(canvas.clientHeight / SCALE);
  if (w < 1 || h < 1) return;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, h);
  const spots = spotsOf(tall), at = spots.map((s) => ({ x: (s.x / 100) * w, y: (s.y / 100) * h }));
  const ground = GROUND.map((r) => r.map(rgb)), sea = SEA.map(rgb), foam = rgb(FOAM);
  const road: Spot[] = [];
  for (let i = 0; i < 5; i++) for (let k = 0; k < 1; k += 0.05) road.push(roadAt(at, i, k));
  const bright = (land: number) => (land === 5 ? open : land <= conquered);
  const reach = (tall ? w : h) * (tall ? 0.4 : 0.36), lands = new Int8Array(w * h).fill(-1);
  const put = (x: number, y: number, c: number[], dim: number) => {
    const o = (y * w + x) * 4;
    for (let i = 0; i < 3; i++) img.data[o + i] = c[i] + (SHADE[i] - c[i]) * dim;
    img.data[o + 3] = 255;
  };
  // The distance to the road changes slowly, so a coarse grid is enough. All the pixels would cost ten times more.
  const STEP = 8, cols = Math.ceil(w / STEP) + 1, far = new Float32Array(cols * (Math.ceil(h / STEP) + 1));
  for (let i = 0; i < far.length; i++) {
    const x = (i % cols) * STEP, y = Math.floor(i / cols) * STEP;
    let near = Infinity;
    for (const p of road) near = Math.min(near, (p.x - x) ** 2 + (p.y - y) ** 2);
    far[i] = Math.sqrt(near);
  }
  const away = (x: number, y: number) => {
    const i = Math.floor(y / STEP) * cols + Math.floor(x / STEP), u = (x % STEP) / STEP, v = (y % STEP) / STEP;
    return (far[i] * (1 - u) + far[i + 1] * u) * (1 - v) + (far[i + cols] * (1 - u) + far[i + cols + 1] * u) * v;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const bend = (noise(x / 17, y / 17) - 0.5) * 34 + (noise(x / 6 + 40, y / 6) - 0.5) * 12;
      let land = 0, near = Infinity;
      at.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y) + bend * SWAY[i]; if (d < near) { near = d; land = i; } });
      const depth = away(x, y) + bend * 1.2 - reach, grain = noise(x / 9, y / 9) * 0.75 + hash(x, y) * 0.25, tone = Math.min(3, Math.floor(grain * 4));
      if (depth > 0) put(x, y, depth < 1.6 ? foam : sea[Math.max(0, Math.min(3, Math.round(3 - depth / 9 + hash(x, y) * 0.7 - 0.35)))], bright(land) ? 0 : 0.5);
      else { lands[y * w + x] = land; put(x, y, ground[land][tone], bright(land) ? (depth > -2 ? 0.25 : 0) : 0.7); }
    }
  }
  ctx.putImageData(img, 0, 0);

  const dot = (x: number, y: number, tw: number, th: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), tw, th); };
  // Small things on the ground: trees, grass, mountains, palms and fires.
  for (let y = 6; y < h - 6; y += 6) {
    for (let x = 6; x < w - 6; x += 7) {
      const px = Math.round(x + hash(x, y) * 6), py = Math.round(y + hash(y, x) * 5), land = lands[py * w + px];
      if (land < 0 || hash(x + 3, y + 7) > 0.42 || lands[Math.min(h - 1, py + 4) * w + px] !== land) continue;
      if (away(px, py) < 5 || at.some((p) => Math.abs(p.x - px) < 25 && Math.abs(p.y - py) < 24)) continue;
      ctx.globalAlpha = bright(land) ? 1 : 0.35;
      if (land === 0 || (land === 2 && hash(px, py) < 0.6)) {
        for (let i = 0; i < 6; i++) dot(px - (i >> 1), py - 6 + i, 1 + (i >> 1) * 2, 1, land === 0 ? (i < 3 ? pine[3] : pine[2]) : i % 3 === 0 ? '#ffffff' : pine[2]);
        dot(px, py, 1, 2, '#3b2430');
      } else if (land === 1) { for (const i of [-2, 0, 2]) dot(px + i, py - 2 - (i === 0 ? 1 : 0), 1, 3, thatch[4]); }
      else if (land === 2) for (let i = 0; i < 6; i++) { dot(px - i, py - 6 + i, i, 1, stone[3]); dot(px, py - 6 + i, i + 1, 1, stone[1]); if (i < 2) dot(px - i, py - 6 + i, i * 2 + 1, 1, '#ffffff'); }
      else if (land === 3) {
        if (hash(px, py) < 0.4) { dot(px, py - 4, 1, 5, '#80543b'); dot(px - 2, py - 5, 5, 1, leaf[3]); dot(px - 3, py - 4, 2, 1, leaf[2]); dot(px + 2, py - 4, 2, 1, leaf[2]); }
        else { dot(px - 3, py, 7, 1, '#b57b3e'); dot(px - 2, py - 1, 4, 1, '#fbe9bd'); }
      } else if (land === 4) {
        if (hash(px, py) < 0.45) { dot(px - 1, py - 2, 3, 2, '#ef7b2f'); dot(px, py - 4, 1, 3, '#ffe88a'); dot(px - 2, py, 5, 1, '#1b1a2e'); }
        else { dot(px, py - 5, 1, 6, '#14101c'); dot(px - 2, py - 4, 2, 1, '#14101c'); dot(px + 1, py - 3, 2, 1, '#14101c'); }
      } else dot(px, py, 1, 1, '#fff6c9');
    }
  }
  ctx.globalAlpha = 1;
  // The road is gold where the player already passed.
  for (let i = 0; i < 5; i++) {
    const done = i < conquered, length = Math.hypot(at[i + 1].x - at[i].x, at[i + 1].y - at[i].y), steps = Math.ceil(length * 1.5);
    for (const [size, c] of [[5, '#1b1a2e'], [3, done ? '#f4bf3f' : linen[0]]] as const) {
      for (let s = 0; s <= steps; s++) {
        // A road that nobody walked yet is a dotted line.
        if (!done && Math.floor((s / steps) * length / 5) % 2) continue;
        const p = roadAt(at, i, s / steps);
        ctx.globalAlpha = done ? 1 : 0.75;
        dot(p.x - (size >> 1), p.y - (size >> 1), size, size, c);
      }
    }
  }
  ctx.globalAlpha = 1;
}
