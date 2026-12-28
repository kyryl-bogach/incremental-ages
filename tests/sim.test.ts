import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perSecond, seconds } from '../src/clock.ts';
import { BAR, parseBar, PHRASES } from '../src/music.ts';
import {
  AGES, baseMods, BOSS_CALLS, BOSS_FURY, CARAVAN, CASTLE_AGE, CASTLE_HIT, CASTLE_LOSS, CIVS, CONQUEST, CROWNS, DECREES, ENEMY, ERA, isWarlordWave, LANDS, LAST_RAID, MAP, RAID_LEGACY, RAM_HOLD, STAGES, STORM, TREE, TROOP_AGE, TROOP_KINDS, TROOPS, UNIONS, WALL, WAVES, WONDER,
  type EnemyKind,
} from '../src/sim/data.ts';
import { Game, inZone, PLACES, STEP, type Enemy } from '../src/sim/game.ts';
import { FEATS } from '../src/sim/feats.ts';
import { awayRate, bank, bankOld, buy, canStartEra, claimFeats, collectAway, eraCrowns, firstConquest, isOpen, isUnlocked, modsFor, newMeta, parseMeta, startEra } from '../src/sim/meta.ts';
import { pack, unpack } from '../src/transfer.ts';

const NO_RECORDS = { bestWave: 0, bestAge: 0 };
const SITES = LANDS[0].sites, TOWN = LANDS[0].town;
const newGame = (change = {}) => new Game({ ...baseMods(), ...change }, NO_RECORDS, 1);
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds / STEP && !g.over; i++) { if (g.offer) g.chooseDecree(0); g.step(); } };
const rich = (g: Game) => { g.stock = { food: 1e7, wood: 1e7, gold: 1e7 }; };
/** The private parts that a test needs to set up a fight. */
interface Inside { hurtEnemy(e: Enemy, damage: number): void; addEnemy(kind: EnemyKind, at: object, wave: number): void }
const inside = (g: Game) => g as unknown as Inside;
const kill = (g: Game, e: Enemy) => { while (e.hp > 0) inside(g).hurtEnemy(e, 1e12); };
/** Puts one enemy on the map that goes to the castle. */
const invade = (g: Game, kind: EnemyKind, x: number, y: number, target = -1): Enemy => {
  inside(g).addEnemy(kind, { x, y, target }, 0);
  return Object.assign(g.enemies.at(-1)!, { x, y });
};

test('the same seed gives the same run', () => {
  const play = () => { const g = newGame(); g.trainVillager(); run(g, 90); return JSON.stringify([g.stock, g.enemies, g.villagers, g.tc]); };
  assert.equal(play(), play());
});

test('villagers bring their resource to the town center', () => {
  const g = newGame();
  const { food, wood } = g.stock;
  run(g, 20);
  assert.ok(g.stock.food > food);
  assert.ok(g.stock.wood > wood);
  assert.equal(g.stock.gold, 0);
});

test('a player who does nothing loses', () => {
  const g = newGame();
  run(g, 400);
  assert.equal(g.over, 'defeat');
});

test('nothing is free and a refused order changes nothing', () => {
  const g = newGame();
  g.stock = { food: 0, wood: 0, gold: 0 };
  assert.deepEqual([g.trainVillager(), g.trainTroop('soldier'), g.buyTools(), g.buyForge(), g.ageUp(), g.buildCamp(0), g.buildTower(0)], Array(7).fill(false));
  assert.deepEqual(g.stock, { food: 0, wood: 0, gold: 0 });
  assert.equal(g.villagers.length, 2);
});

test('a site never holds more villagers than its slots', () => {
  const g = newGame();
  rich(g);
  for (let i = 0; i < 40; i++) g.trainVillager();
  SITES.forEach((_, i) => assert.ok(g.workers(i) <= g.slots(i)));
  for (let i = 0; i < 40; i++) g.send(3);
  assert.equal(g.workers(3), g.slots(3));
});

test('a camp raises the income of a rich site above any near site', () => {
  const income = (site: number, camp: boolean) => {
    const g = newGame({ startVillagers: 0 });
    rich(g);
    g.gatherSite = site;
    for (let i = 0; i < 4; i++) g.trainVillager();
    if (camp) g.buildCamp(site);
    const r = SITES[site].resource;
    const before = g.stock[r];
    run(g, 30);
    return g.stock[r] - before;
  };
  assert.ok(income(0, true) > income(0, false) * 1.3);
  assert.ok(income(3, true) > income(0, true) * 1.5);
});

test('the yield that the interface shows matches what the villagers bring', () => {
  for (const [site, camp] of [[0, false], [0, true], [3, false], [3, true]] as const) {
    const g = newGame({ startVillagers: 0 });
    rich(g);
    g.gatherSite = site;
    for (let i = 0; i < 4; i++) g.trainVillager();
    g.villagers.forEach((v, i) => { v.angle = (i * Math.PI) / 2; });
    if (camp) g.buildCamp(site);
    g.next.eta = 1e9;
    const r = SITES[site].resource;
    run(g, 20);
    const before = g.stock[r];
    run(g, 200);
    const real = (g.stock[r] - before) / 200 / 4;
    assert.ok(Math.abs(real / g.yieldOf(site, camp) - 1) < 0.1, `site ${site}, camp ${camp}: real ${real}, shown ${g.yieldOf(site, camp)}`);
  }
});

test('the bell hides every villager and then they go back to work', () => {
  const g = newGame();
  g.toggleBell();
  run(g, 8);
  assert.ok(g.villagers.every((v) => v.hidden));
  g.toggleBell();
  run(g, 3);
  assert.ok(g.villagers.every((v) => !v.hidden && v.site >= 0));
});

test('an age-up stops the clock until the player picks a landmark', () => {
  const g = newGame();
  rich(g);
  assert.ok(g.ageUp());
  const { time } = g;
  run(g, 5);
  assert.equal(g.time, time);
  assert.equal(g.ageUp(), false);
  assert.ok(g.chooseLandmark(0));
  assert.equal(g.age, 1);
  assert.equal(g.mods.goldShare, 0.3);
  assert.equal(baseMods().goldShare, 0);
});

test('the clock shows durations and rates at normal speed and adjusts the countdown', () => {
  assert.equal(seconds(14), 20);
  assert.equal(perSecond(10), 7);
  assert.equal(Math.ceil(seconds(32)), 46);
  assert.equal(Math.ceil(seconds(32, 1.5)), 31);
});

test('the rally speeds up work by site centre, even for villagers on the road', () => {
  const g = newGame(), plain = newGame();
  const at = { x: SITES[0].x - 150, y: SITES[0].y };
  assert.equal(g.click(at), 'rally');
  assert.equal(g.yieldOf(0, false), plain.yieldOf(0, false) * 2.5);
  const start = { ...g.villagers[0] };
  const distance = (world: Game) => Math.hypot(world.villagers[0].x - start.x, world.villagers[0].y - start.y);
  run(g, 0.5); run(plain, 0.5);
  assert.ok(Math.abs(distance(g) / distance(plain) - 2.5) < 1e-8);
  run(g, 4); run(plain, 4);
  assert.ok(g.stock.food > plain.stock.food);
  assert.deepEqual(g.villagers[1], plain.villagers[1]);
});

test('a rally checks troop positions at the time of each attack', () => {
  const g = newGame({ startSoldiers: 1 });
  const t = g.troops[0], at = { x: 200, y: 200 };
  Object.assign(t, at);
  assert.equal(g.click(at), 'rally');
  g.callWave();
  g.step();
  const e = g.enemies[0];
  const hit = (x: number) => {
    Object.assign(t, { x, y: at.y, timer: 0 });
    Object.assign(e, { x, y: at.y });
    const hp = e.hp;
    g.step();
    return hp - e.hp;
  };
  assert.ok(Math.abs(hit(350) - TROOPS.soldier.damage * 1.6) < 1e-8);
  assert.equal(hit(351), TROOPS.soldier.damage);
});

test('a rally lasts eight seconds and recharges from the cast', () => {
  const g = newGame();
  assert.equal(g.click(SITES[0]), 'rally');
  run(g, 8 - STEP);
  assert.ok(g.rallied(SITES[0]));
  g.step();
  assert.ok(!g.rallied(SITES[0]));
  assert.equal(g.aim(SITES[1]), null);
  run(g, 16 - STEP);
  assert.equal(g.click(SITES[1]), null);
  g.step();
  assert.equal(g.click(SITES[1]), 'rally');
});

test('empty ground, idle sites and banners cost nothing, and chests take priority', () => {
  const g = newGame();
  g.moveBanner(0, SITES[0]);
  for (const p of [{ x: 1, y: 1 }, SITES[2], SITES[0]]) assert.equal(g.click(p), null);
  g.toggleBell();
  assert.equal(g.click(SITES[1]), null);
  g.toggleBell();
  g.chest = { ...SITES[0], left: 14, kind: 'loot' };
  assert.equal(g.click(SITES[0]), 'chest');
  assert.equal(g.rally.cooldown, 0);
  assert.equal(g.click(SITES[1]), 'rally');
});

test('a click on an isolated enemy changes nothing', () => {
  const g = newGame({ startVillagers: 0 });
  g.callWave();
  g.step();
  const e = g.enemies[0], hp = e.hp;
  assert.equal(g.click(e), null);
  assert.equal(e.hp, hp);
  assert.equal(g.rally.cooldown, 0);
});

test('chests stay on the map for fourteen simulation seconds', () => {
  const g = newGame();
  run(g, 14 + STEP);
  assert.ok(g.chest && g.chest.left > 13.9);
  run(g, 14 + STEP);
  assert.equal(g.chest, null);
});

test('saved fist and speech levels improve the rally', () => {
  for (const level of [1, 2, 3]) {
    const meta = parseMeta(JSON.stringify({ ...newMeta(), levels: { fist: level, speech: level } }))!;
    const m = modsFor(meta);
    assert.equal(Math.round(m.rallyBonus * 100), 60 + 20 * level);
    assert.equal(m.rallyDuration, 8 + 1.5 * level);
    assert.equal(m.rallyCooldown, 24 - 3 * level);
  }
  assert.equal(modsFor({ ...newMeta(), levels: { fist: 4 } }).rallyBonus, 1.4);
});

test('a cleared raid pays Legacy once, and a record pays half of its number more', () => {
  const play = (bestWave: number) => {
    const g = new Game({ ...baseMods(), startSoldiers: 2, troopDamage: 1e6 }, { bestWave, bestAge: 0 }, 1);
    run(g, WAVES.first + 24);
    assert.equal(g.cleared, 1);
    return g.legacy;
  };
  assert.deepEqual([play(0), play(5)], [RAID_LEGACY.base + 2, RAID_LEGACY.base + 1]);
});

test('the phoenix saves the town once', () => {
  const g = newGame({ phoenix: true });
  g.tc.hp = 0;
  g.step();
  assert.equal(g.over, null);
  assert.ok(g.tc.hp > 0);
  g.tc.hp = 0;
  g.step();
  assert.equal(g.over, 'defeat');
});

test('a player can go from the first villager to the conquest of each land', () => {
  LANDS.forEach((place, land) => {
    const g = new Game({ ...baseMods(), startSoldiers: 12, troopDamage: 1e9, troopHp: 1e9, tcHp: 1e6 }, NO_RECORDS, 1, land);
    const stages: number[] = [];
    for (let i = 0; i < 60 * 900 && !g.over; i++) {
      if (g.choosing) g.chooseLandmark(0);
      if (g.offer) g.chooseDecree(0);
      if (i % 600 === 0) { rich(g); g.ageUp(); g.buildWonder(); }
      g.step();
      for (const e of g.events) if (e.type === 'wonder' && e.what === 'done') stages.push(e.stage);
      g.events.length = 0;
    }
    assert.equal(g.over, 'victory', place.id);
    assert.deepEqual(stages, [1, 2, 3, 4]);
    assert.ok(g.legacy >= CONQUEST);
  });
});

test('every node of both trees is reachable and changes something', () => {
  // The rules of the saved progress read these two.
  const elsewhere = ['lineage', 'memory'];
  for (const [nodes, purse] of [[TREE, 'legacy'], [CROWNS, 'crowns']] as const) {
    const meta = newMeta(), owned = purse === 'legacy' ? meta.levels : meta.crownLevels;
    meta[purse] = 1e6;
    for (let left = nodes.length; left > 0; left--) {
      const node = nodes.find((n) => isUnlocked(meta, n, purse) && !owned[n.id]);
      assert.ok(node, 'a node has no path from the root');
      const before = JSON.stringify(modsFor(meta));
      assert.ok(buy(meta, node, purse));
      if (!elsewhere.includes(node.id)) assert.notEqual(JSON.stringify(modsFor(meta)), before, node.id);
    }
  }
});

test('a save survives the round trip, and a broken save is refused', () => {
  const meta = newMeta();
  Object.assign(meta, { legacy: 50, era: 2, crowns: 9, conquered: 3, land: 2, civ: CIVS[2].id, best: [9, 8, 7, 0, 0], seen: 5, feats: ['blood'] });
  buy(meta, TREE[0]);
  buy(meta, CROWNS[0], 'crowns');
  assert.deepEqual(parseMeta(JSON.stringify(meta)), meta);
  for (const bad of ['', '{', 'null', '{"v":2}', '{"v":3,"levels":{},"legacy":0,"runs":0,"wins":0}', '{"v":1,"levels":{},"legacy":"x"}']) assert.equal(parseMeta(bad), null);
  // Strange values become safe ones.
  const odd = parseMeta(JSON.stringify({ ...meta, conquered: 99, land: 99, civ: 'gone', best: 'x', era: -1, levels: { hearth: 99, gone: 3 } }))!;
  assert.deepEqual([odd.conquered, odd.land, odd.civ, odd.best, odd.era, odd.levels], [5, 4, CIVS[0].id, [0, 0, 0, 0, 0], 0, { hearth: 3 }]);
});

test('a save of the first version keeps its progress, and its victory is the conquest of the Valley', () => {
  const old = { v: 1, legacy: 120, levels: { hearth: 3, edge: 2 }, bestWave: 15, bestAge: 3, runs: 20, wins: 2, maxFury: 2, fury: 1, feats: ['blood', 'khan'] };
  const meta = parseMeta(JSON.stringify(old))!;
  assert.deepEqual([meta.v, meta.legacy, meta.levels, meta.conquered, meta.land, meta.best, meta.runs, meta.wins, meta.feats], [2, 120, old.levels, 1, 1, [15, 0, 0, 0, 0], 20, 2, old.feats]);
  const lost = parseMeta(JSON.stringify({ ...old, wins: 0 }))!;
  assert.deepEqual([lost.conquered, lost.land], [0, 0]);
});

/** A game in the last age, with no raid on the way. */
function lateGame(): Game {
  const g = newGame();
  g.next.eta = 1e9;
  for (let i = 0; i < 3; i++) { rich(g); g.ageUp(); g.chooseLandmark(1); }
  rich(g);
  return g;
}
const units = (change: object) => ({ ...Object.fromEntries(Object.keys(ENEMY).map((kind) => [kind, 0])), ...change }) as Record<EnemyKind, number>;
const raid = (g: Game, site: number) => { g.next = { ...g.next, eta: 0, groups: [{ target: site, x: SITES[site].x, y: 20, units: units({ raider: 4 }) }] }; };

test('each age gives a banner, and the army splits into equal mixed squads', () => {
  const g = lateGame();
  assert.equal(g.banners.length, 4);
  for (let i = 0; i < 8; i++) { g.trainTroop('soldier'); g.trainTroop('archer'); }
  assert.deepEqual(g.banners.map((_, i) => g.squadSize(i)), [4, 4, 4, 4]);
  g.troops.splice(0, 6);
  g.step();
  const sizes = g.banners.map((_, i) => g.squadSize(i));
  assert.ok(Math.max(...sizes) - Math.min(...sizes) < 2, sizes.join(' '));
});

test('an order does not take the banner that already covers a target', () => {
  const g = lateGame();
  g.next.groups = [3, 5].map((target) => ({ target, x: 0, y: 0, units: units({ raider: 1 }) }));
  const first = g.order(SITES[3]), second = g.order(SITES[5]);
  assert.notEqual(first, second);
  g.trainTroop('soldier'); g.trainTroop('soldier'); g.trainTroop('soldier'); g.trainTroop('soldier');
  assert.deepEqual(g.guards(3), { ready: 0, coming: 1 });
  assert.deepEqual(g.guards(5), { ready: 0, coming: 1 });
});

test('a rich town trains a squad with one order, and the price is the sum of all', () => {
  const g = newGame();
  g.stock = { food: 60, wood: 0, gold: 60 };
  assert.equal(g.batch('soldier').count, 1);
  assert.deepEqual(g.batch('soldier').cost, g.troopCost('soldier'));
  rich(g);
  const { count, cost } = g.batch('soldier'), { food } = g.stock;
  assert.equal(count, 10);
  assert.ok(g.trainBatch('soldier'));
  assert.equal(g.count('soldier'), 10);
  assert.equal(food - g.stock.food, cost.food);
  const one = newGame();
  rich(one);
  for (let i = 0; i < 10; i++) one.trainTroop('soldier');
  assert.ok(Math.abs((1e7 - one.stock.food) / cost.food! - 1) < 0.03);
  assert.equal(g.trainBatch('archer'), false, 'the age still counts');
});

test('riders go alone to the place under attack, and squads stay at their banner', () => {
  const g = lateGame();
  g.trainTroop('rider'); g.trainTroop('soldier');
  g.sites[4].camp = { hp: 1e9, maxHp: 1e9, level: 1, timer: 0, safe: 0 };
  raid(g, 4);
  let nearest = Infinity;
  for (let i = 0; i < 10; i++) {
    run(g, 1);
    for (const t of g.troops) {
      const d = Math.hypot(t.x - SITES[4].x, t.y - SITES[4].y);
      if (t.kind === 'rider') nearest = Math.min(nearest, d); else assert.ok(d > 250);
    }
  }
  assert.ok(nearest < 120, `the rider came to ${nearest}`);
});

test('an age unlocks troops and makes the ones that exist stronger', () => {
  const g = newGame();
  rich(g);
  assert.equal(g.trainTroop('archer'), false);
  g.trainTroop('soldier');
  g.ageUp();
  g.chooseLandmark(0);
  assert.equal(g.troops[0].maxHp, TROOPS.soldier.hp * TROOP_AGE);
  g.trainTroop('soldier');
  assert.equal(g.troops[1].maxHp, g.troops[0].maxHp);
  assert.equal(g.trainTroop('archer'), true);
});

test('a cleared raid offers three different decrees and the clock waits', () => {
  const g = newGame({ startSoldiers: 5, troopDamage: 1e6 });
  for (let i = 0; i < 60 * 90 && !g.offer; i++) g.step();
  assert.equal(g.cleared, 1);
  assert.equal(new Set(g.offer).size, 3);
  const { time } = g;
  g.step();
  assert.equal(g.time, time);
  assert.equal(g.callWave(), false);
  const first = [...g.offer!];
  assert.equal(g.reroll(), true);
  assert.ok(g.offer!.every((id) => !first.includes(id)));
  assert.equal(g.reroll(), false, 'only one reroll at the start');
  assert.equal(g.chooseDecree(3), false);
  assert.equal(g.chooseDecree(1), true);
  assert.equal(g.offer, null);
  g.step();
  assert.ok(g.time > time);
});

test('every decree changes the run, and what stands gets the new health', () => {
  for (const d of DECREES) {
    const g = lateGame();
    g.trainTroop('soldier');
    g.buildCamp(0);
    g.tc.hp = 10;
    const state = () => JSON.stringify([g.mods, g.stock, g.troops, g.tc, g.sites]);
    const before = state(), { maxHp } = g.troops[0], { troopHp } = g.mods, camp = g.sites[0].camp!.maxHp / g.mods.buildingHp;
    g.offer = [d.id];
    g.chooseDecree(0);
    assert.notEqual(state(), before, d.id);
    assert.ok(Math.abs(g.troops[0].maxHp - maxHp * g.mods.troopHp / troopHp) < 1e-9, d.id);
    assert.ok(Math.abs(g.sites[0].camp!.maxHp - camp * g.mods.buildingHp) < 1e-9, d.id);
  }
});

test('two choices at the same time come one after the other', () => {
  const g = newGame({ startSoldiers: 9, troopDamage: 1e6 });
  for (let i = 0; i < 60 * 60 && !g.offer; i++) { if (g.time > 30) rich(g); g.step(); }
  assert.equal(g.ageUp(), false, 'no age during an offer');
  g.chooseDecree(0);
  rich(g);
  assert.ok(g.ageUp());
  assert.ok(g.stopped && !g.offer);
  g.chooseLandmark(0);
  assert.equal(g.stopped, false);
});

test('a warlord leads the fifth raid, and the boss leads the last', () => {
  const g = newGame({ startSoldiers: 10, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 });
  for (let seen = 0; !g.final;) {
    if (g.next.n !== seen) {
      seen = g.next.n;
      const warlords = g.next.groups.reduce((n, it) => n + it.units.warlord, 0);
      assert.equal(warlords > 0, isWarlordWave(seen), `raid ${seen}`);
      const bosses = g.next.groups.reduce((n, it) => n + it.units.khan, 0);
      assert.equal(bosses, seen === LAST_RAID ? 1 : 0, `raid ${seen}`);
    }
    g.callWave();
    if (g.offer) g.chooseDecree(0);
    g.step();
  }
});

test('a conquest opens the next land and pays once in each era', () => {
  const meta = newMeta(), g = newGame();
  assert.deepEqual([isOpen(meta, 0), isOpen(meta, 1), isOpen(meta, -1)], [true, false, false]);
  g.over = 'victory';
  assert.equal(bank(meta, g), true);
  assert.deepEqual([meta.conquered, meta.wins, meta.legacy, isOpen(meta, 1), isOpen(meta, 2)], [1, 1, firstConquest(g), true, false]);
  assert.equal(bank(meta, g), false, 'the same land again');
  assert.deepEqual([meta.conquered, meta.wins, meta.legacy], [1, 2, firstConquest(g)]);
});

test('each land and each era are harder and richer', () => {
  const meta = newMeta();
  LANDS.slice(1).forEach((_, i) => {
    const a = modsFor(meta, i), b = modsFor(meta, i + 1);
    assert.ok(b.enemyHp > a.enemyHp && b.enemyDamage > a.enemyDamage && b.bigCost > a.bigCost && b.legacy > a.legacy);
  });
  const era = modsFor({ ...meta, era: 1 }, 0);
  assert.deepEqual([era.enemyHp, era.enemyDamage, era.bigCost, era.legacy], [ERA.hp, ERA.damage, ERA.cost, ERA.legacy]);
});

test('a New Era needs all the lands, pays crowns, and keeps what the Memory saves', () => {
  const meta = newMeta();
  Object.assign(meta, { legacy: 900, levels: { hearth: 3, bags: 1 }, conquered: LANDS.length - 1, feats: ['blood'], land: 3, best: [9, 9, 9, 9, 9] });
  assert.equal(startEra(meta), false);
  meta.conquered = LANDS.length;
  assert.ok(canStartEra(meta));
  const crowns = eraCrowns(meta);
  assert.ok(startEra(meta));
  assert.deepEqual([meta.era, meta.crowns, meta.legacy, meta.levels, meta.conquered, meta.land, meta.best, meta.feats], [1, crowns, 0, {}, 0, 0, [0, 0, 0, 0, 0], ['blood']]);
  Object.assign(meta, { levels: { hearth: 3, bags: 1 }, crownLevels: { memory: 2 }, conquered: LANDS.length });
  assert.ok(startEra(meta));
  assert.deepEqual([meta.levels, meta.crownLevels], [{ hearth: 2, bags: 1 }, { memory: 2 }]);
  assert.ok(eraCrowns(meta) > crowns);
});

test('the lands pay Legacy for the time away, with a limit, and never twice', () => {
  const hour = 3_600_000, meta = newMeta();
  assert.equal(collectAway(meta, 1000), 0, 'no land, no tribute');
  meta.conquered = 2;
  meta.seen = 1000;
  const rate = awayRate(meta);
  assert.equal(collectAway(meta, 1000 + 2 * hour), 2 * rate);
  assert.equal(collectAway(meta, 1000 + 2 * hour), 0);
  // A short visit does not lose the part of a point.
  collectAway(meta, 1001 + 2 * hour);
  assert.equal(meta.seen, 1000 + 2 * hour);
  assert.equal(collectAway(meta, 1000 + 500 * hour), 10 * rate);
  // Many short visits pay the same as a long one.
  let paid = 0;
  for (let at = meta.seen, i = 1; i <= 12; i++) paid += collectAway(meta, at + i * hour / 4);
  assert.equal(paid, 3 * rate);
  assert.equal(collectAway(meta, 5), 0, 'a clock that goes back');
  assert.equal(meta.seen, 5);
});

// ---- The castle and the Wonder ----

test('no single hit takes more than a small part of the castle', () => {
  const g = newGame({ startVillagers: 0, enemyDamage: 1e6, towerDamage: 0 });
  g.next.eta = 1e9;
  invade(g, 'ram', TOWN.x + 40, TOWN.y);
  run(g, 0.1);
  assert.ok(Math.abs(g.tc.hp / g.tc.maxHp - (1 - CASTLE_HIT)) < 1e-9);
});

test('a crowd of enemies cannot take the castle in a moment', () => {
  const g = newGame({ startVillagers: 0, enemyDamage: 1e6, towerDamage: 0 });
  g.next.eta = 1e9;
  for (let i = 0; i < 30; i++) invade(g, 'raider', TOWN.x + 40, TOWN.y).timer = i / 30;
  run(g, 2);
  assert.ok(Math.abs(g.tc.hp / g.tc.maxHp - (1 - CASTLE_HIT - 2 * CASTLE_LOSS)) < 0.05, `${g.tc.hp / g.tc.maxHp}`);
});

test('a stage of the Wonder pays Legacy when it stands', () => {
  const g = lateGame(), { legacy } = g;
  g.buildWonder();
  assert.equal(g.legacy, legacy);
  g.enemies = [];
  run(g, WONDER.time + 0.1);
  assert.equal(g.legacy, legacy + STAGES[0].legacy);
});

test('an age pays more Legacy in a later era', () => {
  const age = (era: number) => { const g = new Game(modsFor({ ...newMeta(), era }), NO_RECORDS, 1); rich(g); g.stock.food = g.stock.gold = 1e12; g.ageUp(); g.chooseLandmark(0); return g.legacy; };
  assert.equal(age(0), AGES[0].bonus);
  assert.equal(age(6), Math.round(AGES[0].bonus * ERA.legacy ** 6));
});

test('a reroll with no other decree changes nothing', () => {
  const g = lateGame(), three = ['drill', 'mail', 'harvest'];
  for (const d of DECREES) if (!three.includes(d.id)) g.decrees[d.id] = d.max;
  g.offer = three;
  const { rerolls } = g.mods;
  assert.equal(g.reroll(), false);
  assert.deepEqual([g.offer, g.mods.rerolls], [three, rerolls]);
});

test('an open run of an older version pays its Legacy', () => {
  const meta = newMeta();
  assert.equal(bankOld(meta, 'old', JSON.stringify({ v: 1, run: { legacy: 123, cleared: 14, age: 3, time: 5 } })), true);
  assert.deepEqual([meta.legacy, meta.runs, meta.best[0], meta.bestAge, meta.lastRun], [123, 1, 14, 3, 'old']);
  for (const bad of ['', '{"v":1}', '{"v":1,"run":{"legacy":"x","cleared":1,"age":1}}', newGame().save()]) assert.equal(bankOld(meta, 'bad', bad), false);
  assert.equal(meta.legacy, 123);
});

test('each age makes the castle stronger', () => {
  const g = newGame(), { maxHp } = g.tc;
  rich(g);
  g.ageUp();
  g.chooseLandmark(0);
  assert.ok(Math.abs(g.tc.maxHp - maxHp * CASTLE_AGE) < 1e-9);
  assert.equal(g.tc.hp, g.tc.maxHp);
});

test('a soldier goes for the ram before a nearer raider', () => {
  const g = newGame({ startVillagers: 0, startSoldiers: 1, towerDamage: 0, enemyDamage: 0 });
  g.next.eta = 1e9;
  const s = g.troops[0], at = { x: g.banners[0].x, y: g.banners[0].y };
  Object.assign(s, at);
  const ram = invade(g, 'ram', at.x + 26, at.y), raider = invade(g, 'raider', at.x - 20, at.y);
  g.step();
  assert.ok(ram.hp < ram.maxHp);
  assert.equal(raider.hp, raider.maxHp);
});

test('a squad with nothing to do helps the castle', () => {
  const g = newGame({ startVillagers: 0, startSoldiers: 3, towerDamage: 0 });
  g.next.eta = 1e9;
  g.moveBanner(0, { x: 60, y: 60 });
  for (const t of g.troops) Object.assign(t, { x: 60, y: 60 });
  const ram = invade(g, 'ram', TOWN.x + 60, TOWN.y);
  run(g, 14);
  assert.ok(ram.hp < ram.maxHp);
});

test('the Wonder waits for the last age, and each stage gives its power when it stands', () => {
  const early = newGame();
  rich(early);
  assert.equal(early.wonderCost, null);
  assert.equal(early.buildWonder(), false);

  const g = lateGame(), { maxHp } = g.tc, { carry } = g.mods;
  g.mods.troopDamage = 0;
  g.mods.towerDamage = 0;
  g.mods.enemyDamage = 0;
  const first = g.wonderCost!;
  assert.deepEqual(first, WONDER.cost);
  assert.ok(g.buildWonder());
  assert.ok(g.enemies.length > 0 && g.enemies.every((e) => e.target === -1 && e.wave === 0), 'the horde answers');
  assert.equal(g.wonderCost, null);
  assert.equal(g.buildWonder(), false, 'one stage at a time');
  assert.equal(g.wonder.stage, 0);
  g.enemies = [];
  run(g, WONDER.time + 0.1);
  assert.equal(g.wonder.stage, 1);
  assert.equal(g.tc.maxHp, maxHp * 2);
  g.tc.hp = 100;
  run(g, 1);
  assert.ok(g.tc.hp > 100, 'it repairs itself');
  rich(g);
  assert.ok(g.wonderCost!.wood! > first.wood!);
  g.buildWonder(); g.enemies = []; run(g, WONDER.time + 0.1);
  assert.equal(g.mods.carry, carry * 2);
});

test('the great ballista hits the strongest enemy, and a boss only a little', () => {
  const g = newGame({ ballista: true, startVillagers: 0, towerDamage: 0 });
  g.next.eta = 1e9;
  const weak = invade(g, 'raider', 100, 100), strong = invade(g, 'ram', 1200, 600);
  g.step();
  assert.equal(weak.hp, weak.maxHp);
  assert.ok(Math.abs(strong.hp / strong.maxHp - (1 - WONDER.bolt.part)) < 1e-9);
  const boss = invade(g, 'khan', 1200, 100);
  run(g, WONDER.bolt.period + STEP);
  assert.ok(Math.abs(boss.hp / boss.maxHp - (1 - WONDER.bolt.boss)) < 1e-9);
});

test('the Crown brings the boss, no raid comes after him, and his fall wins the land once', () => {
  const g = lateGame();
  g.wonder.stage = STAGES.length - 1;
  g.buildWonder();
  assert.equal(g.enemies.length, 0, 'no answer to the last stage');
  run(g, WONDER.time + 0.1);
  const boss = g.enemies.find((e) => e.kind === 'khan')!;
  assert.ok(boss && g.final);
  assert.equal(g.canCall, false);
  g.next.eta = 0;
  g.step();
  assert.ok(g.enemies.every((e) => e.wave === 0));
  const { legacy } = g;
  kill(g, boss);
  assert.equal(g.over, 'victory');
  assert.equal(g.legacy, legacy + CONQUEST);
});

test('the last raid is the boss, with the Wonder or without it', () => {
  const g = newGame({ startSoldiers: 10, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 });
  while (!g.final) { g.callWave(); if (g.offer) g.chooseDecree(0); g.step(); }
  assert.equal(g.next.n, LAST_RAID);
  assert.equal(g.wonder.stage, 0);
  assert.equal(g.enemies.filter((e) => ENEMY[e.kind].boss).length, 1);
  g.wonder.stage = STAGES.length - 1;
  g.wonder.left = STEP;
  g.step();
  assert.equal(g.enemies.filter((e) => ENEMY[e.kind].boss).length, 1, 'the Crown does not bring a second boss');
});

test('an open run that already passed the last raid meets the boss next', () => {
  const g = newGame({ tcHp: 1e9 });
  g.next.n = LAST_RAID + 4;
  g.next.eta = 0;
  g.step();
  assert.equal(g.final, false);
  assert.equal(g.next.kind, 'boss');
});

test('troops around a ram hold it back', () => {
  const walk = (soldiers: number) => {
    const g = newGame({ startVillagers: 0, startSoldiers: soldiers, towerDamage: 0, troopDamage: 0 });
    g.next.eta = 1e9;
    const ram = invade(g, 'ram', 100, 300);
    for (const t of g.troops) Object.assign(t, { x: 100, y: 310 });
    g.step();
    return ram.x - 100;
  };
  const free = walk(0);
  assert.ok(free > 0);
  assert.ok(Math.abs(walk(2) / free - (1 - 2 * RAM_HOLD.each)) < 0.01);
  assert.ok(Math.abs(walk(40) / free - RAM_HOLD.least) < 0.01);
});

test('nobody keeps a boss at the walls away from the castle', () => {
  const g = newGame({ startVillagers: 12, startSoldiers: 1, towerDamage: 0, troopDamage: 0, troopHp: 1e9, enemyDamage: 100 });
  g.next.eta = 1e9;
  invade(g, 'khan', TOWN.x + 40, TOWN.y + 20);
  for (const it of [...g.villagers, ...g.troops]) Object.assign(it, { x: TOWN.x + 50, y: TOWN.y + 20 });
  run(g, 5);
  assert.ok(g.tc.hp < g.tc.maxHp * 0.9);
});

test('the battle with a boss gets fiercer, so it always ends', () => {
  const g = newGame({ tcHp: 1e9 });
  g.final = true;
  const boss = invade(g, 'khan', 100, 100), hit = () => { const { hp } = boss; inside(g).hurtEnemy(boss, 1); return hp - boss.hp; };
  g.next.eta = 0;
  assert.ok(Math.abs(hit() - 1) < 1e-6);
  g.next.eta = -BOSS_FURY;
  assert.ok(Math.abs(hit() - 2) < 1e-6);
});

test('a boss calls for help twice, and the Great Khan rises once', () => {
  const g = new Game(baseMods(), NO_RECORDS, 1, 4);
  g.next.eta = 1e9;
  const boss = invade(g, 'greatkhan', 100, 100), first = boss.maxHp;
  const calls = () => g.events.filter((e) => e.type === 'bossCalls').length;
  for (const part of BOSS_CALLS) inside(g).hurtEnemy(boss, boss.hp - boss.maxHp * part + 1);
  assert.equal(calls(), BOSS_CALLS.length);
  assert.ok(g.enemies.length > 1);
  inside(g).hurtEnemy(boss, 1e12);
  assert.equal(g.over, null);
  assert.ok(boss.hp > 0 && boss.maxHp < first);
  assert.equal(g.events.filter((e) => e.type === 'bossRises').length, 1);
  inside(g).hurtEnemy(boss, 1e12);
  assert.equal(g.over, 'victory');
});

// ---- The lands ----

test('each land has six sites that fit on the map, apart from the town and the Wonder', () => {
  const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  LANDS.forEach(({ id, sites, town }, land) => {
    assert.equal(sites.length, 6);
    assert.deepEqual(sites.slice(0, 3).map((s) => [s.resource, s.rich]), [['food', false], ['wood', false], ['gold', false]], id);
    assert.deepEqual(new Set(sites.slice(3).map((s) => s.resource)).size, 3, id);
    sites.forEach((s, i) => {
      assert.ok(s.x > 90 && s.x < MAP.w - 90 && s.y > 80 && s.y < MAP.h - 80, `${id} ${i}`);
      assert.ok(d(s, town) > 130 && d(s, PLACES[land].wonder) > 130, `${id} ${i}`);
      for (const other of sites.slice(i + 1)) assert.ok(d(s, other) > 170, `${id} ${i}`);
    });
    assert.equal(PLACES[land].camps.length, 6);
  });
});

test('a walk reaches every place of each land, and never crosses a river or a cliff', () => {
  LANDS.forEach(({ id, terrain, passes, town }, land) => {
    const { paths, sites, camps, towers } = PLACES[land];
    const starts = [...sites, ...(passes ?? [{ x: 0, y: 320 }, { x: 1280, y: 320 }, { x: 640, y: 0 }, { x: 640, y: 640 }])], ends = [town, ...sites, ...camps, ...towers];
    for (const from of starts) for (const to of ends) {
      const route = paths.route(from, to);
      assert.equal(route.at(-1), to, `${id} ${JSON.stringify([from, to])}`);
      if (terrain) route.slice(1).forEach((p, i) => assert.ok(!paths.blocked(route[i], p), `${id} ${JSON.stringify(route)}`));
    }
  });
});

test('every raid of the north crosses a bridge, and one raid uses all the roads of its land', () => {
  const north = PLACES[2], bridges = LANDS[2].terrain!.bridges!;
  for (const from of LANDS[2].passes!) assert.ok(north.paths.route(from, north.town).some((p) => bridges.some((b) => b.y === p.y)));
  const g = new Game({ ...baseMods(), startSoldiers: 12, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 }, NO_RECORDS, 5, 2);
  while (g.next.n < 9) { g.callWave(); if (g.offer) g.chooseDecree(0); g.step(); }
  assert.equal(new Set(g.next.groups.map((it) => it.y)).size, g.next.groups.length);
});

test('all the raids of the desert enter through its two passes', () => {
  const g = new Game({ ...baseMods(), startSoldiers: 12, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 }, NO_RECORDS, 3, 3);
  const { passes } = LANDS[3];
  while (!g.final) {
    for (const it of g.next.groups) assert.ok(passes!.some((p) => p.x === it.x && p.y === it.y));
    g.callWave();
    if (g.offer) g.chooseDecree(0);
    g.step();
  }
});

test('a storm of the north slows the walk and the work, and then it ends', () => {
  const g = new Game({ ...baseMods(), tcHp: 1e6 }, NO_RECORDS, 1, 2);
  g.next.eta = 1e9;
  const calm = g.yieldOf(0, false);
  run(g, STORM.every + 0.1);
  assert.ok(g.storm > 0);
  assert.equal(g.yieldOf(0, false), calm * STORM.work);
  run(g, STORM.time);
  assert.equal(g.storm, 0);
  assert.equal(newGame().place.storms, undefined);
});

test('the steppe gives riders one age earlier and cheaper', () => {
  const steppe = new Game(baseMods(), NO_RECORDS, 1, 1), valley = newGame();
  assert.deepEqual([steppe.ageOf('rider'), valley.ageOf('rider')], [1, 2]);
  assert.ok(steppe.troopCost('rider').food! < valley.troopCost('rider').food!);
});

test('no raid is too large for the map or for a phone', () => {
  LANDS.forEach((_, land) => {
    const g = new Game({ ...baseMods(), startSoldiers: 12, troopDamage: 1e12, troopHp: 1e12, tcHp: 1e12 }, NO_RECORDS, 5, land);
    while (!g.final) {
      const size = g.next.groups.reduce((n, it) => n + Object.values(it.units).reduce((a, b) => a + b, 0), 0);
      assert.ok(size > 0 && size <= WAVES.largest + 20, `${LANDS[land].id}, raid ${g.next.n}: ${size}`);
      g.callWave();
      if (g.offer) g.chooseDecree(0);
      for (const e of g.enemies) kill(g, e);
      g.step();
    }
  });
});

// ---- The march, the tribute and the helpers ----

test('the army that marches takes all the decrees and a mix of troops', () => {
  const g = lateGame();
  g.decrees = { drill: 2, levy: 1 };
  for (let i = 0; i < 9; i++) for (const kind of TROOP_KINDS) { rich(g); g.trainTroop(kind); }
  const march = g.marchAway();
  assert.equal(march.troops.length, g.mods.marchTroops);
  assert.deepEqual(new Set(march.troops), new Set(TROOP_KINDS));
  const next = new Game(baseMods(), NO_RECORDS, 1, 1, march);
  assert.equal(next.troops.length, march.troops.length);
  assert.deepEqual(next.decrees, g.decrees);
  assert.ok(Math.abs(next.mods.troopDamage - 1.25 ** 2) < 1e-9);
  // The two runs do not share the decrees.
  next.decrees.drill = 3;
  assert.equal(march.decrees.drill, 2);
});

test('the conquered lands send caravans', () => {
  assert.deepEqual(modsFor(newMeta()).tribute, { food: 0, wood: 0, gold: 0 });
  const mods = modsFor({ ...newMeta(), conquered: 2, levels: { caravans: 1 } }, 0);
  const g = new Game({ ...mods, startVillagers: 0 }, NO_RECORDS, 1);
  g.next.eta = 1e9;
  const before = { ...g.stock };
  run(g, CARAVAN.every + 0.1);
  const goods = Math.round((CARAVAN.amount + CARAVAN.amount * CARAVAN.growth) * 1.6);
  for (const r of ['food', 'wood', 'gold'] as const) assert.equal(g.stock[r] - before[r], goods);
});

test('the helpers buy only what is cheap', () => {
  const g = newGame({ autoForge: true, autoArmy: true, startVillagers: 0 });
  g.next.eta = 1e9;
  g.stock = { food: 90, wood: 0, gold: 90 };
  g.step();
  assert.deepEqual([g.tools, g.forge, g.troops.length], [0, 0, 0]);
  g.stock = { food: 1000, wood: 1000, gold: 1000 };
  run(g, 1);
  assert.ok(g.tools > 0 && g.forge > 0 && g.troops.length > 0);
  assert.ok(g.stock.gold * 0.2 < g.toolsCost.gold! && g.stock.gold > g.toolsCost.gold!, 'they stop while some gold is left');
});

test('the king goes where the player rallies, and comes back after a fall', () => {
  const g = newGame({ king: 1 });
  g.next.eta = 1e9;
  const king = g.troops[0];
  assert.deepEqual([king.kind, king.squad], ['king', -1]);
  assert.equal(g.click(SITES[0]), 'rally');
  run(g, 4);
  assert.ok(Math.hypot(king.x - SITES[0].x, king.y - SITES[0].y) < 20);
  king.hp = -1e9;
  g.step();
  assert.equal(g.count('king'), 0);
  assert.ok(g.kingIn > 0);
  run(g, 23);
  assert.equal(g.count('king'), 1);
  assert.equal(g.kingIn, 0);
});

test('the crowns change the start of a run', () => {
  const start = (crownLevels: Record<string, number>, civ = CIVS[0].id) => new Game(modsFor({ ...newMeta(), crownLevels, civ }), NO_RECORDS, 1);
  const g = start({ heritage: 1, oracle: 2 });
  assert.ok(g.choosing && !g.offer);
  g.chooseLandmark(0);
  assert.equal(g.age, 1);
  assert.ok(g.offer);
  g.chooseDecree(0);
  assert.ok(g.offer, 'the second decree');
  g.chooseDecree(0);
  assert.equal(g.stopped, false);
  // A people counts only with its crown.
  assert.equal(start({}, 'english').mods.archerDamage, 1);
  assert.equal(start({ lineage: 1 }, 'english').mods.archerDamage, 1.6);
});

test('a feat pays once', () => {
  const meta = newMeta(), g = newGame();
  g.cleared = 1;
  assert.deepEqual(claimFeats(meta, g).map((f) => f.id), ['blood']);
  assert.equal(meta.legacy, FEATS[0].reward);
  assert.equal(claimFeats(meta, g).length, 0);
  assert.equal(new Set(FEATS.map((f) => f.id)).size, FEATS.length);
});

/** Presses a random button. It also gives orders that the interface does not allow. */
function randomOrder(g: Game, next: () => number): void {
  const site = Math.floor(next() * SITES.length), p = { x: next() * 1500 - 100, y: next() * 800 - 80 };
  const orders = [
    () => g.trainVillager(), () => g.trainTroop(TROOP_KINDS[Math.floor(next() * 3)]), () => g.buyTools(), () => g.buyForge(), () => g.ageUp(),
    () => g.chooseLandmark(next() < 0.5 ? 0 : 1), () => g.chooseDecree(Math.floor(next() * 4)), () => g.reroll(), () => g.send(site), () => g.recall(site),
    () => g.buildCamp(site), () => g.buildTower(site), () => g.moveBanner(Math.floor(next() * g.banners.length), p), () => g.order(p), () => g.click(g.chest ?? p),
    () => { if (next() < 0.1) g.toggleBell(); }, () => { if (next() < 0.05) g.callWave(); }, () => g.buildWonder(), () => { if (next() < 0.02) rich(g); },
  ];
  orders[Math.floor(next() * orders.length)]();
}

test('random orders never break a run, and a saved run continues the same way', () => {
  let stages = 0, bosses = 0;
  for (let seed = 1; seed <= 15; seed++) {
    let state = seed;
    const next = () => { state = Math.imul(state, 48271) % 2147483647; return Math.abs(state) / 2147483647; };
    const change = seed % 3 ? { troopDamage: 40, troopHp: 30, carry: 4, tcHp: 5, phoenix: true, king: seed % 2, autoArmy: seed % 5 === 0, autoForge: true, autoBell: seed % 2 === 0, autoTrain: seed % 4 === 0, headStart: seed % 7 === 0, tribute: { food: 40, wood: 40, gold: 40 } } : {};
    const land = seed % LANDS.length;
    let g = new Game({ ...baseMods(), ...change }, NO_RECORDS, seed, land), copy: Game | null = null;
    for (let i = 0; i < 60 * 300 && !g.over; i++) {
      if (i % 11 === 0) {
        const before = state;
        randomOrder(g, next);
        if (copy) { const after = state; state = before; randomOrder(copy, next); state = after; }
      }
      g.step();
      copy?.step();
      if (i % 600 === 0 && !g.over) {
        if (copy) assert.equal(copy.save(), g.save(), `seed ${seed}, step ${i}`);
        copy = Game.load(g.save());
        assert.ok(copy);
        const numbers = [...Object.values(g.stock), g.tc.hp, g.legacy, g.wonder.left, g.wonder.stage, g.storm, g.kingIn, ...g.villagers.flatMap((v) => [v.x, v.y]), ...g.troops.flatMap((t) => [t.x, t.y, t.hp]), ...g.enemies.flatMap((e) => [e.x, e.y, e.hp])];
        assert.ok(numbers.every(Number.isFinite), `seed ${seed}, step ${i}`);
        assert.ok(Object.values(g.stock).every((n) => n >= 0));
        g.map.forEach((_, s) => assert.ok(g.workers(s) <= g.slots(s)));
        assert.ok(g.wonder.stage <= STAGES.length);
        assert.ok(g.troops.every((t) => t.squad < g.banners.length));
        assert.equal(g.banners.length, g.age + 1);
        assert.ok(g.age <= AGES.length);
      }
      g.events.length = 0;
      if (copy) copy.events.length = 0;
    }
    stages += g.wonder.stage;
    if (g.final) bosses++;
  }
  assert.ok(stages > 10 && bosses > 2, `the orders reach the Wonder: ${stages} stages, ${bosses} bosses`);
});

test('a broken saved run is refused', () => {
  for (const bad of ['', '{', 'null', '{"v":1,"run":{}}', '{"v":2}', '{"v":2,"run":{}}', '{"v":2,"run":{"time":1,"land":0,"villagers":[]}}']) assert.equal(Game.load(bad), null);
  const saved = (change: object) => { const it = JSON.parse(newGame().save()); Object.assign(it.run, change); return JSON.stringify(it); };
  assert.ok(Game.load(saved({})));
  for (const bad of [{ next: null }, { mods: {} }, { land: 9 }, { wonder: {} }, { offer: ['gone'] }, { decrees: { gone: 1 } }, { stock: { food: null, wood: 1, gold: 1 } }]) assert.equal(Game.load(saved(bad)), null);
});

test('each bar of the music has six beats and a chord', () => {
  for (const { chords, tune } of Object.values(PHRASES)) {
    const bars = tune.split('|');
    assert.equal(bars.length, chords.split(' ').length);
    for (const bar of bars) assert.equal(parseBar(bar).length, BAR, bar);
  }
});

test('early calls stop at two raids on the map, and each raid pays its call once', () => {
  const g = newGame({ tcHp: 1e9 });
  assert.ok(g.callWave());
  assert.equal(g.callWave(), false, 'the same raid');
  g.step();
  assert.ok(g.callWave());
  g.step();
  assert.equal(g.canCall, false);
  assert.equal(g.calls, 2);
  assert.equal(g.raid, 1);
});

test('a raid counts only after the ones before it', () => {
  const g = newGame({ tcHp: 1e9 });
  g.callWave(); g.step(); g.callWave(); g.step();
  const beat = (n: number) => { for (const e of g.enemies) if (e.wave === n) kill(g, e); g.step(); };
  beat(2);
  assert.deepEqual([g.cleared, g.offer], [0, null]);
  beat(1);
  assert.equal(g.cleared, 2);
  assert.deepEqual(g.offer!.map((id) => DECREES.find((d) => d.id === id)!.about), ['work', 'war', 'now']);
});

/** The final battle, with the boss at a point and nobody else. */
function duel(land: number, change = {}): { g: Game; boss: Enemy } {
  const g = new Game({ ...baseMods(), tcHp: 1e9, ...change }, NO_RECORDS, 1, land);
  g.final = true;
  const boss = invade(g, LANDS[land].boss, g.town.x + 260, g.town.y);
  boss.hp = boss.maxHp = 1e12;
  return { g, boss };
}
/** Puts soldiers around a point, with their banner. */
function squad(g: Game, n: number, x: number, y: number): void {
  rich(g);
  g.moveBanner(0, { x, y });
  while (g.troops.length < n) g.trainTroop('soldier');
  g.troops.forEach((t, i) => Object.assign(t, { x: x + (i % 4) * 8, y: y + (i % 3) * 8, hp: 1e6, maxHp: 1e6, squad: 0 }));
}
const untilStrike = (g: Game) => { for (let i = 0; i < 60 * 40 && !g.strike; i++) g.step(); assert.ok(g.strike, 'the boss never attacked'); };

test('each boss warns before his great attack, and the ones who leave the red ground are safe', () => {
  LANDS.forEach((_, land) => {
    const { g, boss } = duel(land);
    squad(g, 6, boss.x - 60, boss.y);
    untilStrike(g);
    assert.ok(g.strike!.left > 1, `${boss.kind} gives no time`);
    const [out, ...inside] = g.troops, before = out.hp;
    const { zones } = g.strike!;
    const hit = inside.some((t) => zones.some((z) => inZone(t, z)));
    assert.ok(hit, `${boss.kind} aims at nobody`);
    g.events.length = 0;
    for (let i = 0; i < 60 * 4 && g.strike; i++) { Object.assign(out, { x: 40, y: 40, hp: before }); g.step(); }
    const blow = g.events.find((e) => e.type === 'bossStrikes');
    assert.ok(blow && blow.type === 'bossStrikes' && blow.harmed > 0);
    assert.equal(out.hp, before);
  });
});

test('a Rally on the boss breaks his great attack and stuns him', () => {
  const { g, boss } = duel(0);
  squad(g, 6, boss.x - 60, boss.y);
  untilStrike(g);
  g.rally.cooldown = 0;
  assert.equal(g.click(boss, true), 'rally');
  assert.deepEqual([g.strike, g.breaks], [null, 1]);
  assert.ok(boss.stun > 0);
  const at = [boss.x, boss.y], hp = g.troops.map((t) => t.hp);
  run(g, 1);
  assert.deepEqual([boss.x, boss.y], at, 'a stunned boss walks');
  assert.deepEqual(g.troops.map((t) => t.hp), hp, 'a stunned boss hits');
});

test('a Rally far from the boss does not break the attack', () => {
  const { g, boss } = duel(0);
  squad(g, 6, boss.x - 60, boss.y);
  untilStrike(g);
  g.rally.cooldown = 0;
  Object.assign(g.troops[0], { x: 60, y: 60 });
  g.click({ x: 60, y: 60 }, true);
  assert.ok(g.strike);
  assert.equal(g.breaks, 0);
});

test('the charge of a boss never ends across a river or a cliff', () => {
  LANDS.forEach((_, land) => {
    for (let k = 0; k < 24; k++) {
      const { g, boss } = duel(land), angle = (k / 24) * Math.PI * 2;
      const { paths } = PLACES[land], at = { x: 640 + Math.cos(angle) * 420, y: 320 + Math.sin(angle) * 210 };
      Object.assign(boss, at);
      squad(g, 3, 640 + Math.cos(angle + 0.5) * 300, 320 + Math.sin(angle + 0.5) * 150);
      const zones = (g as unknown as { aimStrike(e: Enemy, skill: string): { x: number; y: number; tx: number; ty: number }[] }).aimStrike(boss, 'stampede');
      for (const z of zones) assert.equal(paths.blocked(z, { x: z.tx, y: z.ty }), false, `${LANDS[land].id} ${k}`);
    }
  });
});

test('a pair of decrees joins once, and the legendary decree goes on to the next land', () => {
  for (const u of UNIONS) {
    const g = newGame(), [a, b] = u.pair;
    const take = (id: string) => { g.offer = [id]; g.chooseDecree(0); g.offer = null; };
    assert.equal(g.completes(a), undefined);
    take(a);
    assert.equal(g.completes(b)?.id, u.id);
    take(b);
    assert.deepEqual(g.unions.filter((id) => id === u.id), [u.id]);
    const count = g.events.filter((e) => e.type === 'union' && e.id === u.id).length;
    take(b);
    assert.equal(g.events.filter((e) => e.type === 'union' && e.id === u.id).length, count);
    const next = new Game(baseMods(), NO_RECORDS, 2, 1, g.marchAway());
    assert.ok(next.unions.includes(u.id), `${u.id} stays behind`);
  }
});

test('clean raids give glory, and a hit on the castle takes it', () => {
  const g = newGame({ tcHp: 1e9 });
  const beat = () => { for (const e of [...g.enemies]) kill(g, e); g.step(); if (g.offer) g.chooseDecree(0); };
  g.next.eta = 1;
  g.callWave(); g.step(); beat();
  assert.equal(g.glory, 1);
  g.callWave(); g.step(); beat();
  assert.equal(g.glory, 3, 'an early call pays double');
  assert.ok(g.gloryBonus > 1);
  g.callWave(); g.step();
  const ram = invade(g, 'ram', g.town.x + 60, g.town.y);
  ram.hp = ram.maxHp = 1e9;
  run(g, 4);
  assert.ok(g.tcHits > 0);
  assert.equal(g.glory, 0);
  beat();
  assert.equal(g.glory, 0, 'that raid was not clean');
});

test('a squad that stands forms a wall, and a move breaks it', () => {
  const g = newGame({ tcHp: 1e9 });
  squad(g, 4, g.town.x + 120, g.town.y);
  run(g, WALL.after + 0.2);
  assert.ok(g.walled(0) && g.troops.some((t) => g.walls(t)));
  g.moveBanner(0, { x: g.banners[0].x + 5, y: g.banners[0].y });
  assert.ok(g.walled(0), 'a small correction breaks it');
  g.moveBanner(0, { x: g.banners[0].x + 200, y: g.banners[0].y });
  assert.equal(g.walled(0), false);
});

test('an immortal troop rises once', () => {
  const g = newGame({ immortal: true, tcHp: 1e9 });
  squad(g, 1, g.town.x + 300, g.town.y);
  Object.assign(g.troops[0], { hp: 1, maxHp: 100 });
  const foe = invade(g, 'raider', g.troops[0].x + 10, g.troops[0].y);
  foe.hp = foe.maxHp = 1e9;
  for (let i = 0; i < 60 * 30 && !g.troops[0]?.risen; i++) g.step();
  assert.ok(g.troops[0].risen);
  run(g, 60);
  assert.equal(g.troops.length, 0);
});

test('a run in the middle of a great attack comes back the same', () => {
  const { g, boss } = duel(4);
  squad(g, 6, boss.x - 60, boss.y);
  untilStrike(g);
  g.glory = 3;
  const back = Game.load(g.save())!;
  assert.ok(back);
  assert.deepEqual([back.strike, back.glory, back.held], [g.strike, 3, g.held]);
  run(back, 3); run(g, 3);
  assert.equal(JSON.stringify(back.troops), JSON.stringify(g.troops));
});

test('two sources of free soldiers add up in any order', () => {
  const house = AGES.flatMap((a) => a.landmarks).find((l) => { const m = baseMods(); l.apply(m); return m.freeSoldierEvery > 0; })!;
  const people = UNIONS.find((u) => u.id === 'people')!, every = (...them: { apply: (m: ReturnType<typeof baseMods>) => void }[]) => { const m = baseMods(); them.forEach((it) => it.apply(m)); return m.freeSoldierEvery; };
  assert.equal(every(house, people), every(people, house));
  assert.ok(every(house, people) < Math.min(every(house), every(people)));
});

test('a code moves all the progress, and a damaged code changes nothing', () => {
  const meta = { ...newMeta(), legacy: 321, runs: 4, conquered: 2, levels: { hearth: 2 } };
  const g = newGame();
  run(g, 60);
  const progress = { meta, run: JSON.stringify({ id: 'a', run: g.save(), elapsed: 9 }), march: null };
  const code = pack(progress);
  assert.deepEqual(unpack(code), progress);
  assert.deepEqual(unpack(` ${code.slice(0, 40)}\n${code.slice(40)} `), progress);
  for (const bad of ['', 'x', '%', code.slice(0, -9), btoa('null'), btoa('{}'), btoa('{"meta":"{}"}')]) assert.equal(unpack(bad), null);
});
