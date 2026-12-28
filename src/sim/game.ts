import {
  AGES, baseMods, ARROW_VS_RAM, BANNER_RANGE, BATCH, BOSS_CALLS, BOSS_FURY, BOSS_SKILL, BOSS_SKILLS, CAMP, CARAVAN, CASTLE_AGE, CASTLE_HIT, CASTLE_LOSS, CONQUEST, DECREES, ENEMY, FIGHTERS, FORGE, GIFT, GLORY, isDecreeWave, isWarlordWave, KING, LANDS, LAST_RAID, MAP, OBEY, RAID_LEGACY, RAM_HOLD, RALLY, RARITY, RESOURCES, SKILL, STAGES, STORM, TC, TOOLS, TOWER, TROOP_AGE, TROOP_KINDS, TROOPS, UNION_PULL, UNIONS, unionsOf, VILLAGER, WALL, waveHp, WAVES, WONDER,
  type BossSkill, type Cost, type Decree, type EnemyKind, type FighterKind, type Gift, type LandDef, type Mods, type Resource, type SiteDef, type TroopKind, type Union, type WaveKind,
} from './data.ts';
import { random, RNG_STEP } from './rng.ts';
import { Paths, type Point } from './terrain.ts';

export type { Point };

export const STEP = 1 / 60;

export interface Villager extends Point {
  id: number; hp: number; site: number; carry: number; resource: Resource;
  phase: 'go' | 'gather' | 'return'; timer: number; hidden: boolean; angle: number;
}
/** `squad` is the banner that the troop follows. Riders and the king have none (-1). */
export interface Troop extends Point { id: number; kind: FighterKind; squad: number; hp: number; maxHp: number; timer: number; hit: number;
  /** An immortal troop rises only once. */
  risen?: true;
}
export interface Enemy extends Point {
  id: number; kind: EnemyKind; hp: number; maxHp: number; damage: number; target: number; wave: number; timer: number; hit: number;
  /** How many times a boss called for help, and how many times it can still rise. */
  calls: number; lives: number;
  /** Seconds that it cannot move or fight. */
  stun: number;
  /** Seconds until the next great attack of a boss, and how many he made. */
  skillIn: number; skills: number;
}
/** Red ground, from one point to the other. A circle has the same point twice. */
export interface Zone extends Point { tx: number; ty: number; r: number }
/** The great attack that the boss prepares now. */
export interface Strike { skill: BossSkill; zones: Zone[]; left: number; total: number }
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
  | { type: 'bossAims' | 'bossBroken'; x: number; y: number; who: EnemyKind; skill: BossSkill }
  /** The attack lands. The boss goes from the first point to the second one. */
  | { type: 'bossStrikes'; x: number; y: number; tx: number; ty: number; skill: BossSkill; zones: Zone[]; harmed: number }
  | { type: 'risen'; x: number; y: number }
  | { type: 'union'; id: string }
  /** `n` is the glory now. Zero after a glory that is lost. */
  | { type: 'glory'; n: number }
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
export function inZone(p: Point, { x, y, tx, ty, r }: Zone): boolean {
  const dx = tx - x, dy = ty - y, k = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy || 1)));
  return (p.x - x - dx * k) ** 2 + (p.y - y - dy * k) ** 2 < r * r;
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
export interface Places { town: Point; wonder: Point; sites: SiteDef[]; camps: Point[]; towers: Point[]; paths: Paths }
/** One entry for each land, in the order of LANDS. */
export const PLACES: Places[] = LANDS.map(({ town, terrain, sites }) => ({
  town, sites,
  wonder: { x: town.x, y: town.y - 182 },
  paths: new Paths(terrain),
  // The camp stands on the side of the town center.
  camps: sites.map((s) => {
    const d = dist(s, town);
    return { x: s.x + ((town.x - s.x) / d) * 50, y: s.y + ((town.y - s.y) / d) * 50 };
  }),
  // The tower stands on the outer side, and never below the site, where its panel is.
  towers: sites.map((s) => ({ x: s.x + (s.x < town.x ? -62 : 62), y: s.y - 4 })),
}));
/** How near a villager comes to the camp or to the town to deliver. */
const CAMP_STOP = 12, TC_STOP = 34;
/** The place where a villager works, on an ellipse around the centre of the site. */
const workSpot = (site: Point, angle: number): Point => ({ x: site.x + Math.cos(angle) * 26, y: site.y + Math.sin(angle) * 20 });
/** The walks from the sides of a site to its camp or to the castle. The ground never changes, so each one is measured once. */
const trips = new Map<string, number[]>();
function tripsOf(land: number, site: number, camp: boolean): number[] {
  const key = `${land},${site},${camp}`, known = trips.get(key);
  if (known) return known;
  const { paths, camps, sites, town } = PLACES[land], sides = 8;
  const all = Array.from({ length: sides }, (_, i) => Math.max(0, paths.length(workSpot(sites[site], (i / sides) * Math.PI * 2), camp ? camps[site] : town) - (camp ? CAMP_STOP : TC_STOP)));
  trips.set(key, all);
  return all;
}
/** An enemy this near to the castle calls the squads that have nothing to do. */
const CASTLE_ALARM = 270;
/** A boss this near to the castle hits it with every blow. */
const BOSS_REACH = 80;
const NOBODY = Object.fromEntries(Object.keys(ENEMY).map((kind) => [kind, 0])) as Record<EnemyKind, number>;
/** A banner this near to a place defends it. */
const COVER = 150;
/** Where a new banner waits, beside the town center. */
const BANNER_HOME = [[0, 85], [-75, 80], [75, 80], [0, -120]];

/** The build that wrote a saved run. A change in the shape of Game needs a new number. */
export const SAVED_RUN = 3;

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
  banners: Point[] = [];
  /** Seconds since each banner moved for the last time. */
  held: number[] = [];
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
  /** The unions that the decrees complete. */
  unions: string[] = [];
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
  /** How many great attacks the player broke. */
  breaks = 0;
  /** Raids in a row with no harm to the town. */
  glory = 0;
  strike: Strike | null = null;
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
  private kingAt: Point;
  private waveLeft: Record<number, number> = {};
  /** The glory that each raid on the map can still give. */
  private clean: Record<number, number> = {};
  private daring = false;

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
    for (const u of this.newUnions()) { u.apply(mods); this.unions.push(u.id); }
    this.autoTrain = mods.autoTrain;
    this.autoForge = mods.autoForge;
    this.autoArmy = mods.autoArmy;
    this.addBanner();
    this.kingAt = { x: this.town.x, y: this.town.y + 70 };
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
  /** Where the castle stands. */
  get town(): Point { return PLACES[this.land].town; }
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
    this.addBanner();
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
    for (const u of this.newUnions()) {
      this.change(u.apply);
      this.unions.push(u.id);
      this.events.push({ type: 'union', id: u.id });
    }
    this.offerDecrees();
    return true;
  }

  private newUnions(): Union[] { return UNIONS.filter((u) => !this.unions.includes(u.id) && u.pair.every((id) => this.decrees[id] > 0)); }
  /** The union that this decree completes now, if there is one. */
  completes(id: string): Union | undefined { return unionsOf(id).find((u) => !this.decrees[id] && u.pair.every((it) => it === id || this.decrees[it] > 0)); }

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
    const weight = (d: Decree) => RARITY[d.rarity].weight * (this.completes(d.id) ? UNION_PULL : 1);
    const pool = DECREES.filter((d) => free(d) && !except.includes(d.id) && (!about || d.about === about)), drawn: string[] = [];
    while (drawn.length < count && pool.length > 0) {
      let roll = this.rng() * pool.reduce((sum, d) => sum + weight(d), 0);
      const at = pool.findIndex((d) => (roll -= weight(d)) <= 0);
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
    const to = { x: Math.min(MAP.w - 20, Math.max(20, p.x)), y: Math.min(MAP.h - 20, Math.max(20, p.y)) };
    // A small correction does not break the wall of shields.
    if (dist(this.banners[i], to) > 30) this.held[i] = 0;
    this.banners[i] = to;
  }

  /** The squad stands around its banner, and the soldiers lift their shields. */
  walled(i: number): boolean { return this.held[i] >= WALL.after; }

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

  /** How many troops of a banner beside the site are there, and how many still walk to it. */
  guards(site: number): { ready: number; coming: number } {
    const at = this.map[site], near = this.banners.map((b) => dist(b, at) < COVER);
    let ready = 0, coming = 0;
    for (const t of this.troops) if (near[t.squad]) { if (within(t, this.banners[t.squad], COVER)) ready++; else coming++; }
    return { ready, coming };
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
    this.daring = this.next.eta >= GLORY.daring;
    this.events.push({ type: 'loot', x: this.town.x, y: this.town.y - 60, amount: gold, resource: 'gold' });
    this.next.eta = 0;
    return true;
  }

  /** What a click on this point would do. The interface shows it before the click. `armed`: the player asked for the Rally, so nothing else takes the click. */
  aim(p: Point, armed = false): Aim | null {
    if (this.over || this.stopped) return null;
    const ready = armed && this.rally.cooldown === 0;
    if (!ready && this.chest && dist(p, this.chest) < 40) return { kind: 'chest' };
    const index = ready ? -1 : this.bannerAt(p);
    if (index >= 0) return { kind: 'banner', index };
    if (this.rally.cooldown > 0 || p.x < 0 || p.y < 0 || p.x > MAP.w || p.y > MAP.h) return null;
    const helps = this.breakable(p) !== null || this.troops.some((t) => inRally(p, t)) || this.map.some((s, i) => inRally(p, s) && this.working(i));
    return helps ? { kind: 'rally', at: p } : null;
  }

  working(site: number): boolean {
    return !this.bell && this.villagers.some((v) => v.site === site && !v.hidden);
  }

  rallied(p: Point): boolean { return this.rally.left > 0 && inRally(this.rally, p); }

  /** The boss who prepares a great attack inside a Rally at this point. */
  breakable(p: Point): Enemy | null { return (this.strike && this.enemies.find((e) => ENEMY[e.kind].boss && inRally(p, e))) || null; }

  click(p: Point, armed = false): 'chest' | 'rally' | null {
    const aim = this.aim(p, armed);
    if (!aim || aim.kind === 'banner') return null;
    if (aim.kind === 'chest') { this.openChest(); return 'chest'; }
    const { x, y } = p;
    this.rally = { x, y, left: this.mods.rallyDuration, cooldown: this.mods.rallyCooldown };
    this.kingAt = { x, y };
    this.events.push({ type: 'rally', x, y });
    const boss = this.breakable(p);
    if (boss) this.breakStrike(boss);
    if (this.mods.warCry > 0) {
      for (const t of this.troops) if (inRally(p, t)) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * this.mods.warCry);
      for (const e of this.enemies) if (!ENEMY[e.kind].boss && inRally(p, e)) e.stun = 2;
    }
    return 'rally';
  }

  private workSpeed(site: number): number {
    return (this.rallied(this.map[site]) ? RALLY.work : 1) * (this.frenzy > 0 ? 2.5 : 1) * (this.storm > 0 ? STORM.work : 1);
  }

  /** What one villager brings per second from a site, with a camp or without it. */
  yieldOf(site: number, camp: boolean): number {
    const all = tripsOf(this.land, site, camp);
    const load = this.load(site, camp), speed = VILLAGER.speed * this.mods.villagerSpeed;
    // Each side of the site has its own path, so this is the mean of the yields and not of the paths.
    const sum = all.reduce((total, path) => total + load / (VILLAGER.gatherTime + (path * 2) / speed), 0);
    return sum / all.length * this.workSpeed(site);
  }

  private load(site: number, camp: boolean): number {
    const s = this.map[site], m = this.mods;
    return s.carry * VILLAGER.carry * m.carry * (1 + TOOLS.bonus * this.tools) * (camp ? m.campYield : 1) * m[`${s.resource}Yield`] * (s.rich ? m.farYield : m.nearYield);
  }

  // ---- The ground ----

  /** The way of a raid from the edge of the map to its target. */
  road(group: WaveGroup): Point[] { return PLACES[this.land].paths.route(group, this.placeOf(group.target)); }

  /** A new banner waits beside the castle. */
  private addBanner(): void {
    const [x, y] = BANNER_HOME[this.banners.length];
    this.banners.push({ x: this.town.x + x, y: this.town.y + y });
    this.held.push(OBEY);
  }

  /** Moves toward the point, around the terrain. Returns true on arrival. */
  private walk(u: Point & { id: number }, to: Point, step: number, stop = 1): boolean {
    if (dist(u, to) <= stop) return true;
    const at = PLACES[this.land].paths.next(u, to);
    if (at === to) return moveTo(u, to, step, stop);
    // On a bridge each unit keeps its own lane.
    moveTo(u, { x: at.x + (u.id % 5 - 2) * 7, y: at.y + (u.id % 3 - 1) * 9 }, step);
    return false;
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
    this.held.forEach((s, i) => { this.held[i] = s + dt; });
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
    this.clean[n] = this.daring ? 2 : 1;
    this.daring = false;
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
    this.events.push({ type: 'bolt', x: PLACES[this.land].wonder.x, y: PLACES[this.land].wonder.y - 60, tx: e.x, ty: e.y });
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
    this.daring = false;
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
      groups.push({ target, ...this.entry(target, groups), units: share });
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

  /** The point of the map edge behind the target, as seen from the town center. In a land with passes, the nearest one that no other group takes. */
  private entry(target: number, groups: Point[] = []): Point {
    const { passes } = this.place;
    if (passes) {
      const free = passes.filter((p) => !groups.some((g) => g.x === p.x && g.y === p.y));
      const { x, y } = target < 0 ? free[Math.floor(this.rng() * free.length)] : nearest(this.map[target], free, Infinity)!;
      return { x, y };
    }
    const angle = target < 0
      ? this.rng() * Math.PI * 2
      : Math.atan2(this.map[target].y - this.town.y, this.map[target].x - this.town.x) + (this.rng() - 0.5) * 0.5;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const k = Math.min(
      dx > 0 ? (MAP.w - this.town.x) / dx : dx < 0 ? -this.town.x / dx : Infinity,
      dy > 0 ? (MAP.h - this.town.y) / dy : dy < 0 ? -this.town.y / dy : Infinity,
    );
    return { x: this.town.x + dx * k, y: this.town.y + dy * k };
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
      if (this.walk(v, this.town, VILLAGER.speed * this.mods.villagerSpeed * this.pace * run * dt, 30)) {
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
      if (this.walk(v, workSpot(site, v.angle), step)) { v.phase = 'gather'; v.timer = VILLAGER.gatherTime; }
    } else if (v.phase === 'gather') {
      v.timer -= dt * boost;
      if (v.timer <= 0) {
        v.carry = this.load(v.site, camp !== null);
        v.resource = site.resource;
        v.phase = 'return';
      }
    } else if (this.walk(v, camp ? PLACES[this.land].camps[v.site] : this.town, step, camp ? CAMP_STOP : TC_STOP)) {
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
      const targets = this.enemies.filter((e) => e.hp > 0 && dist(e, this.town) <= range)
        .sort((a, b) => dist(a, this.town) - dist(b, this.town)).slice(0, this.mods.keep ? 3 : 1);
      if (targets.length > 0) this.tc.timer = TC.period / this.mods.towerRate;
      for (const e of targets) this.shoot({ x: this.town.x, y: this.town.y - 30 }, e, damage);
    }
    this.sites.forEach((s, i) => {
      for (const b of [s.camp, s.tower]) {
        if (!b) continue;
        b.safe += dt;
        if (b.safe > 6) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.08 * dt);
      }
      for (const what of ['tower', 'camp'] as const) {
        const b = s[what];
        if (!b || (what === 'camp' && !this.mods.campArrows) || (b.timer -= dt) > 0) continue;
        const at = PLACES[this.land][`${what}s`][i], e = nearest(at, this.enemies, TOWER.range);
        if (!e) continue;
        b.timer = TOWER.period / this.mods.towerRate;
        this.shoot({ x: at.x, y: at.y - 20 }, e, TOWER.damage * TOWER.damageGrowth ** (b.level - 1) * this.mods.towerDamage);
      }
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
    const post = king ? this.kingAt : rides ? { x: this.town.x, y: this.town.y + 70 } : this.banners[t.squad];
    // Riders need no orders: they go to any place that is under attack.
    const step = def.speed * this.pace * dt;
    // An order comes before the fight, so a squad can leave the red ground.
    if (!rides && this.held[t.squad] < OBEY && !within(t, post, 60)) { this.walk(t, post, step * 1.2); return; }
    const threat = (e: Enemy) => within(e, rides && !king ? this.placeOf(e.target) : post, BANNER_RANGE) || within(e, t, 80);
    // Soldiers are the answer to the rams, so they go for them first.
    const e = (t.kind === 'soldier' ? nearest(t, this.enemies, Infinity, (it) => ENEMY[it.kind].siege === true && threat(it)) : null)
      ?? nearest(t, this.enemies, Infinity, threat)
      // A squad with nothing to do does not watch how the castle falls.
      ?? nearest(t, this.enemies, Infinity, (it) => it.target < 0 && within(it, this.town, CASTLE_ALARM));
    if (!e) {
      const n = rides ? t.id : place, ring = rides ? 4 : Math.floor(Math.sqrt(n)), angle = n * 2.4;
      if (king) this.walk(t, post, step, 6);
      else this.walk(t, { x: post.x + Math.cos(angle) * (14 + ring * 11), y: post.y + Math.sin(angle) * (10 + ring * 8) }, step);
      t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.06 * dt);
      return;
    }
    const m = this.mods, range = def.range * (t.kind === 'archer' ? m.archerRange : 1);
    if (!this.walk(t, e, step, range + (e.kind === 'raider' ? 0 : 14)) || t.timer > 0) return;
    t.timer = def.period / (this.frenzy > 0 ? 1.8 : 1);
    if (t.kind === 'archer') this.events.push({ type: 'arrow', x: t.x, y: t.y - 14, tx: e.x, ty: e.y });
    const bonus = (this.rallied(t) ? 1 + m.rallyBonus : 1) * (t.kind === 'archer' ? m.archerDamage : t.kind === 'rider' ? m.riderDamage : king ? m.king : 1);
    const damage = bonus * def.damage * TROOP_AGE ** this.age * this.mods.troopDamage * (1 + FORGE.bonus * this.forge) * this.gloryBonus;
    const area = def.splash ?? (this.mods.splash ? 45 : 0);
    // Outside of the area that every troop hits, the unions of the archers and of the riders reach further with a part of the blow.
    const wide = t.kind === 'archer' && m.archerSplash > 0 ? 55 : t.kind === 'rider' ? m.riderSplash : 0, far = t.kind === 'archer' ? m.archerSplash : 1;
    const reach = Math.max(area, wide), targets = reach > 0 ? this.enemies.filter((it) => it.hp > 0 && dist(it, e) < reach) : [e];
    for (const it of targets) {
      const part = it === e || (area > 0 && within(it, e, area)) ? 1 : far;
      this.hurtEnemy(it, part * damage * (ENEMY[it.kind].siege ? def.vsRam : 1));
      if (it.hp <= 0 && t.hp > 0) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * m.healOnKill);
    }
  }

  private placeOf(target: number): Point { return target < 0 ? this.town : this.map[target]; }

  /** What the troops around a ram leave of its speed. */
  private hold(e: Enemy): number {
    let n = 0;
    for (const t of this.troops) if (t.hp > 0 && within(t, e, RAM_HOLD.radius)) n++;
    return Math.max(RAM_HOLD.least, 1 - RAM_HOLD.each * n);
  }

  private stepEnemy(e: Enemy, dt: number): void {
    if (e.hp <= 0) return;
    if (e.stun > 0) { e.stun = remaining(e.stun, dt); e.hit = Math.max(0, e.hit - dt); return; }
    const def = ENEMY[e.kind];
    if (def.boss && this.stepStrike(e, dt)) return;
    const pace = this.pace * (def.siege ? this.hold(e) : 1);
    e.timer -= def.siege ? dt * pace : dt;
    e.hit = Math.max(0, e.hit - dt);
    const attack = (at: Point, stop: number): boolean => {
      if (!this.walk(e, at, def.speed * pace * dt, stop) || e.timer > 0) return false;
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
        if (def.boss && within(e, this.town, BOSS_REACH)) this.hurtCastle(e.damage);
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
        if (this.walk(e, this.map[e.target], def.speed * pace * dt, 50)) e.target = -1;
        return;
      }
      const at = PLACES[this.land][part === 'tower' ? 'towers' : 'camps'][e.target];
      if (!attack(at, def.range)) return;
      const b = s[part]!;
      b.hp -= e.damage;
      b.safe = 0;
      this.events.push({ type: 'hit', ...at, amount: e.damage });
      if (b.hp <= 0) { s[part] = null; this.stain(); this.events.push({ type: 'destroyed', ...at }); }
      return;
    }
    if (attack(this.town, def.range + 26)) this.hurtCastle(e.damage);
  }

  /** The great attacks of a boss. Returns true while he prepares one. */
  private stepStrike(e: Enemy, dt: number): boolean {
    e.hit = Math.max(0, e.hit - dt);
    if (this.strike) {
      if ((this.strike.left = remaining(this.strike.left, dt)) === 0) this.landStrike(e, this.strike);
      return true;
    }
    e.skillIn = remaining(e.skillIn, dt);
    const lives = BOSS_SKILLS[e.kind];
    if (e.skillIn > 0 || !lives) return false;
    const list = lives[Math.max(0, lives.length - e.lives)], skill = list[e.skills % list.length], zones = this.aimStrike(e, skill);
    if (zones.length === 0) return false;
    const { warn } = SKILL[skill];
    this.strike = { skill, zones, left: warn, total: warn };
    e.skills++;
    this.events.push({ type: 'bossAims', x: e.x, y: e.y, who: e.kind, skill });
    return true;
  }

  /** The ground that the attack marks: where the most troops stand together. */
  private aimStrike(e: Enemy, skill: BossSkill): Zone[] {
    const { r, spots, far } = SKILL[skill], zones: Zone[] = [];
    if (far === 0) return this.troops.some((t) => within(t, e, r)) ? [{ x: e.x, y: e.y, tx: e.x, ty: e.y, r }] : [];
    const near = this.troops.filter((t) => within(t, e, far));
    for (let i = 0; i < spots; i++) {
      const free = near.filter((t) => !zones.some((z) => dist(z, t) < r * 1.6));
      let best: Troop | null = null, most = 0;
      for (const t of free) {
        const n = near.reduce((sum, it) => sum + (within(it, t, r) ? 1 : 0), 0);
        if (n > most) { most = n; best = t; }
      }
      if (best) zones.push({ x: best.x, y: best.y, tx: best.x, ty: best.y, r });
    }
    if (skill !== 'stampede' || zones.length === 0) return zones;
    // The lane goes through the troops, and it stops before a cliff, a river and the castle.
    const { x, y } = e, d = Math.max(1, dist(e, zones[0])), at = (k: number) => ({ x: x + ((zones[0].x - x) / d) * k, y: y + ((zones[0].y - y) / d) * k });
    let long = 0;
    for (; long < far; long += 20) {
      const p = at(long + 20);
      if (p.x < 30 || p.y < 30 || p.x > MAP.w - 30 || p.y > MAP.h - 30 || within(p, this.town, BOSS_REACH) || PLACES[this.land].paths.blocked(e, p)) break;
    }
    const to = at(long);
    return long < 60 ? [] : [{ x, y, tx: to.x, ty: to.y, r }];
  }

  private landStrike(e: Enemy, { skill, zones }: Strike): void {
    this.strike = null;
    e.skillIn = BOSS_SKILL.every;
    let harmed = 0;
    for (const t of this.troops) {
      if (t.hp <= 0 || !zones.some((z) => inZone(t, z))) continue;
      harmed++;
      this.hurtUnit(t, t.maxHp * (t.squad < 0 ? BOSS_SKILL.tough : BOSS_SKILL.harm), t.kind);
    }
    const from = { x: e.x, y: e.y };
    if (skill === 'leap' || skill === 'stampede') { e.x = zones[0].tx; e.y = zones[0].ty; }
    this.events.push({ type: 'bossStrikes', ...from, tx: e.x, ty: e.y, skill, zones, harmed });
  }

  private breakStrike(e: Enemy): void {
    const { skill } = this.strike!;
    this.strike = null;
    this.breaks++;
    e.stun = BOSS_SKILL.stun;
    e.skillIn = BOSS_SKILL.every;
    this.events.push({ type: 'bossBroken', x: e.x, y: e.y, who: e.kind, skill });
  }

  /** What the glory adds to the damage of the troops and to the Legacy of the run. */
  get gloryBonus(): number { return 1 + GLORY.each * this.glory; }

  /** The enemy broke something. The raids on the map give no glory now, and the player loses the glory of before. */
  private stain(): void {
    for (const n in this.clean) this.clean[n] = 0;
    if (this.glory === 0) return;
    this.glory = 0;
    this.events.push({ type: 'glory', n: 0 });
  }

  private hurtCastle(damage: number): void {
    const part = Math.min(damage / this.tc.maxHp, this.breach);
    this.breach -= part;
    this.tc.hp -= part * this.tc.maxHp;
    this.tcHits++;
    this.stain();
    this.events.push({ type: 'tcHit' });
  }

  private hurtUnit(u: Villager | Troop, damage: number, who: FighterKind | 'villager'): void {
    u.hp -= who === 'soldier' && this.walls(u as Troop) ? damage * WALL.harm : damage;
    if (u.hp <= 0 && this.mods.immortal && 'kind' in u && u.kind !== 'king' && !u.risen) {
      u.hp = u.maxHp / 2;
      u.risen = true;
      this.events.push({ type: 'risen', x: u.x, y: u.y });
    }
    if ('hit' in u) u.hit = 0.12;
    if (u.hp <= 0) this.events.push({ type: 'death', x: u.x, y: u.y, who });
  }

  /** This soldier is part of a wall of shields. */
  walls(t: Troop): boolean { return t.kind === 'soldier' && this.walled(t.squad) && within(t, this.banners[t.squad], WALL.radius); }

  private hurtEnemy(e: Enemy, damage: number): void {
    if (e.hp <= 0) return;
    const { boss } = ENEMY[e.kind];
    e.hp -= boss ? damage * this.fury * (e.stun > 0 ? BOSS_SKILL.weak : 1) : damage;
    e.hit = 0.12;
    if (boss && e.hp > 0 && e.calls < BOSS_CALLS.length && e.hp < e.maxHp * BOSS_CALLS[e.calls]) this.bossCalls(e);
    if (e.hp > 0) return;
    if (e.lives > 1) {
      e.lives--;
      e.calls = e.stun = 0;
      e.skillIn = BOSS_SKILL.first;
      this.strike = null;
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
    this.strike = null;
    this.legacy += Math.round(CONQUEST * this.mods.legacy * this.gloryBonus);
    this.end('victory');
  }

  /** Later waves pay more than their time costs, so losing early on purpose does not pay. */
  private clearWave(n: number): void {
    const gain = this.clean[n];
    delete this.clean[n];
    if (gain > 0 && this.glory < GLORY.max) {
      this.glory = Math.min(GLORY.max, this.glory + gain);
      this.events.push({ type: 'glory', n: this.glory });
    }
    if (this.mods.feast > 0) { this.frenzy = Math.max(this.frenzy, this.mods.feast); this.events.push({ type: 'frenzy' }); }
    let legacy = Math.round((n + RAID_LEGACY.base) * this.mods.legacy * this.gloryBonus);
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
      this.events.push({ type: 'loot', x: this.town.x, y: this.town.y - 60, amount: interest, resource: 'gold' });
    }
    this.offerDecrees();
  }

  private fall(): void {
    if (this.over) return;
    if (this.mods.phoenix && !this.phoenixUsed) {
      this.phoenixUsed = true;
      this.tc.hp = this.tc.maxHp / 2;
      this.events.push({ type: 'phoenix' });
      for (const e of this.enemies) if (dist(e, this.town) < 260) this.hurtEnemy(e, ENEMY[e.kind].boss ? e.maxHp * 0.1 : e.maxHp);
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
      id, x: this.town.x + (this.rng() - 0.5) * 30, y: this.town.y + 36, hp: VILLAGER.hp, site, carry: 0, resource: 'food', phase: 'go', timer: 0, hidden: false, angle: id * 2.4,
    });
    this.events.push({ type: 'trained', x: this.town.x, y: this.town.y + 36, who: 'villager' });
  }

  private addTroop(kind: FighterKind): void {
    const hp = FIGHTERS[kind].hp * (kind === 'king' ? this.mods.king : 1) * this.mods.troopHp * TROOP_AGE ** this.age;
    const squad = kind === 'rider' || kind === 'king' ? -1 : this.banners.reduce((least, _, i) => (this.squadSize(i) < this.squadSize(least) ? i : least), 0);
    this.troops.push({ id: this.ids++, kind, squad, x: this.town.x + (this.rng() - 0.5) * 40, y: this.town.y + 40, hp, maxHp: hp, timer: 0, hit: 0 });
    this.events.push({ type: 'trained', x: this.town.x, y: this.town.y + 40, who: kind });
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
      damage: def.damage * this.mods.enemyDamage * WAVES.damageGrowth ** (level - 1), target: def.boss ? -1 : at.target, wave, timer: 0, hit: 0, calls: 0, lives: def.lives ?? 1, stun: 0, skillIn: BOSS_SKILL.first, skills: 0,
    });
  }
}
