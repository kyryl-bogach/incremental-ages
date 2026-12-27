import { baseMods, FURY, TREE, type Mods, type TreeNode } from './data.ts';
import { FEATS, type Feat } from './feats.ts';
import type { Game } from './game.ts';

/** Progress that survives a defeat. */
export interface Meta {
  v: 1;
  legacy: number;
  levels: Record<string, number>;
  bestWave: number;
  bestAge: number;
  runs: number;
  wins: number;
  /** The highest fury that the player can choose. */
  maxFury: number;
  /** The fury of the horde in the next run. Zero is the normal game. */
  fury: number;
  /** The feats that already paid. */
  feats: string[];
  /** The last run that paid, so the same run never pays twice. */
  lastRun: string;
}

export const newMeta = (): Meta => ({ v: 1, legacy: 0, levels: {}, bestWave: 0, bestAge: 0, runs: 0, wins: 0, maxFury: 0, fury: 0, feats: [], lastRun: '' });

export const levelOf = (meta: Meta, id: string): number => meta.levels[id] ?? 0;

export const isUnlocked = (meta: Meta, node: TreeNode): boolean =>
  !node.requires || levelOf(meta, node.requires) > 0;

export const nextCost = (meta: Meta, node: TreeNode): number | null => node.costs[levelOf(meta, node.id)] ?? null;

export function canBuy(meta: Meta, node: TreeNode): boolean {
  const cost = nextCost(meta, node);
  return cost !== null && isUnlocked(meta, node) && meta.legacy >= cost;
}

export function buy(meta: Meta, node: TreeNode): boolean {
  if (!canBuy(meta, node)) return false;
  meta.legacy -= nextCost(meta, node)!;
  meta.levels[node.id] = levelOf(meta, node.id) + 1;
  return true;
}

export function modsFor(meta: Meta): Mods {
  const mods = baseMods();
  for (const node of TREE) {
    const level = levelOf(meta, node.id);
    if (level > 0) node.apply(mods, level);
  }
  mods.enemyHp *= FURY.hp ** meta.fury;
  mods.enemyDamage *= FURY.damage ** meta.fury;
  mods.legacy *= 1 + FURY.legacy * meta.fury;
  return mods;
}

/** Moves the result of a run into the permanent progress. */
export function bank(meta: Meta, g: Game): void {
  meta.runs++;
  meta.legacy += g.legacy;
  meta.bestWave = Math.max(meta.bestWave, g.cleared);
  meta.bestAge = Math.max(meta.bestAge, g.age);
  if (g.over !== 'victory') return;
  meta.wins++;
  meta.maxFury = Math.max(meta.maxFury, g.fury + 1);
}

/** Pays the feats that the run completes now. */
export function claimFeats(meta: Meta, g: Game): Feat[] {
  const done = FEATS.filter((f) => !meta.feats.includes(f.id) && f.done(g));
  for (const f of done) { meta.feats.push(f.id); meta.legacy += f.reward; }
  return done;
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** Returns null when the text is not a valid save, so the caller decides what to do with it. */
export function parseMeta(text: string): Meta | null {
  try {
    const raw = JSON.parse(text) as Partial<Meta> | null;
    if (!raw || raw.v !== 1 || typeof raw.levels !== 'object' || raw.levels === null) return null;
    const { legacy, bestWave, bestAge, runs, wins } = raw;
    if (![legacy, bestWave, bestAge, runs, wins].every(isCount)) return null;
    const levels: Record<string, number> = {};
    for (const node of TREE) {
      const level = raw.levels[node.id];
      if (isCount(level)) levels[node.id] = Math.min(Math.floor(level), node.costs.length);
    }
    // The first version had no fury and no feats.
    const maxFury = isCount(raw.maxFury) ? Math.floor(raw.maxFury) : wins! > 0 ? 1 : 0;
    const fury = isCount(raw.fury) ? Math.min(Math.floor(raw.fury), maxFury) : 0;
    const feats = FEATS.map((f) => f.id).filter((id) => Array.isArray(raw.feats) && raw.feats.includes(id));
    return { v: 1, legacy: legacy!, levels, bestWave: bestWave!, bestAge: bestAge!, runs: runs!, wins: wins!, maxFury, fury, feats, lastRun: typeof raw.lastRun === 'string' ? raw.lastRun : '' };
  } catch {
    return null;
  }
}
