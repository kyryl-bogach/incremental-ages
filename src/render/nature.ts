import { INK, Pixels, RAMP, sequence } from './pixels.ts';

const { bark, leaf, pine, stone, linen, hide, red, wheat, gold } = RAMP;
const ice = ['#214364', '#38698e', '#79acc8', '#b0dded', '#f3fcff'];
const clay = ['#603233', '#914333', '#bb6036', '#df8940', '#ffd17c'];
const olive = ['#393e28', '#525f2d', '#738437', '#98a94a', '#c4ce6a'];
const char = ['#211c2b', '#302531', '#4b3540', '#735045', '#9c6c54'];
const fire = ['#981f1f', '#df381d', '#ff7828', '#ffc444', '#fff6a0'];

export const nodes = {
  valley: { food: 'crops', wood: 'tree', gold: 'rock' },
  steppe: { food: 'millet', wood: 'willow', gold: 'barrow' },
  north: { food: 'rye', wood: 'spruce', gold: 'frost' },
  desert: { food: 'dates', wood: 'acacia', gold: 'ochre' },
  horde: { food: 'stubble', wood: 'snag', gold: 'slag' },
};

function field(seed: number, grain: readonly string[], lean: number): Pixels {
  const p = new Pixels(32, 24), r = sequence(seed * 7 + 41);
  for (let j = 0; j < 3; j++) {
    const y = 12 + j * 5;
    p.rect(2, y - 2, 27, 2, grain[0]);
    for (let x = 2; x < 26; x += 3) {
      const top = y - 6 - Math.floor(r() * 6);
      p.line(x, y - 1, x + lean, top, grain[1]).line(x, y - 1, x + 3, y - 4, grain[2]);
      p.rect(x + lean, top, 2, 5, grain[2]).rect(x + lean, top - 1, 1, 4, grain[3]);
      if (grain === linen) p.rect(x, y, 3, 1, ice[4]);
      if (grain === fire) p.rect(x, y - 2, 2, 2, char[1]);
    }
  }
  return p.outline(grain === linen ? ice[0] : bark[0]);
}

function spruce(seed: number): Pixels {
  const p = new Pixels(28, 42), r = sequence(11 + seed * 31);
  p.block(12, 30, 4, 10, bark).ball(14, 39, 6, 1, ice);
  for (let i = 0; i < 4; i++) {
    const w = 12 - i * 2, y = 34 - i * 7;
    for (let x = -w; x <= w; x++) {
      const top = Math.floor(y - (1 - Math.abs(x) / w) * (w + 5)) + Math.floor(r() * 2);
      const h = y - top + Math.floor(r() * 3);
      p.rect(14 + x, top, 1, h, pine[x < 0 ? 2 : 1]);
      p.rect(14 + x, top, 1, Math.max(1, h - 4), ice[x < 1 ? 4 : 2]);
      p.rect(14 + x, top, 1, 2, ice[x < 3 ? 4 : 3]);
    }
  }
  return p.outline(ice[0]);
}

function branches(seed: number, kind: 'willow' | 'acacia' | 'snag'): Pixels {
  const p = new Pixels(34, 39), r = sequence(41 + seed * 53);
  const dead = kind === 'snag', wood = dead ? char : bark;
  p.block(14, 20, 6, 16, wood).rect(10, 35, 14, 2, wood[1]);
  for (const dir of [-1, 1]) {
    const x = 16 + dir * (8 + seed % 3), y = 14 + Math.round(r() * 9);
    for (let i = 0; i < 3; i++) {
      p.line(16 + i, y + 9, x + i, y, wood[3 - i]).line(x + i, y, x + i + dir, y - 9, wood[3 - i]);
      p.line(15 + i, 24, 17 + i - seed, 3 + seed, wood[3 - i]);
    }
    p.line(x, y, x + dir * 5, y - 4, wood[2]).line(16, 11, 16 - dir * 5, 6 + seed, wood[2]);
    if (dead) p.dot(x, y - 8, fire[2]).dot(17, 26 + dir * seed, fire[1]);
  }
  if (!dead) {
    const willow = kind === 'willow';
    for (const [x, y, w] of [[9, 14, 8], [24, 13, 8], [16, 9, 10]]) {
      p.ball(x, y + seed % 2, w, willow ? 8 : 4, willow ? olive : leaf);
      if (willow) for (let i = x - w + 1; i < x + w; i += 2) p.rect(i, y, 1, 6 + r() * 10, olive[1 + i % 3]);
    }
  }
  return p.outline();
}

function palm(seed: number): Pixels {
  const p = new Pixels(34, 35), x = 15 + seed;
  for (let j = 0; j < 21; j++) p.block(x - 2 + Math.floor(Math.sin(j / 7) * 3), 12 + j, 4, 1, bark).dot(x + 1, 12 + j, j % 3 ? bark[2] : bark[0]);
  for (const dir of [-1, 1]) {
    for (const [w, h] of [[13, 4], [14, -2], [9, -8]]) {
      for (let i = 0; i < w; i++) {
        const y = Math.round(12 + h * i / w - Math.sin(Math.PI * i / w) * 5);
        p.rect(x + dir * i, y, 1, i % 3 ? 5 : 3, leaf[dir < 0 ? 3 : 2]).dot(x + dir * i, y, leaf[4]);
      }
    }
    p.ball(x + dir * 4, 16, 3, 4, gold).dot(x + dir * 4, 17, red[2]);
  }
  return p.outline();
}

function stonePile(seed: number, ramp: readonly string[], ore = true): Pixels {
  const p = new Pixels(30, 24), r = sequence(5 + seed * 63);
  p.ball(14, 12 + seed, 9, 9, ramp).ball(21, 17, 7, 5, ramp).ball(8, 16, 7, 6, ramp);
  if (ramp === ice) p.ball(13, 6 + seed, 7, 3, ice, 0.18);
  if (ore) for (let j = 0; j < 9; j++) {
    const x = Math.round(5 + r() * 18), y = Math.round(10 + r() * 9);
    p.rect(x, y, 4, 3, ramp === char ? fire[1] : gold[0]).rect(x, y, 3, 2, gold[2]).dot(x, y, '#fffac1');
  }
  return p.outline();
}

function bluff(seed: number): Pixels {
  const p = new Pixels(46, 44), r = sequence(17 + seed * 43);
  for (const [x, y, w] of [[5, 14, 31], [14, 6, 22], [2, 27, 13], [30, 22, 14]]) {
    const top = y + Math.floor(r() * 8);
    p.block(x, top, w, 41 - top, clay);
    for (let i = 0; i < 14; i++) p.rect(x + Math.floor(r() * (w - 4)), Math.floor(top + r() * (39 - top)), 4, 2, clay[r() > 0.5 ? 1 : 2]);
    p.rect(x, top, w, 4, clay[3]).rect(x + 2, top - 2, w - 5, 4, clay[4]).rect(x, top + 6, w, 2, clay[1]);
  }
  return p.outline('#572d30');
}

function banner(): Pixels {
  const p = new Pixels(24, 39);
  p.block(10, 2, 2, 35, bark).rect(2, 7, 20, 2, bark[3]).rect(5, 8, 14, 17, red[1]);
  for (let i = 0; i < 7; i++) p.rect(5 + i * 2, 9, 2, 17 + i % 3, red[i % 3 ? 2 : 1]);
  p.rect(8, 13, 8, 6, linen[2]).rect(10, 19, 4, 2, linen[1]).rect(9, 15, 2, 2, INK).rect(13, 15, 2, 2, INK);
  return p.line(6, 11, 8, 14, linen[2]).line(15, 14, 17, 11, linen[2]).outline();
}

function bonfire(seed: number): Pixels {
  const p = new Pixels(26, 28);
  p.ball(13, 22, 11, 4, char).line(3, 20, 21, 24, bark[3]).line(22, 20, 5, 24, bark[2]);
  for (const [x, y] of [[8, 10], [16, 7], [12, 3]]) {
    for (let j = y; j < 23; j++) {
      const w = Math.round((j - y) / 5), dx = Math.round(Math.sin(j * 0.4 + seed) * 2);
      p.rect(x + dx - w, j, 2 * w + 1, 1, fire[1]).rect(x + dx - w, j, w + 1, 1, fire[w]);
    }
  }
  return p.ball(13, 20, 4, 3, fire, 0.15).outline('#52202c');
}

function bones(): Pixels {
  const p = new Pixels(20, 11);
  for (let i = 0; i < 5; i++) p.line(4 + i * 3, 3, 2 + i * 3, 6, linen[2]).line(2 + i * 3, 6, 3 + i * 3, 9, linen[1]);
  return p.line(2, 3, 17, 4, linen[2]).ball(16, 6, 3, 3, linen).dot(17, 6, INK).outline(hide[0]);
}

function tuft(seed: number): Pixels {
  const p = new Pixels(16, 10);
  for (let i = 1; i <= 10; i += 2) p.line(i, 8, i + 5, 1 + (seed + i) % 4, wheat[i % 3 + 1]);
  return p.outline('#846034');
}

export function registerNature(painters: Map<string, () => Pixels>): void {
  for (let i = 0; i < 4; i++) {
    const art = {
      spruce, bluff, tuft, bonfire,
      millet: () => field(i, wheat, 4), rye: () => field(i, linen, 1), stubble: () => field(i, fire, 2),
      dates: palm, acacia: () => branches(i, 'acacia'), willow: () => branches(i, 'willow'), snag: () => branches(i, 'snag'),
      barrow: () => stonePile(i, bark), frost: () => stonePile(i, ice), ochre: () => stonePile(i, clay), slag: () => stonePile(i, char),
      scree: () => stonePile(i, stone, false), basalt: () => stonePile(i, char, false), bones, standard: banner,
    };
    for (const [name, paint] of Object.entries(art)) painters.set(`${name}-${i}`, () => paint(i));
  }
}
