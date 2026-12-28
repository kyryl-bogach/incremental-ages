import { Brush } from './creatures.ts';
import { INK, Pixels, RAMP, sequence } from './pixels.ts';

const { bark, stone, marble, linen, thatch, wheat, gold, red, blue, leaf, purple } = RAMP;
const slate = ['#212944', '#31456b', '#496c96', '#719cba', '#a8d1d8'];
const snow = ['#5b667f', '#99aec4', '#d2e4ec', '#fffdf1'];
const white = '#ffffff', pearl = '#e0edff', mist = '#bdcfe4';
const sway = [0, 1, 0, -1];
const roofs = [[thatch, thatch], [thatch, bark], [blue, red], [blue, slate]];
const colors = { food: leaf, wood: red, gold: purple };
type Resource = keyof typeof colors;
type Ramp = readonly string[];

function roof(p: Pixels, x: number, y: number, w: number, ridge: number, h: number, r: Ramp) {
  const end = y + h, left = x - w / 2;
  p.rect(left, end - 1, w, 2, bark[0]).roof(x, y, w, ridge, h, r);
  if (r === thatch) {
    const rand = sequence(w * 73 + h);
    for (let i = 0; i < w; i++) {
      const t = i / w, dy = Math.floor(rand() * (h - 3)), dx = (t - 0.5) * (w - ridge);
      p.line(x + (t - 0.5) * ridge + dx * dy / h, y + dy, left + i, end - 1 + (i % 3 ? 0 : 1), thatch[t > 0.68 ? 1 : i % 3 ? 3 : 2]);
    }
  } else {
    p.line(x - ridge / 2, y, left, end - 1, r[3]).line(x + ridge / 2 - 1, y, left + w - 1, end - 1, r[0]);
    p.rect(x - ridge / 2, y, ridge, 1, r[r.length - 1]);
  }
}

function home(age: number, kind: number): Pixels {
  const p = new Pixels(34, 40), rich = age === 3, hut = age === 0;
  const x = [17, 17, 13, 14][kind], w = [16, 24, 16, 18][kind], left = x - w / 2;
  const eave = [30, 27, 26, 19][age] + (kind === 1 ? 2 : 0), h = [12, 8, 10, 9][kind] + (rich ? 2 : 0);
  const y = eave - h, r = roofs[age][kind % 2], banner = Math.max(2, y - 6);
  if (kind === 2) {
    p.block(20, 32, 10, 7, bark).window(25, 34);
    roof(p, 25, 27, 14, 6, 5, r);
  }
  if (hut) {
    p.block(left, eave, w, 39 - eave, thatch).rect(x - 3, y - 1, 6, 3, bark[1]).rect(x - 2, y - 1, 4, 1, INK)
      .line(x - 3, y - 2, x - 1, y, bark[3]).line(x + 2, y - 2, x, y, bark[1]);
    for (let j = eave + 2; j < 39; j += 2) p.rect(left, j, w, 1, thatch[1]);
  } else {
    p.block(left, eave, w, 39 - eave, linen);
    if (age >= 2) p.bricks(left, 31, w, 8, stone).bricks(x + 3, y - 2, 4, 8, stone).rect(x + 2, y - 3, 6, 2, marble[2]).rect(x + 3, y - 3, 4, 1, stone[0]);
    if (rich) p.pennant(x - 6, banner, 11, red, 4).block(left - 1, eave, w + 2, 10, marble).rect(left - 1, 28, w + 2, 2, bark[1]);
  }
  for (const post of [left, left + w - 2]) {
    p.block(post, eave, 2, 39 - eave, bark);
    if (age) p.line(post + 1, eave + 5, post + (post === left ? 5 : -3), eave + 1, bark[1]);
  }
  if (age === 1) p.rect(left, 31, w, 1, bark[1]).rect(x - 1, eave, 1, 39 - eave, bark[1]);
  if (rich) for (const dx of [-5, 0, 5]) p.window(x + dx - 1, eave + 3, 2, 3).rect(x + dx - 2, eave + 7, 4, 1, gold[2]);
  roof(p, x, y, w + 6, [4, 16, 8, 10][kind], h, r);
  if (kind === 1 && age) p.block(x - 4, eave - 4, 8, 4, linen).roof(x, eave - 8, 10, 2, 5, r).window(x - 1, eave - 3, 2, 2);
  if (rich) p.rect(left - 2, eave, w + 4, 1, gold[2]);
  const door = kind === 1 ? x + 3 : left + 3, win = kind === 1 ? left + 5 : x + 2;
  p.door(door, 32 + Number(hut), 4, hut ? 6 : 7).window(win, 33, 2, hut ? 2 : 3);
  if (age >= 2) p.rect(win - 2, 37, 6, 2, bark[2]).rect(win - 2, 36, 6, 1, leaf[3])
    .rect(win - 2, 35, 2, 2, red[2]).dot(win - 2, 35, red[3]).dot(win + 2, 35, gold[3]);
  if (kind === 3) {
    p.block(29, 30, 2, 9, bark).rect(21, 36, 11, 3, bark[2]).rect(21, 36, 11, 1, bark[4]);
    for (let i = 0; i < 4; i++) p.rect(20 + i * 3, 29, 3, 4, i % 2 ? linen[2] : red[2]).rect(20 + i * 3, 32, 3, 2, i % 2 ? linen[0] : red[1]);
  }
  return p.outline();
}

function shelter(p: Brush, age: number, r: Ramp) {
  if (age < 2) {
    const y = age ? 10 : 14, w = age ? 16 : 13;
    if (age) for (const x of [10, 34]) p.rect(x, 12, 2, 19, bark[2]).dot(x, 11, gold[2]).line(x, 14, 22, y, linen[2]);
    for (let j = y; j < 31; j++) {
      const half = Math.round(2 + (w - 2) * (j - y) / (30 - y));
      for (let x = -half; x < half; x++) {
        const t = (x + 0.5) / half, stripe = Math.abs(t) < 0.74 && Math.abs(t) > 0.54;
        const cloth = stripe ? linen[t < 0 ? 2 : 1] : r[t < -0.75 ? 3 : t < 0.15 ? 2 : 1];
        p.dot(22 + x, j, Math.abs(t) < 0.32 && j > y + 6 ? INK : cloth);
      }
    }
    p.pennant(22, y - 8, 9, r, 6);
  } else {
    const stoneBase = age === 3;
    p.rect(8, 18, 28, 13, bark[0]).rect(10, 20, 24, 11, INK);
    for (const x of [8, 32]) {
      p.block(x, 17, 4, 14, bark).line(x + 2, 24, x + (x === 8 ? 8 : -4), 18, bark[3]);
      if (stoneBase) p.bricks(x - 1, 22, 6, 9, stone);
    }
    roof(p, 22, stoneBase ? 5 : 10, 34, stoneBase ? 12 : 20, stoneBase ? 13 : 8, stoneBase ? slate : bark);
    p.rect(6, 18, 32, 2, r[2]).rect(6, 18, 32, 1, stoneBase ? gold[2] : bark[4]);
  }
}

function stock(p: Brush, res: Resource, x: number, y: number, pile: number) {
  if (res === 'food') {
    const h = pile === 2 ? 12 : 8;
    p.rect(x - 2, y - h, 5, h, wheat[1]);
    for (let i = -2; i <= 2; i++) {
      const top = y - h - 2 + Math.abs(i);
      p.line(x + i, y, x + i * 2, top, wheat[2]).rect(x + i * 2, top - 1, 2, 4, wheat[2]).dot(x + i * 2, top - 1, wheat[3]);
    }
    p.rect(x - 3, y - 4, 7, 2, red[1]).orb(x + 4, y - 3, 3.5, 4, linen).rect(x + 2, y - 8, 4, 1, linen[1]);
    if (pile === 2) return;
    p.orb(x - 3, y - 2, 4, 3, bark).rect(x - 7, y - 4, 8, 1, bark[4]).ball(x - 4, y - 6, 2, 1, red).ball(x - 1, y - 5, 1, 1, leaf);
  } else if (res === 'wood') {
    if (pile === 2) for (let i = 0; i < 5; i++) {
      const px = x - 8 + i % 2, py = y - 15 + i * 2;
      p.rect(px, py, 16, 2, bark[1]).rect(px, py, 16, 1, bark[4]).rect(px + 11, py, 3, 1, thatch[4]);
    }
    for (const [dx, dy] of [[-5, -2], [0, -2], [5, -2], [-3, -6], [2, -6]]) p.orb(x + dx, y + dy, 2.5, 2.5, thatch).dot(x + dx, y + dy, bark[1]);
  } else {
    if (pile === 2) {
      p.block(x - 6, y - 5, 12, 6, bark).line(x - 5, y, x + 5, y - 5, bark[4]);
      y -= 4;
    }
    p.block(x - 6, y - 6, 12, 5, bark).rect(x - 6, y - 6, 12, 1, bark[4]);
    for (const dx of [-4, 3]) {
      p.rect(x + dx, y - 5, 1, 4, stone[1]);
      if (!pile) p.orb(x + dx + 0.5, y - 1, 2.5, 2.5, stone).dot(x + dx, y - 1, INK);
    }
    p.ball(x, y - 7, 6, 3, stone);
    for (const [dx, dy] of [[-5, -8], [0, -8], [-2, -11]]) p.rect(x + dx, y + dy, 5, 3, gold[0]).rect(x + dx, y + dy, 4, 2, gold[2]).rect(x + dx + 1, y + dy, 3, 1, gold[3]);
    if (!pile) p.rect(x - 3, y - 13, 1, 5, white).rect(x - 5, y - 11, 5, 1, white);
  }
}

function depot(res: Resource, age: number, load: number): Pixels {
  const p = new Brush(44, 36), y = [15, 11, 13, 10][age];
  shelter(p, age, colors[res]);
  p.orb(22, y, 5, 5, colors[res], { lift: -0.18 });
  if (res === 'food') {
    p.rect(21, y - 3, 1, 7, wheat[2]);
    for (const dy of [-2, 0, 2]) p.line(19, y + dy - 1, 21, y + dy + 1, wheat[3]).line(22, y + dy, 23, y + dy - 1, wheat[3]);
  }
  if (res === 'wood') p.orb(23, y - 1, 3, 3, bark).orb(21, y + 1, 3, 3, thatch).dot(20, y, bark[0]);
  if (res === 'gold') p.rect(18, y, 7, 2, gold[2]).rect(19, y - 2, 5, 2, gold[3]).rect(22, y, 1, 2, gold[0]);
  for (let j = 0; j < load; j++) stock(p, res, [12, 32, 22][j], [32, 32, 33][j], j);
  return p.outline();
}

function rubble(kind: number): Pixels {
  const p = new Brush(40, 16), rand = sequence(57 + kind);
  if (kind) p.bricks(24, 2, 6, 11, stone).bricks(20, 6, 5, 7, stone).bricks(29, 5, 5, 8, stone);
  else p.block(11, 4, 3, 9, bark).dot(11, 3, bark[4]).line(22, 6, 31, 10, red[1]);
  p.limb([5, 3, 3, 20, 13, 3], bark).limb([12, 12, 3, kind ? 23 : 29, kind ? 6 : 2, 3], bark).line(5, 2, 11, 6, bark[4]);
  for (let i = 0; i < 12; i++) p.orb(4 + i * 2.8, 12 - rand() * 2, 2 + rand(), 1.5 + rand(), stone);
  for (const x of kind ? [10, 17] : [17, 28]) p.rect(x, 10, 3, 2, red[2]).rect(x + 1, 8, 1, 3, red[3]).dot(x + 1, 10, gold[2]).dot(x + kind, 6, red[3]);
  return p.outline();
}

function flight(kind: string, f: number): Pixels {
  const big = kind === 'vulture', pale = kind === 'gull', fork = kind === 'bird';
  const w = big ? 16 : fork ? 10 : 12, h = big ? 10 : 8, y = h / 2 + [0, -1, 0, 0][f];
  const p = new Brush(w, h), x = w / 2, wing = pale ? snow : big ? bark : [INK, stone[0], stone[1]];
  const tip = [0, 2, h - 1, h - 2][f], elbow = [1, 2, h - 2, y][f];
  const far = pale ? stone[1] : INK, reach = f === 3 ? 3 : 1;
  p.line(x, y, x + 1, elbow, far).line(x + 1, elbow, x + 2, tip, far).dot(x + 1, tip, far);
  if (fork) p.line(0, y - 2, 4, y, INK).line(0, y + 2, 4, y, INK);
  else p.rect(0, y - 1, 4, 2, wing[0]);
  p.orb(x, y, x - 1, big ? 2 : 1.25, wing, { edge: null });
  p.rect(w - 4, y - 2, 3, 2, big ? red[3] : pale ? white : INK).dot(w - 2, y - 2, INK).dot(w - 1, y - 1, pale || big ? gold[2] : INK);
  p.limb([x, y, big ? 4 : 2, x - 1, elbow + 0.5, big ? 3 : 2, reach, tip + 0.5, 1], wing, { edge: null });
  p.line(reach, tip, x - 1, elbow, pale ? white : wing[1]).line(x - 1, elbow, x, y, pale ? snow[2] : wing[1]);
  if (big) for (let i = 0; i < 3; i++) p.line(x - 2, elbow, i, tip + (f < 2 ? i : -i), INK);
  if (pale) p.line(1, y + 1, x + 1, y + 1, stone[1]).dot(reach, tip, INK).dot(reach + 1, tip, stone[0]);
  if (kind === 'crow') p.line(reach, tip, x - 1, elbow, stone[1]).dot(w - 3, y - 2, stone[2]);
  return p;
}

function rabbit(f: number): Pixels {
  const p = new Brush(10, 9), y = [6, 5, 4, 6][f], ear = [6, 4, 2, 5][f];
  p.line(3, y, f === 2 ? 0 : 5, y + 2, linen[0]).line(6, y, f === 2 ? 9 : 7, y + 2, linen[1]);
  p.orb(4, y, 3, 2.3, linen).dot(0, y - 1, white).dot(1, y - 1, white).dot(4, y + 2, bark[2]);
  p.line(7, y - 2, ear - 2, 0, bark[3]).line(8, y - 2, ear + 1, 0, linen[2]);
  return p.orb(7, y - 1, 2.4, 2, linen, { edge: null }).dot(8, y - 2, INK).dot(9, y - 1, bark[1]);
}

function feet(p: Pixels, x: number, y: number, span: number, f: number) {
  for (const side of [-1, 1]) {
    const hip = side === 1 ? x + span : x, step = side * sway[f];
    p.line(hip + 1, y - 3, hip + 1 - step, y - 1, INK).line(hip, y - 3, hip + step, y - Number(f === (side > 0 ? 2 : 0)), stone[0]);
  }
}

function sheep(f: number): Pixels {
  const p = new Brush(16, 12), y = [5, 7, 9, 8][f];
  feet(p, 3, 11, 6, f);
  p.orb(1.5, 6, 1.5, 2, marble).orb(6.5, 5.5, 5.8, 4.5, marble);
  for (let i = 0; i < 3; i++) p.orb(4 + i * 3, 3 + (i % 2 ? -1 : 0), 2.5, 2, marble, { edge: null, lift: 0.22 });
  return p.orb(13, y, 2.5, 3, [INK, stone[0], stone[1]]).rect(10, y - 2, 3, 1, INK).orb(12, y - 3, 2, 1.5, marble, { edge: null }).dot(13, y - 1, white);
}

function fox(f: number): Pixels {
  const p = new Brush(16, 10), y = f % 2 ? 6 : 5;
  feet(p, 6, 9, 5, f);
  p.limb([6, y, 2, 3, y + 1, 4, 0, y - 2 + [1, 0, -2, -1][f], 1], snow).orb(8.5, y, 4, 2.5, snow);
  p.shape([10, 2, 12, 3, 14, 1, 14, 4, 16, 5, 13, 7, 10, 6], snow, { edge: null });
  p.line(5, y + 2, 11, y + 2, stone[1]).line(1, y + 1, 4, y + 2, stone[1]).dot(1, y, white);
  return p.line(10, 1, 11, 3, stone[0]).dot(13, 1, stone[0]).dot(13, 4, INK).dot(15, 5, INK);
}

function lizard(f: number): Pixels {
  const p = new Pixels(12, 6), d = sway[f], bend = f === 2 ? 4 : 3;
  for (const x of [5, 8]) p.line(x, 3, x - 1 + d, 1, leaf[0]).line(x, 3, x + 1 - d, 5, leaf[0]);
  p.line(0, 2 + d, 3, bend, leaf[0]).line(3, bend, 5, 3, leaf[1]);
  return p.rect(4, 2, 6, 2, leaf[2]).rect(5, 2, 4, 1, leaf[5]).rect(9, 1, 3, 3, leaf[3]).dot(10, 1, INK);
}

function butterfly(f: number): Pixels {
  const p = new Pixels(6, 6), w = [3, 2, 1, 2][f], y = Number(f === 3);
  p.rect(3, 1 + y, w, 3, purple[1]).rect(3 - w, y, w, 4, red[2]).rect(4 - w, y, w, 3, gold[2]);
  return p.rect(3 - w, 4 + y, w, 1, red[1]).rect(2, 3 + y, 3, 1, INK).dot(5, 2 + y, INK);
}

function slash(f: number): Pixels {
  const p = new Pixels(26, 30);
  // Sample the arc by angle to keep the narrow ends connected.
  for (let i = [0, 0, 6, 21][f]; i <= [27, 55, 64, 64][f]; i++) {
    if ((f === 3 && i % 10 < 4) || (f === 2 && i < 17 && i % 5 < 2)) continue;
    const a = (i - 32) * Math.PI / 64, x = 1 + 24 * Math.cos(a), y = 14.5 + 14.5 * Math.sin(a);
    const thick = [2, 6, 4, 2][f] * Math.cos(a) ** 2;
    p.line(x - thick, y, x, y, pearl).line(x - thick * 0.55, y, x, y, white);
    if (f && i > 14 && i < 50 && i % 12 > 3) p.dot(x - thick - 3, y, mist);
  }
  return p;
}

function spark(f: number): Pixels {
  const p = new Pixels(13, 13);
  for (let i = 0; i < 8; i++) {
    const dx = Math.cos(i * Math.PI / 4), dy = Math.sin(i * Math.PI / 4);
    const start = [0, 0, 3, 5][f], end = [2, 5, 6, 6][f] - i % 2;
    p.line(6 + dx * start, 6 + dy * start, 6 + dx * end, 6 + dy * end, i % 2 ? pearl : white);
  }
  if (f === 1) p.ball(6, 6, 2, 2, [white]);
  return p;
}

function dust(f: number): Pixels {
  const p = new Brush(16, 10), r = [mist, pearl, white], radius = [1.5, 3, 2.5, 1][f];
  for (const [x, y] of [[-2, 1], [2, 0], [0, -1], [1, 1], [-1, 1]]) {
    p.orb(8 + x * (f + 0.5), 7 - f + y * (f || 1), radius, radius * 0.85, r, { edge: null });
  }
  return p;
}

function missile(heavy: boolean): Pixels {
  const w = heavy ? 26 : 15, y = heavy ? 3 : 2, len = heavy ? 7 : 4;
  const p = new Pixels(w, 2 * y + 1);
  p.rect(1, y, w - 3, heavy ? 2 : 1, bark[1]).rect(1, y, w - 4, 1, bark[4]);
  for (let i = 1; i < y; i++) {
    p.rect(y - i, y - i, len - 1, 1, red[3]).rect(y - i, y + i, len - 1, 1, red[1]).dot(y - i, y - i, linen[2]);
    p.rect(w - len, y - i, len - i * 2, 1, stone[4]).rect(w - len, y + i, len - i * 2, 1, stone[1]);
  }
  return p.rect(w - len, y, len - 1, 1, stone[2]).dot(w - 2, y, stone[4]).outline();
}

function flag(): Pixels {
  const p = new Pixels(14, 20);
  p.rect(2, 2, 1, 17, bark[3]).dot(2, 1, stone[4]).rect(3, 3, 7, 11, red[2]).rect(3, 3, 1, 11, red[1]);
  for (let i = 0; i < 3; i++) p.rect(10, 4 + i * 4, 3 - i % 2, 3, red[1]).dot(10, 7 + i * 4, red[0]);
  return p.rect(5, 6, 5, 4, linen[2]).rect(6, 5, 3, 7, linen[2]).dot(6, 8, INK).dot(8, 8, INK).dot(7, 11, red[1]).outline();
}

function torch(f: number): Pixels {
  const p = new Pixels(7, 10), tip = [3, 5, 2, 1][f];
  return p.rect(3, 5, 1, 4, bark[3]).rect(2, 6, 3, 1, stone[1]).outline()
    .ball(3, 4, 2, 2, red).line(3, 4, tip, f % 2, red[3]).line(3, 4, tip + 1, 1, gold[2])
    .rect(2, 3, 3, 2, gold[2]).line(3, 5, 3 + sway[f], 3, gold[3]).dot(3, 5, white).dot(5 - sway[f], 2, red[3]);
}

export const BUILDINGS: Record<string, () => Pixels> = {
  'rubble-0': () => rubble(0), 'rubble-1': () => rubble(1), 'skull-flag': flag,
  arrow: () => missile(false), bolt: () => missile(true),
};
for (let age = 0; age < 4; age++) for (let i = 0; i < 4; i++) {
  BUILDINGS[`home-${age}-${i}`] = () => home(age, i);
  for (const res of Object.keys(colors) as Resource[]) BUILDINGS[`depot-${res}-${age}-${i}`] = () => depot(res, age, i);
}

for (let i = 0; i < 4; i++) {
  for (const kind of ['bird', 'gull', 'vulture', 'crow']) BUILDINGS[`${kind}-${i}`] = () => flight(kind, i);
  for (const [kind, paint] of Object.entries({ rabbit, sheep, fox, lizard, butterfly, slash, spark, dust, torch })) BUILDINGS[`${kind}-${i}`] = () => paint(i);
}
