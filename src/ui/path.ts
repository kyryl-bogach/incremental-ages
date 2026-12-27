import type { SpriteName } from '../render/sprites.ts';
import { AGES, BOSS_NAME, RESOURCES, STAGES, START_AGE, WONDER, type Cost } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { capital } from './dom.ts';

/** How much of the price the player already has, from 0 to 1. */
export const paid = (g: Game, cost: Cost | null): number =>
  cost ? Math.min(1, ...RESOURCES.filter((r) => cost[r]).map((r) => g.stock[r] / cost[r]!)) : 0;

export interface PathStep { name: string; icon: SpriteName }
/** The way to the conquest: the ages, the stages of the Wonder, and the boss. */
export const pathOf = (g: Game): PathStep[] => [
  ...[START_AGE, ...AGES.map((a) => a.name)].map((name, i) => ({ name, icon: `town-${i}` })),
  ...STAGES.map(({ name, icon }) => ({ name, icon })),
  { name: capital(BOSS_NAME[g.place.boss]!), icon: 'skull' },
];
export const AGE_STEPS = AGES.length + 1;
/** How many steps of the path are complete. */
export const stepsDone = (g: Game): number => 1 + g.age + (g.age >= WONDER.age ? g.wonder.stage : 0) + (g.over === 'victory' ? 1 : 0);
/** How near the next step is, from 0 to 1. */
export const nextPart = (g: Game): number =>
  g.wonder.left > 0 ? 1 - g.wonder.left / WONDER.time : paid(g, g.age < WONDER.age ? g.ageCost : g.wonderCost);
