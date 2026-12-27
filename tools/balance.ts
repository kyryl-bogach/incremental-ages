// Plays a whole campaign with a simple bot and prints how each run ends.
// It finds broken curves and dead ends. It does not measure fun.
import { seconds } from '../src/clock.ts';
import { DECREES, SITES, TC, TREE, type Rarity, type TroopKind } from '../src/sim/data.ts';
import { Game, inRally, STEP, type Point } from '../src/sim/game.ts';
import { bank, buy, canBuy, claimFeats, modsFor, newMeta, nextCost, type Meta } from '../src/sim/meta.ts';

export type Style = 'balanced' | 'greedy' | 'turtle' | 'novice' | 'passive';

function rally(g: Game, targets: Point[]): void {
  if (g.rally.cooldown > 0) return;
  // Aim beside the pole so the click does not grab the banner.
  const aim = (p: Point) => g.bannerAt(p) < 0 ? p : { x: p.x - 20, y: p.y };
  const fight = targets.map(aim).find((p) => g.troops.some((t) => inRally(p, t)));
  if (fight) { g.click(fight); return; }
  const sites = SITES.map((s, i) => ({ at: aim(s), yield: g.workers(i) * g.yieldOf(i, !!g.sites[i].camp) }));
  g.click(sites.reduce((a, b) => a.yield >= b.yield ? a : b).at);
}

/** Trains the troop that the army has the least of, against a mix of five, four and three. */
function trainMixed(g: Game): boolean {
  const share: Record<TroopKind, number> = { soldier: 5, archer: 4, rider: 3 };
  const kinds = (Object.keys(share) as TroopKind[]).filter((k) => g.unlocked(k)).sort((a, c) => g.count(a) / share[a] - g.count(c) / share[c]);
  return kinds.some((k) => g.trainTroop(k));
}

/** One decision per half second is a quick player. The novice needs five times as long, never rallies and reacts late. */
function decide(g: Game, style: Style): void {
  if (g.choosing) { g.chooseLandmark(style === 'turtle' ? 1 : 0); return; }
  if (g.offer) {
    const worth: Record<Rarity, number> = { common: 0, rare: 1, epic: 2 };
    const value = (id: string) => worth[DECREES.find((d) => d.id === id)!.rarity];
    g.chooseDecree(g.offer.reduce((best, id, i) => (value(id) > value(g.offer![best]) ? i : best), 0));
    return;
  }
  if (style === 'passive') return;

  const threat = g.enemies.length > 0;
  // One banner for each place in danger. The banners that are left double up.
  const danger = threat ? g.enemies : g.next.eta < 9 && style !== 'novice' ? g.next.groups : [];
  const places = [...new Set(danger.map((it) => it.target))].map((i) => i < 0 ? { x: TC.x, y: TC.y + 80 } : SITES[i]);
  if (places.length) g.banners.forEach((_, i) => g.moveBanner(i, places[i % places.length]));
  if (g.chest) g.click(g.chest);
  if (style !== 'novice') rally(g, threat || g.next.eta < 3 ? places : []);

  const wantSoldiers = style === 'greedy' ? g.next.n * 0.5 : style === 'turtle' ? g.next.n * 1.8 : g.next.n * 1.1;
  if (g.troops.length < wantSoldiers && trainMixed(g)) return;
  const wantVillagers = style === 'turtle' ? 14 : 34;
  if (g.villagers.length < wantVillagers) {
    // Food first, then keep the resources level.
    const near = [0, 1, 2].filter((i) => g.workers(i) < g.slots(i));
    const far = style === 'turtle' ? [] : [3, 4, 5].filter((i) => g.workers(i) < g.slots(i) && g.villagers.length > 9);
    const open = [...far, ...near];
    if (open.length > 0) {
      g.gatherSite = open.reduce((a, b) => (g.income[SITES[b].resource] < g.income[SITES[a].resource] ? b : a));
    }
    if (g.trainVillager()) return;
  }
  for (let i = 0; i < SITES.length; i++) if (g.workers(i) >= 2 && g.buildCamp(i)) return;
  if (g.ageUp()) return;
  if (g.tools <= g.forge ? g.buyTools() : g.buyForge()) return;
  for (let i = 0; i < SITES.length; i++) if (g.sites[i].camp && g.stock.wood > 120 && g.buildTower(i)) return;
  // A person does not let resources pile up: the rest becomes army.
  const { food, gold } = g.troopCost('soldier');
  if (g.stock.food > 4 * food! && g.stock.gold > 4 * gold!) trainMixed(g);
}

export function playRun(meta: Meta, seed: number, style: Style): Game {
  const g = new Game(modsFor(meta), meta, seed, meta.fury);
  for (let i = 0; !g.over && g.time < 1200; i++) {
    if (i % (style === 'novice' ? 150 : 30) === 0) decide(g, style);
    g.step(STEP);
    g.events.length = 0;
  }
  bank(meta, g);
  claimFeats(meta, g);
  return g;
}

export function spend(meta: Meta): string[] {
  const bought: string[] = [];
  for (;;) {
    const options = TREE.filter((n) => canBuy(meta, n)).sort((a, b) => nextCost(meta, a)! - nextCost(meta, b)!);
    if (options.length === 0) return bought;
    buy(meta, options[0]);
    bought.push(options[0].name);
  }
}

/** `node tools/balance.ts [style] [runs]`. After each victory the bot raises the fury. */
if (import.meta.main) {
  const [style = 'balanced', runs = '20'] = process.argv.slice(2);
  const meta = newMeta();
  let minutes = 0;
  for (let run = 1; run <= Number(runs); run++) {
    const g = playRun(meta, run * 7919, style as Style), bought = spend(meta);
    minutes += seconds(g.time) / 60;
    console.log(
      `${style} ${String(run).padStart(2)}`, `${minutes.toFixed(0)} min`.padStart(7), `fury ${g.fury}`, `raid ${g.cleared}`.padEnd(8), `age ${g.age}`, `vil ${g.villagers.length}`.padEnd(6), `army ${g.troops.length}`.padEnd(8),
      `+${g.legacy}`.padEnd(5), g.over ?? 'NO END', '|', bought.join(', '),
    );
    if (g.over === 'victory') meta.fury = meta.maxFury;
  }
}
