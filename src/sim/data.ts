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

export type EnemyKind = 'raider' | 'outrider' | 'ram' | 'warlord' | 'khan';
export const ENEMY: Record<EnemyKind, { hp: number; damage: number; period: number; speed: number; range: number; gold: number }> = {
  raider: { hp: 48, damage: 6, period: 0.9, speed: 64, range: 22, gold: 3 },
  /** Fast and weak. It arrives before the player can move a banner. */
  outrider: { hp: 40, damage: 7, period: 0.8, speed: 125, range: 26, gold: 4 },
  ram: { hp: 270, damage: 34, period: 1.6, speed: 32, range: 34, gold: 12 },
  /** Leads the raids 5 and 10. */
  warlord: { hp: 330, damage: 12, period: 1, speed: 40, range: 30, gold: 40 },
  khan: { hp: 260, damage: 6, period: 1, speed: 34, range: 36, gold: 100 },
};
/** Towers and the town center do little to rams. */
export const ARROW_VS_RAM = 0.3;

export const WAVES = { first: 32, interval: 26, last: 15, easy: 5, hpGrowth: 1.5, lateGrowth: 2, damageGrowth: 1.24 };
/** The first raids teach. After them the horde grows faster than a town can, so only the Legacy takes the player further. */
export const waveHp = (n: number) => WAVES.hpGrowth ** (Math.min(n, WAVES.easy) - 1) * WAVES.lateGrowth ** Math.max(0, n - WAVES.easy);

/** The raids that a warlord leads. */
export const BOSS_WAVES = [5, 10];

export type WaveKind = 'raid' | 'siege' | 'mixed' | 'cavalry' | 'boss' | 'khan';
export const WAVE_NAME: Record<WaveKind, string> = {
  raid: t('Saqueadores', 'Raiders'),
  siege: t('Asedio', 'Siege'),
  mixed: t('Asalto mixto', 'Mixed raid'),
  cavalry: t('Jinetes de la horda', 'Horde riders'),
  boss: t('Caudillo', 'Warlord'),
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
  // Set by the fury of the horde.
  enemyHp: number;
  enemyDamage: number;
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
  enemyHp: 1,
  enemyDamage: 1,
});

/** Each victory opens one more level of fury. The enemies get stronger and the Legacy grows. */
export const FURY = { hp: 1.45, damage: 1.12, legacy: 0.35, victory: 50 };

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
export const DECREE_WAVES = [1, 3, 5, 7, 9, 11, 13];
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
  { id: 'dynasty', name: t('Dinastía', 'Dynasty'), desc: t('+8% de carga y de daño y vida de las tropas. No tiene final cercano.', '+8% load, troop damage and troop health. It goes on for generations.'), costs: Array.from({ length: 50 }, (_, i) => Math.round(80 * 1.15 ** i)), requires: 'phoenix', x: 76, y: 88, icon: 'crown', apply: (m, l) => { m.carry *= 1 + 0.08 * l; m.troopDamage *= 1 + 0.08 * l; m.troopHp *= 1 + 0.08 * l; } },
];
