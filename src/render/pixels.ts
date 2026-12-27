// A small painter for pixel art. Every form gets the same light, from the upper left, and the same dark outline.

export const RAMP = {
  leaf: ['#17402f', '#1f5a35', '#2f7a3b', '#4f9b41', '#7dbb4c', '#b4d765'],
  pine: ['#12363a', '#184a44', '#22624c', '#34805a', '#58a069'],
  bark: ['#3b2430', '#5c3a35', '#80543b', '#a97848', '#cda06a'],
  stone: ['#3d4259', '#5b637b', '#8289a0', '#adb3c2', '#d8dadb'],
  marble: ['#7d7f98', '#a9a9b8', '#d3cfcd', '#efe9da', '#fffaf0'],
  thatch: ['#6b4327', '#95642f', '#c08f42', '#dfb660', '#f3d98d'],
  wheat: ['#8a5a2b', '#c08a2e', '#e8b93f', '#f9e07a'],
  blue: ['#1d2f6b', '#2b4f9e', '#4479cf', '#7fb0ee'],
  red: ['#5b1626', '#8f2230', '#cf3b32', '#f2754b'],
  skin: ['#b8714f', '#e3a578', '#f6c99a'],
  gold: ['#8f5317', '#cf8a1f', '#f4bf3f', '#ffe88a'],
  linen: ['#a58f7a', '#d6c5a3', '#f3ead2'],
  hide: ['#33222f', '#543640', '#7c5147', '#a5735a'],
  purple: ['#33204f', '#57337a', '#8550a8', '#b98ad0'],
} as const;
export const INK = '#1b1a2e';
const GLOW = '#ffd76a';

type Ramp = readonly string[];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Pixels {
  readonly w: number;
  readonly h: number;
  protected readonly data: (string | undefined)[];

  constructor(w: number, h: number) { this.w = w; this.h = h; this.data = new Array(w * h); }

  dot(x: number, y: number, c: string): this {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = c;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, c);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.dot(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
    return this;
  }

  /** An upright volume: light on the left edge, shadow on the right. */
  block(x: number, y: number, w: number, h: number, r: Ramp): this {
    const mid = Math.floor(r.length / 2);
    this.rect(x, y, w, h, r[mid]);
    this.rect(x, y, Math.max(1, Math.round(w * 0.16)), h, r[Math.min(mid + 1, r.length - 1)]);
    const dark = Math.max(1, Math.round(w * 0.3));
    return this.rect(x + w - dark, y, dark, h, r[mid - 1]);
  }

  ball(cx: number, cy: number, rx: number, ry: number, r: Ramp, bias = 0): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry, d = nx * nx + ny * ny;
        if (d > 1) continue;
        const light = -nx * 0.5 - ny * 0.66 + Math.sqrt(1 - d) * 0.5;
        const grain = (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * 0.55;
        const i = Math.round((light * 0.5 + 0.42 + bias) * (r.length - 1) + grain);
        this.dot(x, y, r[Math.min(r.length - 1, Math.max(0, i))]);
      }
    }
    return this;
  }

  bricks(x: number, y: number, w: number, h: number, r: Ramp): this {
    this.block(x, y, w, h, r);
    for (let j = 3; j < h; j += 4) {
      for (let i = 0; i < w; i++) if ((i + j * 3) % 7 !== 0) this.dot(x + i, y + j, i > w * 0.7 ? r[0] : r[1]);
      for (let i = (j >> 2) % 2 ? 2 : 5; i < w; i += 7) this.dot(x + i, y + j - 2, i > w * 0.7 ? r[0] : r[1]);
    }
    return this;
  }

  crenels(x: number, y: number, w: number, r: Ramp): this {
    this.rect(x, y + 3, w, 2, r[3]).rect(x, y + 5, w, 1, r[0]);
    for (let i = 0; i < w; i += 4) this.rect(x + i, y, 2, 3, i > w * 0.7 ? r[1] : r[3]);
    return this;
  }

  /** A roof with rows of tiles. `top` is the width of the ridge. */
  roof(cx: number, y: number, base: number, top: number, h: number, r: Ramp): this {
    for (let j = 0; j < h; j++) {
      const half = (top + ((base - top) * (j + 1)) / h) / 2;
      for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) {
        const side = (x - cx) / half;
        let i = side < -0.55 ? 3 : side > 0.45 ? 1 : 2;
        if (j % 4 === 3 || (x + (j >> 2) * 2) % 5 === 0 && j % 4 > 1) i--;
        this.dot(x, y + j, r[Math.max(0, i)]);
      }
    }
    return this.line(cx - top / 2, y, cx + top / 2 - 1, y, r[r.length - 1]);
  }

  window(x: number, y: number, w = 2, h = 3): this { return this.rect(x - 1, y - 1, w + 2, h + 2, INK).rect(x, y, w, h, GLOW).rect(x, y, w, 1, '#fff2bd'); }

  door(x: number, y: number, w: number, h: number): this {
    this.rect(x - 1, y, w + 2, h, INK).rect(x, y - 1, w, 1, INK).rect(x, y, w, h, RAMP.bark[2]);
    for (let i = 1; i < w; i += 2) this.rect(x + i, y, 1, h, RAMP.bark[1]);
    return this.dot(x + w - 2, y + h / 2, RAMP.gold[2]);
  }

  pennant(x: number, y: number, h: number, r: Ramp, size = 7): this {
    this.rect(x, y, 1, h, RAMP.bark[3]).dot(x, y - 1, RAMP.gold[3]);
    for (let j = 0; j < 5; j++) this.rect(x + 1, y + j, size - Math.abs(j - 2) * 2 + 1, 1, j < 2 ? r[3] : r[2]);
    return this;
  }

  timber(x: number, y: number, w: number, h: number): this {
    this.block(x, y, w, h, RAMP.linen);
    for (let i = 0; i <= w - 2; i += Math.max(6, Math.floor((w - 2) / 4))) this.rect(x + i, y, 2, h, RAMP.bark[1]);
    return this.rect(x, y, w, 1, RAMP.bark[1]).rect(x, y + Math.floor(h / 2), w, 1, RAMP.bark[1]);
  }

  /** Draws the dark outline around everything painted so far. */
  outline(c = INK): this {
    const out: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        if (this.data[i]) continue;
        if ((x > 0 && this.data[i - 1]) || (x < this.w - 1 && this.data[i + 1]) || (y > 0 && this.data[i - this.w]) || (y < this.h - 1 && this.data[i + this.w])) out.push(i);
      }
    }
    for (const i of out) this.data[i] = c;
    return this;
  }

  canvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d')!;
    this.data.forEach((c, i) => { if (c) { ctx.fillStyle = c; ctx.fillRect(i % this.w, Math.floor(i / this.w), 1, 1); } });
    return canvas;
  }
}

/** A repeatable generator, so the art is the same on every load. */
export function sequence(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
