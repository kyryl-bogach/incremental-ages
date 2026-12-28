import {
  AGES, baseMods, ARROW_VS_RAM, BANNER_RANGE, BATCH, BOSS_CALLS, BOSS_FURY, CAMP, CARAVAN, CASTLE_AGE, CASTLE_HIT, CASTLE_LOSS, CONQUEST, DECREES, ENEMY, FIGHTERS, FORGE, GIFT, isDecreeWave, isWarlordWave, KING, LANDS, LAST_RAID, MAP, RAID_LEGACY, RAM_HOLD, RALLY, RARITY, RESOURCES, STAGES, STORM, TC, TOOLS, TOWER, TROOP_AGE, TROOP_KINDS, TROOPS, VILLAGER, waveHp, WAVES, WONDER, WONDER_AT,
  type Cost, type Decree, type EnemyKind, type FighterKind, type Gift, type LandDef, type Mods, type Resource, type SiteDef, type TroopKind, type WaveKind,
} from './data.ts';
import { random, RNG_STEP } from './rng.ts';

export const STEP = 1 / 60;

export interface Point { x: number; y: number }

export interface Villager extends Point {
  id: number; hp: number; site: number; carry: number; resource: Resource;
  phase: 'go' | 'gather' | 'return'; timer: number; hidden: boolean; angle: number;
}
/** `squad` is the banner that the troop follows. Riders and the king have none (-1). */
export interface Troop extends Point { id: number; kind: FighterKind; squad: number; hp: number; maxHp: number; timer: number; hit: number }
export interface Enemy extends Point {
  id: number; kind: EnemyKind; hp: number; maxHp: number; damage: number; target: number; wave: number; timer: number; hit: number;
  /** How many times a boss called for help, and how many times it can still rise. */
  calls: number; lives: number;
}
export interface Building { hp: number; maxHp: number; level: number; timer: number; safe: number }
export interface SiteState { camp: Building | null; tower: Building | null }
export interface WaveGroup extends Point { target: number; units: Record<EnemyKind, number> }
export interface Wave { n: number; kind: WaveKind; eta: number; groups: WaveGroup[] }
/** What the player takes to the next land. */
export interface March { decrees: Record<string, number>; troops: TroopKind[] }
export interface Chest extends Point { left: number; kind: 'loot' | 'frenzy' }

export type GameEvent =
  | { type: 'deliver' | 'loot'; x: number; y: number; amount: number; resource: Resource }
  | { type: 'arrow'; x: number; y: number; tx: number; ty: number }
  | { type: 'hit'; x: number; y: number; amount: number }
  | { type: 'death'; x: number; y: number; who: EnemyKind | FighterKind | 'villager' }
  | { type: 'built' | 'destroyed'; x: number; y: number }
  | { type: 'trained'; x: number; y: number; who: FighterKind | 'villager' }
  | { type: 'tcHit' | 'phoenix' | 'upgrade' | 'age' | 'decree' | 'chest' | 'frenzy' | 'bell' | 'over' }
  | { type: 'rally'; x: number; y: number }
  /** The great ballista of the Wonder shoots. */
  | { type: 'bolt'; x: number; y: number; tx: number; ty: number }
  /** A caravan with goods arrives at the castle. */
  | { type: 'caravan'; goods: Record<Resource, number> }
  /** `start`: the player paid the stage. `done`: it stands and gives its power. */
  | { type: 'wonder'; stage: number; what: 'start' | 'done'; legacy: number }
  /** The horde answers to the Wonder with an extra raid. */
  | { type: 'answer' }
  | { type: 'boss' | 'bossCalls' | 'bossRises'; x: number; y: number; who: EnemyKind }
  | { type: 'storm'; on: boolean }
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

/** Where the things of each land stand. */
export interface Places { sites: SiteDef[]; camps: Point[]; towers: Point[] }
/** One entry for each land, in the order of LANDS. */
export const PLACES: Places[] = LANDS.map(({ sites }) => ({
  sites,
  // The camp stands on the side of the town center.
  camps: sites.map((s) => {
    const d = dist(s, TC);
    return { x: s.x + ((TC.x - s.x) / d) * 50, y: s.y + ((TC.y - s.y) / d) * 50 };
  }),
  // The tower stands on the outer side, and never below the site, where its panel is.
  towers: sites.map((s) => ({ x: s.x + (s.x < TC.x ? -62 : 62), y: s.y - 4 })),
}));
/** How near a villager comes to the camp or to the town to deliver. */
const CAMP_STOP = 12, TC_STOP = 34;
/** The place where a villager works, on an ellipse around the centre of the site. */
const workSpot = (site: Point, angle: number): Point => ({ x: site.x + Math.cos(angle) * 26, y: site.y + Math.sin(angle) * 20 });
/** An enemy this near to the castle calls the squads that have nothing to do. */
const CASTLE_ALARM = 270;
/** A boss this near to the castle hits it with every blow. */
const BOSS_REACH = 80;
const NOBODY = Object.fromEntries(Object.keys(ENEMY).map((kind) => [kind, 0])) as Record<EnemyKind, number>;
/** A banner this near to a place defends it. */
const COVER = 150;
/** Where a new banner waits, beside the town center. */
const BANNER_HOME: Point[] = [[0, 85], [-75, 80], [75, 80], [0, -120]].map(([x, y]) => ({ x: TC.x + x, y: TC.y + y }));

/** The build that wrote a saved run. A change in the shape of Game needs a new number. */
export const SAVED_RUN = 2;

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
  sites: SiteState[] = LANDS[0].sites.map(() => ({ camp: null, tower: null }));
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
  /** Stages that stand, and the seconds of work until the next one. Zero is no work. */
  wonder = { stage: 0, left: 0 };
  /** The boss is here. No more raids come, and his fall wins the land. */
  final = false;
  /** Seconds of storm that are left. */
  storm = 0;
  autoForge: boolean;
  autoArmy: boolean;
  /** Seconds until the king comes back. */
  kingIn = 0;
  readonly mods: Mods;
  /** The index in LANDS. */
  readonly land: number;

  private seed: number;
  private readonly records: Records;
  private decreesDue = 0;
  private chestIn = 14;
  private freeSoldierIn = 0;
  private phoenixUsed = false;
  private ids = 0;
  private caravanIn = CARAVAN.every;
  private stormIn = STORM.every;
  private boltIn = 0;
  /** The part of the castle that the enemies can take now. */
  private breach = CASTLE_HIT;
  private kingAt: Point = { x: TC.x, y: TC.y + 70 };
  private waveLeft: Record<number, number> = {};

  constructor(mods: Mods, records: Records, seed: number, land = 0, march?: March) {
    this.mods = mods;
    this.land = land;
    this.records = { bestWave: records.bestWave, bestAge: records.bestAge };
    this.seed = seed >>> 0;
    // The decrees of the last land still count.
    for (const [id, n] of Object.entries(march?.decrees ?? {})) {
      this.decrees[id] = n;
      for (let i = 0; i < n; i++) DECREES.find((d) => d.id === id)?.apply?.(mods);
    }
    this.autoTrain = mods.autoTrain;
    this.autoForge = mods.autoForge;
    this.autoArmy = mods.autoArmy;
    this.tc.hp = this.tc.maxHp = TC.hp * mods.tcHp;
    this.stock.food += mods.startStock;
    this.stock.wood += mods.startStock;
    for (let i = 0; i < mods.startCamps; i++) this.sites[i].camp = this.newCamp();
    // The first villagers alternate between food and wood.
    for (let i = 0; i < mods.startVillagers; i++) this.addVillager(i % 2);
    for (let i = 0; i < mods.startSoldiers; i++) this.addTroop('soldier');
    for (const kind of march?.troops ?? []) this.addTroop(kind);
    if (mods.king > 0) this.addTroop('king');
    this.next = this.planWave(1, WAVES.first);
    this.events = [];
    this.choosing = mods.headStart;
    this.decreesDue = mods.startDecrees;
    this.offerDecrees();
  }

  get place(): LandDef { return LANDS[this.land]; }
  /** The six sites of this land, with their positions and names. */
  get map(): SiteDef[] { return PLACES[this.land].sites; }

  /** What goes to the next land: all the decrees, and the best of each kind of troop in turns. */
  marchAway(): March {
    const troops: TroopKind[] = [], left = { soldier: this.count('soldier'), archer: this.count('archer'), rider: this.count('rider') };
    while (troops.length < this.mods.marchTroops && TROOP_KINDS.some((k) => left[k] > 0)) {
      for (const k of TROOP_KINDS) if (left[k] > 0 && troops.length < this.mods.marchTroops) { troops.push(k); left[k]--; }
    }
    return { decrees: { ...this.decrees }, troops };
  }

  /** The whole run as text. The browser of a phone can close the page at any moment. */
  save(): string { return JSON.stringify({ v: SAVED_RUN, run: { ...this, events: [] } }); }

  /** Returns null when the text is not a run that this build can continue. */
  static load(text: string): Game | null {
    try {
      const { v, run } = JSON.parse(text) as { v: number; run: Game };
      if (v !== SAVED_RUN || run.over || !LANDS[run.land] || !sameShape(new Game(baseMods(), { bestWave: 0, bestAge: 0 }, 1), run)) return null;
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
    const { cost, costGrowth } = TROOPS[kind], k = this.mods.troopCost * (kind === 'rider' && this.place.horses ? 0.6 : 1) * costGrowth ** this.count(kind);
    return Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.round(n * k)]));
  }

  /** How many troops one order trains, and their price. A rich town trains a squad at a time, and never for more than a part of its stock. */
  batch(kind: TroopKind): { count: number; cost: Cost } {
    const cost = this.troopCost(kind), { costGrowth } = TROOPS[kind];
    for (const count of [10, 5]) {
      const k = (costGrowth ** count - 1) / (costGrowth - 1);
      const all: Cost = Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.round(n * k)]));
      if (RESOURCES.every((r) => (all[r] ?? 0) <= this.stock[r] * BATCH)) return { count, cost: all };
    }
    return { count: 1, cost };
  }

  trainBatch(kind: TroopKind): boolean {
    const { count, cost } = this.batch(kind);
    if (!this.unlocked(kind) || !this.pay(cost)) return false;
    for (let i = 0; i < count; i++) this.addTroop(kind);
    return true;
  }

  get toolsCost(): Cost { return { gold: Math.round(TOOLS.gold * TOOLS.growth ** this.tools) }; }
  get forgeCost(): Cost { return { gold: Math.round(FORGE.gold * FORGE.growth ** this.forge) }; }
  get ageCost(): Cost | null { return AGES[this.age] ? this.big(AGES[this.age].cost) : null; }
  /** The price of the next stage of the Wonder. It is null when nothing is left to pay, or before the last age. */
  get wonderCost(): Cost | null {
    const { stage, left } = this.wonder;
    if (this.age < WONDER.age || left > 0 || stage >= STAGES.length) return null;
    return this.big(WONDER.cost, this.mods.wonderCost * WONDER.growth ** stage);
  }
  private big(cost: Cost, k = 1): Cost {
    return Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.round(n * k * this.mods.bigCost)]));
  }

  campCost(site: number): Cost { return { wood: this.map[site].campCost }; }

  towerCost(site: number): Cost | null {
    const level = this.sites[site].tower?.level ?? 0;
    return level >= TOWER.maxLevel ? null : { wood: Math.round(this.mods.towerCost * TOWER.cost * TOWER.costGrowth ** level) };
  }

  canPay(cost: Cost | null): cost is Cost {
    return cost !== null && RESOURCES.every((r) => this.stock[r] >= (cost[r] ?? 0));
  }

  slots(site: number): number { return this.map[site].slots + this.age * 2; }
  workers(site: number): number { return this.villagers.reduce((n, v) => n + (v.site === site ? 1 : 0), 0); }
  count(kind: FighterKind): number { return this.troops.reduce((n, t) => n + (t.kind === kind ? 1 : 0), 0); }
  squadSize(banner: number): number { return this.troops.reduce((n, t) => n + (t.squad === banner ? 1 : 0), 0); }
  unlocked(kind: TroopKind): boolean { return this.age >= this.ageOf(kind); }
  /** The age that brings this troop. The steppe brings the riders earlier. */
  ageOf(kind: TroopKind): number { return TROOPS[kind].age - (kind === 'rider' && this.place.horses ? 1 : 0); }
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

  /** Pays the next stage of the Wonder. The horde sees the works and answers. */
  buildWonder(): boolean {
    if (this.stopped || !this.pay(this.wonderCost)) return false;
    this.wonder.left = WONDER.time;
    this.events.push({ type: 'wonder', stage: this.wonder.stage + 1, what: 'start', legacy: 0 });
    if (this.wonder.stage < STAGES.length - 1 && !this.final) this.answer();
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
    this.tc.maxHp *= CASTLE_AGE;
    this.tc.hp = this.tc.maxHp;
    this.freeSoldierIn = this.mods.freeSoldierEvery;
    for (const t of this.troops) { t.maxHp *= TROOP_AGE; t.hp = t.maxHp; }
    this.banners.push({ ...BANNER_HOME[this.banners.length] });
    this.balanceSquads();
    if (this.age > this.records.bestAge) {
      this.records.bestAge = this.age;
      this.legacy += Math.round(age.bonus * this.mods.legacy);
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
    const offer = this.drawDecrees(this.offer);
    // Late in a campaign there can be no other decree.
    if (offer.length === 0) return false;
    this.mods.rerolls--;
    this.offer = offer;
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
      this.map.forEach((_, i) => {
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
    this.events.push({ type: 'built', ...PLACES[this.land].camps[site] });
    return true;
  }

  buildTower(site: number): boolean {
    if (!this.pay(this.towerCost(site))) return false;
    const level = (this.sites[site].tower?.level ?? 0) + 1;
    const hp = TOWER.hp * this.mods.buildingHp * 1.6 ** (level - 1);
    this.sites[site].tower = { hp, maxHp: hp, level, timer: 0, safe: 0 };
    this.events.push({ type: 'built', ...PLACES[this.land].towers[site] });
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
    return this.banners.reduce((n, b, i) => n + (dist(b, this.map[site]) < COVER ? this.squadSize(i) : 0), 0);
  }

  toggleBell(): void {
    this.bell = !this.bell;
    this.events.push({ type: 'bell' });
  }

  get callBonus(): number { return Math.round(this.next.eta * (0.4 + this.next.n * 0.15)); }

  /** With two raids on the map, the player has to finish one before the next call. */
  get canCall(): boolean {
    return !this.over && !this.stopped && !this.final && this.next.eta > 0 && Object.values(this.waveLeft).filter((n) => n > 0).length < 2;
  }

  /** The raid that the player faces: the oldest one on the map, or the next one. */
  get raid(): number { return Math.min(this.next.n, ...this.enemies.filter((e) => e.wave > 0).map((e) => e.wave)); }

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
    const helps = this.troops.some((t) => inRally(p, t)) || this.map.some((s, i) => inRally(p, s) && this.working(i));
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
    this.kingAt = { x, y };
    this.events.push({ type: 'rally', x, y });
    return 'rally';
  }

  private workSpeed(site: number): number {
    return (this.rallied(this.map[site]) ? RALLY.work : 1) * (this.frenzy > 0 ? 2.5 : 1) * (this.storm > 0 ? STORM.work : 1);
  }

  /** What one villager brings per second from a site, with a camp or without it. */
  yieldOf(site: number, camp: boolean): number {
    const s = this.map[site];
    const to = camp ? PLACES[this.land].camps[site] : TC, stop = camp ? CAMP_STOP : TC_STOP, sides = 8;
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
    const s = this.map[site], m = this.mods;
    return s.carry * VILLAGER.carry * m.carry * (1 + TOOLS.bonus * this.tools) * (camp ? m.campYield : 1) * m[`${s.resource}Yield`] * (s.rich ? m.farYield : m.nearYield);
  }

  // ---- The clock ----

  step(dt = STEP): void {
    if (this.over || this.stopped) return;
    this.time += dt;
    this.frenzy = Math.max(0, this.frenzy - dt);
    for (const r of RESOURCES) this.income[r] *= Math.exp(-dt / 8);

    this.stepWaves(dt);
    this.stepWonder(dt);
    this.stepWeather(dt);
    this.stepCaravan(dt);
    this.stepChest(dt);
    if (this.autoTrain && this.villagers.length < 60) this.trainVillager();
    this.stepStewards();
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
    if (this.mods.king > 0 && this.kingIn === 0 && this.troops.some((t) => t.kind === 'king' && t.hp <= 0)) this.kingIn = KING.away;
    if (this.kingIn > 0 && (this.kingIn = remaining(this.kingIn, dt)) === 0) this.addTroop('king');
    this.troops = this.troops.filter((s) => s.hp > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.rally.left = remaining(this.rally.left, dt);
    this.rally.cooldown = remaining(this.rally.cooldown, dt);
    if (this.tc.hp <= 0) this.fall();
  }

  private stepWaves(dt: number): void {
    this.next.eta -= dt;
    if (this.final) return;
    if (this.next.eta > 0) return;
    const { n, kind, groups } = this.next;
    if (kind === 'boss') { this.callBoss(groups); return; }
    this.waveLeft[n] = this.enter(groups, n);
    this.events.push({ type: 'wave', n });
    this.next = this.planWave(n + 1, WAVES.interval * this.place.pace);
  }

  /** Puts the groups on the map and returns how many enemies they have. A raid that does not count has the wave 0. */
  private enter(groups: WaveGroup[], wave: number): number {
    let total = 0;
    for (const g of groups) {
      for (const [kind, count] of Object.entries(g.units) as [EnemyKind, number][]) {
        for (let i = 0; i < count; i++) this.addEnemy(kind, g, wave);
        total += count;
      }
    }
    return total;
  }

  private stepWonder(dt: number): void {
    const w = this.wonder;
    if (w.left > 0 && (w.left = remaining(w.left, dt)) === 0) {
      this.change(STAGES[w.stage].apply);
      const legacy = Math.round(STAGES[w.stage].legacy * this.mods.legacy);
      this.legacy += legacy;
      w.stage++;
      this.events.push({ type: 'wonder', stage: w.stage, what: 'done', legacy });
      if (w.stage === STAGES.length && !this.final) this.callBoss(this.bossGroups());
    }
    if (this.mods.tcRegen > 0) this.tc.hp = Math.min(this.tc.maxHp, this.tc.hp + this.tc.maxHp * this.mods.tcRegen * dt);
    if (!this.mods.ballista) return;
    this.boltIn -= dt;
    if (this.boltIn > 0 || this.enemies.length === 0) return;
    this.boltIn = WONDER.bolt.period;
    const e = this.enemies.reduce((a, b) => (b.hp > a.hp ? b : a));
    this.events.push({ type: 'bolt', x: WONDER_AT.x, y: WONDER_AT.y - 60, tx: e.x, ty: e.y });
    this.hurtEnemy(e, e.maxHp * (ENEMY[e.kind].boss ? WONDER.bolt.boss : WONDER.bolt.part));
  }

  /** The horde sees the works and sends an extra raid to the castle. */
  private answer(): void {
    const n = Math.max(1, this.next.n - 1), { elites } = this.place;
    const size = Math.round((4 + n * 1.2) * WONDER.answer * this.place.horde);
    const groups = [0, 1].map((i): WaveGroup => {
      const units = { ...NOBODY, raider: size, ram: i === 0 ? 1 + Math.floor(n / 6) : 0 };
      if (elites.length > 0) units[elites[(i + this.wonder.stage) % elites.length]] = Math.ceil(size / 4);
      else units.outrider = Math.ceil(size / 3);
      return { target: -1, ...this.entry(-1), units };
    });
    this.enter(groups, 0);
    this.events.push({ type: 'answer' });
  }

  /** Seconds since the boss came. */
  get battle(): number { return this.final ? Math.max(0, -this.next.eta) : 0; }
  private get fury(): number { return 1 + this.battle / BOSS_FURY; }

  private bossGroups(n = this.next.n): WaveGroup[] {
    return [0, 1].map((i) => ({
      target: -1, ...this.entry(-1), units: { ...NOBODY, raider: Math.round((3 + n * 0.8) * this.place.horde), ram: 1, [this.place.boss]: i === 0 ? 1 : 0 },
    }));
  }

  private callBoss(groups: WaveGroup[]): void {
    this.final = true;
    this.next.eta = 0;
    this.enter(groups, 0);
    this.events.push({ type: 'boss', x: groups[0].x, y: groups[0].y, who: this.place.boss });
  }

  private stepWeather(dt: number): void {
    if (!this.place.storms) return;
    if (this.storm > 0) {
      if ((this.storm = remaining(this.storm, dt)) === 0) this.events.push({ type: 'storm', on: false });
      return;
    }
    this.stormIn -= dt;
    if (this.stormIn > 0) return;
    this.stormIn = STORM.every;
    this.storm = STORM.time;
    this.events.push({ type: 'storm', on: true });
  }

  /** The storm slows everybody who walks. */
  private get pace(): number { return this.storm > 0 ? STORM.slow : 1; }

  private stepCaravan(dt: number): void {
    const { tribute, tributeRate } = this.mods;
    if (RESOURCES.every((r) => tribute[r] === 0)) return;
    this.caravanIn -= dt;
    if (this.caravanIn > 0) return;
    this.caravanIn = CARAVAN.every;
    const goods = { food: 0, wood: 0, gold: 0 };
    for (const r of RESOURCES) this.stock[r] += goods[r] = Math.round(tribute[r] * tributeRate);
    this.events.push({ type: 'caravan', goods });
  }

  /** The helpers buy only what is cheap for the player, so they never eat the savings. */
  private stepStewards(): void {
    const cheap = (cost: Cost) => RESOURCES.every((r) => (cost[r] ?? 0) * 5 <= this.stock[r]);
    if (this.autoForge) {
      if (cheap(this.toolsCost)) this.buyTools();
      if (cheap(this.forgeCost)) this.buyForge();
    }
    if (!this.autoArmy) return;
    const kind = TROOP_KINDS.filter((k) => this.unlocked(k)).reduce((a, b) => (this.count(b) < this.count(a) ? b : a));
    if (cheap(this.troopCost(kind))) this.trainTroop(kind);
  }

  private planWave(n: number, eta: number): Wave {
    if (n >= LAST_RAID) return { n, kind: 'boss', eta, groups: this.bossGroups(n) };
    const kind = this.waveKind(n), { horde, elites, passes } = this.place;
    const size: Record<WaveKind, number> = { raid: 2 + (n - 1) * 1.7, siege: n * 0.8, mixed: 1 + n * 1.2, cavalry: n * 0.4, elite: n * 0.7, warlord: 1 + n * 1.1, boss: 0 };
    const units: Record<EnemyKind, number> = { ...NOBODY, raider: size[kind] };
    if (kind === 'siege') units.ram = 1 + Math.floor((n - 1) / 3);
    if (kind === 'mixed') units.ram = 1 + Math.floor(n / 6);
    if (kind === 'cavalry') units.outrider = 2 + n * 1.1;
    if (kind === 'elite') units[elites[Math.floor(this.rng() * elites.length)]] = 1 + n * 0.5;
    if (kind === 'warlord') units.warlord = Math.min(4, n / 5);
    // A late raid of a hard land still fits on the map, and it does not slow a phone.
    const total = Object.values(units).reduce((a, b) => a + b, 0) * horde, k = horde * Math.min(1, WAVES.largest / total);
    for (const it of Object.keys(units) as EnemyKind[]) if (it !== 'warlord' && it !== 'ram' && units[it] > 0) units[it] = Math.max(1, Math.round(units[it] * k));
    const count = Math.min(n < 4 ? 1 : n < 9 ? 2 : 3, passes?.length ?? 3);
    const groups: WaveGroup[] = [];
    for (let i = 0; i < count; i++) {
      const target = this.pickTarget(groups.map((g) => g.target));
      const share = Object.fromEntries(Object.entries(units).map(([k, total]) => [k, Math.floor(total / count) + (i < total % count ? 1 : 0)])) as Record<EnemyKind, number>;
      groups.push({ target, ...this.entry(target), units: share });
    }
    return { n, kind, eta, groups: groups.filter((g) => Object.values(g.units).some((it) => it > 0)) };
  }

  private waveKind(n: number): WaveKind {
    if (n === 1) return 'raid';
    if (isWarlordWave(n)) return 'warlord';
    const { cavalry, elites } = this.place, roll = this.rng();
    if (n >= 3 && roll < cavalry) return 'cavalry';
    if (n >= 3 && elites.length > 0 && roll < cavalry + 0.3) return 'elite';
    if (n >= 6 && roll > 0.72) return 'mixed';
    return this.rng() < 0.55 ? 'raid' : 'siege';
  }

  /** Raids go where the wealth is. A rich site draws twice the attention. */
  private pickTarget(taken: number[]): number {
    const weights = this.map.map((s, i) =>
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
    const { passes } = this.place;
    // A site takes the pass of its side.
    if (passes) return { ...(target < 0 ? passes[Math.floor(this.rng() * passes.length)] : passes[this.map[target].x < TC.x ? 0 : 1]) };
    const angle = target < 0
      ? this.rng() * Math.PI * 2
      : Math.atan2(this.map[target].y - TC.y, this.map[target].x - TC.x) + (this.rng() - 0.5) * 0.5;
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
    const waiting = this.mods.autoBell && v.hidden && v.site >= 0 && nearest(this.map[v.site], this.enemies, 170) !== null;
    if (this.bell || v.site < 0 || threatened || waiting) {
      if (v.hidden) return;
      const run = v.site < 0 && !this.bell ? 1 : 1.5;
      if (moveTo(v, TC, VILLAGER.speed * this.mods.villagerSpeed * this.pace * run * dt, 30)) {
        this.deliver(v);
        v.hidden = this.bell || threatened;
      }
      return;
    }
    v.hidden = false;

    const site = this.map[v.site];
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
    } else if (moveTo(v, camp ? PLACES[this.land].camps[v.site] : TC, step, camp ? CAMP_STOP : TC_STOP)) {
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
    this.breach = Math.min(CASTLE_HIT, this.breach + CASTLE_LOSS * this.fury * dt);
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
      const at = PLACES[this.land].towers[i];
      const e = nearest(at, this.enemies, TOWER.range);
      if (!e) return;
      s.tower.timer = TOWER.period;
      this.shoot({ x: at.x, y: at.y - 20 }, e, TOWER.damage * TOWER.damageGrowth ** (s.tower.level - 1) * this.mods.towerDamage);
    });
  }

  private shoot(from: Point, e: Enemy, damage: number): void {
    this.events.push({ type: 'arrow', x: from.x, y: from.y, tx: e.x, ty: e.y });
    const hurt = (it: Enemy, k: number) => this.hurtEnemy(it, k * damage * (1 + FORGE.bonus * this.forge) * (ENEMY[it.kind].siege ? ARROW_VS_RAM : 1));
    if (this.mods.arrowSplash > 0) for (const it of this.enemies) if (it !== e && dist(it, e) < 50) hurt(it, this.mods.arrowSplash);
    hurt(e, 1);
  }

  /** `place` is the position of the troop in its squad. */
  private stepTroop(t: Troop, place: number, dt: number): void {
    t.timer -= dt;
    t.hit = Math.max(0, t.hit - dt);
    const def = FIGHTERS[t.kind], rides = t.squad < 0, king = t.kind === 'king';
    const post = king ? this.kingAt : rides ? { x: TC.x, y: TC.y + 70 } : this.banners[t.squad];
    // Riders need no orders: they go to any place that is under attack.
    const threat = (e: Enemy) => within(e, rides && !king ? this.placeOf(e.target) : post, BANNER_RANGE) || within(e, t, 80);
    // Soldiers are the answer to the rams, so they go for them first.
    const e = (t.kind === 'soldier' ? nearest(t, this.enemies, Infinity, (it) => ENEMY[it.kind].siege === true && threat(it)) : null)
      ?? nearest(t, this.enemies, Infinity, threat)
      // A squad with nothing to do does not watch how the castle falls.
      ?? nearest(t, this.enemies, Infinity, (it) => it.target < 0 && within(it, TC, CASTLE_ALARM));
    const step = def.speed * this.pace * dt;
    if (!e) {
      const n = rides ? t.id : place, ring = rides ? 4 : Math.floor(Math.sqrt(n)), angle = n * 2.4;
      if (king) moveTo(t, post, step, 6);
      else moveTo(t, { x: post.x + Math.cos(angle) * (14 + ring * 11), y: post.y + Math.sin(angle) * (10 + ring * 8) }, step);
      t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.06 * dt);
      return;
    }
    const m = this.mods, range = def.range * (t.kind === 'archer' ? m.archerRange : 1);
    if (!moveTo(t, e, step, range + (e.kind === 'raider' ? 0 : 14)) || t.timer > 0) return;
    t.timer = def.period / (this.frenzy > 0 ? 1.8 : 1);
    if (t.kind === 'archer') this.events.push({ type: 'arrow', x: t.x, y: t.y - 14, tx: e.x, ty: e.y });
    const bonus = (this.rallied(t) ? 1 + m.rallyBonus : 1) * (t.kind === 'archer' ? m.archerDamage : t.kind === 'rider' ? m.riderDamage : king ? m.king : 1);
    const damage = bonus * def.damage * TROOP_AGE ** this.age * this.mods.troopDamage * (1 + FORGE.bonus * this.forge);
    const area = def.splash ?? (this.mods.splash ? 45 : 0);
    const targets = area > 0 ? this.enemies.filter((it) => it.hp > 0 && dist(it, e) < area) : [e];
    for (const it of targets) {
      this.hurtEnemy(it, damage * (ENEMY[it.kind].siege ? def.vsRam : 1));
      if (it.hp <= 0 && t.hp > 0) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * m.healOnKill);
    }
  }

  private placeOf(target: number): Point { return target < 0 ? TC : this.map[target]; }

  /** What the troops around a ram leave of its speed. */
  private held(e: Enemy): number {
    let n = 0;
    for (const t of this.troops) if (t.hp > 0 && within(t, e, RAM_HOLD.radius)) n++;
    return Math.max(RAM_HOLD.least, 1 - RAM_HOLD.each * n);
  }

  private stepEnemy(e: Enemy, dt: number): void {
    if (e.hp <= 0) return;
    const def = ENEMY[e.kind], pace = this.pace * (def.siege ? this.held(e) : 1);
    e.timer -= def.siege ? dt * pace : dt;
    e.hit = Math.max(0, e.hit - dt);
    const attack = (at: Point, stop: number): boolean => {
      if (!moveTo(e, at, def.speed * pace * dt, stop) || e.timer > 0) return false;
      e.timer = def.period;
      return true;
    };

    // Rams ignore people. The others fight whoever blocks them.
    if (!def.siege) {
      const troop = nearest(e, this.troops, def.range + 14);
      if (troop) {
        if (!attack(troop, def.range)) return;
        if (def.range > 60) this.events.push({ type: 'arrow', x: e.x, y: e.y - 14, tx: troop.x, ty: troop.y });
        const { splash } = def;
        for (const it of splash ? this.troops.filter((it) => it.hp > 0 && within(it, troop, splash)) : [troop]) this.hurtUnit(it, e.damage * (def.boss ? this.fury : 1), it.kind);
        // At the walls, new troops one by one do not keep a boss away from the castle.
        if (def.boss && within(e, TC, BOSS_REACH)) this.hurtCastle(e.damage);
        return;
      }
      // A boss came for the castle. Villagers do not distract him.
      const prey = def.boss ? null : (e.target >= 0 ? nearest(this.map[e.target], this.villagers, 80, visible) : null) ?? nearest(e, this.villagers, 70, visible);
      if (prey && (e.target < 0 || dist(e, this.map[e.target]) < 170)) {
        if (attack(prey, def.range)) this.hurtUnit(prey, e.damage, 'villager');
        return;
      }
    }
    if (e.target >= 0) {
      const s = this.sites[e.target];
      const part = s.tower && (def.siege || !s.camp) ? 'tower' : s.camp ? 'camp' : null;
      if (!part) {
        // The site has nothing left to break, so the group turns to the town center.
        if (moveTo(e, this.map[e.target], def.speed * pace * dt, 50)) e.target = -1;
        return;
      }
      const at = PLACES[this.land][part === 'tower' ? 'towers' : 'camps'][e.target];
      if (!attack(at, def.range)) return;
      const b = s[part]!;
      b.hp -= e.damage;
      b.safe = 0;
      this.events.push({ type: 'hit', ...at, amount: e.damage });
      if (b.hp <= 0) { s[part] = null; this.events.push({ type: 'destroyed', ...at }); }
      return;
    }
    if (attack(TC, def.range + 26)) this.hurtCastle(e.damage);
  }

  private hurtCastle(damage: number): void {
    const part = Math.min(damage / this.tc.maxHp, this.breach);
    this.breach -= part;
    this.tc.hp -= part * this.tc.maxHp;
    this.tcHits++;
    this.events.push({ type: 'tcHit' });
  }

  private hurtUnit(u: Villager | Troop, damage: number, who: FighterKind | 'villager'): void {
    u.hp -= damage;
    if ('hit' in u) u.hit = 0.12;
    if (u.hp <= 0) this.events.push({ type: 'death', x: u.x, y: u.y, who });
  }

  private hurtEnemy(e: Enemy, damage: number): void {
    if (e.hp <= 0) return;
    const { boss } = ENEMY[e.kind];
    e.hp -= boss ? damage * this.fury : damage;
    e.hit = 0.12;
    if (boss && e.hp > 0 && e.calls < BOSS_CALLS.length && e.hp < e.maxHp * BOSS_CALLS[e.calls]) this.bossCalls(e);
    if (e.hp > 0) return;
    if (e.lives > 1) {
      e.lives--;
      e.calls = 0;
      e.hp = e.maxHp *= 0.7;
      this.events.push({ type: 'bossRises', x: e.x, y: e.y, who: e.kind });
      return;
    }
    this.kills++;
    const gold = Math.round(ENEMY[e.kind].gold * this.mods.bounty * (1 + e.wave * 0.12));
    this.stock.gold += gold;
    this.events.push({ type: 'death', x: e.x, y: e.y, who: e.kind }, { type: 'loot', x: e.x, y: e.y, amount: gold, resource: 'gold' });
    if (boss) this.conquer();
    else if (e.wave > 0 && --this.waveLeft[e.wave] === 0) this.clearWave(e.wave);
  }

  private bossCalls(e: Enemy): void {
    const { elites, horde } = this.place, kind = elites[e.calls % elites.length] ?? 'outrider';
    e.calls++;
    this.enter([{ target: -1, ...this.entry(-1), units: { ...NOBODY, [kind]: Math.round((4 + this.next.n * 0.4) * horde) } }], 0);
    this.events.push({ type: 'bossCalls', x: e.x, y: e.y, who: e.kind });
  }

  /** The boss fell, so the land belongs to the player. */
  private conquer(): void {
    if (this.over) return;
    this.legacy += Math.round(CONQUEST * this.mods.legacy);
    this.end('victory');
  }

  /** Later waves pay more than their time costs, so losing early on purpose does not pay. */
  private clearWave(n: number): void {
    let legacy = Math.round((n + RAID_LEGACY.base) * this.mods.legacy);
    const before = this.cleared;
    // A raid counts for the record only after all the ones before it.
    while (this.waveLeft[this.cleared + 1] === 0) this.cleared++;
    for (let k = before + 1; k <= this.cleared; k++) {
      if (k > this.records.bestWave) { this.records.bestWave = k; legacy += Math.round(k * RAID_LEGACY.record * this.mods.legacy); }
      if (isDecreeWave(k)) this.decreesDue++;
    }
    this.legacy += legacy;
    this.events.push({ type: 'cleared', n, legacy });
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
      for (const e of this.enemies) if (dist(e, TC) < 260) this.hurtEnemy(e, ENEMY[e.kind].boss ? e.maxHp * 0.1 : e.maxHp);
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
    return hasRoom(this.gatherSite) ? this.gatherSite : this.map.findIndex((s, i) => !s.rich && hasRoom(i));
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

  private addTroop(kind: FighterKind): void {
    const hp = FIGHTERS[kind].hp * (kind === 'king' ? this.mods.king : 1) * this.mods.troopHp * TROOP_AGE ** this.age;
    const squad = kind === 'rider' || kind === 'king' ? -1 : this.banners.reduce((least, _, i) => (this.squadSize(i) < this.squadSize(least) ? i : least), 0);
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
    const level = Math.max(1, wave || this.next.n - 1), hp = def.hp * this.mods.enemyHp * waveHp(level);
    this.enemies.push({
      id: this.ids++, kind, x: at.x + (this.rng() - 0.5) * 70, y: at.y + (this.rng() - 0.5) * 70, hp, maxHp: hp,
      damage: def.damage * this.mods.enemyDamage * WAVES.damageGrowth ** (level - 1), target: def.boss ? -1 : at.target, wave, timer: 0, hit: 0, calls: 0, lives: def.lives ?? 1,
    });
  }
}
