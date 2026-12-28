import { PACE, seconds } from '../clock.ts';
import { t } from '../language.ts';
import type { Point, Terrain } from './terrain.ts';

// All the balance numbers and content live here. The rules in game.ts read them.

export type Resource = 'food' | 'wood' | 'gold';
export type Cost = Partial<Record<Resource, number>>;

export const RESOURCES: Resource[] = ['food', 'wood', 'gold'];
export const RESOURCE_NAME: Record<Resource, string> = { food: t('Comida', 'Food'), wood: t('Madera', 'Wood'), gold: t('Oro', 'Gold') };

export const MAP = { w: 1280, h: 640 };
export const TC = { hp: 300, range: 215, damage: 5, period: 0.9 };

export interface SiteDef {
  name: string;
  resource: Resource;
  x: number;
  y: number;
  /** Amount that one villager brings per trip. */
  carry: number;
  slots: number;
  rich: boolean;
  campCost: number;
}

const near = (name: string, resource: Resource, x: number, y: number): SiteDef => ({ name, resource, x, y, carry: 3, slots: 4, rich: false, campCost: 35 });
const far = (name: string, resource: Resource, x: number, y: number): SiteDef => ({ name, resource, x, y, carry: 7, slots: 7, rich: true, campCost: 80 });

export interface LandDef {
  id: 'valley' | 'steppe' | 'north' | 'desert' | 'horde';
  name: string;
  /** What the land looks like, in one sentence. */
  about: string;
  /** What changes in the rules, in one or two sentences. */
  rule: string;
  /** Where the castle stands. The Wonder stands behind it. */
  town: Point;
  /** What a walk has to go around. */
  terrain?: Terrain;
  /** Always six: food, wood and gold near the town, and then three distant ones. */
  sites: SiteDef[];
  /** The enemies that only this land has, or that it mixes. */
  elites: EnemyKind[];
  boss: EnemyKind;
  /** The Wonder that the player builds here. */
  wonder: string;
  /** Multipliers over the first land. */
  hp: number; damage: number; cost: number; legacy: number;
  /** How many enemies come, and how long the player waits between raids. */
  horde: number; pace: number;
  /** All the raids enter through these points. */
  passes?: Point[];
  /** A storm slows everybody for a moment. */
  storms?: true;
  /** Riders come one age earlier. */
  horses?: true;
  /** Chance of a cavalry raid. */
  cavalry: number;
  apply?: (m: Mods) => void;
}

/** The points of a closed river around a place. */
const ring = (x: number, y: number, rx: number, ry: number): Point[] => Array.from({ length: 25 }, (_, i) => {
  const a = (i % 24) / 12 * Math.PI;
  return { x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry };
});

export const LANDS: LandDef[] = [
  {
    id: 'valley', name: t('El Valle', 'The Valley'), about: t('Tierra fértil y verde. Aquí empieza tu reino.', 'Green and fertile. Your kingdom starts here.'),
    rule: t('Sin reglas especiales.', 'No special rules.'), wonder: t('Catedral de los Reyes', 'Cathedral of Kings'),
    town: { x: 640, y: 300 },
    sites: [
      near(t('Huerto', 'Wheat Field'), 'food', 455, 215), near(t('Arboleda', 'Grove'), 'wood', 640, 480), near(t('Filón', 'Gold Seam'), 'gold', 825, 215),
      far(t('Pradera fértil', 'Fertile Meadow'), 'food', 205, 455), far(t('Bosque antiguo', 'Ancient Forest'), 'wood', 1075, 455), far(t('Veta madre', 'Mother Lode'), 'gold', 205, 105),
    ],
    elites: [], boss: 'khan', hp: 1, damage: 1, cost: 1, legacy: 1, horde: 1, pace: 1, cavalry: 0.2,
  },
  {
    id: 'steppe', name: t('La Estepa', 'The Steppe'), about: t('Hierba dorada hasta el horizonte, y nada que frene a un caballo.', 'Golden grass to the horizon, and nothing to stop a horse.'),
    rule: t('Todos los asaltos llegan del este, a caballo y con arcos, y son más frecuentes. Tus jinetes aparecen una edad antes y cuestan un 40% menos.', 'Every raid comes from the east. The horde rides, shoots, and raids more often. Your riders come one age earlier and cost 40% less.'), wonder: t('Gran Yurta de Oro', 'Great Golden Yurt'),
    town: { x: 290, y: 300 },
    sites: [
      near(t('Mijo', 'Millet Field'), 'food', 285, 490), near(t('Saucedal', 'Willows'), 'wood', 478, 205), near(t('Arroyo dorado', 'Golden Brook'), 'gold', 478, 395),
      far(t('Pastos altos', 'High Pasture'), 'food', 730, 150), far(t('Pinar del viento', 'Windy Pines'), 'wood', 810, 460), far(t('Túmulo antiguo', 'Ancient Barrow'), 'gold', 1060, 280),
    ],
    elites: ['bowrider'], boss: 'khatun', hp: 12, damage: 1.7, cost: 3, legacy: 2.1, horde: 1.2, pace: 0.85, horses: true, cavalry: 0.5,
    passes: [{ x: MAP.w, y: 110 }, { x: MAP.w, y: 320 }, { x: MAP.w, y: 530 }],
  },
  {
    id: 'north', name: t('El Norte', 'The North'), about: t('Nieve, pinos y un mar que nunca trae buenas noticias.', 'Snow, pines, and a sea that never brings good news.'),
    rule: t('Los asaltos llegan del oeste, y solo dos puentes cruzan el río helado. Las ventiscas frenan a todos. La comida rinde la mitad, y la madera el doble.', 'Raids come from the west, and only two bridges cross the frozen river. Blizzards slow everybody. Food yields half, and wood yields double.'), wonder: t('Salón de los Antiguos', 'Hall of the Ancients'),
    town: { x: 930, y: 300 },
    terrain: { river: [{ x: 590, y: -60 }, { x: 560, y: 100 }, { x: 560, y: 220 }, { x: 610, y: 320 }, { x: 560, y: 420 }, { x: 560, y: 540 }, { x: 590, y: 700 }], bridges: [{ x: 560, y: 160 }, { x: 560, y: 480 }] },
    sites: [
      near(t('Centeno', 'Rye Field'), 'food', 760, 190), near(t('Abetal', 'Fir Grove'), 'wood', 800, 465), near(t('Vena helada', 'Frozen Vein'), 'gold', 1070, 455),
      far(t('Bosque negro', 'Black Forest'), 'wood', 300, 150), far(t('Mina de los enanos', 'Dwarven Mine'), 'gold', 260, 470), far(t('Valle abrigado', 'Sheltered Vale'), 'food', 1125, 215),
    ],
    elites: ['berserker'], boss: 'jarl', hp: 48, damage: 2.9, cost: 9, legacy: 4.4, horde: 1, pace: 1, storms: true, cavalry: 0,
    passes: [{ x: 0, y: 120 }, { x: 0, y: 320 }, { x: 0, y: 520 }],
    apply: (m) => { m.foodYield *= 0.5; m.woodYield *= 2; },
  },
  {
    id: 'desert', name: t('El Desierto', 'The Desert'), about: t('Arena, oro y un cañón entre las rocas.', 'Sand, gold, and a canyon through the rocks.'),
    rule: t('Tu castillo está en medio de un cañón. Los asaltos entran por sus dos bocas, con muchos más enemigos. El oro rinde un 50% más.', 'Your castle stands in the middle of a canyon. Raids enter through both ends, with many more enemies. Gold yields 50% more.'), wonder: t('Cúpula del Sol', 'Dome of the Sun'),
    town: { x: 640, y: 300 },
    terrain: {
      cliffs: [{ x: -80, y: -80, w: 460, h: 260 }, { x: -80, y: 440, w: 460, h: 280 }, { x: 890, y: -80, w: 470, h: 260 }, { x: 890, y: 440, w: 470, h: 280 }],
      turns: [{ x: 398, y: 198 }, { x: 398, y: 422 }, { x: 872, y: 198 }, { x: 872, y: 422 }],
    },
    sites: [
      near(t('Palmeral', 'Date Palms'), 'food', 500, 470), near(t('Acacias', 'Acacias'), 'wood', 780, 470), near(t('Pozo de oro', 'Gold Pit'), 'gold', 480, 165),
      far(t('Oasis', 'Oasis'), 'food', 230, 290), far(t('Minas del rey', "King's Mines"), 'gold', 1150, 290), far(t('Cedros', 'Cedars'), 'wood', 950, 290),
    ],
    elites: ['elephant'], boss: 'sultan', hp: 210, damage: 4.3, cost: 24, legacy: 9.5, horde: 1.35, pace: 1, passes: [{ x: 0, y: 300 }, { x: MAP.w, y: 300 }], cavalry: 0.15,
    apply: (m) => { m.goldYield *= 1.5; },
  },
  {
    id: 'horde', name: t('El Corazón de la Horda', 'Heart of the Horde'), about: t('Ceniza, hogueras y la tienda del Gran Kan.', 'Ash, bonfires, and the tent of the Great Khan.'),
    rule: t('Un foso de lava con tres puentes rodea tu castillo. Vienen todos los pueblos que ya venciste. El Gran Kan se levanta una vez después de caer.', 'A moat of lava with three bridges surrounds your castle. All the peoples that you defeated come here. The Great Khan rises once after he falls.'), wonder: t('Trono del Mundo', 'Throne of the World'),
    town: { x: 640, y: 300 },
    terrain: {
      river: ring(640, 300, 330, 235), bridges: [{ x: 310, y: 300 }, { x: 970, y: 300 }, { x: 740, y: 524 }],
      turns: [{ x: 290, y: 50 }, { x: 990, y: 50 }, { x: 290, y: 560 }, { x: 990, y: 560 }],
    },
    sites: [
      near(t('Campo quemado', 'Burnt Field'), 'food', 825, 190), near(t('Troncos negros', 'Black Trunks'), 'wood', 455, 190), near(t('Ascuas de oro', 'Golden Embers'), 'gold', 535, 445),
      far(t('Granero del Kan', "Khan's Granary"), 'food', 150, 150), far(t('Empalizada', 'Palisade'), 'wood', 1130, 165), far(t('Tesoro de la Horda', 'Hoard of the Horde'), 'gold', 1110, 490),
    ],
    elites: ['bowrider', 'berserker', 'elephant'], boss: 'greatkhan', hp: 1050, damage: 6.2, cost: 72, legacy: 19, horde: 1.2, pace: 0.95, cavalry: 0.2,
  },
];

export const RALLY = { radius: 150, work: 2.5 };
export const VILLAGER = { carry: 1.2, hp: 14, speed: 72, gatherTime: 1.6, cost: 15, costGrowth: 1.12 };

export type TroopKind = 'soldier' | 'archer' | 'rider';
/** The king fights with the troops, but nobody trains him. */
export type FighterKind = TroopKind | 'king';
export interface TroopDef {
  name: string;
  /** The troop gets a better name and better armour with each age. */
  ranks: [string, string, string, string];
  hp: number; damage: number; period: number; speed: number; range: number;
  cost: Cost; costGrowth: number;
  /** Damage against rams. */
  vsRam: number;
  /** The age that unlocks it. */
  age: number;
}
export const TROOPS: Record<TroopKind, TroopDef> = {
  soldier: { name: t('Soldado', 'Soldier'), ranks: [t('Miliciano', 'Militia'), t('Hombre de armas', 'Man-at-Arms'), t('Espadachín', 'Swordsman'), t('Campeón', 'Champion')], hp: 70, damage: 9, period: 0.75, speed: 92, range: 24, cost: { food: 20, gold: 6 }, costGrowth: 1.1, vsRam: 3, age: 0 },
  archer: { name: t('Arquero', 'Archer'), ranks: [t('Arquero', 'Archer'), t('Arquero', 'Archer'), t('Ballestero', 'Crossbowman'), t('Arbalestero', 'Arbalester')], hp: 38, damage: 8, period: 0.9, speed: 88, range: 135, cost: { food: 20, wood: 35 }, costGrowth: 1.1, vsRam: 0.7, age: 1 },
  rider: { name: t('Jinete', 'Rider'), ranks: [t('Jinete', 'Rider'), t('Jinete', 'Rider'), t('Caballero', 'Knight'), t('Paladín', 'Paladin')], hp: 140, damage: 20, period: 0.8, speed: 180, range: 30, cost: { food: 50, gold: 30 }, costGrowth: 1.12, vsRam: 1.5, age: 2 },
};
/** An order for 5 or 10 troops takes at most this part of the stock. */
export const BATCH = 0.25;
export const TROOP_KINDS = Object.keys(TROOPS) as TroopKind[];
export const FIGHTERS: Record<FighterKind, Pick<TroopDef, 'hp' | 'damage' | 'period' | 'speed' | 'range' | 'vsRam'> & { splash?: number }> = {
  ...TROOPS,
  king: { hp: 700, damage: 48, period: 0.7, speed: 120, range: 30, vsRam: 3, splash: 60 },
};
/** Each age multiplies the health and the damage of every troop. */
export const TROOP_AGE = 1.3;
/** Troops fight what comes this near to their banner. Riders use it around the place under attack. */
export const BANNER_RANGE = 210;
/** Soldiers who stand near a banner that does not move form a wall of shields. */
export const WALL = { after: 3, radius: 95, harm: 0.75 };
/** After an order the squad obeys first, for this time, and it fights later. */
export const OBEY = 2.5;
/** Each raid that breaks no building and does not touch the castle adds glory. A raid that the player calls this early adds twice as much. */
export const GLORY = { each: 0.05, max: 8, daring: 8 };
export const CAMP = { hp: 90 };
export const TOWER = { hp: 130, damage: 7, period: 0.75, range: 155, cost: 50, costGrowth: 1.9, damageGrowth: 1.7, maxLevel: 3 };

export type EnemyKind = 'raider' | 'outrider' | 'ram' | 'warlord' | 'bowrider' | 'berserker' | 'elephant' | 'khan' | 'khatun' | 'jarl' | 'sultan' | 'greatkhan';
export interface EnemyDef {
  hp: number; damage: number; period: number; speed: number; range: number; gold: number;
  /** Ignores people and breaks buildings. The troops around it hold it back, and soldiers hurt it best. */
  siege?: true;
  /** Hits every troop this near to its target. */
  splash?: number;
  /** It ends the land when it falls, and it calls help on the way. */
  boss?: true;
  /** How many times it has to fall. */
  lives?: number;
}
export const ENEMY: Record<EnemyKind, EnemyDef> = {
  raider: { hp: 48, damage: 6, period: 0.9, speed: 64, range: 22, gold: 3 },
  /** Fast and weak. It arrives before the player can move a banner. */
  outrider: { hp: 40, damage: 7, period: 0.8, speed: 125, range: 26, gold: 4 },
  ram: { hp: 230, damage: 34, period: 1.6, speed: 32, range: 34, gold: 12, siege: true },
  /** Leads the fifth raid. */
  warlord: { hp: 270, damage: 11, period: 1, speed: 40, range: 30, gold: 40 },
  bowrider: { hp: 44, damage: 7, period: 1.1, speed: 105, range: 125, gold: 6 },
  berserker: { hp: 85, damage: 15, period: 0.6, speed: 92, range: 24, gold: 8 },
  elephant: { hp: 420, damage: 24, period: 1.5, speed: 38, range: 40, gold: 25, splash: 60 },
  khan: { hp: 5800, damage: 26, period: 1, speed: 34, range: 40, gold: 100, boss: true, splash: 40 },
  khatun: { hp: 1550, damage: 20, period: 0.6, speed: 60, range: 150, gold: 100, boss: true },
  jarl: { hp: 2000, damage: 40, period: 0.9, speed: 44, range: 40, gold: 100, boss: true, splash: 55 },
  sultan: { hp: 3100, damage: 45, period: 1.4, speed: 30, range: 50, gold: 100, boss: true, splash: 80 },
  greatkhan: { hp: 2600, damage: 40, period: 0.8, speed: 42, range: 44, gold: 100, boss: true, splash: 60, lives: 2 },
};
/** The names of the bosses, as a sentence uses them. */
export const BOSS_NAME: Partial<Record<EnemyKind, string>> = {
  khan: t('el Kan', 'The Khan'), khatun: t('la Khatun', 'The Khatun'), jarl: t('el Jarl', 'The Jarl'), sultan: t('el Sultán', 'The Sultan'), greatkhan: t('el Gran Kan', 'The Great Khan'),
};
/** No single hit takes more than this part of the castle. The player always has time to answer. */
export const CASTLE_HIT = 0.05;
/** All the enemies together take at most this part of the castle per second. */
export const CASTLE_LOSS = 0.08;
/** Each age multiplies the health of the castle. */
export const CASTLE_AGE = 1.5;
/** A boss calls its elites each time that it loses this part of its health. */
export const BOSS_CALLS = [0.7, 0.4];
/** The battle with a boss gets fiercer: in this time his blows, and the blows that he takes, grow by one more part. It never ends in a draw. */
export const BOSS_FURY = 30;
/** The great attack of a boss. He stands still while he prepares it, and red ground shows where it lands. */
export type BossSkill = 'sweep' | 'volley' | 'leap' | 'stampede';
/** `r` is the radius of the red ground. A volley marks some circles, and a stampede marks a lane. */
export const SKILL: Record<BossSkill, { warn: number; r: number; spots: number; far: number }> = {
  sweep: { warn: 2.4, r: 120, spots: 1, far: 0 },
  volley: { warn: 2.4, r: 84, spots: 3, far: 430 },
  leap: { warn: 2.2, r: 105, spots: 1, far: 430 },
  stampede: { warn: 2.6, r: 58, spots: 1, far: 380 },
};
export const SKILL_NAME: Record<BossSkill, string> = { sweep: t('Tajo circular', 'Circle slash'), volley: t('Lluvia de flechas', 'Rain of arrows'), leap: t('Gran salto', 'Great leap'), stampede: t('Estampida', 'Stampede') };
/** What each boss can do, one list for each of his lives. */
export const BOSS_SKILLS: Partial<Record<EnemyKind, BossSkill[][]>> = {
  khan: [['sweep']], khatun: [['volley']], jarl: [['leap']], sultan: [['stampede']], greatkhan: [['sweep', 'volley'], ['leap', 'stampede']],
};
/** `harm` is the part of its health that a troop loses on the red ground. A Rally on the boss breaks the attack: he is stunned, and each blow hurts him more. */
export const BOSS_SKILL = { first: 8, every: 13, harm: 0.6, tough: 0.3, stun: 4.5, weak: 1.6 };
/** Each troop beside a ram takes this part of its speed and of its blows, down to the least. A large army stops it. */
export const RAM_HOLD = { radius: 48, each: 0.14, least: 0.1 };
/** Towers and the town center do little to rams. */
export const ARROW_VS_RAM = 0.3;

export const WAVES = { first: 32, interval: 26, easy: 6, hpGrowth: 1.4, lateGrowth: 1.76, damageGrowth: 1.16, largest: 70 };
/** The first raids teach. After them the horde grows faster than a town can, so the player has to finish the Wonder in time. */
export const waveHp = (n: number) => WAVES.hpGrowth ** (Math.min(n, WAVES.easy) - 1) * WAVES.lateGrowth ** Math.max(0, n - WAVES.easy);

/** The boss leads the last raid of each land. The Crown of the Wonder brings him before. */
export const LAST_RAID = 10;
/** A warlord leads every fifth raid, except the last. */
export const isWarlordWave = (n: number) => n % 5 === 0 && n < LAST_RAID;
/** The player picks a decree after these raids. */
export const isDecreeWave = (n: number) => n % 2 === 1;

export type WaveKind = 'raid' | 'siege' | 'mixed' | 'cavalry' | 'elite' | 'warlord' | 'boss';
export const WAVE_NAME: Record<WaveKind, string> = {
  raid: t('Saqueadores', 'Raiders'),
  siege: t('Asedio', 'Siege'),
  mixed: t('Asalto mixto', 'Mixed raid'),
  cavalry: t('Jinetes de la horda', 'Horde riders'),
  elite: t('Tropas de élite', 'Elite troops'),
  warlord: t('Caudillo', 'Warlord'),
  boss: t('Señor de la guerra', 'Lord of war'),
};

/** The Wonder. The player pays each stage, it takes some time, and it gives a power. The last stage calls the boss. */
export interface StageDef { name: string; desc: string; icon: string; /** What the player earns when it stands. */ legacy: number; apply: (m: Mods) => void }
export const WONDER = {
  /** The age that lets the player start it. */
  age: 3,
  cost: { food: 4500, wood: 8000, gold: 4500 }, growth: 2,
  /** Seconds of work for each stage. */
  time: 14,
  /** The horde answers to the first stages with an extra raid of this size. */
  answer: 0.7,
  /** The great ballista hits the strongest enemy. */
  bolt: { period: 2.6, part: 0.2, boss: 0.015 },
};
export const STAGES: StageDef[] = [
  { name: t('Cimientos', 'Foundations'), icon: 'wall', legacy: 15, desc: t('El castillo tiene el doble de vida y se repara solo.', 'The castle has twice the health and repairs itself.'), apply: (m) => { m.tcHp *= 2; m.tcRegen += 0.012; } },
  { name: t('Talleres', 'Workshops'), icon: 'tools', legacy: 25, desc: t('Los aldeanos traen el doble.', 'Villagers bring twice as much.'), apply: (m) => { m.carry *= 2; } },
  { name: t('Gran balista', 'Great Ballista'), icon: 'ballista', legacy: 40, desc: t('Dispara al enemigo más fuerte del mapa y le quita una quinta parte de su vida. A un señor de la guerra, un 1,5%.', 'Shoots the strongest enemy on the map and takes a fifth of its health. A lord of war loses 1.5%.'), apply: (m) => { m.ballista = true; } },
  { name: t('Corona', 'Crown'), icon: 'crown', legacy: 0, desc: t('Tus tropas hacen el doble de daño, y llega el señor de la guerra. Véncelo y la tierra es tuya.', 'Your troops deal double damage, and the lord of war comes. Defeat him and the land is yours.'), apply: (m) => { m.troopDamage *= 2; } },
];

/** The caravans of the conquered lands. Each land sends its goods. */
export const CARAVAN = { every: 14, amount: 45, growth: 3 };
/** A storm of the north. */
export const STORM = { every: 48, time: 10, slow: 0.55, work: 0.5 };
/** The king walks to the place of the last Rally. He is a power of the New Era. */
export const KING = { away: 22 };
/** What the army keeps when it marches to the next land. */
export const MARCH = { troops: 10 };

export const TOOLS = { gold: 20, growth: 1.9, bonus: 0.2 };
export const FORGE = { gold: 24, growth: 1.9, bonus: 0.25 };

export interface Mods {
  startVillagers: number;
  startStock: number;
  startSoldiers: number;
  startCamps: number;
  carry: number;
  villagerSpeed: number;
  troopDamage: number;
  troopHp: number;
  tcHp: number;
  towerDamage: number;
  rallyDuration: number;
  rallyCooldown: number;
  rallyBonus: number;
  chestRate: number;
  chestValue: number;
  legacy: number;
  autoTrain: boolean;
  autoBell: boolean;
  phoenix: boolean;
  /** How many times the player can change the three decrees of an offer. */
  rerolls: number;
  // Set by landmarks and decrees.
  goldShare: number;
  freeSoldierEvery: number;
  keep: boolean;
  campYield: number;
  splash: boolean;
  foodYield: number;
  woodYield: number;
  goldYield: number;
  nearYield: number;
  farYield: number;
  villagerCost: number;
  troopCost: number;
  towerCost: number;
  buildingHp: number;
  archerDamage: number;
  archerRange: number;
  riderDamage: number;
  /** Gold for each enemy. */
  bounty: number;
  /** Part of the stored gold that each cleared raid pays. */
  interest: number;
  /** Part of its health that a troop recovers when it kills. */
  healOnKill: number;
  /** Part of the damage that an arrow of a tower or the castle does around its target. */
  arrowSplash: number;
  // Set by the unions of two decrees.
  /** The same for the arrows of the archers. */
  archerSplash: number;
  /** How far the blows of the riders reach around their target. */
  riderSplash: number;
  /** The Rally heals this part of the health of the troops, and it stuns the enemies of the circle. */
  warCry: number;
  /** Each troop rises once after it falls. */
  immortal: boolean;
  /** The camps shoot like towers. */
  campArrows: boolean;
  /** Seconds of frenzy after each cleared raid. */
  feast: number;
  /** How much faster the towers and the castle shoot. */
  towerRate: number;
  // Set by the land and the era.
  enemyHp: number;
  enemyDamage: number;
  /** Price of the ages and of the Wonder. */
  bigCost: number;
  // Set by the Wonder.
  tcRegen: number;
  ballista: boolean;
  wonderCost: number;
  /** Goods in each caravan. */
  tribute: Record<Resource, number>;
  tributeRate: number;
  marchTroops: number;
  autoForge: boolean;
  // Set by the New Era.
  autoArmy: boolean;
  /** The strength of the king. Zero is no king. */
  king: number;
  /** The run starts with the choice of the first landmark. */
  headStart: boolean;
  /** Decrees at the start of the run. */
  startDecrees: number;
}

export const baseMods = (): Mods => ({
  startVillagers: 2,
  startStock: 0,
  startSoldiers: 0,
  startCamps: 0,
  carry: 1,
  villagerSpeed: 1,
  troopDamage: 1,
  troopHp: 1,
  tcHp: 1,
  towerDamage: 1,
  rallyDuration: 8,
  rallyCooldown: 24,
  rallyBonus: 0.6,
  chestRate: 1,
  chestValue: 1,
  legacy: 1,
  autoTrain: false,
  autoBell: false,
  phoenix: false,
  rerolls: 1,
  goldShare: 0,
  freeSoldierEvery: 0,
  keep: false,
  campYield: 1,
  splash: false,
  foodYield: 1,
  woodYield: 1,
  goldYield: 1,
  nearYield: 1,
  farYield: 1,
  villagerCost: 1,
  troopCost: 1,
  towerCost: 1,
  buildingHp: 1,
  archerDamage: 1,
  archerRange: 1,
  riderDamage: 1,
  bounty: 1,
  interest: 0,
  healOnKill: 0,
  arrowSplash: 0,
  archerSplash: 0,
  riderSplash: 0,
  warCry: 0,
  immortal: false,
  campArrows: false,
  feast: 0,
  towerRate: 1,
  enemyHp: 1,
  enemyDamage: 1,
  bigCost: 1,
  tcRegen: 0,
  ballista: false,
  wonderCost: 1,
  tribute: { food: 0, wood: 0, gold: 0 },
  tributeRate: 1,
  marchTroops: MARCH.troops,
  autoForge: false,
  autoArmy: false,
  king: 0,
  headStart: false,
  startDecrees: 0,
});

/** What each New Era multiplies. The crowns have to beat it. */
export const ERA = { hp: 10, damage: 1.6, cost: 4, legacy: 2.2, crowns: 6, more: 2 };
/** What a cleared raid pays: its number and this. The first time also pays half of its number. The base helps the players who fall early. */
export const RAID_LEGACY = { base: 4, record: 0.5 };
/** Legacy for the conquest of a land. The first time in an era pays double. */
export const CONQUEST = 60;
/** The conquered lands pay Legacy while the player is away. */
export const AWAY = { perHour: 6, growth: 2, hours: 10 };

export interface Landmark {
  name: string;
  icon: string;
  desc: string;
  apply: (m: Mods) => void;
}

export interface AgeDef {
  name: string;
  cost: Cost;
  /** Legacy for the first time that the player reaches this age. */
  bonus: number;
  landmarks: [Landmark, Landmark];
}

const SOLDIER_INTERVAL = 14;

/** One more source of free soldiers. The sources add up, in any order. */
const recruit = (m: Mods, every: number): void => { m.freeSoldierEvery = 1 / ((m.freeSoldierEvery > 0 ? 1 / m.freeSoldierEvery : 0) + 1 / every); };

/** Age 0 is the start. AGES[i] is what the player gets when moving from age i to i + 1. */
export const START_AGE = t('Alta Edad Media', 'Dark Age');
export const AGES: AgeDef[] = [
  {
    name: t('Edad Feudal', 'Feudal Age'),
    cost: { food: 110, gold: 60 },
    bonus: 5,
    landmarks: [
      { name: t('Gran Mercado', 'Great Market'), icon: 'coin', desc: t('Cada entrega de comida o madera da también un 30% en oro.', 'Each delivery of food or wood also pays 30% of it in gold.'), apply: (m) => { m.goldShare = 0.3; } },
      { name: t('Casa de Armas', 'House of Arms'), icon: 'soldier', desc: t(`Llega un soldado gratis cada ${seconds(SOLDIER_INTERVAL)} segundos.`, `A free soldier arrives every ${seconds(SOLDIER_INTERVAL)} seconds.`), apply: (m) => recruit(m, SOLDIER_INTERVAL) },
    ],
  },
  {
    name: t('Edad de los Castillos', 'Castle Age'),
    cost: { food: 550, gold: 340 },
    bonus: 12,
    landmarks: [
      { name: t('Torre del Homenaje', 'The Keep'), icon: 'tower', desc: t('El castillo dispara 3 flechas a la vez, con el doble de daño y más alcance.', 'The castle shoots 3 arrows at a time, with double damage and a longer range.'), apply: (m) => { m.keep = true; } },
      { name: t('Gremio Mayor', 'Grand Guild'), icon: 'camp', desc: t('Los campamentos producen un 70% más.', 'Camps produce 70% more.'), apply: (m) => { m.campYield = 1.7; } },
    ],
  },
  {
    name: t('Edad Imperial', 'Imperial Age'),
    cost: { food: 2600, gold: 1800 },
    bonus: 25,
    landmarks: [
      { name: t('Academia de Guerra', 'War Academy'), icon: 'sword', desc: t('Las tropas golpean en área y hacen un 50% más de daño.', 'Troops hit an area and deal 50% more damage.'), apply: (m) => { m.splash = true; m.troopDamage *= 1.5; } },
      { name: t('Palacio Dorado', 'Golden Palace'), icon: 'chest', desc: t('Los cofres aparecen el doble y valen el triple. Las tropas cuestan un 40% menos.', 'Chests appear twice as often and are worth three times as much. Troops cost 40% less.'), apply: (m) => { m.chestRate *= 2; m.chestValue *= 3; m.troopCost *= 0.6; } },
    ],
  },
];

export type Rarity = 'common' | 'rare' | 'epic';
export const RARITY: Record<Rarity, { name: string; weight: number }> = {
  common: { name: t('Común', 'Common'), weight: 10 },
  rare: { name: t('Raro', 'Rare'), weight: 5 },
  epic: { name: t('Épico', 'Epic'), weight: 2 },
};

/** A reward that the town receives at once. */
export type Gift = 'levy' | 'supplies' | 'repair';

export interface Decree {
  id: string;
  name: string;
  icon: string;
  desc: string;
  rarity: Rarity;
  /** How many times the player can take it in one run. */
  max: number;
  /** What it improves. The first offer has one of each, so the choice is clear. */
  about: 'work' | 'war' | 'now';
  /** The first age that can offer it. */
  age?: number;
  apply?: (m: Mods) => void;
  gift?: Gift;
}

/** The player picks one of three decrees after each of these raids. */
export const GIFT = { soldiers: 4, soldiersPerWave: 0.5, seconds: 45, stock: 30, stockPerWave: 15 };

export const DECREES: Decree[] = [
  { id: 'harvest', name: t('Buena cosecha', 'Bountiful Harvest'), icon: 'food', rarity: 'common', about: 'work', max: 3, desc: t('Los yacimientos de comida rinden un 50% más.', 'Food sites yield 50% more.'), apply: (m) => { m.foodYield += 0.5; } },
  { id: 'timber', name: t('Tala real', 'Royal Timber'), icon: 'wood', rarity: 'common', about: 'work', max: 3, desc: t('Los yacimientos de madera rinden un 50% más.', 'Wood sites yield 50% more.'), apply: (m) => { m.woodYield += 0.5; } },
  { id: 'veins', name: t('Vetas ricas', 'Rich Veins'), icon: 'coin', rarity: 'common', about: 'work', max: 3, desc: t('Los yacimientos de oro rinden un 50% más.', 'Gold sites yield 50% more.'), apply: (m) => { m.goldYield += 0.5; } },
  { id: 'roads', name: t('Calzadas', 'Paved Roads'), icon: 'boot', rarity: 'common', about: 'work', max: 2, desc: t('Los aldeanos andan un 30% más rápido.', 'Villagers walk 30% faster.'), apply: (m) => { m.villagerSpeed *= 1.3; } },
  { id: 'drill', name: t('Instrucción', 'Drill Yard'), icon: 'sword', rarity: 'common', about: 'war', max: 4, desc: t('Las tropas hacen un 25% más de daño.', 'Troops deal 25% more damage.'), apply: (m) => { m.troopDamage *= 1.25; } },
  { id: 'mail', name: t('Cota gruesa', 'Thick Mail'), icon: 'shield', rarity: 'common', about: 'war', max: 4, desc: t('Las tropas tienen un 35% más de vida.', 'Troops have 35% more health.'), apply: (m) => { m.troopHp *= 1.35; } },
  { id: 'bolts', name: t('Virotes pesados', 'Heavy Bolts'), icon: 'tower', rarity: 'common', about: 'war', max: 3, desc: t('Torres y castillo hacen un 40% más de daño.', 'Towers and the castle deal 40% more damage.'), apply: (m) => { m.towerDamage *= 1.4; } },
  { id: 'bounty', name: t('Botín de guerra', 'Spoils of War'), icon: 'raider', rarity: 'common', about: 'work', max: 2, desc: t('Cada enemigo vencido suelta el doble de oro.', 'Defeated enemies drop twice the gold.'), apply: (m) => { m.bounty *= 2; } },
  { id: 'supplies', name: t('Carros de víveres', 'Supply Carts'), icon: 'chest', rarity: 'common', about: 'now', max: 3, desc: t(`Recibes ahora lo que el pueblo produce en un minuto, o más si produce poco.`, `Receive now what the town makes in a minute, or more if it makes little.`), gift: 'supplies' },

  { id: 'levy', name: t('Leva', 'Levy'), icon: 'soldier', rarity: 'rare', about: 'now', max: 3, desc: t('Llega ahora un grupo de soldados. Cuanto más avanzado el asalto, más grande.', 'A band of soldiers joins now. Later raids bring a bigger band.'), gift: 'levy' },
  { id: 'conscription', name: t('Reclutamiento', 'Conscription'), icon: 'flag', rarity: 'rare', about: 'war', max: 2, desc: t('Las tropas cuestan un 25% menos.', 'Troops cost 25% less.'), apply: (m) => { m.troopCost *= 0.75; } },
  { id: 'gates', name: t('Puertas abiertas', 'Open Gates'), icon: 'villager', rarity: 'rare', about: 'work', max: 2, desc: t('Los aldeanos cuestan un 30% menos.', 'Villagers cost 30% less.'), apply: (m) => { m.villagerCost *= 0.7; } },
  { id: 'masons', name: t('Maestros canteros', 'Master Masons'), icon: 'wall', rarity: 'rare', about: 'war', max: 1, desc: t('Las torres cuestan la mitad. Torres y campamentos tienen el doble de vida.', 'Towers cost half. Towers and camps have twice the health.'), apply: (m) => { m.towerCost *= 0.5; m.buildingHp *= 2; } },
  { id: 'horns', name: t('Eco de cuernos', 'Echoing Horns'), icon: 'horn', rarity: 'rare', about: 'war', max: 2, desc: t('La Arenga se recarga un 30% antes, y su daño extra sube 20 puntos.', 'The Rally recharges 30% sooner, and its damage bonus grows by 20 points.'), apply: (m) => { m.rallyCooldown *= 0.7; m.rallyBonus += 0.2; } },
  { id: 'longbow', name: t('Arco largo', 'Longbows'), icon: 'archer', rarity: 'rare', about: 'war', max: 2, age: 1, desc: t('Los arqueros hacen un 50% más de daño y llegan un 25% más lejos.', 'Archers deal 50% more damage and reach 25% further.'), apply: (m) => { m.archerDamage *= 1.5; m.archerRange *= 1.25; } },
  { id: 'lances', name: t('Carga de lanzas', 'Lance Charge'), icon: 'rider', rarity: 'rare', about: 'war', max: 2, age: 2, desc: t('Los jinetes hacen un 60% más de daño.', 'Riders deal 60% more damage.'), apply: (m) => { m.riderDamage *= 1.6; } },
  { id: 'frontier', name: t('Gente de frontera', 'Frontier Folk'), icon: 'camp', rarity: 'rare', about: 'work', max: 2, desc: t('Los yacimientos lejanos rinden un 40% más.', 'Distant sites yield 40% more.'), apply: (m) => { m.farYield *= 1.4; } },
  { id: 'hermit', name: t('Villa cerrada', 'Closed Town'), icon: 'house-0', rarity: 'rare', about: 'work', max: 2, desc: t('Los yacimientos cercanos rinden un 60% más.', 'Nearby sites yield 60% more.'), apply: (m) => { m.nearYield *= 1.6; } },
  { id: 'repair', name: t('Muros nuevos', 'New Walls'), icon: 'wall', rarity: 'rare', about: 'now', max: 2, desc: t('El castillo se repara entero y gana un 50% de vida.', 'The castle is fully repaired and gains 50% health.'), apply: (m) => { m.tcHp *= 1.5; }, gift: 'repair' },

  { id: 'fire', name: t('Flechas de fuego', 'Fire Arrows'), icon: 'frenzy', rarity: 'epic', about: 'war', max: 1, desc: t('Las flechas de torres y castillo también queman a los enemigos de alrededor.', 'Arrows from towers and the castle also burn the enemies nearby.'), apply: (m) => { m.arrowSplash = 0.6; } },
  { id: 'blood', name: t('Sed de batalla', 'Battle Thirst'), icon: 'sword', rarity: 'epic', about: 'war', max: 1, desc: t('Una tropa que vence a un enemigo recupera un 35% de su vida.', 'A troop that defeats an enemy recovers 35% of its health.'), apply: (m) => { m.healOnKill = 0.35; } },
  { id: 'treasury', name: t('Tesoro real', 'Royal Treasury'), icon: 'coin', rarity: 'epic', about: 'work', max: 1, desc: t('Cada asalto superado te da un 25% del oro que tengas guardado.', 'Each raid you clear pays 25% of the gold you hold.'), apply: (m) => { m.interest = 0.25; } },
  { id: 'reckless', name: t('Carga temeraria', 'Reckless Charge'), icon: 'sword', rarity: 'epic', about: 'war', max: 1, desc: t('Las tropas hacen el doble de daño y pierden un 30% de vida.', 'Troops deal double damage and lose 30% of their health.'), apply: (m) => { m.troopDamage *= 2; m.troopHp *= 0.7; } },
  { id: 'pact', name: t('Pacto con la historia', 'Pact with History'), icon: 'book', rarity: 'epic', about: 'work', max: 1, desc: t('Ganas un 50% más de Legado. Los próximos enemigos tienen un 20% más de vida.', 'Earn 50% more Legacy. New enemies have 20% more health.'), apply: (m) => { m.legacy *= 1.5; m.enemyHp *= 1.2; } },
];

/** Two decrees that make a legendary one together. The player gets it at once, and it goes on to the next lands. */
export interface Union { id: string; name: string; icon: string; desc: string; pair: [string, string]; apply: (m: Mods) => void }
/** A decree that completes a union comes this many times more often. */
export const UNION_PULL = 3;
export const UNIONS: Union[] = [
  { id: 'plenty', name: t('Cuerno de la abundancia', 'Horn of Plenty'), icon: 'food', pair: ['harvest', 'timber'], desc: t('Los aldeanos traen un 30% más de todo.', 'Villagers bring 30% more of everything.'), apply: (m) => { m.carry *= 1.3; } },
  { id: 'warcry', name: t('Grito de guerra', 'War Cry'), icon: 'horn', pair: ['drill', 'horns'], desc: t('La Arenga cura la mitad de la vida a las tropas del círculo y aturde a sus enemigos.', 'The Rally heals half the health of the troops in the circle and stuns the enemies there.'), apply: (m) => { m.warCry = 0.5; } },
  { id: 'firerain', name: t('Lluvia de fuego', 'Rain of Fire'), icon: 'frenzy', pair: ['longbow', 'fire'], desc: t('Las flechas de los arqueros también arden y queman a los enemigos de alrededor.', 'The arrows of your archers burn too, and they hurt all the enemies nearby.'), apply: (m) => { m.archerSplash = 0.6; } },
  { id: 'thunder', name: t('Carga del trueno', 'Thunder Charge'), icon: 'rider', pair: ['lances', 'roads'], desc: t('Los golpes de los jinetes sacuden a todos los enemigos de alrededor.', 'The blows of your riders strike all the enemies around the target.'), apply: (m) => { m.riderSplash = 60; } },
  { id: 'immortals', name: t('Los Inmortales', 'The Immortals'), icon: 'phoenix', pair: ['mail', 'blood'], desc: t('Cada tropa que cae se levanta una vez, con media vida.', 'Each troop that falls rises once, with half its health.'), apply: (m) => { m.immortal = true; } },
  { id: 'eyes', name: t('Ojos de la frontera', 'Eyes of the Frontier'), icon: 'camp', pair: ['frontier', 'bolts'], desc: t('Los campamentos disparan flechas, como una torre.', 'Your camps shoot arrows, like a tower.'), apply: (m) => { m.campArrows = true; } },
  { id: 'golden', name: t('Edad de oro', 'Golden Age'), icon: 'coin', pair: ['veins', 'treasury'], desc: t('Cada asalto superado trae 8 segundos de Frenesí.', 'Each raid you clear brings 8 seconds of Frenzy.'), apply: (m) => { m.feast = 8 * PACE; } },
  { id: 'people', name: t('El pueblo en armas', 'People in Arms'), icon: 'soldier', pair: ['levy', 'conscription'], desc: t('Llega un soldado gratis cada 10 segundos.', 'A free soldier arrives every 10 seconds.'), apply: (m) => recruit(m, 10 * PACE) },
  { id: 'bastion', name: t('Bastión eterno', 'Eternal Bastion'), icon: 'wall', pair: ['masons', 'repair'], desc: t('El castillo y las torres disparan un 60% más rápido.', 'The castle and the towers shoot 60% faster.'), apply: (m) => { m.towerRate = 1.6; } },
];
/** The unions that a decree belongs to. */
export const unionsOf = (id: string): Union[] => UNIONS.filter((u) => u.pair.includes(id));

export interface TreeNode {
  id: string;
  name: string;
  desc: string;
  /** Legacy cost of each level. The length is the maximum level. */
  costs: number[];
  requires?: string;
  /** Position in the tree screen, in percent. */
  x: number;
  y: number;
  icon: string;
  apply: (m: Mods, level: number) => void;
}

export const TREE: TreeNode[] = [
  { id: 'hearth', name: t('Hoguera', 'Hearth'), desc: t('+1 aldeano inicial.', '+1 starting villager.'), costs: [2, 10, 29], x: 50, y: 50, icon: 'villager', apply: (m, l) => { m.startVillagers += l; } },

  // Economy, to the left.
  { id: 'bags', name: t('Alforjas', 'Saddlebags'), desc: t('+30% de carga por viaje.', '+30% carried per trip.'), costs: [4, 11, 22, 41, 72], requires: 'hearth', x: 35, y: 50, icon: 'food', apply: (m, l) => { m.carry *= 1 + 0.3 * l; } },
  { id: 'boots', name: t('Botas', 'Boots'), desc: t('+15% de velocidad de los aldeanos.', '+15% villager speed.'), costs: [6, 18, 38], requires: 'bags', x: 22, y: 36, icon: 'boot', apply: (m, l) => { m.villagerSpeed *= 1 + 0.15 * l; } },
  { id: 'pantry', name: t('Despensa', 'Pantry'), desc: t('+40 de comida y madera al empezar.', '+40 starting food and wood.'), costs: [5, 14, 34], requires: 'bags', x: 22, y: 64, icon: 'wood', apply: (m, l) => { m.startStock += 40 * l; } },
  { id: 'settlers', name: t('Colonos', 'Settlers'), desc: t('Empiezas con un campamento en un yacimiento cercano.', 'You start with a camp at a nearby site.'), costs: [17, 31, 48], requires: 'pantry', x: 9, y: 64, icon: 'camp', apply: (m, l) => { m.startCamps += l; } },
  { id: 'foreman', name: t('Capataz', 'Foreman'), desc: t('Entrena aldeanos solo. Se puede apagar.', 'Trains villagers for you. You can turn it off.'), costs: [26], requires: 'boots', x: 9, y: 36, icon: 'villager', apply: (m) => { m.autoTrain = true; } },

  // War, to the right.
  { id: 'edge', name: t('Filo', 'Sharp Edge'), desc: t('+35% de daño de las tropas.', '+35% troop damage.'), costs: [4, 11, 22, 41, 72], requires: 'hearth', x: 65, y: 50, icon: 'sword', apply: (m, l) => { m.troopDamage *= 1 + 0.35 * l; } },
  { id: 'leather', name: t('Cuero', 'Leather'), desc: t('+40% de vida de las tropas.', '+40% troop health.'), costs: [6, 18, 38], requires: 'edge', x: 78, y: 36, icon: 'shield', apply: (m, l) => { m.troopHp *= 1 + 0.4 * l; } },
  { id: 'veterans', name: t('Veteranos', 'Veterans'), desc: t('+2 soldados al empezar.', '+2 starting soldiers.'), costs: [17, 43], requires: 'leather', x: 91, y: 36, icon: 'soldier', apply: (m, l) => { m.startSoldiers += 2 * l; } },
  { id: 'fletcher', name: t('Flechero', 'Fletcher'), desc: t('+40% de daño de torres y castillo.', '+40% tower and castle damage.'), costs: [6, 16, 31, 58], requires: 'edge', x: 78, y: 64, icon: 'tower', apply: (m, l) => { m.towerDamage *= 1 + 0.4 * l; } },
  { id: 'walls', name: t('Muralla', 'Walls'), desc: t('+40% de vida del castillo.', '+40% castle health.'), costs: [16, 22, 43], requires: 'fletcher', x: 91, y: 64, icon: 'wall', apply: (m, l) => { m.tcHp *= 1 + 0.4 * l; } },

  // The king, to the top.
  { id: 'fist', name: t('Voz del rey', "King's Voice"), desc: t('La Arenga suma 20 puntos porcentuales a la bonificación de daño de las tropas.', 'The Rally adds 20 percentage points to its troop damage bonus.'), costs: [3, 10, 22, 43], requires: 'hearth', x: 50, y: 25, icon: 'hand', apply: (m, l) => { m.rallyBonus += 0.2 * l; } },
  { id: 'speech', name: t('Oratoria', 'Oratory'), desc: t('La Arenga dura más y se recarga antes.', 'The Rally lasts longer and recharges sooner.'), costs: [6, 17, 36], requires: 'fist', x: 38, y: 10, icon: 'horn', apply: (m, l) => { m.rallyDuration += 1.5 * l; m.rallyCooldown -= 3 * l; } },
  { id: 'luck', name: t('Fortuna', 'Fortune'), desc: t('Los cofres aparecen un 30% más y valen un 30% más.', 'Chests appear 30% more often and are worth 30% more.'), costs: [6, 17, 36], requires: 'fist', x: 62, y: 10, icon: 'chest', apply: (m, l) => { m.chestRate *= 1 + 0.3 * l; m.chestValue *= 1 + 0.3 * l; } },

  // Legacy, to the bottom.
  { id: 'chronicle', name: t('Crónica', 'Chronicle'), desc: t('+15% de Legado por asalto.', '+15% Legacy per raid.'), costs: [5, 14, 29, 50], requires: 'hearth', x: 50, y: 75, icon: 'book', apply: (m, l) => { m.legacy *= 1 + 0.15 * l; } },
  { id: 'watch', name: t('Vigía', 'Lookout'), desc: t('Los aldeanos huyen solos del peligro y vuelven después.', 'Villagers run from danger on their own and come back later.'), costs: [22], requires: 'chronicle', x: 38, y: 88, icon: 'bell', apply: (m) => { m.autoBell = true; } },
  { id: 'phoenix', name: t('Fénix', 'Phoenix'), desc: t('Una vez por partida, el castillo renace con la mitad de su vida.', 'Once per run, the castle rises again with half of its health.'), costs: [54], requires: 'chronicle', x: 62, y: 88, icon: 'phoenix', apply: (m) => { m.phoenix = true; } },
  { id: 'council', name: t('Consejo', 'Council'), desc: t('Un cambio más de decretos en cada partida.', 'One more decree reroll in each run.'), costs: [18, 42], requires: 'watch', x: 24, y: 88, icon: 'scroll', apply: (m, l) => { m.rerolls += l; } },
  { id: 'dynasty', name: t('Dinastía', 'Dynasty'), desc: t('×1,13 de carga y de daño y vida de las tropas. No tiene final cercano.', '×1.13 load, troop damage and troop health. It goes on for generations.'), costs: Array.from({ length: 60 }, (_, i) => Math.round(80 * 1.2 ** i)), requires: 'phoenix', x: 76, y: 88, icon: 'crown', apply: (m, l) => { m.carry *= 1.13 ** l; m.troopDamage *= 1.13 ** l; m.troopHp *= 1.13 ** l; } },

  // What a conqueror needs, in the corners.
  { id: 'steward', name: t('Senescal', 'Steward'), desc: t('Compra solo las herramientas y la forja cuando cuestan poco. Se puede apagar.', 'Buys tools and forge levels for you when they are cheap. You can turn it off.'), costs: [70], requires: 'foreman', x: 9, y: 12, icon: 'tools', apply: (m) => { m.autoForge = true; } },
  { id: 'caravans', name: t('Caravanas', 'Caravans'), desc: t('El tributo de las tierras conquistadas crece un 60%.', 'The tribute of the conquered lands grows by 60%.'), costs: [40, 90, 180, 350, 700], requires: 'settlers', x: 9, y: 88, icon: 'cart', apply: (m, l) => { m.tributeRate *= 1 + 0.6 * l; } },
  { id: 'march', name: t('Gran marcha', 'Great March'), desc: t('Llevas 6 tropas más a la siguiente tierra.', 'Take 6 more troops to the next land.'), costs: [45, 100, 200], requires: 'veterans', x: 91, y: 12, icon: 'flag', apply: (m, l) => { m.marchTroops += 6 * l; } },
  { id: 'masons', name: t('Maestros de obra', 'Master Builders'), desc: t('La Maravilla cuesta un 12% menos.', 'The Wonder costs 12% less.'), costs: [50, 110, 220, 420], requires: 'walls', x: 91, y: 88, icon: 'wonder', apply: (m, l) => { m.wonderCost *= 1 - 0.12 * l; } },
];

/** What the crowns of a New Era buy. These change how the player plays, and no era takes them away. */
export const CROWNS: TreeNode[] = [
  { id: 'glory', name: t('Gloria', 'Glory'), desc: t('×1,5 de carga y de daño y vida de las tropas.', '×1.5 load, troop damage and troop health.'), costs: Array.from({ length: 60 }, (_, i) => 1 + (i >> 1)), x: 50, y: 50, icon: 'crown', apply: (m, l) => { m.carry *= 1.5 ** l; m.troopDamage *= 1.5 ** l; m.troopHp *= 1.5 ** l; } },
  { id: 'king', name: t('El Rey', 'The King'), desc: t('El rey lucha en persona. Acude donde lanzas la Arenga, golpea en área y vuelve si cae.', 'The king fights in person. He goes where you Rally, hits an area, and comes back if he falls.'), costs: [3, 4, 6, 9], requires: 'glory', x: 50, y: 18, icon: 'king', apply: (m, l) => { m.king = 2 ** (l - 1); } },
  { id: 'lineage', name: t('Estirpes', 'Lineages'), desc: t('Eliges un pueblo al empezar cada partida. Cada uno juega de otra manera.', 'Choose a people before each run. Each one plays in its own way.'), costs: [3], requires: 'glory', x: 20, y: 34, icon: 'shield', apply: () => {} },
  { id: 'heritage', name: t('Herencia feudal', 'Feudal Heritage'), desc: t('Empiezas en la Edad Feudal, con su monumento.', 'You start in the Feudal Age, with its landmark.'), costs: [4], requires: 'glory', x: 80, y: 34, icon: 'house-0', apply: (m) => { m.headStart = true; } },
  { id: 'marshal', name: t('Mariscal', 'Marshal'), desc: t('Entrena tropas solo cuando te sobran recursos. Se puede apagar.', 'Trains troops for you when you have resources to spare. You can turn it off.'), costs: [3], requires: 'glory', x: 20, y: 68, icon: 'soldier', apply: (m) => { m.autoArmy = true; } },
  { id: 'memory', name: t('Memoria', 'Memory'), desc: t('Cada Nueva Era conserva un nivel más de cada mejora de Legado que tengas.', 'Each New Era keeps one more level of every Legacy upgrade that you own.'), costs: [2, 4, 7], requires: 'glory', x: 50, y: 82, icon: 'book', apply: () => {} },
  { id: 'oracle', name: t('Oráculo', 'Oracle'), desc: t('Empiezas cada partida con un decreto.', 'You start each run with a decree.'), costs: [3, 6], requires: 'glory', x: 80, y: 68, icon: 'scroll', apply: (m, l) => { m.startDecrees += l; } },
];

/** A people that the player leads for one run. The crowns open them. */
export interface Civ { id: string; name: string; desc: string; icon: string; apply: (m: Mods) => void }
export const CIVS: Civ[] = [
  { id: 'kingdom', name: t('El Reino', 'The Kingdom'), icon: 'crown', desc: t('Tu gente de siempre. Sin ventajas ni pegas.', 'Your own people. No gifts and no flaws.'), apply: () => {} },
  { id: 'english', name: t('Ingleses', 'English'), icon: 'archer', desc: t('Arqueros con un 60% más de daño y un 30% más de alcance. Los jinetes hacen la mitad de daño.', 'Archers deal 60% more damage and reach 30% further. Riders deal half damage.'), apply: (m) => { m.archerDamage *= 1.6; m.archerRange *= 1.3; m.riderDamage *= 0.5; } },
  { id: 'french', name: t('Franceses', 'French'), icon: 'rider', desc: t('Jinetes con el doble de daño. Las torres hacen la mitad.', 'Riders deal double damage. Towers deal half.'), apply: (m) => { m.riderDamage *= 2; m.towerDamage *= 0.5; } },
  { id: 'abbasid', name: t('Abasíes', 'Abbasids'), icon: 'book', desc: t('Los aldeanos traen un 60% más. Las tropas tienen un 25% menos de vida.', 'Villagers bring 60% more. Troops have 25% less health.'), apply: (m) => { m.carry *= 1.6; m.troopHp *= 0.75; } },
  { id: 'rus', name: t('Rus', 'Rus'), icon: 'raider', desc: t('Cada enemigo suelta el triple de oro y las torres cuestan la mitad. El castillo tiene un 30% menos de vida.', 'Enemies drop three times the gold and towers cost half. The castle has 30% less health.'), apply: (m) => { m.bounty *= 3; m.towerCost *= 0.5; m.tcHp *= 0.7; } },
];
