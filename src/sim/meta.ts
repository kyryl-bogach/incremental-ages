import { AWAY, baseMods, CARAVAN, CIVS, CONQUEST, CROWNS, ERA, LANDS, RESOURCES, TREE, type Mods, type TreeNode } from './data.ts';
import { FEATS, type Feat } from './feats.ts';
import { SAVED_RUN, type Game } from './game.ts';

/** Progress that survives a defeat. */
export interface Meta {
  v: 2;
  legacy: number;
  levels: Record<string, number>;
  /** How many New Eras the player started. */
  era: number;
  crowns: number;
  /** What the crowns bought. No era takes it away. */
  crownLevels: Record<string, number>;
  /** How many lands the player conquered in this era. The next one is open. */
  conquered: number;
  /** The land and the people of the next run. */
  land: number;
  civ: string;
  /** The last raid cleared in each land, in this era. */
  best: number[];
  bestAge: number;
  runs: number;
  wins: number;
  /** The feats that already paid. */
  feats: string[];
  /** The last run that paid, so the same run never pays twice. */
  lastRun: string;
  /** When the conquered lands paid for the last time, in milliseconds. */
  seen: number;
}

export const newMeta = (): Meta => ({
  v: 2, legacy: 0, levels: {}, era: 0, crowns: 0, crownLevels: {}, conquered: 0, land: 0, civ: CIVS[0].id, best: LANDS.map(() => 0), bestAge: 0, runs: 0, wins: 0, feats: [], lastRun: '', seen: 0,
});

/** The Legacy tree and the crown tree have the same rules and another purse. */
export type Purse = 'legacy' | 'crowns';
const owned = (meta: Meta, purse: Purse) => (purse === 'legacy' ? meta.levels : meta.crownLevels);

export const levelOf = (meta: Meta, id: string, purse: Purse = 'legacy'): number => owned(meta, purse)[id] ?? 0;

export const isUnlocked = (meta: Meta, node: TreeNode, purse: Purse = 'legacy'): boolean =>
  !node.requires || levelOf(meta, node.requires, purse) > 0;

export const nextCost = (meta: Meta, node: TreeNode, purse: Purse = 'legacy'): number | null => node.costs[levelOf(meta, node.id, purse)] ?? null;

export function canBuy(meta: Meta, node: TreeNode, purse: Purse = 'legacy'): boolean {
  const cost = nextCost(meta, node, purse);
  return cost !== null && isUnlocked(meta, node, purse) && meta[purse] >= cost;
}

export function buy(meta: Meta, node: TreeNode, purse: Purse = 'legacy'): boolean {
  if (!canBuy(meta, node, purse)) return false;
  meta[purse] -= nextCost(meta, node, purse)!;
  owned(meta, purse)[node.id] = levelOf(meta, node.id, purse) + 1;
  return true;
}

/** The player can go to any conquered land and to the next one. */
export const isOpen = (meta: Meta, land: number): boolean => land >= 0 && land < LANDS.length && land <= meta.conquered;
export const hasCivs = (meta: Meta): boolean => levelOf(meta, 'lineage', 'crowns') > 0;

export function modsFor(meta: Meta, land = meta.land): Mods {
  const mods = baseMods(), place = LANDS[land];
  for (const [nodes, purse] of [[TREE, 'legacy'], [CROWNS, 'crowns']] as const) {
    for (const node of nodes) {
      const level = levelOf(meta, node.id, purse);
      if (level > 0) node.apply(mods, level);
    }
  }
  if (hasCivs(meta)) CIVS.find((c) => c.id === meta.civ)?.apply(mods);
  place.apply?.(mods);
  mods.enemyHp *= place.hp * ERA.hp ** meta.era;
  mods.enemyDamage *= place.damage * ERA.damage ** meta.era;
  mods.bigCost *= place.cost * ERA.cost ** meta.era;
  mods.legacy *= place.legacy * ERA.legacy ** meta.era;
  for (let i = 0; i < meta.conquered; i++) for (const r of RESOURCES) mods.tribute[r] += CARAVAN.amount * CARAVAN.growth ** i;
  return mods;
}

/** Moves the result of a run into the permanent progress. Returns true when the player conquers a new land. */
export function bank(meta: Meta, g: Game): boolean {
  meta.runs++;
  meta.legacy += g.legacy;
  meta.best[g.land] = Math.max(meta.best[g.land], g.cleared);
  meta.bestAge = Math.max(meta.bestAge, g.age);
  if (g.over !== 'victory') return false;
  meta.wins++;
  if (g.land !== meta.conquered) return false;
  meta.conquered++;
  meta.legacy += firstConquest(g);
  return true;
}
/** Pays the Legacy of an open run that an older version of the game wrote. Returns false when the text is not one. */
export function bankOld(meta: Meta, id: string, text: string): boolean {
  try {
    const { v, run } = JSON.parse(text) as { v: number; run: { legacy: number; cleared: number; age: number; land?: number } };
    const land = run.land ?? 0;
    if (!(v < SAVED_RUN) || ![run.legacy, run.cleared, run.age, land].every(isCount) || !LANDS[land]) return false;
    meta.legacy += run.legacy;
    meta.runs++;
    meta.best[land] = Math.max(meta.best[land], run.cleared);
    meta.bestAge = Math.max(meta.bestAge, run.age);
    meta.lastRun = id;
    return true;
  } catch {
    return false;
  }
}
/** What the first conquest of a land in an era pays, over the Legacy of the run. */
export const firstConquest = (g: Game): number => Math.round(CONQUEST * g.mods.legacy);

/** The crowns that a New Era pays now. */
export const eraCrowns = (meta: Meta): number => ERA.crowns + ERA.more * meta.era;
export const canStartEra = (meta: Meta): boolean => meta.conquered >= LANDS.length;

/** The world starts again, harder. The player keeps the crowns, the feats and what the Memory saves. */
export function startEra(meta: Meta): boolean {
  if (!canStartEra(meta)) return false;
  const memory = levelOf(meta, 'memory', 'crowns');
  meta.crowns += eraCrowns(meta);
  meta.era++;
  meta.legacy = 0;
  meta.levels = Object.fromEntries(Object.entries(meta.levels).map(([id, n]) => [id, Math.min(n, memory)] as const).filter(([, n]) => n > 0));
  meta.conquered = meta.land = meta.bestAge = 0;
  meta.best = LANDS.map(() => 0);
  return true;
}

/** Legacy for each real hour that the player is away. */
export const awayRate = (meta: Meta): number => {
  let sum = 0;
  for (let i = 0; i < meta.conquered; i++) sum += AWAY.perHour * AWAY.growth ** i;
  return sum * ERA.legacy ** meta.era;
};
const HOUR = 3_600_000;
/** Pays the tribute of the time away. The part that is less than one point waits for the next visit. */
export function collectAway(meta: Meta, now: number): number {
  const rate = awayRate(meta);
  if (rate === 0 || meta.seen === 0 || now < meta.seen) { meta.seen = now; return 0; }
  const earned = Math.min(AWAY.hours, (now - meta.seen) / HOUR) * rate, paid = Math.floor(earned);
  if (paid < 1) return 0;
  meta.legacy += paid;
  meta.seen = now - Math.round((earned - paid) / rate * HOUR);
  return paid;
}

/** Pays the feats that the run completes now. */
export function claimFeats(meta: Meta, g: Game): Feat[] {
  const done = FEATS.filter((f) => !meta.feats.includes(f.id) && f.done(g, meta));
  for (const f of done) { meta.feats.push(f.id); meta.legacy += f.reward; }
  return done;
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const whole = (n: unknown, max = Infinity): number => (isCount(n) ? Math.min(Math.floor(n), max) : 0);

function readLevels(nodes: TreeNode[], raw: unknown): Record<string, number> {
  const levels: Record<string, number> = {};
  if (typeof raw !== 'object' || raw === null) return levels;
  for (const node of nodes) {
    const level = whole((raw as Record<string, unknown>)[node.id], node.costs.length);
    if (level > 0) levels[node.id] = level;
  }
  return levels;
}

/** Returns null when the text is not a valid save, so the caller decides what to do with it. */
export function parseMeta(text: string): Meta | null {
  try {
    const raw = JSON.parse(text) as (Partial<Omit<Meta, 'v'>> & { v: number; bestWave?: number }) | null;
    if (!raw || (raw.v !== 1 && raw.v !== 2) || typeof raw.levels !== 'object' || raw.levels === null) return null;
    if (![raw.legacy, raw.runs, raw.wins].every(isCount)) return null;
    // The first version had one land. A victory there is its conquest.
    const conquered = raw.v === 1 ? (raw.wins! > 0 ? 1 : 0) : whole(raw.conquered, LANDS.length);
    return {
      v: 2, legacy: raw.legacy!, levels: readLevels(TREE, raw.levels), era: whole(raw.era), crowns: whole(raw.crowns), crownLevels: readLevels(CROWNS, raw.crownLevels),
      conquered, land: raw.v === 1 ? conquered : whole(raw.land, Math.min(conquered, LANDS.length - 1)), civ: CIVS.find((c) => c.id === raw.civ)?.id ?? CIVS[0].id,
      best: LANDS.map((_, i) => (raw.v === 1 ? (i === 0 ? whole(raw.bestWave) : 0) : whole(raw.best?.[i]))),
      bestAge: whole(raw.bestAge), runs: raw.runs!, wins: raw.wins!,
      feats: FEATS.map((f) => f.id).filter((id) => Array.isArray(raw.feats) && raw.feats.includes(id)),
      lastRun: typeof raw.lastRun === 'string' ? raw.lastRun : '', seen: whole(raw.seen),
    };
  } catch {
    return null;
  }
}
