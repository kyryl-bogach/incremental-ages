// The Wonders of the five lands, stage by stage, and the small scenes for the campaign map.
import { Brush } from './creatures.ts';
import { INK, Pixels, RAMP } from './pixels.ts';

const { leaf, pine, bark, stone, marble, thatch, wheat, blue, red, gold, linen, hide, purple } = RAMP;
type Ramp = readonly string[];
type Land = 'valley' | 'steppe' | 'north' | 'desert' | 'horde';

const flat = { grain: 0 };
const night = ['#1b1a2e', '#2a2944', '#3f3f63', '#66698c'], snow = ['#8fa3c4', '#b9cbe0', '#e2edf5', '#ffffff'], ember = [red[1], red[2], '#ef7b2f', '#f9ae3c', '#ffe88a'];

function onion(p: Brush, cx: number, base: number, w: number, h: number, r: Ramp, look = {}): Brush {
  const half = [[0, 1], [0.05, 0.9], [0.16, 0.8], [0.34, 0.68], [0.47, 0.5], [0.5, 0.32], [0.46, 0.14], [0.38, 0]];
  return p.shape([...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])].flatMap(([x, y]) => [cx + x * w, base - y * h]), r, look);
}

/** A wall with its edge, so that it stands in front of the older parts. */
function wall(p: Brush, x: number, y: number, w: number, h: number, r: Ramp, bricks = true): Brush {
  p.shape([x, y, x + w, y, x + w, y + h, x, y + h], [r[2], r[2]]);
  if (bricks) p.bricks(x, y, w, h, r); else p.block(x, y, w, h, r);
  return p;
}
/** A roof with straight sides, or a spire when the top is 1 wide. */
function roof(p: Brush, cx: number, y: number, base: number, top: number, h: number, r: Ramp): Brush {
  p.shape([cx - top / 2, y, cx + top / 2, y, cx + base / 2, y + h, cx - base / 2, y + h], [r[2], r[2]]).roof(cx, y, base, top, h, r);
  return p;
}
/** A pointed arch. */
function arch(p: Brush, cx: number, base: number, w: number, h: number, r: Ramp, look: { edge?: string | null } = {}): Brush {
  return p.shape([cx - w / 2, base, cx - w / 2, base - h * 0.62, cx - w * 0.3, base - h * 0.86, cx, base - h, cx + w * 0.3, base - h * 0.86, cx + w / 2, base - h * 0.62, cx + w / 2, base], r, { ...flat, ...look });
}
const glow = ['#e08a2e', '#ffd76a', '#fff2bd'];
function band(p: Brush, x: number, y: number, w: number, r: Ramp = gold): Brush { p.rect(x, y, w, 1, r[2]).rect(x, y, Math.ceil(w * 0.4), 1, r[3]).rect(x + Math.floor(w * 0.75), y, Math.ceil(w * 0.25), 1, r[1]); return p; }
function star(p: Brush, x: number, y: number, n = 2): void { p.rect(x - n, y, n * 2 + 1, 1, '#ffe88a').rect(x, y - n, 1, n * 2 + 1, '#ffe88a').rect(x - 1, y, 3, 1, '#ffffff').rect(x, y - 1, 1, 3, '#ffffff'); }
function brazier(p: Brush, x: number, y: number, s = 1): void { p.shape([x - 2.4 * s, y - 3 * s, x - 1.6 * s, y - 6 * s, x, y - 10 * s, x + 1.4 * s, y - 6.4 * s, x + 2.4 * s, y - 3 * s], ember, flat).shape([x - 3 * s, y - 3 * s, x + 3 * s, y - 3 * s, x + 1.6 * s, y, x - 1.6 * s, y], gold); }

/** The great ballista points to the sky. The tip of the bolt is at (x, y). */
function ballista(p: Brush, x: number, y: number): void {
  p.limb([x - 3, y + 17, 2.4, x - 9, y + 24, 2.4], bark).limb([x + 3, y + 17, 2.4, x + 9, y + 24, 2.4], bark);
  p.limb([x - 15, y + 13.5, 2, x - 13, y + 9, 2.8, x - 6, y + 7, 3.6, x, y + 8.4, 3.6, x + 6, y + 7, 3.6, x + 13, y + 9, 2.8, x + 15, y + 13.5, 2], thatch);
  p.line(x - 15, y + 14, x - 1, y + 19, linen[2]).line(x + 14, y + 14, x, y + 19, linen[2]);
  p.shape([x - 2.5, y + 5, x + 2.5, y + 5, x + 3, y + 24, x - 3, y + 24], bark).rect(x - 5, y + 6, 2, 4, gold[2]).rect(x + 3, y + 6, 2, 4, gold[1]).rect(x - 3, y + 21, 6, 2, gold[2]);
  p.shape([x - 1, y + 3, x + 1, y + 3, x + 1, y + 19, x - 1, y + 19], [stone[3], stone[4]], flat).shape([x, y - 3, x + 3, y + 3, x, y + 5, x - 3, y + 3], [stone[2], stone[3], stone[4], '#ffffff'], flat);
}

/** The place where the builders work: poles, planks, a crane and what it lifts. */
const CX = 46;
function crane(p: Brush, r: Ramp): void {
  p.limb([82, 88, 3, 82, 20, 3], bark, { edge: bark[0] }).limb([88, 26, 2, 42, 18, 2.4], bark).limb([82, 12, 2, 82, 22, 2.6], bark).line(82, 12, 46, 18, linen[1]).line(82, 12, 87, 25, linen[1]);
  p.limb([82, 40, 1.8, 72, 24, 1.8], bark).shape([84, 26, 90, 26, 90, 33, 84, 33], stone);
  p.line(45, 19, 45, 29, linen[2]).line(45, 29, 41, 33, linen[2]).line(45, 29, 49, 33, linen[2]);
  p.shape([39, 33, 52, 33, 52, 40, 39, 40], r).rect(45, 33, 1, 7, linen[1]);
}
function scaffold(p: Brush, x: number, y: number, w: number, base: number): void {
  for (let i = 0; i <= w; i += w / 2) p.limb([x + i, y, 1.6, x + i, base, 1.6], [bark[2], bark[3]], { edge: bark[0] });
  for (let j = y + 4; j < base; j += 12) p.rect(x - 2, j, w + 4, 2, bark[3]).rect(x - 2, j, w + 4, 1, bark[4]).rect(x - 2, j + 2, w + 4, 1, bark[0]);
  for (let j = y + 6; j < base - 10; j += 12) p.line(x, j + 10, x + w / 2, j + 1, bark[2]);
}
function site(r: Ramp): Pixels {
  const p = new Brush(92, 100, 0, 4);
  p.shape([3, 88, 12, 81, 46, 78, 80, 81, 90, 88, 84, 94, 46, 95, 8, 94], [bark[1], '#8a5f45', '#9c7050', bark[3]], { grain: 0.8 });
  p.shape([14, 87, 22, 83, 46, 81, 70, 83, 78, 87, 70, 91, 46, 92, 22, 91], [bark[0], bark[1], bark[1]], { edge: bark[0] });
  crane(p, r);
  scaffold(p, 12, 50, 18, 90);
  // The first stones, in two courses.
  for (const [x, y, w] of [[18, 82, 9], [28, 80, 9], [38, 79, 9], [55, 80, 9], [65, 82, 9], [30, 86, 10], [41, 87, 10], [52, 86, 10]]) wall(p, x, y, w, 5, r, false).rect(x, y, w, 1, r[r.length - 1]);
  wall(p, 58, 73, 9, 7, r, false); wall(p, 63, 87, 9, 6, r, false); wall(p, 73, 87, 9, 6, r, false); wall(p, 68, 81, 9, 6, r, false);
  p.limb([5, 92, 4, 20, 92, 4], bark).limb([7, 88.6, 4, 18, 88.6, 4], bark).orb(5, 92, 2, 2, [bark[3], bark[4]], { edge: bark[0] }).orb(7, 88.6, 2, 2, [bark[3], bark[4]], { edge: bark[0] });
  // A builder on the planks.
  p.rect(18, 51, 2, 3, bark[1]).rect(21, 51, 2, 3, INK).shape([17, 46, 24, 46, 24, 52, 17, 52], blue).orb(20.5, 43, 3.4, 3.4, RAMP.skin).dot(22, 43, INK).rect(16, 40, 9, 1, thatch[3]).rect(18, 38, 5, 2, thatch[4]).line(24, 50, 28, 43, bark[3]).rect(27, 42, 4, 2, stone[3]).rect(23, 48, 3, 2, RAMP.skin[1]);
  return p.outline();
}

function valley(p: Brush, stage: number): void {
  if (stage >= 4) {
    // The long roof and the needle over the crossing.
    roof(p, CX, 28, 34, 22, 22, blue); band(p, 35, 28, 22);
    roof(p, CX, 1, 9, 1, 27, gold); wall(p, 42, 26, 8, 6, marble, false); band(p, 41, 26, 10); p.rect(CX - 0.5, -3, 1, 4, gold[3]).rect(CX - 1.5, -1, 3, 1, gold[3]);
  }
  if (stage >= 2) {
    // Buttresses.
    for (const side of [-1, 1]) for (const [d, y] of [[40.5, 60], [36, 50]]) { wall(p, CX + side * d - 2.5, y, 5, 89 - y, marble, false); if (stage >= 4) roof(p, CX + side * d, y - 9, 6, 1, 9, gold).rect(CX + side * d - 0.5, y - 11, 1, 2, gold[3]); else p.rect(CX + side * d - 2.5, y, 5, 1, marble[4]); }
    wall(p, 28, 47, 36, 41, marble);
    band(p, 28, 72, 36);
    // The rose window.
    p.orb(CX, 60, 10, 10, [marble[1], marble[2], marble[4]]).orb(CX, 60, 8, 8, [blue[0], blue[0]]);
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, c = [blue[3], red[2], gold[3]][i % 3]; for (const d of [3.4, 5, 6.4]) p.dot(CX - 0.5 + Math.cos(a) * d, 59.5 + Math.sin(a) * d, d === 5 ? c : i % 2 ? c : gold[2]); if (i % 2) p.dot(CX - 0.5 + Math.cos(a) * 6, 59.5 + Math.sin(a) * 6, '#fff2bd'); }
    p.orb(CX, 60, 2.4, 2.4, [gold[2], gold[3], '#fff6c9']);
  }
  if (stage >= 4) for (const x of [19, 73]) {
    roof(p, x, 2, 20, 1, 28, gold); band(p, x - 7, 20, 14, blue); band(p, x - 4, 11, 8, blue);
    for (const dx of [-8, 8]) roof(p, x + dx, 21, 5, 1, 9, gold).rect(x + dx - 0.5, 19, 1, 2, gold[3]);
    p.rect(x - 0.5, -2, 1, 4, gold[3]).rect(x - 1.5, 0, 3, 1, gold[3]);
  }
  if (stage >= 2) for (const x of [10, 64]) {
    wall(p, x, 32, 18, 56, marble); wall(p, x - 1, 29, 20, 4, marble, false); band(p, x - 1, 33, 20); band(p, x, 54, 18); band(p, x, 72, 18);
    for (const dx of [5.5, 12.5]) arch(p, x + dx, 51, 4, 15, glow, { edge: INK });
    arch(p, x + 9, 69, 6, 13, glow, { edge: INK }).rect(x + 8.5, 58, 1, 11, marble[1]);
    if (stage < 4) p.rect(x + 2, 27, 5, 2, marble[2]).rect(x + 11, 27, 4, 2, marble[1]);
  }
  if (stage >= 3) { wall(p, 30, 43, 32, 5, marble, false); p.crenels(30, 41, 32, marble); ballista(p, CX, 21); band(p, 30, 47, 32); }
  if (stage >= 1) {
    wall(p, 6, 78, 80, 12, marble);
    for (const x of [9, 27, 61, 79]) wall(p, x, stage >= 2 ? 74 : 72, 5, 16, marble, false).rect(x, stage >= 2 ? 74 : 72, 5, 1, marble[4]);
    for (const [x, w, h] of [[19, 9, 14], [CX, 14, 19], [73, 9, 14]]) {
      arch(p, x, 90, w + 5, h + 4, [marble[1], marble[2], marble[3]]); arch(p, x, 90, w + 1, h + 1, [gold[1], gold[2]], { edge: marble[0] });
      arch(p, x, 90, w - 1, h - 1, stage >= 2 ? [bark[0], bark[1], bark[2]] : [INK, INK], { edge: bark[0] });
      if (stage >= 2) p.rect(x - 0.5, 90 - h + 2, 1, h - 2, bark[0]).dot(x - 2, 84, gold[3]).dot(x + 1, 84, gold[3]);
    }
    for (let i = 0; i < 3; i++) wall(p, 5 - i * 2, 89 + i * 2, 82 + i * 4, 2, marble, false).rect(5 - i * 2, 89 + i * 2, 82 + i * 4, 1, marble[4]);
    p.shape([42, 89, 50, 89, 53, 95, 39, 95], red, flat);
  }
  if (stage >= 4) {
    for (const x of [30, 58]) p.rect(x, 74, 4, 10, blue[2]).rect(x, 74, 1, 10, blue[3]).rect(x + 1, 77, 2, 2, gold[2]).rect(x, 83, 4, 1, gold[2]);
    star(p, 13, 14); star(p, 79, 24); star(p, 50, 8, 1); star(p, 40, 55, 1);
  }
}

/** A banner on a tall pole, with a gold ball. */
function banner(p: Brush, x: number, y: number, h: number, r: Ramp, side = 1): void {
  p.limb([x, y, 2, x, y + h, 2], [bark[1], bark[3]]).orb(x, y - 1, 2, 2, gold).shape([x + side, y + 2, x + side * 9, y + 3, x + side * 9, y + 18, x + side * 5, y + 15, x + side, y + 18], r, flat).rect(side > 0 ? x + 3 : x - 6, y + 7, 3, 3, gold[2]);
}

function steppe(p: Brush, stage: number): void {
  const felt = [linen[0], linen[1], linen[2], marble[4]], ribs = (cx: number, top: number, base: number, wTop: number, wBase: number, c: string) => {
    for (const k of [-0.8, -0.45, -0.12, 0.2, 0.52, 0.84]) for (let i = 0; i <= 12; i++) { const t = i / 12, half = wTop + (wBase - wTop) * Math.sin((t * Math.PI) / 2); p.line(cx + k * half, top + (base - top) * t, cx + k * half, top + (base - top) * t + 1, c); }
  };
  if (stage >= 4) {
    // The upper yurt, with the sun on it.
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, d = i % 2 ? 6.4 : 8.6; p.limb([CX + Math.cos(a) * 4, 5.5 + Math.sin(a) * 4, 2.2, CX + Math.cos(a) * d, 5.5 + Math.sin(a) * d, 1], [gold[1], gold[2], gold[3]], { edge: null }); }
    p.orb(CX, 5.5, 4.4, 4.4, [gold[2], gold[3], '#fff6c9']);
    p.shape([CX - 3, 11, CX + 3, 11, CX + 5, 14, CX - 5, 14], red).shape([CX - 23, 29, CX - 17, 20, CX - 6, 14, CX + 6, 14, CX + 17, 20, CX + 23, 29], gold, flat); ribs(CX, 14, 28, 6, 22, gold[1]);
    p.shape([CX - 19, 28, CX + 19, 28, CX + 19, 40, CX - 19, 40], felt).rect(CX - 19, 29, 38, 2, red[2]); band(p, CX - 23, 28, 46);
    for (const x of [-15, -9, 7, 13]) arch(p, CX + x + 1, 40, 4, 8, glow, { edge: INK });
  }
  if (stage >= 2) {
    // The small yurts at the sides.
    for (const x of [13, 79]) {
      p.shape([x - 11, 70, x + 11, 70, x + 11, 86, x - 11, 86], felt).rect(x - 11, 72, 22, 2, blue[2]).rect(x - 11, 82, 22, 1, red[2]);
      p.shape([x - 13, 71, x - 9, 63, x - 3, 59, x + 3, 59, x + 9, 63, x + 13, 71], gold, flat); ribs(x, 59, 70, 3, 12, gold[1]); p.rect(x - 3, 57, 6, 2, red[2]); arch(p, x, 86, 7, 10, red);
    }
    // The great drum under its golden roof.
    p.shape([14, 60, 78, 60, 78, 87, 14, 87], felt, flat);
    for (let x = 15; x < 77; x += 4) p.line(x, 66, x + 2, 68, red[2]).line(x + 2, 68, x + 4, 66, red[2]).line(x, 70, x + 2, 68, red[2]).line(x + 2, 68, x + 4, 70, red[2]).dot(x, 68, gold[2]);
    p.rect(14, 64, 64, 1, blue[1]).rect(14, 72, 64, 1, blue[1]).rect(14, 63, 64, 1, blue[3]).rect(14, 82, 64, 2, blue[2]); band(p, 14, 81, 64);
    p.shape([8, 61, 14, 50, 25, 42, 38, 39, 54, 39, 67, 42, 78, 50, 84, 61], gold, flat); ribs(CX, 39, 60, 8, 37, gold[1]);
    p.shape([8, 60, 84, 60, 84, 63, 8, 63], red, flat); for (let x = 9; x < 83; x += 3) p.rect(x, 62, 2, 3, x % 2 ? gold[2] : gold[3]);
    for (const x of [24, 68]) arch(p, x, 81, 7, 8, glow, { edge: INK }).rect(x - 0.5, 74, 1, 7, bark[1]);
  }
  if (stage >= 3) { p.shape([27, 40, 65, 40, 63, 46, 29, 46], bark).rect(27, 40, 38, 1, bark[4]); for (let x = 30; x < 63; x += 5) p.rect(x, 42, 3, 2, x % 2 ? red[2] : gold[2]); ballista(p, CX, 19); }
  if (stage >= 1) {
    wall(p, 6, 84, 80, 6, thatch, false); for (let x = 8; x < 86; x += 5) p.rect(x, 85, 1, 5, bark[1]);
    p.shape([34, 90, 34, 70, 58, 70, 58, 90], [bark[1], bark[2], bark[3]]).shape([32, 71, 36, 65, CX, 62, 56, 65, 60, 71], stage >= 2 ? gold : bark);
    arch(p, CX, 90, 15, 18, stage >= 2 ? red : [INK, INK], { edge: INK });
    if (stage >= 2) { p.rect(CX - 0.5, 74, 1, 16, red[0]).orb(CX - 3.5, 81, 2, 2, gold, { edge: null }).orb(CX + 3.5, 81, 2, 2, gold, { edge: null }).rect(39, 79, 1, 11, gold[2]).rect(52, 79, 1, 11, gold[1]); }
    for (const x of [8, 20, 72, 84]) p.limb([x, 74 + (stage >= 2 ? 6 : 0), 4, x, 91, 4], bark).orb(x, 74 + (stage >= 2 ? 6 : 0), 2.6, 2, gold);
    for (let i = 0; i < 3; i++) wall(p, 5 - i * 2, 89 + i * 2, 82 + i * 4, 2, thatch, false).rect(5 - i * 2, 89 + i * 2, 82 + i * 4, 1, thatch[4]);
    p.shape([41, 89, 51, 89, 55, 95, 37, 95], blue, flat).line(41, 89, 37, 94, gold[2]).line(50, 89, 54, 94, gold[1]);
  }
  if (stage >= 4) { banner(p, 7, 32, 54, red, 1); banner(p, 85, 32, 54, red, -1); banner(p, 21, 26, 26, blue, -1); banner(p, 71, 26, 26, blue, 1); star(p, 37, 19); star(p, 24, 49, 1); star(p, 74, 54); star(p, 55, 2, 1); }
}

/** A dragon that looks up from the end of a roof. */
function dragon(p: Brush, x: number, y: number, side: number, r: Ramp): void {
  const at = (list: number[]) => list.map((v, i) => (i % 2 ? y + v : x + side * v));
  p.limb([x, y, 3.6, x + side * 4, y - 2, 3.6, x + side * 5, y - 6, 3.2, x + side * 3, y - 9, 3.2], r);
  p.shape(at([1, -13, 5, -14, 11, -13.6, 11, -11.6, 6, -9.6, 10, -7, 8.6, -5.4, 4, -6.4, 1, -7]), r).shape(at([2, -12.6, -2, -16, -1, -11]), r, { edge: null });
  p.dot(x + side * 4.6 - 0.5, y - 12, INK).dot(x + side * 9 - 0.5, y - 11, linen[2]).dot(x + side * 7 - 0.5, y - 9, red[2]).dot(x + side * 8 - 0.5, y - 8, red[2]).dot(x + side * 1 - 0.5, y - 5, red[2]).dot(x + side * 1.6 - 0.5, y - 3, red[2]);
}
function north(p: Brush, stage: number): void {
  const logs = [bark[0], bark[1], bark[2], bark[3], bark[4]], tiles = [bark[0], hide[1], hide[2], hide[3]];
  const tier = (y: number, base: number, top: number, h: number) => {
    roof(p, CX, y, base, top, h, tiles);
    // Snow on the ridge and at the edge.
    p.shape([CX - top / 2 - 1, y - 1, CX + top / 2 + 1, y - 1, CX + top / 2 + 3, y + 3, CX + top / 4, y + 2, CX, y + 4, CX - top / 4, y + 2, CX - top / 2 - 3, y + 4], snow, { edge: null });
    p.rect(CX - base / 2, y + h - 1, base, 1, bark[4]);
    for (let x = CX - base / 2 + 1; x < CX + base / 2 - 2; x += 5) p.rect(x, y + h, 1, 2 + (x % 3), snow[2]);
    for (const side of [-1, 1]) dragon(p, CX + side * (base / 2 - 2), y + h - 1, side, gold);
  };
  const planks = (x: number, y: number, w: number, h: number) => { wall(p, x, y, w, h, logs, false); for (let i = x + 3; i < x + w; i += 4) p.rect(i, y, 1, h, bark[1]); };
  if (stage >= 4) {
    p.rect(CX - 0.5, -3, 1, 5, gold[3]).rect(CX - 2, -1, 4, 1, gold[2]);
    roof(p, CX, 2, 10, 1, 12, tiles); p.shape([CX - 0.5, 2, CX + 0.5, 2, CX + 3, 8, CX, 6, CX - 3, 9], snow, { edge: null }); planks(CX - 4, 13, 8, 6);
    tier(17, 34, 8, 10); planks(CX - 13, 27, 26, 9);
    for (const x of [-10, 7]) p.rect(CX + x, 29, 3, 5, glow[1]).rect(CX + x, 29, 3, 1, glow[2]);
  }
  if (stage >= 2) {
    tier(35, 60, 34, 14); planks(CX - 26, 49, 52, 10);
    for (let x = CX - 22; x < CX + 20; x += 8) p.rect(x, 51, 4, 5, glow[1]).rect(x, 51, 4, 1, glow[2]).rect(x + 1.5, 51, 1, 5, bark[1]);
    tier(57, 74, 52, 13); planks(CX - 34, 70, 68, 19);
    // The carved posts and the shields.
    for (const [x, c] of [[17.5, red], [25.5, gold], [66.5, gold], [74.5, red]] as const) p.orb(x, 79, 4, 4, c).orb(x, 79, 2.8, 2.8, c === red ? [linen[1], linen[2]] : blue, { edge: null }).orb(x, 79, 1.6, 1.6, [stone[2], stone[4]], { edge: null });
  }
  if (stage >= 3) { p.shape([28, 42, 64, 42, 62, 47, 30, 47], bark).rect(28, 42, 36, 1, bark[4]).rect(32, 45, 28, 1, gold[1]); ballista(p, CX, 21); }
  if (stage >= 1) {
    const front = stage >= 2 ? 57 : 66;
    if (stage >= 2) {
      // The porch with the great gable.
      p.shape([CX - 13, 74, CX + 13, 74, CX + 13, 90, CX - 13, 90], logs);
      p.shape([CX, front, CX + 19, 77, CX + 15, 79, CX, 64, CX - 15, 79, CX - 19, 77], gold).shape([CX, 64, CX + 12, 77, CX - 12, 77], [bark[1], bark[2]], flat).orb(CX, 72, 3, 3, gold).dot(CX - 0.5, 71, red[2]);
      p.shape([CX, front - 1, CX + 9, front + 9, CX + 5, front + 8, CX, front + 3, CX - 5, front + 8, CX - 9, front + 9], snow, { edge: null });
    }
    wall(p, 8, 84, 76, 6, stone);
    arch(p, CX, 90, 15, 14, stage >= 2 ? [bark[0], bark[1], bark[2]] : [INK, INK], { edge: INK });
    if (stage >= 2) p.line(CX - 5, 84, CX - 2, 80, gold[2]).line(CX - 5, 80, CX - 2, 84, gold[2]).line(CX + 1, 84, CX + 4, 80, gold[2]).line(CX + 1, 80, CX + 4, 84, gold[2]).rect(CX - 0.5, 77, 1, 13, bark[0]).rect(CX - 5, 87, 10, 1, gold[1]);
    for (const x of [11, 32, 60, 81]) p.limb([x, stage >= 2 ? 72 : 68, 5, x, 91, 5], logs).rect(x - 2, 76, 5, 1, gold[2]).rect(x - 2, 84, 5, 1, gold[2]);
    for (let i = 0; i < 3; i++) wall(p, 5 - i * 2, 89 + i * 2, 82 + i * 4, 2, stone, false).rect(5 - i * 2, 89 + i * 2, 82 + i * 4, 1, i === 1 ? stone[4] : snow[2]);
    p.shape([40, 89, 52, 89, 55, 95, 37, 95], [bark[2], bark[3], bark[4]], flat);
  }
  if (stage >= 4) { brazier(p, 35, 95, 1); brazier(p, 57, 95, 1); star(p, 52, 5, 1); star(p, 29, 25); star(p, 84, 57); }
}

function desert(p: Brush, stage: number): void {
  const sand = [linen[0], linen[1], linen[2], marble[4], '#ffffff'], tile = [blue[0], blue[1], blue[2], blue[3]], sea = ['#0f5a73', '#17859a', '#3fb6bd', '#93e3da'];
  const lattice = (x: number, y: number, w: number, h: number) => { p.rect(x, y, w, h, blue[1]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (i + j) % 4, m = (i - j + 40) % 4; if (!k && !m) p.dot(x + i, y + j, gold[3]); else if (!k || !m) p.dot(x + i, y + j, sea[2]); else if (k === 2 && m === 2) p.dot(x + i, y + j, marble[4]); } };
  const minaret = (x: number, top: number, w: number, base: number) => {
    if (stage >= 4) {
      onion(p, x, top + 9, w + 2, 12, sea).rect(x - 0.5, top - 6, 1, 4, gold[3]).orb(x, top - 3, 1.4, 1.4, gold, { edge: null });
      wall(p, x - w / 2 + 1, top + 9, w - 2, 7, sand, false).rect(x - 1.5, top + 11, 3, 4, glow[1]);
      wall(p, x - w / 2 - 2, top + 16, w + 4, 3, sand, false); band(p, x - w / 2 - 2, top + 16, w + 4);
    }
    if (stage >= 2) { const y = stage >= 4 ? top + 19 : top + 26; wall(p, x - w / 2, y, w, base - y, sand, false); for (let j = top + 28; j < base - 6; j += 13) { p.rect(x - w / 2, j, w, 3, blue[2]).rect(x - w / 2, j + 1, w, 1, gold[2]).rect(x + w / 2 - 2, j, 2, 3, blue[1]); } }
  };
  minaret(22, 14, 7, 80); minaret(70, 14, 7, 80);
  if (stage >= 4) {
    // The great dome.
    onion(p, CX, 45, 46, 44, tile, flat);
    for (const k of [-0.72, -0.4, 0, 0.4, 0.72]) for (let i = 0; i <= 30; i++) { const t = i / 30, half = 22 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t - 0.68) / 0.72, 2))) * Math.min(1, t * 2.4); p.dot(CX - 0.5 + k * half, 5 + t * 39, k > 0.5 ? gold[1] : gold[2]); }
    for (let x = CX - 20; x < CX + 20; x += 5) p.shape([x, 38, x + 2.5, 34, x + 5, 38, x + 2.5, 42], [sea[2], sea[3]], { edge: null }).dot(x + 2, 38, marble[4]);
    p.limb([CX, 2, 2, CX, -2, 1.4], gold).orb(CX, 1.4, 2, 2, gold);
    wall(p, CX - 20, 43, 40, 6, sand, false); band(p, CX - 20, 43, 40);
  }
  if (stage >= 2) {
    // The wings with small domes, and the gate in the middle.
    for (const x of [31, 61]) { if (stage >= 4) { onion(p, x, 56, 15, 13, sea).rect(x - 0.5, 42, 1, 2, gold[3]); } }
    wall(p, 14, 58, 64, 30, sand, false); band(p, 14, 58, 64); p.rect(14, 60, 64, 1, blue[2]);
    for (const x of [20, 72]) { arch(p, x, 72, 7, 10, tile, { edge: gold[1] }); arch(p, x, 72, 3.4, 7, glow, { edge: null }); arch(p, x, 88, 8, 13, tile, { edge: gold[1] }); arch(p, x, 88, 5, 9, [INK, bark[1]], { edge: null }); }
    wall(p, 29, 48, 34, 41, sand, false); lattice(31, 51, 30, 37); p.rect(30, 50, 32, 1, gold[2]).rect(30, 50, 1, 39, gold[2]).rect(61, 50, 1, 39, gold[1]);
  }
  minaret(8, 26, 8, 88); minaret(84, 26, 8, 88);
  if (stage >= 3) { wall(p, 27, 44, 38, 5, sand, false); band(p, 27, 45, 38); for (let x = 28; x < 64; x += 4) p.rect(x, 47, 2, 1, blue[2]); ballista(p, CX, 21); }
  if (stage >= 1) {
    wall(p, 5, 82, 82, 8, sand, false).rect(5, 84, 82, 2, blue[2]); for (let x = 6; x < 87; x += 4) p.rect(x, 84, 2, 1, gold[2]);
    arch(p, CX, 90, 25, stage >= 2 ? 36 : 22, sand, { edge: INK }); arch(p, CX, 90, 21, stage >= 2 ? 32 : 19, stage >= 2 ? [blue[0], blue[0], blue[1]] : [INK, INK], { edge: gold[1] });
    if (stage >= 2) { arch(p, CX, 90, 13, 22, glow, { edge: gold[0] }); p.rect(CX - 0.5, 69, 1, 21, gold[0]); for (let y = 73; y < 90; y += 4) p.rect(CX - 6, y, 12, 1, gold[1]); }
    for (const x of [8, 84]) if (stage < 2) wall(p, x - 4, 70, 8, 14, sand, false).rect(x - 4, 74, 8, 2, blue[2]);
    for (let i = 0; i < 3; i++) wall(p, 5 - i * 2, 89 + i * 2, 82 + i * 4, 2, sand, false).rect(5 - i * 2, 89 + i * 2, 82 + i * 4, 1, i === 1 ? sea[2] : marble[4]);
    // The long pool in front of the gate.
    p.shape([41, 90, 51, 90, 55, 95, 37, 95], sea, flat).rect(42, 91, 4, 1, sea[3]).rect(47, 93, 5, 1, sea[3]);
  }
  if (stage >= 4) { star(p, 36, 17); star(p, 63, 27, 1); star(p, 22, 14, 1); star(p, 84, 31); star(p, 51, 62, 1); }
}

function horde(p: Brush, stage: number): void {
  const rock = ['#1b1a2e', '#2d2b46', '#45435f', '#66647f', '#8c8aa0'], lava = [red[1], red[2], '#ef7b2f', '#f9ae3c'];
  const step = (y: number, w: number, h: number) => {
    p.shape([CX - w / 2 + 2, y, CX + w / 2 - 2, y, CX + w / 2, y + h, CX - w / 2, y + h], [rock[2], rock[2]]).bricks(CX - w / 2 + 2, y, w - 4, h, rock);
    p.shape([CX - w / 2, y - 1, CX + w / 2, y - 1, CX + w / 2, y + 2, CX - w / 2, y + 2], rock.slice(1), flat); band(p, CX - w / 2, y + 2, w);
    for (let x = CX - w / 2 + 4; x < CX + w / 2 - 5; x += 8) p.shape([x, y + 5, x + 4, y + 5, x + 2, y + 9], lava, { edge: null });
  };
  if (stage >= 4) {
    // The throne: horns, spikes, gold and fire.
    for (const side of [-1, 1]) p.limb([CX + side * 13, 34, 8, CX + side * 25, 26, 6.4, CX + side * 28, 14, 4.4, CX + side * 23, 2, 1.4], [linen[0], linen[1], linen[2]]).limb([CX + side * 24, 27, 7, CX + side * 26, 24, 7], gold);
    p.shape([CX - 15, 42, CX - 16, 16, CX - 12, 5, CX - 9, 14, CX - 5, -1, CX - 2, 9, CX, -4, CX + 2, 9, CX + 5, -1, CX + 9, 14, CX + 12, 5, CX + 16, 16, CX + 15, 42], rock);
    p.shape([CX - 11, 42, CX - 12, 20, CX - 6, 14, CX, 11, CX + 6, 14, CX + 12, 20, CX + 11, 42], gold).shape([CX - 8, 42, CX - 9, 22, CX, 15, CX + 9, 22, CX + 8, 42], red, flat);
    p.orb(CX, 7, 3, 4, ember).orb(CX, 7, 1, 3, [INK, INK], { edge: null });
    for (const side of [-1, 1]) p.shape([CX + side * 10, 33, CX + side * 19, 33, CX + side * 19, 45, CX + side * 10, 45], rock).shape([CX + side * 9, 31, CX + side * 20, 31, CX + side * 20, 34, CX + side * 9, 34], gold);
  }
  if (stage >= 2) { step(43, 46, 15); step(57, 64, 15); }
  if (stage >= 4) for (const [x, y] of [[27, 43], [65, 43], [18, 57], [74, 57]]) brazier(p, x, y, 1.2);
  if (stage >= 3) { p.shape([30, 41, 62, 41, 61, 46, 31, 46], bark).rect(30, 41, 32, 1, bark[4]).rect(31, 44, 30, 1, gold[1]); ballista(p, CX, 20); }
  if (stage >= 1) {
    step(71, 80, 19);
    // The stair, with a river of light in the middle.
    const top = stage >= 2 ? 46 : 72;
    p.shape([CX - 7, top, CX + 7, top, CX + 14, 95, CX - 14, 95], rock);
    for (let y = top + 2; y < 94; y += 3) { const half = 7 + ((y - 46) / 49) * 6.4; p.rect(CX - half, y, half * 2, 1, rock[4]).rect(CX - half, y + 1, half * 2, 1, rock[1]); }
    p.shape([CX - 2, top, CX + 2, top, CX + 4.5, 95, CX - 4.5, 95], stage >= 2 ? red : rock, { edge: gold[1], grain: 0 });
    // Skulls guard the lower step.
    for (const x of [18, 74]) { p.shape([x - 7, 79, x - 4, 74, x + 4, 74, x + 7, 79, x + 6, 85, x + 4, 90, x - 4, 90, x - 6, 85], [linen[0], linen[1], linen[2], marble[4]]).rect(x - 5, 80, 4, 4, INK).rect(x + 1, 80, 4, 4, INK).rect(x - 1, 84, 2, 2, INK); for (let i = -3; i < 4; i += 2) p.rect(x + i, 87, 1, 3, INK); if (stage >= 2) p.rect(x - 4, 81, 2, 2, ember[3]).rect(x + 2, 81, 2, 2, ember[3]); }
    for (let i = 0; i < 2; i++) for (const side of [-1, 1]) { const w = 28 + i * 2, x = side < 0 ? CX - 14 - w : CX + 14; wall(p, x, 90 + i * 2.6, w, 2, rock, false).rect(x, 90 + i * 2.6, w, 1, rock[4]); }
  }
  if (stage >= 2) for (const x of [6, 86]) brazier(p, x, 90, 1.3);
  if (stage >= 4) { banner(p, 11, 38, 34, purple, -1); banner(p, 81, 38, 34, purple, 1); star(p, 39, 20, 1); star(p, 58, 31); star(p, 31, 44, 1); }
}

const BUILD: Record<Land, { stone: Ramp; paint: (p: Brush, stage: number) => void }> = {
  valley: { stone: marble, paint: valley }, steppe: { stone: thatch, paint: steppe }, north: { stone, paint: north }, desert: { stone: linen, paint: desert }, horde: { stone: stone, paint: horde },
};

/** Stages 1 to 4 add parts to the same drawing. The crane leaves when the body is complete. */
function wonder(land: Land, stage: number): Pixels {
  const { stone: r, paint } = BUILD[land];
  if (!stage) return site(r);
  const p = new Brush(92, 100, 0, 4);
  if (stage < 3) crane(p, r);
  if (stage === 1) scaffold(p, 12, 50, 18, 90);
  if (stage === 3) scaffold(p, 26, 8, 40, 50);
  paint(p, stage);
  return p.outline();
}

const EMBLEM = { w: 42, h: 34 };
function emblem(sky: Ramp, paint: (p: Brush) => void): Pixels {
  const { w, h } = EMBLEM, p = new Brush(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = (y / 24) * (sky.length - 1) + ((x + y) % 2 ? 0.25 : -0.25);
    p.dot(x, y, sky[Math.max(0, Math.min(sky.length - 1, Math.round(t)))]);
  }
  paint(p);
  p.rect(0, 0, w, 1, INK).rect(0, h - 1, w, 1, INK).rect(0, 0, 1, h, INK).rect(w - 1, 0, 1, h, INK);
  p.rect(1, 1, w - 2, 1, gold[3]).rect(1, h - 2, w - 2, 1, gold[1]).rect(1, 1, 1, h - 2, gold[2]).rect(w - 2, 1, 1, h - 2, gold[1]);
  return p;
}

const EMBLEMS: Record<Land, () => Pixels> = {
  valley: () => emblem(['#5aa7e8', '#7fc0f0', '#a9d8f5', '#d9eef5'], (p) => {
    p.orb(34, 7, 3, 3, [gold[2], gold[3], '#fff6c9'], { edge: null }).limb([5, 7, 3, 12, 7, 4], [marble[2], marble[4]], { edge: null });
    p.shape([-2, 24, 6, 17, 14, 21, 26, 16, 44, 23, 44, 36, -2, 36], [pine[1], pine[2], pine[3]], { edge: null });
    p.shape([-2, 36, -2, 27, 8, 23, 21, 21, 34, 23, 44, 28, 44, 36], leaf, { edge: leaf[0] });
    p.shape([18, 33, 21, 27, 20, 23, 23, 23, 24, 27, 25, 33], [thatch[2], thatch[3], thatch[4]], { edge: null });
    p.shape([14, 13, 29, 13, 29, 23, 14, 23], marble);
    for (const [x, y, w] of [[12, 10, 5], [26, 10, 5], [19, 7, 5]]) p.shape([x, y, x + w, y, x + w, 23, x, 23], marble).shape([x - 1, y + 1, x + w / 2, y - 6, x + w + 1, y + 1], blue).rect(x + 2, y + 4, 1, 2, INK);
    p.rect(20, 19, 3, 4, bark[1]).rect(22, 1, 3, 2, red[2]);
    for (const [x, y] of [[5, 26], [9, 28], [35, 27], [31, 29], [37, 30]]) p.rect(x - 0.5, y, 1, 3, bark[1]).orb(x, y - 1, 2.6, 2.8, leaf);
  }),
  steppe: () => emblem(['#f0a35e', '#f7bf6e', '#fbd98c', '#fdeeb8'], (p) => {
    p.orb(11, 13, 5, 5, ['#fbe08a', '#fff2bd', '#fffbe0'], { edge: null });
    p.shape([-2, 24, 8, 18, 19, 21, 30, 17, 44, 21, 44, 36, -2, 36], [bark[2], bark[3], thatch[2]], { edge: null });
    p.shape([-2, 36, -2, 25, 14, 22, 28, 23, 44, 24, 44, 36], [thatch[1], thatch[2], thatch[3], thatch[4]], { edge: bark[1] });
    p.shape([19, 17, 37, 17, 37, 26, 19, 26], [linen[0], linen[1], linen[2], marble[4]]).shape([17, 18, 21, 12, 26, 9, 30, 9, 35, 12, 39, 18], [linen[0], linen[1], linen[2], marble[4]]).rect(19, 18, 18, 1, red[2]).rect(19, 23, 18, 1, blue[2]).rect(25, 7, 6, 2, bark[1]).rect(26, 20, 4, 6, red[1]).rect(26, 20, 4, 1, gold[2]).line(22, 17, 26, 10, red[2]).line(34, 17, 30, 10, red[2]);
    // A horse in the grass.
    const brown = [hide[0], hide[1], hide[2]];
    p.limb([6, 25, 4.6, 12, 25, 4.6], brown).limb([12, 24, 3.6, 15, 20, 2.8], brown, { edge: null }).limb([15, 19.6, 2.8, 17.4, 21.4, 2.2], brown, { edge: null }).limb([4, 25, 1.6, 3, 29, 1.4], [INK, INK]);
    for (const x of [5, 7, 11, 13]) p.rect(x, 27, 1, 4, x % 4 === 1 ? hide[1] : INK);
    p.line(12, 21, 14, 18, INK);
    for (let x = 2; x < 41; x += 3) p.rect(x, 30 - (x % 2), 1, 3, x % 2 ? wheat[3] : bark[3]);
  }),
  north: () => emblem(['#233a5e', '#3a5f8c', '#6f9cc4', '#c3def0'], (p) => {
    for (let x = 2; x < 40; x++) { const y = 5 + Math.round(Math.sin(x / 5) * 2); p.rect(x, y, 1, 3, x % 3 ? '#6fd3a8' : '#a5f0c8'); }
    const peak = (x: number, y: number, w: number) => {
      p.shape([x, y, x + w, 27, x - w, 27], [stone[0], stone[1], stone[2]]);
      p.shape([x, y, x + w * 0.42, y + (27 - y) * 0.42, x + w * 0.16, y + (27 - y) * 0.34, x, y + (27 - y) * 0.52, x - w * 0.2, y + (27 - y) * 0.36, x - w * 0.42, y + (27 - y) * 0.42], snow, { edge: null });
    };
    peak(32, 9, 14); peak(11, 5, 15); peak(22, 13, 11);
    p.shape([-2, 24, 44, 24, 44, 36, -2, 36], ['#1f4a73', '#2f6a96', '#4a8fb8'], { edge: null, grain: 0 });
    for (let i = 0; i < 9; i++) p.rect(3 + ((i * 17) % 35), 26 + (i % 4) * 2, 4, 1, '#8cc7e0');
    p.shape([9, 25, 13, 28, 29, 28, 33, 25, 34, 19, 36, 18, 35, 24, 31, 31, 12, 31, 7, 24, 6, 18, 8, 19], bark).rect(21, 12, 1, 15, bark[1]);
    p.shape([14, 13, 29, 13, 31, 18, 29, 24, 14, 24, 16, 18], [linen[1], linen[2], marble[4]], flat);
    for (const x of [16, 21, 26]) p.shape([x, 13, x + 2.6, 13, x + 4, 18, x + 2.6, 24, x, 24, x + 1.6, 18], [red[1], red[2]], { edge: null });
    for (let x = 12; x < 32; x += 4) p.orb(x, 28, 1.8, 1.8, x % 8 ? gold : red);
    p.dot(36, 17, gold[3]).dot(37, 18, gold[2]);
  }),
  desert: () => emblem(['#3f8fc4', '#7dbfd6', '#f4dfa8', '#f7cf8a'], (p) => {
    const dune = [bark[3], thatch[3], thatch[4], '#fbeabf'];
    p.orb(35, 7, 3.4, 3.4, [gold[3], '#fff6c9'], { edge: null });
    p.shape([-2, 24, 10, 19, 24, 23, 34, 18, 44, 22, 44, 36, -2, 36], [bark[3], thatch[3]], { edge: null });
    p.shape([10, 17, 33, 17, 33, 26, 10, 26], [linen[0], linen[1], linen[2], marble[4]]);
    for (const x of [8, 34]) { p.shape([x - 1.5, 9, x + 1.5, 9, x + 1.5, 26, x - 1.5, 26], [linen[0], linen[2], marble[4]]); onion(p, x, 9, 5, 6, blue).rect(x - 2, 14, 4, 1, gold[2]); }
    onion(p, 21.5, 17, 17, 14, blue).rect(21, 2, 1, 2, gold[3]).rect(14, 17, 15, 1, gold[2]);
    for (const x of [13, 27]) p.rect(x, 21, 3, 5, blue[1]).dot(x + 1, 20, blue[1]);
    p.rect(19, 20, 5, 6, blue[0]).rect(20, 19, 3, 1, blue[0]).rect(20, 21, 3, 5, '#ffd76a');
    p.shape([-2, 36, -2, 28, 12, 25, 26, 27, 44, 24, 44, 36], dune, { edge: bark[2] }).line(6, 29, 20, 28, thatch[3]).line(24, 31, 38, 28, thatch[3]);
    p.limb([5, 33, 1.8, 6, 25, 1.6], bark);
    for (const [x, y] of [[1, 24], [3, 22], [10, 22], [11, 25]]) p.limb([6, 24, 1.8, x, y, 1.4], leaf, { edge: leaf[0] });
  }),
  horde: () => emblem(['#1b1a2e', '#3a1f3a', '#7a2436', '#d1502f'], (p) => {
    for (const [x, y] of [[5, 5], [35, 4], [12, 8], [30, 10]]) p.dot(x, y, linen[2]);
    p.shape([-2, 28, 5, 18, 10, 23, 14, 17, 21, 24, 30, 16, 36, 22, 44, 17, 44, 36, -2, 36], ['#2a1c33', '#3d2540'], { edge: null });
    p.shape([1, 36, 8, 27, 13, 17, 17, 9, 19, 10, 21, 8, 24, 10, 26, 9, 30, 18, 35, 27, 42, 36], night);
    p.shape([17, 9, 19, 10, 21, 8, 24, 10, 26, 9, 25, 13, 18, 13], ember, { edge: null }).limb([21, 12, 2.4, 20, 18, 2, 23, 22, 2, 21, 29, 2.6], ember, { edge: red[0] }).limb([22, 21, 1.6, 28, 26, 1.4, 29, 31, 1.8], ember, { edge: red[0] });
    p.orb(20, 5, 3, 2, ['#4b4350', '#6b5560'], { edge: null }).orb(24, 3, 3, 1.6, ['#4b4350', '#6b5560'], { edge: null });
    for (const x of [6, 36]) p.rect(x - 1, 25, 3, 6, bark[1]).rect(x - 2, 25, 5, 1, gold[1]).shape([x - 2, 25, x - 1, 21, x + 0.5, 17, x + 2, 21, x + 3, 25], ember, flat);
    p.shape([16, 32, 16, 27, 18, 25, 25, 25, 27, 27, 27, 32], [linen[0], linen[1], linen[2]]).rect(18, 27, 3, 2, INK).rect(23, 27, 3, 2, INK).dot(19, 28, red[3]).dot(24, 28, red[3]).rect(18, 31, 1, 1, INK).rect(20, 31, 1, 1, INK).rect(22, 31, 1, 1, INK).rect(24, 31, 1, 1, INK);
  }),
};

export const EMBLEM_ART = Object.fromEntries(Object.entries(EMBLEMS).map(([id, paint]) => [`land-${id}`, paint]));
export const WONDER_ART = Object.fromEntries((Object.keys(BUILD) as Land[]).flatMap((id) => [0, 1, 2, 3, 4].map((stage) => [`wonder-${id}-${stage}`, () => wonder(id, stage)])));
