import { baseMods, TREE, type Mods, type TreeNode } from './data.ts';

/** Progress that survives a defeat. */
export interface Meta {
  v: 1;
  legacy: number;
  levels: Record<string, number>;
  bestWave: number;
  bestAge: number;
  runs: number;
  wins: number;
}

export const newMeta = (): Meta => ({ v: 1, legacy: 0, levels: {}, bestWave: 0, bestAge: 0, runs: 0, wins: 0 });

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
  return mods;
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
    return { v: 1, legacy: legacy!, levels, bestWave: bestWave!, bestAge: bestAge!, runs: runs!, wins: wins! };
  } catch {
    return null;
  }
}
