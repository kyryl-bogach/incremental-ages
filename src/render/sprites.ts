import { Texture } from 'pixi.js';
import { BUILDINGS } from './buildings.ts';
import { CREATURES, fighter, STRIKE, SWAY, WINDUP } from './creatures.ts';
import { INK, Pixels, RAMP, sequence } from './pixels.ts';
import { EMBLEM_ART, WONDER_ART } from './wonder.ts';
import { registerNature } from './nature.ts';

// Every sprite is painted in code. One art pixel is two map units everywhere.
export const PIXEL = 2;

const { leaf, pine, bark, stone, marble, thatch, wheat, blue, red, skin, gold, linen, hide, purple } = RAMP;

type Tool = 'none' | 'basket' | 'axe' | 'pick';

function villager(frame: number, tool: Tool): Pixels {
  const p = new Pixels(20, 21);
  legs(p, 7, 16, frame, bark[1]);
  p.block(6, 10, 7, 6, linen).rect(6, 14, 7, 1, bark[1]).rect(8, 10, 3, 4, blue[2]).rect(10, 10, 1, 4, blue[1]);
  p.rect(7, 5, 6, 5, skin[1]).rect(7, 5, 2, 4, skin[2]).dot(11, 7, INK).rect(7, 9, 5, 1, skin[0]);
  p.rect(4, 4, 12, 1, wheat[1]).rect(4, 3, 11, 1, wheat[3]).rect(7, 1, 6, 2, wheat[2]).rect(7, 1, 2, 2, wheat[3]).rect(7, 3, 6, 1, red[2]);
  const y = 11 + (frame % 2);
  p.rect(12, y, 3, 2, skin[1]);
  if (tool === 'basket') p.rect(13, y + 1, 5, 4, bark[3]).rect(13, y + 1, 5, 1, bark[4]).dot(14, y, red[2]).dot(16, y, red[3]);
  if (tool === 'axe') p.line(15, y + 4, 15, y - 6, bark[3]).rect(16, y - 6, 3, 4, stone[3]).rect(18, y - 6, 1, 4, stone[4]);
  if (tool === 'pick') p.line(15, y + 4, 15, y - 5, bark[3]).line(12, y - 5, 18, y - 5, stone[3]).dot(11, y - 4, stone[3]).dot(19, y - 4, stone[4]);
  return p.outline();
}

function legs(p: Pixels, x: number, y: number, frame: number, c: string): void {
  const step = SWAY[frame];
  p.rect(x - step, y, 2, 3 - (frame === 1 ? 1 : 0), c).rect(x + 3 + step, y, 2, 3 - (frame === 3 ? 1 : 0), INK);
}

/** The armour of each age: leather, iron, steel, and gold. The blue of the kingdom stays in all of them. */
const HELMET: (readonly string[])[] = [bark, stone, stone, gold], PLATE: (readonly string[])[] = [linen, blue, stone, marble];

function soldier(frame: number, age: number): Pixels {
  const p = fighter(frame, 22, 26, 16), helmet = HELMET[age], late = age > 1;
  if (frame < WINDUP) {
    p.rect(18, 2, 1, 22, bark[3]).rect(17, 3, 3, age ? 3 : 1, stone[4]).dot(18, 1, stone[4]).dot(18, 6, stone[3]);
    if (age === 3) p.rect(19, 7, 3, 4, red[2]).rect(19, 7, 3, 1, red[3]);
  }
  legs(p, 8, 21, frame, late ? stone[2] : bark[1]);
  p.lean(frame, 1);
  p.block(7, 14, 8, 7, PLATE[age]).rect(10, 14, 2, 7, late ? blue[2] : linen[2]).rect(7, 18, 8, 1, age ? gold[1] : bark[1]);
  if (late) p.rect(6, 14, 3, 2, PLATE[age][3]).rect(13, 14, 3, 2, PLATE[age][1]);
  p.ball(11, 9, 4, 4, helmet, 0.12).rect(7, 10, 8, 1, helmet[3]).rect(9, 11, 5, 3, skin[1]).dot(12, 11, INK);
  if (age) p.rect(8, 13, 6, 1, stone[1]).rect(10, 5 - age, 2, age + 1, red[2]).dot(10, 5 - age, red[3]);
  if (age === 3) p.rect(7, 2, 3, 3, red[2]).rect(6, 3, 1, 3, red[1]);
  if (frame >= WINDUP) {
    const back = frame === WINDUP, x = back ? 23 : 34, y = back ? 11 : 15;
    p.line(x - 22, back ? 19 : 15, x, y, bark[3]).line(x - 22, back ? 20 : 16, x, y + 1, bark[1]);
    p.rect(x - 2, y, 3, 2, stone[3]).line(x - 2, y, x + 1, y - (back ? 1 : 0), stone[4]);
    if (age) p.rect(x - 2, y - 1, 2, 1, stone[4]).dot(x - 2, y + 2, stone[2]);
    if (age === 3) p.rect(x - 6, y + (back ? 4 : 2), 4, 3, red[2]).rect(x - 6, y + (back ? 4 : 2), 4, 1, red[3]);
    if (back) p.rect(9, 15, 4, 3, skin[1]).rect(9, 15, 4, 1, skin[2]);
    else p.rect(14, 16, 5, 2, PLATE[age][2]).rect(18, 15, 3, 3, skin[1]).rect(18, 15, 3, 1, skin[2]);
    p.shift(back ? 8 : 0, 0);
  }
  if (age === 0) p.ball(7, 17, 3, 3, bark, 0.1).dot(7, 17, stone[3]);
  else p.ball(7, 17, 4, 5, blue, 0.05).rect(6, 13, 2, 9, gold[2]).rect(4, 16, 6, 2, gold[2]);
  if (age === 3) p.rect(4, 12, 6, 1, gold[3]).rect(3, 13, 1, 6, gold[3]);
  if (frame < WINDUP) p.rect(16, 16, 3, 2, skin[1]);
  return p.outline();
}

function archer(frame: number, age: number): Pixels {
  const p = fighter(frame, 22, 24, 8), late = age > 1;
  const draw = frame === WINDUP;
  legs(p, 8, 19, frame, bark[1]);
  p.lean(frame, 1);
  p.block(2, 9, 3, 8, bark).rect(2, 7, 1, 2, linen[2]).rect(4, 6, 1, 3, red[2]);
  p.block(6, 12, 8, 7, late ? PLATE[age] : leaf).rect(6, 16, 8, 1, bark[1]).rect(6, 12, 8, 1, blue[2]);
  p.ball(10, 7, 5, 5, blue, 0.05).rect(9, 6, 5, 5, skin[1]).dot(12, 8, INK).rect(8, 5, 6, 1, blue[3]);
  if (late) p.rect(7, 3, 7, 2, HELMET[age][3]).rect(7, 5, 7, 1, HELMET[age][1]);
  else p.line(6, 3, 2, 1, red[2]);
  if (frame >= WINDUP) {
    p.rect(13, 12, 8, 2, skin[1]).rect(16, 12, 2, 2, bark[1]);
    if (late) {
      p.rect(10, 12, 15, 2, bark[3]).rect(10, 13, 15, 1, bark[1]).rect(13, 13, 3, 2, skin[1]);
      const tip = draw ? 19 : 21, string = draw ? 12 : 20;
      for (const y of [5, 17]) {
        p.line(tip, y, 23, 11, HELMET[age][3]).line(tip - 1, y, string, 11, linen[2]);
      }
    } else {
      const tip = 17, string = draw ? 11 : tip;
      p.line(tip, 3, 21, 8, bark[4]).line(21, 8, 21, 14, bark[4]).line(21, 14, tip, 19, bark[4]);
      p.line(tip, 4, string, 11, linen[2]).line(tip, 18, string, 11, linen[2]);
      if (draw) p.rect(4, 11, 7, 2, skin[1]).rect(4, 11, 3, 2, blue[2]);
      else p.line(6, 13, 0, 10, blue[2]).line(6, 14, 0, 11, blue[1]).rect(-2, 9, 3, 2, skin[1]);
      p.rect(19, 11, 3, 2, skin[1]);
    }
    if (draw) p.line(11, 11, 28, 11, linen[2]).rect(26, 10, 2, 3, stone[3]).dot(28, 11, stone[4]).rect(10, 11, 3, 1, red[2]);
    return p.outline();
  }
  p.rect(13, 13, 4, 2, skin[1]);
  if (late) p.rect(12, 14, 9, 2, bark[3]).line(18, 9, 18, 20, HELMET[age][3]).line(17, 9, 14, 14, linen[2]).line(17, 20, 14, 15, linen[2]);
  else p.line(16, 5, 19, 9, bark[4]).line(19, 9, 19, 17, bark[4]).line(19, 17, 16, 21, bark[4]).line(16, 6, 16, 20, linen[2]).line(12, 13, 20, 13, stone[4]);
  return p.outline();
}

function lance(p: Pixels, frame: number, hand: string, enemy: boolean): void {
  const x = enemy ? 20 : 21, reach = enemy ? 19 : 22;
  if (frame === WINDUP) {
    p.line(x - 3, 21, x + 9, -5, bark[2]).line(x - 4, 21, x + 8, -5, bark[4]);
    p.line(x + 7, -2, x + 10, -9, stone[4]).line(x + 8, -2, x + 10, -7, stone[3]);
    p.rect(x - 2, 11, 5, 3, hand).rect(x - 2, 14, 5, 1, INK);
  } else {
    const tip = x + 6 + reach;
    p.rect(x - 4, 16, reach + 9, 4, INK).rect(x - 4, 17, reach + 9, 1, bark[4]).rect(x - 4, 18, reach + 9, 1, bark[2]);
    p.rect(tip - 4, 16, 5, 3, stone[3]).line(tip - 4, 16, tip + 2, 17, stone[4]).dot(tip + 1, 18, stone[2]);
    p.rect(x - 1, 14, 6, 3, enemy ? hide[2] : stone[2]).rect(x + 3, 15, 6, 4, INK);
    p.rect(x + 4, 16, 4, 3, hand).rect(x + 4, 16, 4, 1, enemy ? skin[2] : stone[4]);
  }
}

function rider(frame: number, age: number): Pixels {
  const p = fighter(frame, 40, 38, 16, 12), step = SWAY[frame], late = age > 2;
  for (const [x, o] of [[9, step], [13, -step], [24, step], [28, -step]]) p.rect(x + o * 2, 27, 2, 7, linen[0]).rect(x + o * 2, 33, 3, 2, INK);
  p.ball(19, 23, 11, 6, linen).ball(30, 17, 4, 7, linen, 0.05).ball(33, 13, 5, 3, linen, 0.1).rect(28, 8, 2, 3, linen[1]).dot(33, 12, INK);
  p.rect(26, 10, 2, 9, bark[1]).line(8, 21, 4, 30, bark[1]).line(7, 21, 3, 29, bark[1]);
  p.rect(12, 18, 15, 8, late ? gold[1] : blue[1]).rect(12, 18, 15, 1, gold[2]).rect(13, 19, 13, 5, blue[2]).rect(18, 19, 2, 5, gold[2]).rect(16, 21, 6, 1, gold[2]);
  if (late) p.rect(30, 9, 5, 3, gold[2]).rect(30, 9, 5, 1, gold[3]);
  p.lean(frame, 1, 2);
  p.block(14, 10, 8, 9, late ? marble : stone).rect(17, 10, 2, 9, blue[2]);
  p.ball(18, 6, 4, 4, late ? gold : stone, 0.12).rect(18, 6, 4, 2, INK).rect(16, 0, 2, 3, red[2]).rect(13, 1, 3, 2, late ? red[3] : red[2]);
  if (frame >= WINDUP) lance(p, frame, stone[3], false);
  else p.line(12, 20, 38, 6, bark[3]).line(12, 21, 37, 7, bark[2]).rect(36, 5, 3, 2, stone[4]).rect(20, 14, 4, 2, stone[3]);
  return p.outline();
}

function raider(frame: number): Pixels {
  const p = fighter(frame, 22, 22, 12, 8);
  legs(p, 8, 17, frame, hide[0]);
  p.lean(frame, 1);
  p.block(6, 11, 9, 6, hide).rect(6, 11, 9, 2, hide[3]).rect(6, 15, 9, 1, red[1]);
  p.ball(10, 7, 5, 5, hide, 0.05).rect(8, 6, 6, 4, skin[0]).rect(8, 8, 6, 2, red[2]).rect(12, 8, 2, 2, red[1]).dot(10, 6, INK).dot(12, 6, '#fff2bd');
  p.dot(5, 2, linen[1]).dot(5, 3, linen[2]).dot(6, 4, linen[1]).dot(15, 2, linen[1]).dot(15, 3, linen[2]).dot(14, 4, linen[1]);
  const y = 12 + (frame % 2);
  if (frame === WINDUP) {
    p.line(14, 12, 18, 7, skin[0]).line(15, 12, 19, 7, skin[1]).line(19, 10, 13, -2, bark[3]);
    p.shape([13, -2, 16, -6, 19, -1, 15, 2], stone).line(16, -6, 19, -2, stone[4]).rect(16, 6, 3, 3, skin[1]);
  } else if (frame === STRIKE) {
    p.rect(14, 11, 6, 3, hide[3]).line(16, 11, 28, 14, bark[3]).rect(19, 11, 3, 3, skin[1]);
    p.shape([24, 13, 28, 14, 29, 18, 23, 17], stone).line(23, 16, 28, 17, stone[4]);
  } else p.rect(14, y, 3, 2, skin[0]).line(17, y + 4, 17, y - 7, bark[2]).rect(18, y - 7, 3, 5, stone[3]).rect(20, y - 6, 1, 3, stone[4]);
  return p.outline();
}

function outrider(frame: number): Pixels {
  const p = fighter(frame, 38, 34, 16, 12), stride = SWAY[frame] * 3, y = frame < WINDUP ? frame % 2 : 0;
  for (const [x, step] of [[9, stride], [13, -stride], [22, stride], [25, -stride]]) {
    p.line(x, 21, x + step, 30, hide[1]).line(x + 1, 21, x + step + 1, 30, hide[2]).rect(x + step, 30, 3, 2, INK);
  }
  p.ball(17, 21, 11, 6, hide).ball(27, 16, 5, 7, hide).ball(31, 13, 5, 3, hide);
  p.line(8, 19, 1, 25 + y, INK).line(8, 20, 2, 26 + y, INK).rect(24, 10, 3, 9, INK);
  p.rect(28, 8, 2, 3, hide[2]).dot(31, 12, linen[2]).rect(33, 11, 1, 5, red[2]);
  p.rect(11, 17, 12, 6, red[1]).rect(11, 21, 12, 2, red[3]).rect(15, 17, 3, 8, hide[0]);
  p.lean(frame, 1, 2);
  p.block(12, 10 + y, 9, 8, hide).ball(16, 7 + y, 5, 5, hide, 0.1);
  p.rect(15, 6 + y, 6, 3, skin[1]).dot(19, 7 + y, INK).rect(12, 9 + y, 10, 3, red[2]);
  p.line(12, 10 + y, 2, 6 - y, red[3]).line(12, 11 + y, 2, 7 - y, red[2]);
  if (frame >= WINDUP) lance(p, frame, skin[1], true);
  else p.line(15, 19 + y, 34, 3 + y, bark[3]).line(30, 6 + y, 35, 2 + y, stone[4]).rect(19, 14 + y, 4, 3, skin[1]);
  return p.outline();
}

function warlord(frame: number): Pixels {
  const p = fighter(frame, 36, 40, 24, 16), y = frame % 2, stride = SWAY[frame] * 2;
  for (const x of [10 + stride, 19 - stride]) p.block(x, 29, 5, 8, stone).rect(x, 36, 6, 2, hide[0]);
  p.lean(frame);
  p.block(8, 17 + y, 17, 15, red).rect(8, 26 + y, 17, 3, hide[0]).rect(15, 26 + y, 4, 3, gold[2]);
  p.ball(16, 12 + y, 8, 8, stone).rect(11, 11 + y, 13, 6, hide[0]).rect(12, 12 + y, 10, 2, red[3]);
  p.rect(16, 6 + y, 3, 10, gold[2]).rect(9, 9 + y, 15, 2, gold[1]).rect(13, 16 + y, 9, 4, hide[1]);
  for (const x of [7, 24]) {
    const dir = x < 16 ? -1 : 1;
    p.line(x, 10 + y, x + 3 * dir, 3 + y, linen[2]).line(x - dir, 10 + y, x + 3 * dir, 2 + y, linen[1]);
    p.ball(x, 19 + y, 5, 4, stone, 0.1).rect(x - 4, 20 + y, 9, 2, gold[1]);
  }
  p.ball(9, 26 + y, 7, 7, red).ball(9, 26 + y, 4, 4, gold).ball(9, 26 + y, 2, 2, stone);
  if (frame === WINDUP) {
    p.limb([25, 19, 5, 32, 16, 5, 31, 10, 4], red).limb([34, 17, 2.6, 24, -6, 2.6], bark);
    p.shape([24, -6, 29, -11, 34, 0, 27, 1], stone).limb([29, -11, 2, 34, 0, 2], [stone[3], stone[4]]);
    p.rect(23, -5, 4, 4, gold[2]).orb(31, 10, 3, 2.6, skin);
  } else if (frame === STRIKE) {
    p.limb([24, 19, 6, 35, 20, 5], red).limb([29, 18, 2.6, 53, 24, 2.6], bark);
    p.shape([44, 22, 53, 24, 53, 31, 41, 28], stone).limb([41, 28, 2, 53, 31, 2], [stone[3], stone[4]]);
    p.rect(47, 21, 4, 4, gold[2]).orb(36, 20, 3, 2.6, skin);
  } else {
    p.rect(28, 7 + y, 2, 25, bark[3]).rect(30, 5 + y, 4, 9, stone[3]).rect(33, 4 + y, 2, 11, stone[4]);
    p.rect(27, 7 + y, 4, 4, gold[2]).rect(25, 23 + y, 6, 4, skin[0]);
  }
  return p.outline();
}

function ram(frame: number): Pixels {
  const p = fighter(frame, 46, 30, 16);
  const push = frame === WINDUP ? -8 : frame === STRIKE ? 16 : frame % 2;
  p.block(6, 14, 30, 10, bark);
  for (let x = 6; x < 36; x += 5) p.rect(x, 14, 1, 10, bark[1]);
  if (frame === WINDUP) p.rect(-4, 16, 10, 5, bark[2]).rect(-4, 16, 10, 1, bark[4]).block(-4, 16, 2, 5, stone);
  else {
    const start = frame === STRIKE ? 33 : 30 + push, length = 41 + push - start;
    p.rect(start, 16, length, 5, bark[3]).rect(start, 20, length, 1, bark[1]);
  }
  p.rect(40 + push, 15, 4, 7, stone[2]).rect(40 + push, 15, 4, 2, stone[4]).rect(43 + push, 17, 2, 3, stone[3]);
  if (frame === STRIKE) p.rect(34, 16, 22, 1, bark[4]).block(46, 16, 2, 5, stone);
  p.roof(21, 4, 38, 24, 11, [hide[0], hide[1], hide[2], hide[3]]);
  p.rect(13, 8, 5, 4, red[1]).rect(14, 9, 3, 2, red[2]);
  for (const x of [11, 21, 31]) p.ball(x, 24, 4, 4, bark, 0.05).rect(x - 1, 23, 2, 2, stone[3]).dot(x + (frame < WINDUP && push ? 2 : -2), 24, bark[0]);
  return p.outline();
}

function tree(seed: number): Pixels {
  const r = sequence(seed * 97 + 11), p = new Pixels(34, 40);
  p.block(15, 26, 5, 11, bark).rect(13, 36, 9, 1, bark[1]);
  const puffs = [[17, 20, 13, 9, -0.12], [9, 19, 8, 7, -0.05], [25, 19, 8, 7, -0.1], [12, 12, 8, 7, 0.02], [22, 12, 8, 7, 0], [17, 8, 8, 6, 0.08]];
  for (const [x, y, rx, ry, b] of puffs) p.ball(x + (r() - 0.5) * 3, y + (r() - 0.5) * 2, rx, ry, leaf, b);
  for (let i = 0; i < 26; i++) { const x = 7 + r() * 20, y = 5 + r() * 18; if ((x - 17) ** 2 / 130 + (y - 14) ** 2 / 95 < 1) p.dot(x, y, r() < 0.5 ? leaf[4] : leaf[1]); }
  return p.outline();
}

function fir(seed: number): Pixels {
  const r = sequence(seed * 31 + 5), p = new Pixels(26, 44);
  p.block(11, 34, 4, 7, bark);
  for (const [y, w, h] of [[23, 22, 13], [14, 18, 13], [6, 13, 12], [2, 7, 8]]) {
    for (let j = 0; j < h; j++) {
      const half = ((j + 1) / h) * (w / 2);
      for (let x = Math.round(13 - half); x < Math.round(13 + half); x++) {
        const side = (x - 13) / half;
        const i = (side < -0.3 ? 3 : side > 0.35 ? 1 : 2) + (j > h - 3 ? -1 : 0) + (r() < 0.14 ? 1 : 0);
        if (j < h - 1 || (x + seed) % 3) p.dot(x, y + j, pine[Math.max(0, Math.min(4, i))]);
      }
    }
  }
  return p.outline();
}

function crops(seed: number): Pixels {
  const r = sequence(seed * 53 + 3), p = new Pixels(32, 22);
  for (let row = 0; row < 3; row++) {
    for (let x = 3 + (row % 2); x < 29; x += 2) {
      const h = 9 + Math.floor(r() * 4), y = 8 + row * 5;
      p.rect(x, y + 9 - h + 1, 1, h, row === 2 ? wheat[1] : wheat[0]).rect(x, y - h + 7, 1, 4, r() < 0.4 ? wheat[3] : wheat[2]).dot(x + 1, y - h + 9, wheat[2]);
    }
  }
  return p.outline('#6a4425');
}

function rock(seed: number): Pixels {
  const r = sequence(seed * 71 + 9), p = new Pixels(32, 26);
  p.ball(20, 17, 9, 7, stone, -0.12).ball(11, 15, 9, 9, stone, 0.02).ball(17, 11, 7, 7, stone, 0.08);
  p.rect(3, 21, 26, 2, stone[0]);
  for (let i = 0; i < 6; i++) {
    const x = 6 + r() * 19, y = 8 + r() * 11;
    p.rect(x, y, 3, 2, gold[2]).dot(x, y, gold[3]).dot(x + 1, y, gold[3]).dot(x + 2, y + 2, gold[1]).dot(x - 1, y + 1, gold[1]);
  }
  return p.outline();
}

function camp(): Pixels {
  const p = new Pixels(34, 28);
  for (let j = 0; j < 19; j++) {
    const half = 1 + j * 0.68;
    for (let x = Math.round(17 - half); x < Math.round(17 + half); x++) {
      const stripe = Math.floor(((x - 17) / half) * 3 + 3) % 2 === 0, right = x > 17 + half * 0.35;
      p.dot(x, 5 + j, stripe ? (right ? blue[1] : blue[2]) : right ? linen[1] : linen[2]);
    }
  }
  for (let j = 0; j < 12; j++) p.rect(17 - Math.round(j * 0.35), 12 + j, Math.round(j * 0.7) + 1, 1, INK);
  p.pennant(17, 1, 5, blue, 5).block(27, 19, 6, 5, bark).rect(27, 19, 6, 1, bark[4]).ball(4, 21, 3, 3, bark, 0.1);
  return p.outline();
}

function tower(level: number): Pixels {
  const p = new Pixels(30, 58);
  if (level === 1) {
    for (const x of [7, 21]) p.block(x, 26, 3, 28, bark);
    p.line(9, 50, 21, 32, bark[2]).line(9, 32, 21, 50, bark[1]).block(5, 20, 21, 9, bark).rect(5, 20, 21, 1, bark[4]);
    for (let x = 5; x < 26; x += 4) p.rect(x, 21, 1, 8, bark[1]);
    p.rect(8, 13, 2, 7, bark[2]).rect(21, 13, 2, 7, bark[1]).roof(15.5, 5, 26, 6, 9, thatch);
  } else {
    const tall = level === 3, top = tall ? 16 : 20;
    p.bricks(7, top + 6, 17, 48 - top, tall ? marble : stone).rect(5, 52, 21, 3, stone[1]).bricks(5, top, 21, 7, tall ? marble : stone).crenels(5, top - 4, 21, tall ? marble : stone);
    p.window(14, top + 14).window(14, top + 24).rect(10, top + 8, 1, 7, tall ? red[2] : blue[2]).rect(9, top + 8, 3, 6, tall ? red[2] : blue[2]);
    if (tall) p.block(10, 9, 11, 7, marble).roof(15.5, 1, 15, 1, 10, blue).dot(15, 0, gold[3]).rect(14, 11, 3, 3, INK).rect(5, top + 6, 21, 1, gold[2]);
  }
  return p.outline();
}

/** The town center grows with each age. */
function town(age: number): Pixels {
  const p = new Pixels(104, 92), cx = 52;
  const wall = age >= 3 ? marble : stone;
  const spire = (x: number, y: number, w: number, base: number) => {
    p.bricks(x, y, w, base - y, wall).crenels(x - 1, y - 4, w + 2, wall).roof(x + w / 2, y - 4 - w, w + 3, 1, w + 2, blue);
    p.window(x + w / 2 - 1, y + 7).window(x + w / 2 - 1, y + 18);
    if (age >= 3) p.rect(x - 1, y + 2, w + 2, 1, gold[2]);
    p.pennant(x + w / 2, y - 12 - w, 9, age >= 3 ? red : blue, 7);
  };
  if (age === 0) {
    for (let x = 10; x < 94; x += 4) p.block(x, 72 + ((x >> 2) % 2), 3, 14, bark).dot(x + 1, 71, bark[4]);
    p.timber(24, 58, 56, 28).roof(cx, 28, 70, 40, 32, thatch).rect(46, 20, 7, 12, stone[2]).rect(46, 20, 2, 12, stone[3]).rect(45, 19, 9, 2, stone[1]);
    p.window(32, 66, 3, 4).window(69, 66, 3, 4).door(46, 68, 12, 18).pennant(76, 14, 18, blue, 9);
    return p.outline();
  }
  if (age >= 3) { spire(6, 42, 11, 84); spire(87, 42, 11, 84); }
  p.bricks(10, 66, 84, 20, wall).crenels(10, 62, 84, wall);
  if (age >= 2) {
    p.bricks(37, 30, 30, 40, wall).crenels(36, 26, 32, wall).window(44, 38, 3, 4).window(57, 38, 3, 4).roof(cx, 12, 26, 6, 15, blue).pennant(cx, 2, 11, red, 10);
    spire(20, 40, 14, 86);
    spire(70, 40, 14, 86);
  } else {
    p.timber(34, 48, 42, 20).roof(55, 26, 52, 26, 24, blue).window(42, 54, 3, 4).window(66, 54, 3, 4);
    spire(16, 40, 14, 86);
  }
  p.bricks(43, 58, 18, 28, wall).crenels(42, 54, 20, wall).door(47, 70, 10, 16);
  p.rect(45, 61, 4, 7, red[2]).rect(55, 61, 4, 7, red[2]).rect(46, 63, 2, 2, gold[2]).rect(56, 63, 2, 2, gold[2]);
  if (age >= 3) p.rect(43, 59, 18, 1, gold[2]).rect(10, 68, 33, 1, gold[1]).rect(61, 68, 33, 1, gold[1]);
  return p.outline();
}

function house(kind: number): Pixels {
  const p = new Pixels(30, 30);
  p.timber(5, 16, 20, 11).roof(15, 5, 26, 12, 13, kind % 3 === 1 ? blue : thatch).rect(20, 2, 3, 6, stone[2]).rect(19, 2, 5, 1, stone[3]);
  p.door(8 + (kind % 2) * 9, 20, 4, 7).window(17 - (kind % 2) * 8, 20);
  return p.outline();
}

const MONUMENTS: ((p: Pixels) => void)[] = [
  // Gran Mercado
  (p) => {
    p.timber(8, 24, 40, 24);
    for (let i = 0; i < 44; i++) p.rect(6 + i, 16 + Math.abs(i - 22) * 0.12, 1, 12, Math.floor(i / 5) % 2 ? linen[2] : red[2]);
    p.block(8, 38, 16, 10, bark).rect(10, 35, 4, 3, red[3]).rect(15, 35, 4, 3, gold[2]).block(32, 38, 14, 10, bark).rect(34, 35, 9, 3, wheat[3]).pennant(28, 6, 12, gold, 9);
  },
  // Casa de Armas
  (p) => { p.bricks(8, 24, 40, 26, stone).roof(28, 8, 48, 26, 17, red).door(23, 34, 10, 16).window(13, 32, 3, 4).window(40, 32, 3, 4).ball(28, 28, 4, 4, blue, 0.1).line(22, 24, 34, 32, stone[4]).line(34, 24, 22, 32, stone[4]); },
  // Torre del Homenaje
  (p) => { p.bricks(14, 16, 28, 36, stone).crenels(12, 11, 32, stone).bricks(18, 4, 20, 9, stone).crenels(17, 1, 22, stone).door(24, 40, 8, 12).window(20, 22, 2, 5).window(33, 22, 2, 5).window(27, 30, 2, 4); },
  // Gremio Mayor
  (p) => { p.timber(6, 28, 44, 22).roof(28, 10, 52, 34, 19, thatch).roof(28, 2, 16, 2, 12, blue).door(24, 36, 9, 14).window(12, 34, 3, 4).window(41, 34, 3, 4).rect(20, 29, 16, 5, gold[2]).rect(21, 30, 14, 3, bark[1]); },
  // Academia de Guerra
  (p) => { p.bricks(6, 28, 44, 22, marble).roof(28, 12, 50, 4, 16, red); for (const x of [10, 18, 34, 42]) p.block(x, 28, 4, 22, marble); p.door(24, 34, 8, 16).rect(26, 19, 4, 5, gold[2]).pennant(28, 2, 11, red, 10); },
  // Palacio Dorado
  (p) => { p.bricks(8, 30, 40, 20, marble).ball(28, 22, 13, 12, gold).ball(11, 27, 6, 6, gold).ball(45, 27, 6, 6, gold).rect(8, 30, 40, 2, gold[2]).door(24, 38, 8, 12).window(14, 37, 3, 5).window(39, 37, 3, 5).rect(27, 5, 2, 6, gold[3]).rect(25, 7, 6, 1, gold[3]); },
];

function monument(i: number): Pixels { const p = new Pixels(56, 54); MONUMENTS[i](p); return p.outline(); }

function chest(): Pixels {
  const p = new Pixels(24, 20);
  p.block(2, 10, 20, 8, bark).ball(12, 9, 10, 6, bark, 0.15).rect(2, 10, 20, 1, INK).rect(5, 4, 2, 14, gold[2]).rect(17, 4, 2, 14, gold[1]).rect(10, 9, 4, 5, gold[3]).rect(11, 11, 2, 2, INK);
  return p.outline();
}

function flame(): Pixels {
  const p = new Pixels(22, 26), hot = [red[2], '#ef7b2f', '#f9ae3c', '#ffe88a', '#fffbe0'];
  p.ball(11, 17, 8, 7, hot, 0.1).ball(9, 11, 5, 7, hot, 0).ball(13, 8, 3, 6, hot, -0.1).ball(11, 19, 4, 4, ['#ffe88a', '#fff6c9', '#ffffff']);
  return p.outline(red[0]);
}

function flag(): Pixels {
  const p = new Pixels(28, 40);
  p.rect(4, 2, 2, 36, bark[3]).rect(5, 2, 1, 36, bark[1]).ball(4.5, 2, 2, 2, gold);
  for (let x = 0; x < 19; x++) { const y = Math.round(Math.sin(x / 3.2) * 1.4); p.rect(6 + x, 5 + y, 1, 14 - (x > 14 ? (x - 14) : 0), x % 7 > 4 ? blue[1] : blue[2]); }
  p.rect(12, 7, 3, 9, gold[2]).rect(9, 10, 9, 3, gold[2]).dot(13, 11, blue[0]).rect(1, 37, 9, 2, stone[1]);
  return p.outline();
}

// Small icons, as text. Each letter is one colour.
const COLORS: Record<string, string> = {
  k: INK, s: skin[2], S: skin[1], b: blue[1], B: blue[2], c: blue[3], r: red[1], R: red[2], O: red[3], w: bark[1], W: bark[3], t: bark[4],
  g: leaf[2], G: leaf[4], y: gold[1], Y: gold[2], L: gold[3], e: stone[1], E: stone[3], n: linen[2], N: linen[1], p: purple[1], P: purple[2],
};
const ICONS = {
  crown: ['.......kk.......','..kk..kLLk..kk..','.kLYk.kYYk.kYLk.','..kYkkLRRLkkYk..','kkkYLkYRRYYLYkkk','kLYYLkYYYYLYYLyk','.kLYYLYLLLYYYyk.','.kYBYYLRRLYYByk.','.kYYYyYRRYYyyyk.','..kyyyyyyyyyyk..','..kLLLLYYYYYyk..','..kYBBYRRYYByk..','..kyyyyyyyyyyk..','..kkkkkkkkkkkk..'],
  scroll: ['..kkkkkkkkkkkk..','.knnnnnnnnnnnNk.','.kNkkNNNNNNkNNk.','.kkknnnnnnnNkkk.','...knwwwwwNNk...','...knnnnnnnNk...','...knwwwwNNNk...','...knnnnnnnNk...','...knwwwNRRNk...','...knnnNROORk...','..kkkkkkRRRRk...','.knnnnnNkrRrk...','.kNkNNNNkrkrk...','..kkkkkkk.k.k...'],
  food: ['....kLk....', '..kkLYLkk..', '.kLYkLkYLk.', '.kYLYkYLYk.', '..kYLYLYk..', '.kLkYLYkLk.', '.kYLkYkLYk.', '..kYLYLYk..', '...kkYkk...', '....kyk....', '....kyk....', '....kkk....'],
  wood: ['...kkkkkkk..', '..ktkWWWWWk.', '.ktWtkWWWwk.', '.kWtWkwwwwk.', 'kkktkkkkkkkk', 'ktkWWWktkWWk', 'tWtkWktWtkWk', 'WtWkwkWtWkwk', 'ktkwwwktkwwk', '.kkkkkkkkkk.'],
  coin: ['...kkkkk...', '..kLLLYYk..', '.kLYYYYYyk.', 'kLYYkkkYYyk', 'kLYkLYYyYyk', 'kLYkYYYyYyk', 'kYYkYYyyYyk', 'kYYYkkkYYyk', '.kYYYYYyyk.', '..kyyyyyk..', '...kkkkk...'],
  legacy: ['.....k.....', '....kck....', '....kck....', 'kkkkcnckkkk', 'kBccnnncbBk', '.kBcnnnbBk.', '..kBcncBk..', '..kcBcBbk..', '.kcBbkbBbk.', '.kbbk.kbbk.', '.kkk...kkk.'],
  tools: ['.kkkkkkk...', 'kEEEEEEek..', 'kEEEEEEeek.', '.kkktkkkek.', '...kWk..kk.', '...kWk.....', '...kWk.....', '...kWk.....', '...kwk.....', '...kwk.....', '...kkk.....'],
  sword: ['........kkk', '.......kEEk', '......kEnEk', '.....kEnEk.', '....kEnEk..', '.kkkEnEk...', '.kYkkEk....', '..kYYk.....', '.kWkYYk....', 'kWWk.kk....', 'kkk........'],
  shield: ['kkkkkkkkkkk', 'kcBBBYBBBbk', 'kcBBBYBBBbk', 'kcBBYLYBBbk', 'kYYYLLLYYYk', 'kcBBYLYBBbk', 'kcBBBYBBbbk', '.kBBBYBBbk.', '..kBBYBbk..', '...kkYkk...', '.....k.....'],
  boot: ['..kkkkk....', '..kttWk....', '..ktWWk....', '..kWWWk....', '..kWWWk....', '..kWWWkkk..', '.kWWWWWWWk.', '.kWWWWWWwwk', '.kwwwwwwwwk', '.kkkkkkkkkk'],
  hand: ['....kk.....', '...kssk....', '...kssk.k..', '...ksskksk.', '.kkkssksskk', 'kskksssskSk', 'ksskssssssk', '.kssssssSk.', '..kssssSSk.', '..kYYYYYyk.', '..kkkkkkkk.'],
  horn: ['........kkk', '.....kkkLYk', '...kktWWYYk', '..kttWWWkYk', '.kttWWkkkkk', 'kLtWkk.....', 'kLYk.......', '.kk........'],
  book: ['.kkkkkkkkk.', 'kRRRRRRRRnk', 'kRYYYYYRRnk', 'kRYRRRYRRnk', 'kRYRLRYRRnk', 'kRYRRRYRRnk', 'kRYYYYYRRnk', 'kRRRRRRRRnk', 'krrrrrrrrNk', '.kkkkkkkkk.'],
  bell: ['.....k.....', '....kYk....', '...kLYyk...', '..kLYYyyk..', '..kLYYyyk..', '..kLYYyyk..', '.kLYYYYyyk.', 'kLYYYYYYyyk', 'kkkkkkkkkkk', '....kWk....', '.....k.....'],
  phoenix: ['.....kk....', 'k...kLOk..k', 'Ok.kYLYk.kO', 'ROkkYYYkkOR', '.kROYLYORk.', '..kROYORk..', '...kRORk...', '..kRkRkRk..', '.kOk.O.kOk.', '..k..k..k..'],
  wall: ['kkk.kkk.kkk', 'kEk.kEk.kek', 'kEkkkEkkkek', 'kEEEEEEEeek', 'kkkkkkkkkkk', 'kEEkEEEkeek', 'kkkkkkkkkkk', 'kEEEEkEEeek', 'kkkkkkkkkkk'],
  skull: ['..kkkkkkk..', '.knnnnnnNk.', 'knnnnnnnNNk', 'knkknnkkNNk', 'knkknnkkNNk', 'knnnkknnNNk', '.knnnnnNNk.', '..knknkNk..', '..kNkNkNk..', '..kkkkkkk..'],
  sound: ['....kk.....', '...kEk..k..', '.kkEEk.k.k.', 'kEEEEk..k.k', 'kEEEEkk.k.k', 'kEEEEk..k.k', '.kkEEk.k.k.', '...kEk..k..', '....kk.....'],
  mute: ['....kk.....', '...kEk.....', '.kkEEkR...R', 'kEEEEk.R.R.', 'kEEEEk..R..', 'kEEEEk.R.R.', '.kkEEkR...R', '...kEk.....', '....kk.....'],
  music: ['..kkkkkkkk', '..kEEEEEEk', '..kEkkkkEk', '..kEk..kEk', '..kEk..kEk', 'kkkEkkkkEk', 'kEEEkkEEEk', 'kEEEkkEEEk', '.kkk..kkk.'],
  full: ['kkkkk.kkkkk', 'kEEEk.kEEEk', 'kEkkk.kkkEk', 'kEk.....kEk', 'kkk.....kkk', '...........', 'kkk.....kkk', 'kEk.....kEk', 'kEkkk.kkkEk', 'kEEEk.kEEEk', 'kkkkk.kkkkk'],
  'music-off': ['..kkkkkkkk', '..kEEEEEEk', 'R.kEkkkkRk', '.RkEk..REk', '..REk.RkEk', 'kkkRkRkkEk', 'kEEEREEEEk', 'kEEREREEEk', '.kRk.RRkk.'],
  pause: ['kkkk.kkkk', 'knNk.knNk', 'knNk.knNk', 'knNk.knNk', 'knNk.knNk', 'knNk.knNk', 'knNk.knNk', 'knNk.knNk', 'kkkk.kkkk'],
  hourglass: ['kkkkkkkkk', 'kYYYYYYYk', '.knLLLnk.', '..knLnk..', '...kLk...', '..knLnk..', '.knLLLnk.', 'kYYYYYYYk', 'kkkkkkkkk'],
  lock: ['..kkkkk..', '.kEEEEEk.', '.kEkkkEk.', '.kEk.kEk.', 'kkkkkkkkk', 'kYYYYYYyk', 'kYYkkYYyk', 'kYYkkYYyk', 'kyyyyyyyk', 'kkkkkkkkk'],
  ballista: ['.......kk.......', '......kEEk......', '.....kEnnEk.....', '..kkkkkEEkkkkk..', '.kLttWkEEktWWwk.', 'kLWkkkkEEkkkkWwk', 'kWknk.kEEk.knkwk', '.kkknkkEEkknkkk.', '...kknkEEknkk...', '....kknEEnkk....', '.....kkEEkk.....', '.....kYYYyk.....', '....kWkttkwk....', '...kWk.kk.kwk...', '..kWk......kwk..', '..kk........kk..'],
  wonder: ['.......k.......', '......kLk......', '.....kLYyk.....', '....kLLYYyk....', '...kLLYYYYyk...', '..kkkkkkkkkkk..', '.kLLLLYYYYYyyk.', 'kkkkkkkkkkkkkkk', 'kLYYYYYYYYYYyyk', '.kLYkLYkLYkYyk.', '.kLYkLYkLYkYyk.', '.kLYkLYkLYkYyk.', 'kkkkkkkkkkkkkkk', 'kLLLLYYYYYYyyyk', 'kkkkkkkkkkkkkkk'],
  era: ['...kk..kk..kk..', '..kYLkkLLkkYyk.', '..kYYLLRRLYYyk.', '..kkkkkkkkkkkk.', '...knccccccNk..', '...kncYYYYcNk..', '....kncYYcNk...', '.....kncYNk....', '......kLYk.....', '.....kncYNk....', '....knccLcNk...', '...kncLLLYYNk..', '...knLLLYYYNk..', '..kkkkkkkkkkkk.', '..kLYYYYYYYyyk.', '..kkkkkkkkkkkk.'],
  storm: ['.....kkk.....', '.kkk.knk.kkk.', '.kckkncnkkck.', '.kkckknkkckk.', '..kkcknkckk..', 'kkkkkcnckkkkk', 'knncnnnnncnnk', 'kkkkkcnckkkkk', '..kkcknkckk..', '.kkckknkkckk.', '.kckkncnkkck.', '.kkk.knk.kkk.', '.....kkk.....'],
  map: ['.kkkkk.....kkkk.', 'kNnnnNkkkkkNnnnk', 'kNnGnNnnnnnNccnk', 'kNGGGNnnnnnNncck', 'kNnGnNnnRnnNnnck', 'kNnnnNnRnRnNnnck', 'kNRnnNRnnnRNnnck', 'kNnRRNnnnnnRnnck', 'kNnnnNnnnnnNRnRk', 'kNnnnNnnnnnNnRnk', 'kNnnnNnnYYnNRnRk', 'kNnnnNnnYYnNnnnk', 'kNnnnNkkkkkNnnnk', '.kkkkk.....kkkk.'],
  tribute: ['....kk.kk.....', '...kNnknNk....', '....kNnNk.....', '...kRRRrrk....', '....kNnNk.....', '..kkNnnnNkk...', '.kNnnnnnNNSk..', '.kNnnnnkkkkkk.', 'kNnnnnkLLLYYk.', 'kNnnnkLYYkYYyk', 'kNnnnkLYkkkYyk', 'kNnnnkLYYkYYyk', '.kNnnkLYYYYyyk', '..kkkkkyyyyyk.', '.......kkkkk..'],
  march: ['.kLk...........', '.kWkkkkkkkkkk..', '.kWcBBBBBBBBbk.', '.kWcBBBBLBBBBbk', '.kWcBBBBLLBBbk.', '.kWcLLLLLLLbk..', '.kWcBBBBLLBBbk.', '.kWcBBBBLBBBBbk', '.kWbbbbbbbbbbk.', '.kWkkkkkkkkkk..', '.kWk...........', '.kWk...........', '.kWk...........', 'kkwkk..........', 'kkkkk..........'],
} satisfies Record<string, string[]>;

function fromText(rows: string[]): Pixels {
  const p = new Pixels(Math.max(...rows.map((r) => r.length)), rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') p.dot(x, y, COLORS[c]); }));
  return p;
}

const PAINT = {
  villager: () => villager(0, 'axe'), soldier: () => soldier(0, 1), archer: () => archer(0, 1), rider: () => rider(0, 2), raider: () => raider(0), outrider: () => outrider(0), warlord: () => warlord(0), ram: () => ram(0),
  camp, tower: () => tower(2), town: () => town(1), chest, frenzy: flame, flag,
};
const painters = new Map<string, () => Pixels>(Object.entries(PAINT));
registerNature(painters);
for (const [name, rows] of Object.entries(ICONS)) painters.set(name, () => fromText(rows));
for (let i = 0; i < 4; i++) {
  painters.set(`villager-food-${i}`, () => villager(i, 'basket'));
  painters.set(`villager-wood-${i}`, () => villager(i, 'axe'));
  painters.set(`villager-gold-${i}`, () => villager(i, 'pick'));
  painters.set(`villager-none-${i}`, () => villager(i, 'none'));
  painters.set(`town-${i}`, () => town(i));
  painters.set(`tower-${i}`, () => tower(i));
  painters.set(`tree-${i}`, () => tree(i));
  painters.set(`fir-${i}`, () => fir(i));
  painters.set(`crops-${i}`, () => crops(i));
  painters.set(`rock-${i}`, () => rock(i));
  painters.set(`house-${i}`, () => house(i));
}
for (let i = 0; i <= STRIKE; i++) {
  for (let age = 0; age < 4; age++) {
    painters.set(`soldier-${age}-${i}`, () => soldier(i, age));
    painters.set(`archer-${age}-${i}`, () => archer(i, age));
    painters.set(`rider-${age}-${i}`, () => rider(i, age));
  }
  painters.set(`raider-${i}`, () => raider(i));
  painters.set(`outrider-${i}`, () => outrider(i));
  painters.set(`warlord-${i}`, () => warlord(i));
  painters.set(`ram-${i}`, () => ram(i));
}
for (const [name, paint] of Object.entries(CREATURES)) {
  painters.set(name, () => paint(0));
  const frames = name === 'cart' ? 4 : STRIKE + 1;
  for (let i = 0; i < frames; i++) painters.set(`${name}-${i}`, () => paint(i));
}
for (const [name, paint] of Object.entries({ ...EMBLEM_ART, ...WONDER_ART, ...BUILDINGS })) painters.set(name, paint);
for (let i = 0; i < 6; i++) painters.set(`monument-${i}`, () => monument(i));

/** A name from the text icons or the painters, such as `coin`, `soldier-3-0` (age 3, frame 0) or `monument-0`. */
export type SpriteName = string;

const canvases = new Map<string, HTMLCanvasElement>();
export function image(name: SpriteName): HTMLCanvasElement {
  let c = canvases.get(name);
  if (!c) {
    const paint = painters.get(name);
    if (!paint) throw new Error(`Unknown sprite: ${name}`);
    c = paint().canvas();
    canvases.set(name, c);
  }
  return c;
}

const urls = new Map<string, string>();
/** The same sprite as an image for the HTML interface. The scale is a whole number, so the pixels stay square. */
export function icon(name: SpriteName, scale = 2): string {
  let url = urls.get(name);
  const c = image(name);
  if (!url) { url = c.toDataURL(); urls.set(name, url); }
  return `<img class="icon" src="${url}" width="${c.width * scale}" height="${c.height * scale}" alt="" draggable="false" />`;
}

/** A sprite as a mouse pointer, with its active point. */
export function cursor(name: SpriteName, x: number, y: number): string {
  const src = image(name), c = document.createElement('canvas');
  c.width = src.width * 3;
  c.height = src.height * 3;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return `url(${c.toDataURL()}) ${x * 3} ${y * 3}, pointer`;
}

const textures = new Map<string, Texture>();
export function toTexture(key: string, make: () => HTMLCanvasElement, smooth = false): Texture {
  let t = textures.get(key);
  if (!t) { t = Texture.from(make()); t.source.scaleMode = smooth ? 'linear' : 'nearest'; textures.set(key, t); }
  return t;
}
export const texture = (name: SpriteName): Texture => toTexture(name, () => image(name));
