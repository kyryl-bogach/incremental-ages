import {
  AGES, baseMods, ARROW_VS_RAM, BANNER_RANGE, BOSS_WAVES, CAMP, FURY, DECREE_WAVES, DECREES, ENEMY, FORGE, GIFT, MAP, RALLY, RARITY, RESOURCES, SITES, TC, TOOLS, TOWER, TROOP_AGE, TROOP_KINDS, TROOPS, VILLAGER, waveHp, WAVES,
  type Cost, type Decree, type EnemyKind, type Gift, type Mods, type Resource, type TroopKind, type WaveKind,
} from './data.ts';
import { random, RNG_STEP } from './rng.ts';

export const STEP = 1 / 60;

export interface Point { x: number; y: number }

export interface Villager extends Point {
  id: number; hp: number; site: number; carry: number; resource: Resource;
  phase: 'go' | 'gather' | 'return'; timer: number; hidden: boolean; angle: number;
}
/** `squad` is the banner that the troop follows. Riders have none (-1). */
export interface Troop extends Point { id: number; kind: TroopKind; squad: number; hp: number; maxHp: number; timer: number; hit: number }
export interface Enemy extends Point {
  id: number; kind: EnemyKind; hp: number; maxHp: number; damage: number; target: number; wave: number; timer: number; hit: number;
}
export interface Building { hp: number; maxHp: number; level: number; timer: number; safe: number }
export interface SiteState { camp: Building | null; tower: Building | null }
export interface WaveGroup extends Point { target: number; units: Record<EnemyKind, number> }
export interface Wave { n: number; kind: WaveKind; eta: number; groups: WaveGroup[] }
export interface Chest extends Point { left: number; kind: 'loot' | 'frenzy' }

export type GameEvent =
  | { type: 'deliver' | 'loot'; x: number; y: number; amount: number; resource: Resource }
  | { type: 'arrow'; x: number; y: number; tx: number; ty: number }
  | { type: 'hit'; x: number; y: number; amount: number }
  | { type: 'death'; x: number; y: number; who: EnemyKind | TroopKind | 'villager' }
  | { type: 'built' | 'destroyed'; x: number; y: number }
  | { type: 'trained'; x: number; y: number; who: TroopKind | 'villager' }
  | { type: 'tcHit' | 'phoenix' | 'upgrade' | 'age' | 'decree' | 'chest' | 'frenzy' | 'bell' | 'over' }
  | { type: 'rally'; x: number; y: number }
  | { type: 'wave'; n: number }
  | { type: 'cleared'; n: number; legacy: number };

type Aim = { kind: 'chest' } | { kind: 'banner'; index: number } | { kind: 'rally'; at: Point };

export interface Records { bestWave: number; bestAge: number }

// Ignore rounding errors at the end of the last step.
const remaining = (time: number, dt: number) => time > dt + 1e-9 ? time - dt : 0;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export const inRally = (at: Point, p: Point) => dist(at, p) <= RALLY.radius;

/** The nearest one that is alive and passes the check. It makes no list, because each unit asks on each step. */
function nearest<T extends Point & { hp?: number }>(from: Point, list: readonly T[], max: number, ok?: (it: T) => boolean): T | null {
  let best: T | null = null, bestD = max * max;
  for (const it of list) {
    if (it.hp !== undefined && it.hp <= 0) continue;
    const dx = from.x - it.x, dy = from.y - it.y, d = dx * dx + dy * dy;
    if (d <= bestD && (!ok || ok(it))) { best = it; bestD = d; }
  }
  return best;
}
const within = (a: Point, b: Point, range: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < range * range;
const visible = (v: Villager) => !v.hidden;

/** Moves toward the point. Returns true on arrival. */
function moveTo(u: Point, to: Point, step: number, stop = 1): boolean {
  const d = dist(u, to);
  if (d <= stop) return true;
  const k = Math.min(step, d - stop) / d;
  u.x += (to.x - u.x) * k;
  u.y += (to.y - u.y) * k;
  return d - step <= stop;
}

/** The camp stands on the side of the town center. */
export const CAMP_AT: Point[] = SITES.map((s) => {
  const d = dist(s, TC);
  return { x: s.x + ((TC.x - s.x) / d) * 50, y: s.y + ((TC.y - s.y) / d) * 50 };
});
/** How near a villager comes to the camp or to the town to deliver. */
const CAMP_STOP = 12, TC_STOP = 34;
/** The place where a villager works, on an ellipse around the centre of the site. */
const workSpot = (site: Point, angle: number): Point => ({ x: site.x + Math.cos(angle) * 26, y: site.y + Math.sin(angle) * 20 });
/** The tower stands on the outer side, and never below the site, where its panel is. */
export const TOWER_AT: Point[] = SITES.map((s) => ({ x: s.x + (s.x < TC.x ? -62 : 62), y: s.y - 4 }));

/** A banner this near to a place defends it. */
const COVER = 150;
/** Where a new banner waits, beside the town center. */
const BANNER_HOME: Point[] = [[0, 85], [-75, 80], [75, 80], [0, -120]].map(([x, y]) => ({ x: TC.x + x, y: TC.y + y }));

/** The build that wrote a saved run. A change in the shape of Game needs a new number. */
const SAVED_RUN = 1;

/** True when the saved value has all the fields of the sample, with numbers where the sample has numbers. */
function sameShape(sample: unknown, saved: unknown): boolean {
  if (sample === null) return true;
  if (typeof sample === 'number') return Number.isFinite(saved);
  if (typeof sample !== 'object') return typeof sample === typeof saved;
  if (typeof saved !== 'object' || saved === null || Array.isArray(sample) !== Array.isArray(saved)) return false;
  return Array.isArray(sample) || Object.entries(sample).every(([key, value]) => sameShape(value, (saved as Record<string, unknown>)[key]));
}

export class Game {
  time = 0;
  stock: Record<Resource, number> = { food: 45, wood: 20, gold: 0 };
  income: Record<Resource, number> = { food: 0, wood: 0, gold: 0 };
  villagers: Villager[] = [];
  troops: Troop[] = [];
  enemies: Enemy[] = [];
  sites: SiteState[] = SITES.map(() => ({ camp: null, tower: null }));
  tc = { hp: 0, maxHp: 0, timer: 0 };
  /** The army splits into equal squads, one for each banner. Each age gives one banner more. */
  banners: Point[] = [{ ...BANNER_HOME[0] }];
  gatherSite = 0;
  age = 0;
  /** The age-up is paid and the player has to pick a landmark. The clock stops. */
  choosing = false;
  /** The landmark of each age: the first or the second one. */
  landmarks: (0 | 1)[] = [];
  /** Three decrees, and the player has to pick one. The clock stops. */
  offer: string[] | null = null;
  /** How many times the player took each decree. */
  decrees: Record<string, number> = {};
  tools = 0;
  forge = 0;
  next: Wave;
  cleared = 0;
  legacy = 0;
  kills = 0;
  // Counters for the feats.
  tcHits = 0;
  chests = 0;
  calls = 0;
  rally = { x: 0, y: 0, left: 0, cooldown: 0 };
  frenzy = 0;
  chest: Chest | null = null;
  bell = false;
  autoTrain: boolean;
  over: 'defeat' | 'victory' | null = null;
  events: GameEvent[] = [];
  readonly mods: Mods;
  readonly fury: number;

  private seed: number;
  private readonly records: Records;
  private decreesDue = 0;
  private chestIn = 14;
  private freeSoldierIn = 0;
  private phoenixUsed = false;
  private ids = 0;
  private waveLeft: Record<number, number> = {};

  constructor(mods: Mods, records: Records, seed: number, fury = 0) {
    this.mods = mods;
    this.fury = fury;
    this.records = { bestWave: records.bestWave, bestAge: records.bestAge };
    this.seed = seed >>> 0;
    this.autoTrain = mods.autoTrain;
    this.tc.hp = this.tc.maxHp = TC.hp * mods.tcHp;
    this.stock.food += mods.startStock;
    this.stock.wood += mods.startStock;
    for (let i = 0; i < mods.startCamps; i++) this.sites[i].camp = this.newCamp();
    // The first villagers alternate between food and wood.
    for (let i = 0; i < mods.startVillagers; i++) this.addVillager(i % 2);
    for (let i = 0; i < mods.startSoldiers; i++) this.addTroop('soldier');
    this.next = this.planWave(1, WAVES.first);
    this.events = [];
  }

  /** The whole run as text. The browser of a phone can close the page at any moment. */
  save(): string { return JSON.stringify({ v: SAVED_RUN, run: { ...this, events: [] } }); }

  /** Returns null when the text is not a run that this build can continue. */
  static load(text: string): Game | null {
    try {
      const { v, run } = JSON.parse(text) as { v: number; run: Game };
      if (v !== SAVED_RUN || run.over || !sameShape(new Game(baseMods(), { bestWave: 0, bestAge: 0 }, 1), run)) return null;
      if (![...Object.keys(run.decrees), ...(run.offer ?? [])].every((id) => DECREES.some((d) => d.id === id))) return null;
      return Object.assign(Object.create(Game.prototype) as Game, run);
    } catch {
      return null;
    }
  }

  private rng(): number {
    this.seed = (this.seed + RNG_STEP) >>> 0;
    return random(this.seed);
  }

  /** A choice covers the game, and the clock stops. */
  get stopped(): boolean { return this.choosing || this.offer !== null; }

  // ---- What the player can ask for. Each command returns false when it does nothing. ----

  get villagerCost(): Cost {
    return { food: Math.round(this.mods.villagerCost * VILLAGER.cost * VILLAGER.costGrowth ** Math.max(0, this.villagers.length - 2)) };
  }

  troopCost(kind: TroopKind): Cost {
    const { cost, costGrowth } = TROOPS[kind], k = this.mods.troopCost * costGrowth ** this.count(kind);
    return Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.round(n * k)]));
  }

  get toolsCost(): Cost { return { gold: Math.round(TOOLS.gold * TOOLS.growth ** this.tools) }; }
  get forgeCost(): Cost { return { gold: Math.round(FORGE.gold * FORGE.growth ** this.forge) }; }
  get ageCost(): Cost | null { return AGES[this.age]?.cost ?? null; }

  campCost(site: number): Cost { return { wood: SITES[site].campCost }; }

  towerCost(site: number): Cost | null {
    const level = this.sites[site].tower?.level ?? 0;
    return level >= TOWER.maxLevel ? null : { wood: Math.round(this.mods.towerCost * TOWER.cost * TOWER.costGrowth ** level) };
  }

  canPay(cost: Cost | null): cost is Cost {
    return cost !== null && RESOURCES.every((r) => this.stock[r] >= (cost[r] ?? 0));
  }

  slots(site: number): number { return SITES[site].slots + this.age * 2; }
  workers(site: number): number { return this.villagers.reduce((n, v) => n + (v.site === site ? 1 : 0), 0); }
  count(kind: TroopKind): number { return this.troops.reduce((n, t) => n + (t.kind === kind ? 1 : 0), 0); }
  squadSize(banner: number): number { return this.troops.reduce((n, t) => n + (t.squad === banner ? 1 : 0), 0); }
  unlocked(kind: TroopKind): boolean { return this.age >= TROOPS[kind].age; }
  get idle(): number { return this.workers(-1); }

  trainVillager(): boolean {
    const site = this.siteWithRoom();
    if (site < 0 || !this.pay(this.villagerCost)) return false;
    this.addVillager(site);
    return true;
  }

  trainTroop(kind: TroopKind): boolean {
    if (!this.unlocked(kind) || !this.pay(this.troopCost(kind))) return false;
    this.addTroop(kind);
    return true;
  }

  buyTools(): boolean {
    if (!this.pay(this.toolsCost)) return false;
    this.tools++;
    this.events.push({ type: 'upgrade' });
    return true;
  }

  buyForge(): boolean {
    if (!this.pay(this.forgeCost)) return false;
    this.forge++;
    this.events.push({ type: 'upgrade' });
    return true;
  }

  ageUp(): boolean {
    if (this.stopped || !this.pay(this.ageCost)) return false;
    this.choosing = true;
    return true;
  }

  chooseLandmark(i: 0 | 1): boolean {
    if (!this.choosing) return false;
    const age = AGES[this.age];
    this.change(age.landmarks[i].apply);
    this.landmarks.push(i);
    this.choosing = false;
    this.age++;
    this.tc.hp = this.tc.maxHp;
    this.freeSoldierIn = this.mods.freeSoldierEvery;
    for (const t of this.troops) { t.maxHp *= TROOP_AGE; t.hp = t.maxHp; }
    this.banners.push({ ...BANNER_HOME[this.banners.length] });
    this.balanceSquads();
    if (this.age > this.records.bestAge) {
      this.records.bestAge = this.age;
      this.legacy += age.bonus;
    }
    this.events.push({ type: 'age' });
    this.offerDecrees();
    return true;
  }

  chooseDecree(i: number): boolean {
    const decree = this.offer && DECREES.find((d) => d.id === this.offer![i]);
    if (!decree) return false;
    this.offer = null;
    this.decrees[decree.id] = (this.decrees[decree.id] ?? 0) + 1;
    if (decree.apply) this.change(decree.apply);
    if (decree.gift) this.give(decree.gift);
    this.events.push({ type: 'decree' });
    this.offerDecrees();
    return true;
  }

  /** Changes the three decrees of the offer for other ones. */
  reroll(): boolean {
    if (!this.offer || this.mods.rerolls < 1) return false;
    this.mods.rerolls--;
    this.offer = this.drawDecrees(this.offer);
    return true;
  }

  private offerDecrees(): void {
    if (this.over || this.stopped || this.decreesDue === 0) return;
    this.decreesDue--;
    const first = Object.keys(this.decrees).length === 0;
    const offer = first ? (['work', 'war', 'now'] as const).flatMap((about) => this.drawDecrees([], 1, about)) : this.drawDecrees([]);
    if (offer.length > 0) this.offer = offer;
  }

  private drawDecrees(except: string[], count = 3, about?: Decree['about']): string[] {
    const free = (d: Decree) => (this.decrees[d.id] ?? 0) < d.max && this.age >= (d.age ?? 0);
    const pool = DECREES.filter((d) => free(d) && !except.includes(d.id) && (!about || d.about === about)), drawn: string[] = [];
    while (drawn.length < count && pool.length > 0) {
      let roll = this.rng() * pool.reduce((sum, d) => sum + RARITY[d.rarity].weight, 0);
      const at = pool.findIndex((d) => (roll -= RARITY[d.rarity].weight) <= 0);
      drawn.push(pool.splice(at, 1)[0].id);
    }
    return drawn;
  }

  /** Applies new numbers to the run. What already stands gets the new health too. */
  private change(apply: (m: Mods) => void): void {
    const { troopHp, tcHp, buildingHp } = this.mods;
    apply(this.mods);
    const grow = (it: { hp: number; maxHp: number } | null, k: number) => { if (it) { it.hp *= k; it.maxHp *= k; } };
    for (const t of this.troops) grow(t, this.mods.troopHp / troopHp);
    for (const s of this.sites) { grow(s.camp, this.mods.buildingHp / buildingHp); grow(s.tower, this.mods.buildingHp / buildingHp); }
    grow(this.tc, this.mods.tcHp / tcHp);
  }

  /** What a gift pays now. The card of the decree shows it. */
  get levySize(): number { return Math.round(GIFT.soldiers + this.next.n * GIFT.soldiersPerWave); }
  supply(r: Resource): number { return Math.round(Math.max(this.income[r] * GIFT.seconds, GIFT.stock + this.next.n * GIFT.stockPerWave)); }

  private give(gift: Gift): void {
    if (gift === 'repair') this.tc.hp = this.tc.maxHp;
    else if (gift === 'levy') for (let n = this.levySize; n > 0; n--) this.addTroop('soldier');
    else for (const r of RESOURCES) this.stock[r] += this.supply(r);
  }

  /** Sends one villager to the site: an idle one first, or one from the busiest other site. */
  send(site: number): boolean {
    this.gatherSite = site;
    if (this.workers(site) >= this.slots(site)) return false;
    let from = -1;
    if (this.idle === 0) {
      let most = 0;
      SITES.forEach((_, i) => {
        const n = i === site ? 0 : this.workers(i);
        if (n > most) { most = n; from = i; }
      });
      if (most === 0) return false;
    }
    const v = this.villagers.find((it) => it.site === from)!;
    this.assign(v, site);
    return true;
  }

  recall(site: number): boolean {
    const v = this.villagers.findLast((it) => it.site === site);
    if (!v) return false;
    this.assign(v, -1);
    return true;
  }

  buildCamp(site: number): boolean {
    if (this.sites[site].camp || !this.pay(this.campCost(site))) return false;
    this.sites[site].camp = this.newCamp();
    this.events.push({ type: 'built', ...CAMP_AT[site] });
    return true;
  }

  buildTower(site: number): boolean {
    if (!this.pay(this.towerCost(site))) return false;
    const level = (this.sites[site].tower?.level ?? 0) + 1;
    const hp = TOWER.hp * this.mods.buildingHp * 1.6 ** (level - 1);
    this.sites[site].tower = { hp, maxHp: hp, level, timer: 0, safe: 0 };
    this.events.push({ type: 'built', ...TOWER_AT[site] });
    return true;
  }

  moveBanner(i: number, p: Point): void {
    this.banners[i] = { x: Math.min(MAP.w - 20, Math.max(20, p.x)), y: Math.min(MAP.h - 20, Math.max(20, p.y)) };
  }

  /** Sends the banner that is most free to this point. Returns its index. */
  order(p: Point): number {
    const danger = [...this.enemies, ...this.next.groups].map((e) => this.placeOf(e.target));
    const all = this.banners.map((b, i) => ({ ...b, i }));
    // A banner next to the point only corrects its position. A banner that already covers a target stays.
    const free = all.filter((b) => !danger.some((d) => dist(b, d) < COVER));
    const { i } = nearest(p, all, 70) ?? nearest(p, free, Infinity) ?? nearest(p, all, Infinity)!;
    this.moveBanner(i, p);
    return i;
  }

  /** The banner under the pointer, or -1. The cloth and the pole both count. */
  bannerAt(p: Point): number {
    return this.banners.findLastIndex((b) => p.x > b.x - 10 && p.x < b.x + 48 && p.y > b.y - 74 && p.y < b.y + 12);
  }

  /** How many troops wait near the site. */
  guards(site: number): number {
    return this.banners.reduce((n, b, i) => n + (dist(b, SITES[site]) < COVER ? this.squadSize(i) : 0), 0);
  }

  toggleBell(): void {
    this.bell = !this.bell;
    this.events.push({ type: 'bell' });
  }

  get callBonus(): number { return Math.round(this.next.eta * (0.4 + this.next.n * 0.15)); }

  /** With two raids on the map, the player has to finish one before the next call. */
  get canCall(): boolean {
    return !this.over && !this.stopped && this.next.n <= WAVES.last && this.next.eta > 0 && Object.values(this.waveLeft).filter((n) => n > 0).length < 2;
  }

  /** The raid that the player faces: the oldest one on the map, or the next one. */
  get raid(): number { return Math.min(WAVES.last, this.next.n, ...this.enemies.map((e) => e.wave)); }

  /** Brings the next wave now. The time saved pays gold, so easy early waves do not bore. */
  callWave(): boolean {
    if (!this.canCall) return false;
    const gold = this.callBonus;
    this.stock.gold += gold;
    this.calls++;
    this.events.push({ type: 'loot', x: TC.x, y: TC.y - 60, amount: gold, resource: 'gold' });
    this.next.eta = 0;
    return true;
  }

  /** What a click on this point would do. The interface shows it before the click. */
  aim(p: Point): Aim | null {
    if (this.over || this.stopped) return null;
    if (this.chest && dist(p, this.chest) < 40) return { kind: 'chest' };
    const index = this.bannerAt(p);
    if (index >= 0) return { kind: 'banner', index };
    if (this.rally.cooldown > 0 || p.x < 0 || p.y < 0 || p.x > MAP.w || p.y > MAP.h) return null;
    const helps = this.troops.some((t) => inRally(p, t)) || SITES.some((s, i) => inRally(p, s) && this.working(i));
    return helps ? { kind: 'rally', at: p } : null;
  }

  working(site: number): boolean {
    return !this.bell && this.villagers.some((v) => v.site === site && !v.hidden);
  }

  rallied(p: Point): boolean { return this.rally.left > 0 && inRally(this.rally, p); }

  click(p: Point): 'chest' | 'rally' | null {
    const aim = this.aim(p);
    if (!aim || aim.kind === 'banner') return null;
    if (aim.kind === 'chest') { this.openChest(); return 'chest'; }
    const { x, y } = p;
    this.rally = { x, y, left: this.mods.rallyDuration, cooldown: this.mods.rallyCooldown };
    this.events.push({ type: 'rally', x, y });
    return 'rally';
  }

  private workSpeed(site: number): number {
    return (this.rallied(SITES[site]) ? RALLY.work : 1) * (this.frenzy > 0 ? 2.5 : 1);
  }

  /** What one villager brings per second from a site, with a camp or without it. */
  yieldOf(site: number, camp: boolean): number {
    const s = SITES[site];
    const to = camp ? CAMP_AT[site] : TC, stop = camp ? CAMP_STOP : TC_STOP, sides = 8;
    const load = this.load(site, camp), speed = VILLAGER.speed * this.mods.villagerSpeed;
    // Each side of the site has its own path, so this is the mean of the yields and not of the paths.
    let sum = 0;
    for (let i = 0; i < sides; i++) {
      const path = Math.max(0, dist(workSpot(s, (i / sides) * Math.PI * 2), to) - stop);
      sum += load / (VILLAGER.gatherTime + (path * 2) / speed);
    }
    return sum / sides * this.workSpeed(site);
  }

  private load(site: number, camp: boolean): number {
    const s = SITES[site], m = this.mods;
    return s.carry * VILLAGER.carry * m.carry * (1 + TOOLS.bonus * this.tools) * (camp ? m.campYield : 1) * m[`${s.resource}Yield`] * (s.rich ? m.farYield : m.nearYield);
  }

  // ---- The clock ----

  step(dt = STEP): void {
    if (this.over || this.stopped) return;
    this.time += dt;
    this.frenzy = Math.max(0, this.frenzy - dt);
    for (const r of RESOURCES) this.income[r] *= Math.exp(-dt / 8);

    this.stepWaves(dt);
    this.stepChest(dt);
    if (this.autoTrain && this.villagers.length < 60) this.trainVillager();
    if (this.mods.freeSoldierEvery > 0) {
      this.freeSoldierIn -= dt;
      if (this.freeSoldierIn <= 0) { this.freeSoldierIn += this.mods.freeSoldierEvery; this.addTroop('soldier'); }
    }
    for (const v of this.villagers) this.stepVillager(v, dt);
    this.stepBuildings(dt);
    if (this.enemies.length === 0) this.balanceSquads();
    const places = this.banners.map(() => 0);
    for (const t of this.troops) this.stepTroop(t, t.squad < 0 ? 0 : places[t.squad]++, dt);
    for (const e of this.enemies) this.stepEnemy(e, dt);

    this.villagers = this.villagers.filter((v) => v.hp > 0);
    this.troops = this.troops.filter((s) => s.hp > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.rally.left = remaining(this.rally.left, dt);
    this.rally.cooldown = remaining(this.rally.cooldown, dt);
    if (this.tc.hp <= 0) this.fall();
  }

  private stepWaves(dt: number): void {
    if (this.next.n > WAVES.last) return;
    this.next.eta -= dt;
    if (this.next.eta > 0) return;
    const { n, groups } = this.next;
    let total = 0;
    for (const g of groups) {
      for (const [kind, count] of Object.entries(g.units) as [EnemyKind, number][]) {
        for (let i = 0; i < count; i++) this.addEnemy(kind, g, n);
        total += count;
      }
    }
    this.waveLeft[n] = total;
    this.events.push({ type: 'wave', n });
    this.next = this.planWave(n + 1, WAVES.interval);
  }

  private planWave(n: number, eta: number): Wave {
    const kind = this.waveKind(n);
    const units: Record<EnemyKind, number> = { raider: 0, outrider: 0, ram: 0, warlord: 0, khan: 0 };
    units.raider = Math.round({ raid: 2 + (n - 1) * 1.3, siege: n * 0.5, mixed: 1 + n * 0.9, cavalry: n * 0.4, boss: 1 + n * 0.7, khan: 1 + n * 0.9 }[kind]);
    if (kind === 'siege') units.ram = 1 + Math.floor((n - 1) / 3);
    if (kind === 'mixed' || kind === 'khan') units.ram = Math.max(1, Math.floor(n / 4));
    if (kind === 'cavalry') units.outrider = Math.round(2 + n * 0.8);
    if (kind === 'boss') units.warlord = n / BOSS_WAVES[0];
    if (kind === 'khan') units.khan = 1;
    const count = n < 4 ? 1 : n < 9 ? 2 : 3;
    const groups: WaveGroup[] = [];
    for (let i = 0; i < count; i++) {
      const target = this.pickTarget(groups.map((g) => g.target));
      const share = Object.fromEntries(Object.entries(units).map(([k, total]) => [k, Math.floor(total / count) + (i < total % count ? 1 : 0)])) as Record<EnemyKind, number>;
      groups.push({ target, ...this.entry(target), units: share });
    }
    return { n, kind, eta, groups: groups.filter((g) => Object.values(g.units).some((it) => it > 0)) };
  }

  private waveKind(n: number): WaveKind {
    if (n === WAVES.last) return 'khan';
    if (n === 1) return 'raid';
    if (BOSS_WAVES.includes(n)) return 'boss';
    const roll = this.rng();
    if (n >= 4 && roll < 0.22) return 'cavalry';
    if (n >= 6 && roll < 0.52) return 'mixed';
    return this.rng() < 0.55 ? 'raid' : 'siege';
  }

  /** Raids go where the wealth is. A rich site draws twice the attention. */
  private pickTarget(taken: number[]): number {
    const weights = SITES.map((s, i) =>
      taken.includes(i) ? 0 : (this.workers(i) + (this.sites[i].camp ? 3 : 0)) * (s.rich ? 2 : 1));
    let roll = this.rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) {
      roll -= weights[i];
      if (weights[i] > 0 && roll <= 0) return i;
    }
    return -1;
  }

  /** The point of the map edge behind the target, as seen from the town center. */
  private entry(target: number): Point {
    const angle = target < 0
      ? this.rng() * Math.PI * 2
      : Math.atan2(SITES[target].y - TC.y, SITES[target].x - TC.x) + (this.rng() - 0.5) * 0.5;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const k = Math.min(
      dx > 0 ? (MAP.w - TC.x) / dx : dx < 0 ? -TC.x / dx : Infinity,
      dy > 0 ? (MAP.h - TC.y) / dy : dy < 0 ? -TC.y / dy : Infinity,
    );
    return { x: TC.x + dx * k, y: TC.y + dy * k };
  }

  private stepChest(dt: number): void {
    if (this.chest) {
      this.chest.left = remaining(this.chest.left, dt);
      if (this.chest.left <= 0) this.chest = null;
      return;
    }
    this.chestIn -= dt * this.mods.chestRate;
    if (this.chestIn > 0) return;
    this.chestIn = 17 + this.rng() * 10;
    this.chest = {
      x: 90 + this.rng() * (MAP.w - 180),
      y: 70 + this.rng() * (MAP.h - 140),
      left: 14,
      kind: this.rng() < 0.3 ? 'frenzy' : 'loot',
    };
    this.events.push({ type: 'chest' });
  }

  private openChest(): void {
    const chest = this.chest!;
    this.chest = null;
    this.chests++;
    if (chest.kind === 'frenzy') {
      this.frenzy = 7;
      this.events.push({ type: 'frenzy' });
      return;
    }
    const resource = RESOURCES.reduce((a, b) => (this.stock[b] < this.stock[a] ? b : a));
    const total = this.income.food + this.income.wood + this.income.gold;
    const amount = Math.round((18 + total * 5) * this.mods.chestValue);
    this.stock[resource] += amount;
    this.events.push({ type: 'loot', x: chest.x, y: chest.y, amount, resource });
  }

  private stepVillager(v: Villager, dt: number): void {
    const threatened = this.mods.autoBell && !v.hidden && nearest(v, this.enemies, 105) !== null;
    // A villager who hid alone stays inside until the area of the site is clear.
    const waiting = this.mods.autoBell && v.hidden && v.site >= 0 && nearest(SITES[v.site], this.enemies, 170) !== null;
    if (this.bell || v.site < 0 || threatened || waiting) {
      if (v.hidden) return;
      const run = v.site < 0 && !this.bell ? 1 : 1.5;
      if (moveTo(v, TC, VILLAGER.speed * this.mods.villagerSpeed * run * dt, 30)) {
        this.deliver(v);
        v.hidden = this.bell || threatened;
      }
      return;
    }
    v.hidden = false;

    const site = SITES[v.site];
    const camp = this.sites[v.site].camp;
    const boost = this.workSpeed(v.site);
    const step = VILLAGER.speed * this.mods.villagerSpeed * boost * dt;
    if (v.phase === 'go') {
      if (moveTo(v, workSpot(site, v.angle), step)) { v.phase = 'gather'; v.timer = VILLAGER.gatherTime; }
    } else if (v.phase === 'gather') {
      v.timer -= dt * boost;
      if (v.timer <= 0) {
        v.carry = this.load(v.site, camp !== null);
        v.resource = site.resource;
        v.phase = 'return';
      }
    } else if (moveTo(v, camp ? CAMP_AT[v.site] : TC, step, camp ? CAMP_STOP : TC_STOP)) {
      this.deliver(v);
    }
  }

  private deliver(v: Villager): void {
    v.phase = 'go';
    if (v.carry <= 0) return;
    this.gain(v.resource, v.carry);
    this.events.push({ type: 'deliver', x: v.x, y: v.y, amount: v.carry, resource: v.resource });
    if (this.mods.goldShare > 0 && v.resource !== 'gold') this.gain('gold', v.carry * this.mods.goldShare);
    v.carry = 0;
  }

  private gain(r: Resource, amount: number): void {
    this.stock[r] += amount;
    this.income[r] += amount / 8;
  }

  private stepBuildings(dt: number): void {
    this.tc.timer -= dt;
    if (this.tc.timer <= 0) {
      const range = this.mods.keep ? TC.range * 1.3 : TC.range;
      const damage = TC.damage * this.mods.towerDamage * (this.mods.keep ? 2 : 1);
      const targets = this.enemies.filter((e) => e.hp > 0 && dist(e, TC) <= range)
        .sort((a, b) => dist(a, TC) - dist(b, TC)).slice(0, this.mods.keep ? 3 : 1);
      if (targets.length > 0) this.tc.timer = TC.period;
      for (const e of targets) this.shoot({ x: TC.x, y: TC.y - 30 }, e, damage);
    }
    this.sites.forEach((s, i) => {
      for (const b of [s.camp, s.tower]) {
        if (!b) continue;
        b.safe += dt;
        if (b.safe > 6) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.08 * dt);
      }
      if (!s.tower) return;
      s.tower.timer -= dt;
      if (s.tower.timer > 0) return;
      const at = TOWER_AT[i];
      const e = nearest(at, this.enemies, TOWER.range);
      if (!e) return;
      s.tower.timer = TOWER.period;
      this.shoot({ x: at.x, y: at.y - 20 }, e, TOWER.damage * TOWER.damageGrowth ** (s.tower.level - 1) * this.mods.towerDamage);
    });
  }

  private shoot(from: Point, e: Enemy, damage: number): void {
    this.events.push({ type: 'arrow', x: from.x, y: from.y, tx: e.x, ty: e.y });
    const hurt = (it: Enemy, k: number) => this.hurtEnemy(it, k * damage * (1 + FORGE.bonus * this.forge) * (it.kind === 'ram' ? ARROW_VS_RAM : 1));
    if (this.mods.arrowSplash > 0) for (const it of this.enemies) if (it !== e && dist(it, e) < 50) hurt(it, this.mods.arrowSplash);
    hurt(e, 1);
  }

  /** `place` is the position of the troop in its squad. */
  private stepTroop(t: Troop, place: number, dt: number): void {
    t.timer -= dt;
    t.hit = Math.max(0, t.hit - dt);
    const def = TROOPS[t.kind], rides = t.squad < 0;
    const post = rides ? { x: TC.x, y: TC.y + 70 } : this.banners[t.squad];
    // Riders need no orders: they go to any place that is under attack.
    const threat = (e: Enemy) => within(e, rides ? this.placeOf(e.target) : post, BANNER_RANGE) || within(e, t, 80);
    const e = nearest(t, this.enemies, Infinity, threat);
    if (!e) {
      const n = rides ? t.id : place, ring = rides ? 4 : Math.floor(Math.sqrt(n)), angle = n * 2.4;
      moveTo(t, { x: post.x + Math.cos(angle) * (14 + ring * 11), y: post.y + Math.sin(angle) * (10 + ring * 8) }, def.speed * dt);
      t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.06 * dt);
      return;
    }
    const m = this.mods, range = def.range * (t.kind === 'archer' ? m.archerRange : 1);
    if (!moveTo(t, e, def.speed * dt, range + (e.kind === 'raider' ? 0 : 14)) || t.timer > 0) return;
    t.timer = def.period / (this.frenzy > 0 ? 1.8 : 1);
    if (t.kind === 'archer') this.events.push({ type: 'arrow', x: t.x, y: t.y - 14, tx: e.x, ty: e.y });
    const bonus = (this.rallied(t) ? 1 + m.rallyBonus : 1) * (t.kind === 'archer' ? m.archerDamage : t.kind === 'rider' ? m.riderDamage : 1);
    const damage = bonus * def.damage * TROOP_AGE ** this.age * this.mods.troopDamage * (1 + FORGE.bonus * this.forge);
    const targets = this.mods.splash ? this.enemies.filter((it) => it.hp > 0 && dist(it, e) < 45) : [e];
    for (const it of targets) {
      this.hurtEnemy(it, damage * (it.kind === 'ram' ? def.vsRam : 1));
      if (it.hp <= 0 && t.hp > 0) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * m.healOnKill);
    }
  }

  private placeOf(target: number): Point { return target < 0 ? TC : SITES[target]; }

  private stepEnemy(e: Enemy, dt: number): void {
    if (e.hp <= 0) return;
    e.timer -= dt;
    e.hit = Math.max(0, e.hit - dt);
    const def = ENEMY[e.kind];
    const attack = (at: Point, stop: number): boolean => {
      if (!moveTo(e, at, def.speed * dt, stop) || e.timer > 0) return false;
      e.timer = def.period;
      return true;
    };

    // Rams ignore people. The others fight whoever blocks them.
    if (e.kind !== 'ram') {
      const troop = nearest(e, this.troops, def.range + 14);
      if (troop) {
        if (attack(troop, def.range)) this.hurtUnit(troop, e.damage, troop.kind);
        return;
      }
      const prey = (e.target >= 0 ? nearest(SITES[e.target], this.villagers, 80, visible) : null) ?? nearest(e, this.villagers, 70, visible);
      if (prey && (e.target < 0 || dist(e, SITES[e.target]) < 170)) {
        if (attack(prey, def.range)) this.hurtUnit(prey, e.damage, 'villager');
        return;
      }
    }
    if (e.target >= 0) {
      const s = this.sites[e.target];
      const part = s.tower && (e.kind === 'ram' || !s.camp) ? 'tower' : s.camp ? 'camp' : null;
      if (!part) {
        // The site has nothing left to break, so the group turns to the town center.
        if (moveTo(e, SITES[e.target], def.speed * dt, 50)) e.target = -1;
        return;
      }
      const at = (part === 'tower' ? TOWER_AT : CAMP_AT)[e.target];
      if (!attack(at, def.range)) return;
      const b = s[part]!;
      b.hp -= e.damage;
      b.safe = 0;
      this.events.push({ type: 'hit', ...at, amount: e.damage });
      if (b.hp <= 0) { s[part] = null; this.events.push({ type: 'destroyed', ...at }); }
      return;
    }
    if (attack(TC, def.range + 26)) {
      this.tc.hp -= e.damage;
      this.tcHits++;
      this.events.push({ type: 'tcHit' });
    }
  }

  private hurtUnit(u: Villager | Troop, damage: number, who: TroopKind | 'villager'): void {
    u.hp -= damage;
    if ('hit' in u) u.hit = 0.12;
    if (u.hp <= 0) this.events.push({ type: 'death', x: u.x, y: u.y, who });
  }

  private hurtEnemy(e: Enemy, damage: number): void {
    if (e.hp <= 0) return;
    e.hp -= damage;
    e.hit = 0.12;
    if (e.hp > 0) return;
    this.kills++;
    const gold = Math.round(ENEMY[e.kind].gold * this.mods.bounty * (1 + e.wave * 0.12));
    this.stock.gold += gold;
    this.events.push({ type: 'death', x: e.x, y: e.y, who: e.kind }, { type: 'loot', x: e.x, y: e.y, amount: gold, resource: 'gold' });
    if (--this.waveLeft[e.wave] === 0) this.clearWave(e.wave);
  }

  /** Later waves pay more than their time costs, so losing early on purpose does not pay. */
  private clearWave(n: number): void {
    let legacy = Math.round(n * this.mods.legacy);
    const before = this.cleared;
    // A raid counts for the record only after all the ones before it. The Khan ends the run at once.
    while (this.waveLeft[this.cleared + 1] === 0) this.cleared++;
    if (n === WAVES.last) { this.cleared = n; legacy += FURY.victory * (1 + this.fury); }
    for (let k = before + 1; k <= this.cleared; k++) {
      if (k > this.records.bestWave) { this.records.bestWave = k; legacy += k; }
      if (DECREE_WAVES.includes(k)) this.decreesDue++;
    }
    this.legacy += legacy;
    this.events.push({ type: 'cleared', n, legacy });
    if (n === WAVES.last) { this.end('victory'); return; }
    const interest = Math.round(this.stock.gold * this.mods.interest);
    if (interest > 0) {
      this.stock.gold += interest;
      this.events.push({ type: 'loot', x: TC.x, y: TC.y - 60, amount: interest, resource: 'gold' });
    }
    this.offerDecrees();
  }

  private fall(): void {
    if (this.over) return;
    if (this.mods.phoenix && !this.phoenixUsed) {
      this.phoenixUsed = true;
      this.tc.hp = this.tc.maxHp / 2;
      this.events.push({ type: 'phoenix' });
      for (const e of this.enemies) if (dist(e, TC) < 260) this.hurtEnemy(e, e.kind === 'khan' || e.kind === 'warlord' ? e.maxHp * 0.3 : e.maxHp);
      this.enemies = this.enemies.filter((e) => e.hp > 0);
      return;
    }
    this.tc.hp = 0;
    this.end('defeat');
  }

  private end(result: 'defeat' | 'victory'): void {
    this.over = result;
    this.events.push({ type: 'over' });
  }

  private pay(cost: Cost | null): boolean {
    if (this.over || !this.canPay(cost)) return false;
    for (const r of RESOURCES) this.stock[r] -= cost[r] ?? 0;
    return true;
  }

  private newCamp(): Building {
    const hp = CAMP.hp * this.mods.buildingHp;
    return { hp, maxHp: hp, level: 1, timer: 0, safe: 0 };
  }

  private siteWithRoom(): number {
    const hasRoom = (i: number) => this.workers(i) < this.slots(i);
    return hasRoom(this.gatherSite) ? this.gatherSite : SITES.findIndex((_, i) => !SITES[i].rich && hasRoom(i));
  }

  private assign(v: Villager, site: number): void {
    v.site = site;
    if (v.phase === 'gather') v.phase = 'go';
  }

  private addVillager(site: number): void {
    const id = this.ids++;
    this.villagers.push({
      id, x: TC.x + (this.rng() - 0.5) * 30, y: TC.y + 36, hp: VILLAGER.hp, site, carry: 0, resource: 'food', phase: 'go', timer: 0, hidden: false, angle: id * 2.4,
    });
    this.events.push({ type: 'trained', x: TC.x, y: TC.y + 36, who: 'villager' });
  }

  private addTroop(kind: TroopKind): void {
    const hp = TROOPS[kind].hp * this.mods.troopHp * TROOP_AGE ** this.age;
    const squad = kind === 'rider' ? -1 : this.banners.reduce((least, _, i) => (this.squadSize(i) < this.squadSize(least) ? i : least), 0);
    this.troops.push({ id: this.ids++, kind, squad, x: TC.x + (this.rng() - 0.5) * 40, y: TC.y + 40, hp, maxHp: hp, timer: 0, hit: 0 });
    this.events.push({ type: 'trained', x: TC.x, y: TC.y + 40, who: kind });
  }

  /** Levels the squads. A large squad gives the kind of troop that it has the most of. */
  private balanceSquads(): void {
    for (;;) {
      const sizes = this.banners.map((_, i) => this.squadSize(i));
      const most = sizes.indexOf(Math.max(...sizes)), least = sizes.indexOf(Math.min(...sizes));
      if (sizes[most] - sizes[least] < 2) return;
      const squad = this.troops.filter((t) => t.squad === most);
      const of = (kind: TroopKind) => squad.filter((t) => t.kind === kind);
      const spare = TROOP_KINDS.map(of).reduce((a, b) => (b.length > a.length ? b : a));
      spare.at(-1)!.squad = least;
    }
  }

  private addEnemy(kind: EnemyKind, at: WaveGroup, wave: number): void {
    const def = ENEMY[kind];
    const hp = def.hp * this.mods.enemyHp * waveHp(wave);
    this.enemies.push({
      id: this.ids++, kind, x: at.x + (this.rng() - 0.5) * 70, y: at.y + (this.rng() - 0.5) * 70, hp, maxHp: hp,
      damage: def.damage * this.mods.enemyDamage * WAVES.damageGrowth ** (wave - 1), target: kind === 'khan' ? -1 : at.target, wave, timer: 0, hit: 0,
    });
  }
}
