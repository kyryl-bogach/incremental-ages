import assert from 'node:assert/strict';
import { test } from 'node:test';
import { perSecond, seconds } from '../src/clock.ts';
import { BAR, parseBar, PHRASES } from '../src/music.ts';
import { AGES, baseMods, BOSS_WAVES, FURY, DECREES, SITES, TREE, TROOP_AGE, TROOP_KINDS, TROOPS, WAVES } from '../src/sim/data.ts';
import { Game, STEP } from '../src/sim/game.ts';
import { FEATS } from '../src/sim/feats.ts';
import { bank, buy, claimFeats, isUnlocked, modsFor, newMeta, parseMeta } from '../src/sim/meta.ts';

const NO_RECORDS = { bestWave: 0, bestAge: 0 };
const newGame = (change = {}) => new Game({ ...baseMods(), ...change }, NO_RECORDS, 1);
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds / STEP && !g.over; i++) { if (g.offer) g.chooseDecree(0); g.step(); } };
const rich = (g: Game) => { g.stock = { food: 1e6, wood: 1e6, gold: 1e6 }; };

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

test('a cleared wave pays Legacy once, and a record pays more', () => {
  const play = (bestWave: number) => {
    const g = new Game({ ...baseMods(), startSoldiers: 2, troopDamage: 1e6 }, { bestWave, bestAge: 0 }, 1);
    run(g, WAVES.first + 24);
    return g.legacy;
  };
  assert.equal(play(0), 2);
  assert.equal(play(5), 1);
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

test('to beat the Khan wins the run', () => {
  const g = newGame({ startSoldiers: 10, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 });
  for (let i = 0; i < 60 * 600 && !g.over; i++) {
    g.callWave();
    if (g.offer) g.chooseDecree(0);
    g.step();
  }
  assert.equal(g.over, 'victory');
  assert.equal(g.cleared, WAVES.last);
});

test('every tree node is reachable and changes something', () => {
  const meta = newMeta();
  meta.legacy = 1e6;
  for (let left = TREE.length; left > 0; left--) {
    const node = TREE.find((n) => isUnlocked(meta, n) && !meta.levels[n.id]);
    assert.ok(node, 'a node has no path from the root');
    const before = JSON.stringify(modsFor(meta));
    assert.ok(buy(meta, node));
    assert.notEqual(JSON.stringify(modsFor(meta)), before, node.id);
  }
});

test('a save survives the round trip, and a broken save is refused', () => {
  const meta = newMeta();
  meta.legacy = 50;
  buy(meta, TREE[0]);
  assert.deepEqual(parseMeta(JSON.stringify(meta)), meta);
  for (const bad of ['', '{', 'null', '{"v":2}', '{"v":1,"levels":{},"legacy":"x"}']) assert.equal(parseMeta(bad), null);
});

/** A game in the last age, with no raid on the way. */
function lateGame(): Game {
  const g = newGame();
  g.next.eta = 1e9;
  for (let i = 0; i < 3; i++) { rich(g); g.ageUp(); g.chooseLandmark(1); }
  rich(g);
  return g;
}
const units = (change: object) => ({ raider: 0, outrider: 0, ram: 0, warlord: 0, khan: 0, ...change });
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
  assert.equal(g.guards(3), 1);
  assert.equal(g.guards(5), 1);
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

test('a warlord leads the raids 5 and 10, and the Khan the last one', () => {
  const g = newGame({ startSoldiers: 10, troopDamage: 1e9, troopHp: 1e6, tcHp: 1e6 }), bosses: [number, string][] = [];
  for (let seen = 0; !g.over;) {
    if (g.next.n !== seen) {
      seen = g.next.n;
      for (const it of g.next.groups) for (const kind of ['warlord', 'khan'] as const) if (it.units[kind]) bosses.push([seen, kind]);
    }
    g.callWave();
    if (g.offer) g.chooseDecree(0);
    g.step();
  }
  assert.deepEqual([...new Set(bosses.map((b) => b.join(' ')))], [...BOSS_WAVES.map((n) => `${n} warlord`), `${WAVES.last} khan`]);
});

test('a victory gives a fury, and a fury makes the next run harder and richer', () => {
  const meta = newMeta(), g = newGame();
  g.over = 'victory';
  bank(meta, g);
  assert.deepEqual([meta.wins, meta.maxFury, meta.fury], [1, 1, 0]);
  meta.fury = 1;
  const m = modsFor(meta);
  assert.equal(m.enemyHp, FURY.hp);
  assert.ok(m.legacy > 1);
  // A save from the first version has no maxFury.
  const { maxFury, fury, feats, ...old } = meta;
  assert.deepEqual([parseMeta(JSON.stringify(old))!.maxFury, parseMeta(JSON.stringify(old))!.feats], [1, []]);
  assert.equal(parseMeta(JSON.stringify({ ...meta, fury: 9 }))!.fury, 1);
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
    () => { if (next() < 0.1) g.toggleBell(); }, () => { if (next() < 0.05) g.callWave(); },
  ];
  orders[Math.floor(next() * orders.length)]();
}

test('random orders never break a run, and a saved run continues the same way', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let state = seed;
    const next = () => { state = Math.imul(state, 48271) % 2147483647; return Math.abs(state) / 2147483647; };
    const change = seed % 3 ? { troopDamage: 6, troopHp: 5, carry: 4, phoenix: true, autoBell: seed % 2 === 0, autoTrain: seed % 4 === 0 } : {};
    let g = newGame(change), copy: Game | null = null;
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
        const numbers = [...Object.values(g.stock), g.tc.hp, g.legacy, ...g.villagers.flatMap((v) => [v.x, v.y]), ...g.troops.flatMap((t) => [t.x, t.y, t.hp]), ...g.enemies.flatMap((e) => [e.x, e.y, e.hp])];
        assert.ok(numbers.every(Number.isFinite), `seed ${seed}, step ${i}`);
        assert.ok(Object.values(g.stock).every((n) => n >= 0));
        SITES.forEach((_, s) => assert.ok(g.workers(s) <= g.slots(s)));
        assert.ok(g.troops.every((t) => t.squad < g.banners.length));
        assert.equal(g.banners.length, g.age + 1);
        assert.ok(g.age <= AGES.length);
      }
      g.events.length = 0;
      if (copy) copy.events.length = 0;
    }
  }
});

test('a broken saved run is refused', () => {
  for (const bad of ['', '{', 'null', '{"v":0,"run":{}}', '{"v":1}', '{"v":1,"run":{}}', '{"v":1,"run":{"time":1,"villagers":[]}}']) assert.equal(Game.load(bad), null);
  const saved = (change: object) => { const it = JSON.parse(newGame().save()); Object.assign(it.run, change); return JSON.stringify(it); };
  assert.ok(Game.load(saved({})));
  for (const bad of [{ next: null }, { mods: {} }, { offer: ['gone'] }, { decrees: { gone: 1 } }, { stock: { food: null, wood: 1, gold: 1 } }]) assert.equal(Game.load(saved(bad)), null);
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
  const beat = (n: number) => { for (const e of g.enemies) if (e.wave === n) (g as unknown as { hurtEnemy(e: object, d: number): void }).hurtEnemy(e, 1e9); g.step(); };
  beat(2);
  assert.deepEqual([g.cleared, g.offer], [0, null]);
  beat(1);
  assert.equal(g.cleared, 2);
  assert.deepEqual(g.offer!.map((id) => DECREES.find((d) => d.id === id)!.about), ['work', 'war', 'now']);
});
