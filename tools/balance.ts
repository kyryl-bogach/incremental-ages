// Plays a whole campaign with a simple bot and prints how each run ends.
// It finds broken curves and dead ends. It does not measure fun.
import { seconds } from '../src/clock.ts';
import { CROWNS, DECREES, ENEMY, LANDS, TREE, WONDER, type Rarity, type TroopKind } from '../src/sim/data.ts';
import { Game, inRally, inZone, STEP, type March, type Point } from '../src/sim/game.ts';
import { bank, buy, canBuy, canStartEra, claimFeats, modsFor, newMeta, nextCost, startEra, type Meta } from '../src/sim/meta.ts';

export type Style = 'balanced' | 'greedy' | 'turtle' | 'novice' | 'passive' | 'rusher';

function rally(g: Game, targets: Point[]): void {
  if (g.rally.cooldown > 0) return;
  // Aim beside the pole so the click does not grab the banner.
  const aim = (p: Point) => g.bannerAt(p) < 0 ? p : { x: p.x - 20, y: p.y };
  const fight = targets.map(aim).find((p) => g.troops.some((t) => inRally(p, t)));
  if (fight) { g.click(fight); return; }
  const sites = g.map.map((s, i) => ({ at: aim(s), yield: g.workers(i) * g.yieldOf(i, !!g.sites[i].camp) }));
  g.click(sites.reduce((a, b) => a.yield >= b.yield ? a : b).at);
}

/** Breaks the great attack of the boss, or takes the banners off the red ground. */
function answerStrike(g: Game): void {
  const boss = g.enemies.find((e) => ENEMY[e.kind].boss)!;
  if (g.rally.cooldown === 0 && g.click(boss, true)) return;
  g.banners.forEach((b, i) => {
    const zone = g.strike!.zones.find((z) => inZone(b, z));
    if (zone) g.moveBanner(i, { x: b.x + (b.x < zone.x ? -1 : 1) * zone.r * 1.5, y: b.y + (b.y < zone.y ? -1 : 1) * zone.r });
  });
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
  const places = [...new Set(danger.map((it) => it.target))].map((i) => i < 0 ? { x: g.town.x, y: g.town.y + 80 } : g.map[i]);
  if (places.length) g.banners.forEach((_, i) => g.moveBanner(i, places[i % places.length]));
  if (g.chest) g.click(g.chest);
  if (g.strike && style !== 'novice') answerStrike(g);
  // For the last battle a good player keeps the Rally to break the attacks of the boss.
  if (style !== 'novice' && !(g.final && style !== 'rusher')) rally(g, threat || g.next.eta < 3 ? places : []);

  // The rusher has a large army and no patience, so it brings each raid as soon as it can.
  if (style === 'rusher' && g.troops.length >= 8 && g.troops.length >= g.next.n * 2 && g.tc.hp > g.tc.maxHp * 0.6) g.callWave();

  // The Wonder comes first when no raid is near. A careful player waits for a calm moment.
  if (g.wonderCost && g.troops.length >= g.next.n * 1.5 && g.enemies.length < 6 && g.tc.hp > g.tc.maxHp * 0.7 && g.buildWonder()) return;
  const saving = g.age >= WONDER.age && !g.final && g.troops.length >= g.next.n * 2.5;
  const wantSoldiers = style === 'greedy' ? g.next.n * 0.5 : style === 'turtle' ? g.next.n * 1.8 : g.next.n * 1.1;
  if (g.troops.length < wantSoldiers && trainMixed(g)) return;
  const wantVillagers = style === 'turtle' ? 14 : 34;
  if (g.villagers.length < wantVillagers) {
    // Food first, then keep the resources level.
    const near = [0, 1, 2].filter((i) => g.workers(i) < g.slots(i));
    const far = style === 'turtle' ? [] : [3, 4, 5].filter((i) => g.workers(i) < g.slots(i) && g.villagers.length > 9);
    const open = [...far, ...near];
    if (open.length > 0) {
      g.gatherSite = open.reduce((a, b) => (g.income[g.map[b].resource] < g.income[g.map[a].resource] ? b : a));
    }
    if (g.trainVillager()) return;
  }
  for (let i = 0; i < g.map.length; i++) if (g.workers(i) >= 2 && g.buildCamp(i)) return;
  if (g.ageUp()) return;
  if (g.tools <= g.forge ? g.buyTools() : g.buyForge()) return;
  for (let i = 0; i < g.map.length; i++) if (g.sites[i].camp && g.stock.wood > 120 && g.buildTower(i)) return;
  // A person does not let resources pile up: the rest becomes army.
  const { food, gold } = g.troopCost('soldier'), spare = saving ? 12 : 4;
  if (g.stock.food > spare * food! && g.stock.gold > spare * gold!) trainMixed(g);
}

export function playRun(meta: Meta, seed: number, style: Style, march?: March): Game {
  const g = new Game(modsFor(meta), { bestWave: meta.best[meta.land], bestAge: meta.bestAge }, seed, meta.land, march);
  for (let i = 0; !g.over && g.time < 1200; i++) {
    if (i % (style === 'novice' ? 150 : 30) === 0) decide(g, style);
    g.step(STEP);
    g.events.length = 0;
  }
  bank(meta, g);
  claimFeats(meta, g);
  return g;
}

/** Buys the cheapest upgrade again and again. The bot saves crowns for the powers before the endless Glory. */
export function spend(meta: Meta): string[] {
  const bought: string[] = [];
  for (;;) {
    const options = TREE.filter((n) => canBuy(meta, n)).sort((a, b) => nextCost(meta, a)! - nextCost(meta, b)!);
    if (options.length === 0) break;
    buy(meta, options[0]);
    bought.push(options[0].name);
  }
  for (const id of ['glory', 'glory', 'king', 'memory', 'heritage', 'oracle', 'glory', 'marshal', 'king', 'memory', 'glory', 'glory', 'king', 'glory', 'glory', 'glory']) {
    const node = CROWNS.find((n) => n.id === id)!;
    if (canBuy(meta, node, 'crowns') && buy(meta, node, 'crowns')) bought.push(`*${node.name}`);
  }
  return bought;
}

/** `node tools/balance.ts [style] [runs]`. After each conquest the bot marches on, and after the last one it starts a New Era. */
if (import.meta.main) {
  const [style = 'balanced', runs = '30', offset = '0'] = process.argv.slice(2);
  const meta = newMeta();
  let minutes = 0, march: March | undefined;
  for (let run = 1; run <= Number(runs); run++) {
    const g = playRun(meta, (run + Number(offset) * 1000) * 7919, style as Style, march);
    minutes += seconds(g.time) / 60;
    march = g.over === 'victory' ? g.marchAway() : undefined;
    if (canStartEra(meta)) { startEra(meta); march = undefined; }
    else if (g.over === 'victory') meta.land = Math.min(meta.conquered, LANDS.length - 1);
    const bought = spend(meta);
    console.log(
      `${style} ${String(run).padStart(2)}`, `${minutes.toFixed(0)} min`.padStart(7), `${(seconds(g.time) / 60).toFixed(1)}m`.padStart(5), `era ${meta.era}`, LANDS[g.land].id.padEnd(6), `raid ${g.cleared}`.padEnd(8), `age ${g.age}`, `wonder ${g.wonder.stage}`, `vil ${g.villagers.length}`.padEnd(6), `army ${g.troops.length}`.padEnd(8),
      `+${g.legacy}`.padEnd(6), (g.over ?? 'NO END').padEnd(7), `boss ${Math.round(seconds(g.battle))}s`.padEnd(9), `rams ${g.enemies.filter((e) => e.kind === 'ram').length}`, '|', bought.length > 6 ? `${bought.length} upgrades` : bought.join(', '),
    );
  }
}
