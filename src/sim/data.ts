import { seconds } from '../clock.ts';
import { t } from '../language.ts';

// All the balance numbers and content live here. The rules in game.ts read them.

export type Resource = 'food' | 'wood' | 'gold';
export type Cost = Partial<Record<Resource, number>>;

export const RESOURCES: Resource[] = ['food', 'wood', 'gold'];
export const RESOURCE_NAME: Record<Resource, string> = { food: t('Comida', 'Food'), wood: t('Madera', 'Wood'), gold: t('Oro', 'Gold') };

export const MAP = { w: 1280, h: 640 };
export const TC = { x: 640, y: 300, hp: 300, range: 215, damage: 5, period: 0.9 };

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

export const SITES: SiteDef[] = [
  { name: t('Huerto', 'Wheat Field'), resource: 'food', x: 455, y: 215, carry: 3, slots: 4, rich: false, campCost: 35 },
  { name: t('Arboleda', 'Grove'), resource: 'wood', x: 640, y: 480, carry: 3, slots: 4, rich: false, campCost: 35 },
  { name: t('Filón', 'Gold Seam'), resource: 'gold', x: 825, y: 215, carry: 3, slots: 4, rich: false, campCost: 35 },
  { name: t('Pradera fértil', 'Fertile Meadow'), resource: 'food', x: 205, y: 455, carry: 7, slots: 7, rich: true, campCost: 80 },
  { name: t('Bosque antiguo', 'Ancient Forest'), resource: 'wood', x: 1075, y: 455, carry: 7, slots: 7, rich: true, campCost: 80 },
  { name: t('Veta madre', 'Mother Lode'), resource: 'gold', x: 205, y: 105, carry: 7, slots: 7, rich: true, campCost: 80 },
];

export const RALLY = { radius: 150, work: 2.5 };
export const VILLAGER = { carry: 1.2, hp: 14, speed: 72, gatherTime: 1.6, cost: 15, costGrowth: 1.12 };

export type TroopKind = 'soldier' | 'archer' | 'rider';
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
  soldier: { name: t('Soldado', 'Soldier'), ranks: [t('Miliciano', 'Militia'), t('Hombre de armas', 'Man-at-Arms'), t('Espadachín', 'Swordsman'), t('Campeón', 'Champion')], hp: 70, damage: 9, period: 0.75, speed: 92, range: 24, cost: { food: 20, gold: 6 }, costGrowth: 1.1, vsRam: 2, age: 0 },
  archer: { name: t('Arquero', 'Archer'), ranks: [t('Arquero', 'Archer'), t('Arquero', 'Archer'), t('Ballestero', 'Crossbowman'), t('Arbalestero', 'Arbalester')], hp: 38, damage: 8, period: 0.9, speed: 88, range: 135, cost: { food: 20, wood: 35 }, costGrowth: 1.1, vsRam: 0.4, age: 1 },
  rider: { name: t('Jinete', 'Rider'), ranks: [t('Jinete', 'Rider'), t('Jinete', 'Rider'), t('Caballero', 'Knight'), t('Paladín', 'Paladin')], hp: 140, damage: 20, period: 0.8, speed: 180, range: 30, cost: { food: 50, gold: 30 }, costGrowth: 1.12, vsRam: 1, age: 2 },
};
export const TROOP_KINDS = Object.keys(TROOPS) as TroopKind[];
/** Each age multiplies the health and the damage of every troop. */
export const TROOP_AGE = 1.3;
/** Troops fight what comes this near to their banner. Riders use it around the place under attack. */
export const BANNER_RANGE = 210;
export const CAMP = { hp: 90 };
export const TOWER = { hp: 130, damage: 7, period: 0.75, range: 155, cost: 50, costGrowth: 1.9, damageGrowth: 1.7, maxLevel: 3 };

export type EnemyKind = 'raider' | 'ram' | 'khan';
export const ENEMY: Record<EnemyKind, { hp: number; damage: number; period: number; speed: number; range: number; gold: number }> = {
  raider: { hp: 48, damage: 6, period: 0.9, speed: 64, range: 22, gold: 3 },
  ram: { hp: 270, damage: 34, period: 1.6, speed: 32, range: 34, gold: 12 },
  khan: { hp: 420, damage: 14, period: 1, speed: 34, range: 36, gold: 100 },
};
/** Towers and the town center do little to rams. */
export const ARROW_VS_RAM = 0.3;

export const WAVES = { first: 32, interval: 26, last: 15, hpGrowth: 1.71, damageGrowth: 1.24 };

export type WaveKind = 'raid' | 'siege' | 'mixed' | 'khan';
export const WAVE_NAME: Record<WaveKind, string> = {
  raid: t('Saqueadores', 'Raiders'),
  siege: t('Asedio', 'Siege'),
  mixed: t('Asalto mixto', 'Mixed raid'),
  khan: t('El Kan', 'The Khan'),
};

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
  // Set by landmarks.
  goldShare: number;
  freeSoldierEvery: number;
  keep: boolean;
  campYield: number;
  splash: boolean;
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
  goldShare: 0,
  freeSoldierEvery: 0,
  keep: false,
  campYield: 1,
  splash: false,
});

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

/** Age 0 is the start. AGES[i] is what the player gets when moving from age i to i + 1. */
export const START_AGE = t('Alta Edad Media', 'Dark Age');
export const AGES: AgeDef[] = [
  {
    name: t('Edad Feudal', 'Feudal Age'),
    cost: { food: 110, gold: 60 },
    bonus: 5,
    landmarks: [
      { name: t('Gran Mercado', 'Great Market'), icon: 'coin', desc: t('Cada entrega de comida o madera da también un 30% en oro.', 'Each delivery of food or wood also pays 30% of it in gold.'), apply: (m) => { m.goldShare = 0.3; } },
      { name: t('Casa de Armas', 'House of Arms'), icon: 'soldier', desc: t(`Llega un soldado gratis cada ${seconds(SOLDIER_INTERVAL)} segundos.`, `A free soldier arrives every ${seconds(SOLDIER_INTERVAL)} seconds.`), apply: (m) => { m.freeSoldierEvery = SOLDIER_INTERVAL; } },
    ],
  },
  {
    name: t('Edad de los Castillos', 'Castle Age'),
    cost: { food: 420, gold: 260 },
    bonus: 12,
    landmarks: [
      { name: t('Torre del Homenaje', 'The Keep'), icon: 'tower', desc: t('El castillo dispara 3 flechas a la vez, con el doble de daño y más alcance.', 'The castle shoots 3 arrows at a time, with double damage and a longer range.'), apply: (m) => { m.keep = true; } },
      { name: t('Gremio Mayor', 'Grand Guild'), icon: 'camp', desc: t('Los campamentos producen un 70% más.', 'Camps produce 70% more.'), apply: (m) => { m.campYield = 1.7; } },
    ],
  },
  {
    name: t('Edad Imperial', 'Imperial Age'),
    cost: { food: 1300, gold: 900 },
    bonus: 25,
    landmarks: [
      { name: t('Academia de Guerra', 'War Academy'), icon: 'sword', desc: t('Las tropas golpean en área y hacen un 50% más de daño.', 'Troops hit an area and deal 50% more damage.'), apply: (m) => { m.splash = true; m.troopDamage *= 1.5; } },
      { name: t('Palacio Dorado', 'Golden Palace'), icon: 'chest', desc: t('Los cofres aparecen el doble y valen el triple.', 'Chests appear twice as often and are worth three times as much.'), apply: (m) => { m.chestRate *= 2; m.chestValue *= 3; } },
    ],
  },
];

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
  { id: 'hearth', name: t('Hoguera', 'Hearth'), desc: t('+1 aldeano inicial.', '+1 starting villager.'), costs: [2, 16, 48], x: 50, y: 50, icon: 'villager', apply: (m, l) => { m.startVillagers += l; } },

  // Economy, to the left.
  { id: 'bags', name: t('Alforjas', 'Saddlebags'), desc: t('+30% de carga por viaje.', '+30% carried per trip.'), costs: [4, 18, 36, 68, 120], requires: 'hearth', x: 35, y: 50, icon: 'food', apply: (m, l) => { m.carry *= 1 + 0.3 * l; } },
  { id: 'boots', name: t('Botas', 'Boots'), desc: t('+15% de velocidad de los aldeanos.', '+15% villager speed.'), costs: [6, 30, 64], requires: 'bags', x: 22, y: 36, icon: 'boot', apply: (m, l) => { m.villagerSpeed *= 1 + 0.15 * l; } },
  { id: 'pantry', name: t('Despensa', 'Pantry'), desc: t('+40 de comida y madera al empezar.', '+40 starting food and wood.'), costs: [5, 24, 56], requires: 'bags', x: 22, y: 64, icon: 'wood', apply: (m, l) => { m.startStock += 40 * l; } },
  { id: 'settlers', name: t('Colonos', 'Settlers'), desc: t('Empiezas con un campamento en un yacimiento cercano.', 'You start with a camp at a nearby site.'), costs: [28, 52, 80], requires: 'pantry', x: 9, y: 64, icon: 'camp', apply: (m, l) => { m.startCamps += l; } },
  { id: 'foreman', name: t('Capataz', 'Foreman'), desc: t('Entrena aldeanos solo. Se puede apagar.', 'Trains villagers for you. You can turn it off.'), costs: [44], requires: 'boots', x: 9, y: 36, icon: 'villager', apply: (m) => { m.autoTrain = true; } },

  // War, to the right.
  { id: 'edge', name: t('Filo', 'Sharp Edge'), desc: t('+35% de daño de las tropas.', '+35% troop damage.'), costs: [4, 18, 36, 68, 120], requires: 'hearth', x: 65, y: 50, icon: 'sword', apply: (m, l) => { m.troopDamage *= 1 + 0.35 * l; } },
  { id: 'leather', name: t('Cuero', 'Leather'), desc: t('+40% de vida de las tropas.', '+40% troop health.'), costs: [6, 30, 64], requires: 'edge', x: 78, y: 36, icon: 'shield', apply: (m, l) => { m.troopHp *= 1 + 0.4 * l; } },
  { id: 'veterans', name: t('Veteranos', 'Veterans'), desc: t('+2 soldados al empezar.', '+2 starting soldiers.'), costs: [28, 72], requires: 'leather', x: 91, y: 36, icon: 'soldier', apply: (m, l) => { m.startSoldiers += 2 * l; } },
  { id: 'fletcher', name: t('Flechero', 'Fletcher'), desc: t('+40% de daño de torres y castillo.', '+40% tower and castle damage.'), costs: [6, 26, 52, 96], requires: 'edge', x: 78, y: 64, icon: 'tower', apply: (m, l) => { m.towerDamage *= 1 + 0.4 * l; } },
  { id: 'walls', name: t('Muralla', 'Walls'), desc: t('+40% de vida del castillo.', '+40% castle health.'), costs: [16, 36, 72], requires: 'fletcher', x: 91, y: 64, icon: 'wall', apply: (m, l) => { m.tcHp *= 1 + 0.4 * l; } },

  // The king, to the top.
  { id: 'fist', name: t('Voz del rey', "King's Voice"), desc: t('La Arenga suma 20 puntos porcentuales a la bonificación de daño de las tropas.', 'The Rally adds 20 percentage points to its troop damage bonus.'), costs: [3, 16, 36, 72], requires: 'hearth', x: 50, y: 25, icon: 'hand', apply: (m, l) => { m.rallyBonus += 0.2 * l; } },
  { id: 'speech', name: t('Oratoria', 'Oratory'), desc: t('La Arenga dura más y se recarga antes.', 'The Rally lasts longer and recharges sooner.'), costs: [6, 28, 60], requires: 'fist', x: 38, y: 10, icon: 'horn', apply: (m, l) => { m.rallyDuration += 1.5 * l; m.rallyCooldown -= 3 * l; } },
  { id: 'luck', name: t('Fortuna', 'Fortune'), desc: t('Los cofres aparecen un 30% más y valen un 30% más.', 'Chests appear 30% more often and are worth 30% more.'), costs: [6, 28, 60], requires: 'fist', x: 62, y: 10, icon: 'chest', apply: (m, l) => { m.chestRate *= 1 + 0.3 * l; m.chestValue *= 1 + 0.3 * l; } },

  // Legacy, to the bottom.
  { id: 'chronicle', name: t('Crónica', 'Chronicle'), desc: t('+15% de Legado por asalto.', '+15% Legacy per raid.'), costs: [5, 24, 48, 84], requires: 'hearth', x: 50, y: 75, icon: 'book', apply: (m, l) => { m.legacy *= 1 + 0.15 * l; } },
  { id: 'watch', name: t('Vigía', 'Lookout'), desc: t('Los aldeanos huyen solos del peligro y vuelven después.', 'Villagers run from danger on their own and come back later.'), costs: [36], requires: 'chronicle', x: 38, y: 88, icon: 'bell', apply: (m) => { m.autoBell = true; } },
  { id: 'phoenix', name: t('Fénix', 'Phoenix'), desc: t('Una vez por partida, el castillo renace con la mitad de su vida.', 'Once per run, the castle rises again with half of its health.'), costs: [90], requires: 'chronicle', x: 62, y: 88, icon: 'phoenix', apply: (m) => { m.phoenix = true; } },
];
