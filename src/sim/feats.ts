import { PACE } from '../clock.ts';
import { t } from '../language.ts';
import { GLORY, LANDS } from './data.ts';
import type { Game } from './game.ts';
import type { Meta } from './meta.ts';

/** A goal that pays Legacy once. It gives a reason to play in another way. */
export interface Feat {
  id: string;
  name: string;
  desc: string;
  icon: string;
  reward: number;
  done: (g: Game, meta: Meta) => boolean;
}

const won = (g: Game, land = 0) => g.over === 'victory' && g.land >= land;
const sites = (g: Game, what: 'camp' | 'tower') => g.sites.filter((s) => s[what]).length;
/** The time that the player sees at normal speed. */
const MINUTE = 60 * PACE;

export const FEATS: Feat[] = [
  { id: 'blood', name: t('Primera sangre', 'First Blood'), desc: t('Supera un asalto.', 'Clear a raid.'), icon: 'raider', reward: 2, done: (g) => g.cleared >= 1 },
  { id: 'pioneer', name: t('Pionero', 'Pioneer'), desc: t('Monta un campamento en un yacimiento lejano.', 'Build a camp at a distant site.'), icon: 'camp', reward: 4, done: (g) => g.sites.some((s, i) => s.camp && g.map[i].rich) },
  { id: 'feudal', name: t('Señor feudal', 'Feudal Lord'), desc: t('Llega a la Edad Feudal.', 'Reach the Feudal Age.'), icon: 'flag', reward: 4, done: (g) => g.age >= 1 },
  { id: 'warlord', name: t('Cazacaudillos', 'Warlord Hunter'), desc: t('Supera el asalto del caudillo.', 'Clear the raid of the warlord.'), icon: 'warlord', reward: 8, done: (g) => g.cleared >= 5 },
  { id: 'untouched', name: t('Ni un rasguño', 'Not a Scratch'), desc: t('Supera el asalto 6 sin que nadie toque el castillo.', 'Clear raid 6 with an untouched castle.'), icon: 'shield', reward: 12, done: (g) => g.cleared >= 6 && g.tcHits === 0 },
  { id: 'treasure', name: t('Buscatesoros', 'Treasure Hunter'), desc: t('Abre 8 cofres en una partida.', 'Open 8 chests in one run.'), icon: 'chest', reward: 8, done: (g) => g.chests >= 8 },
  { id: 'crowd', name: t('Villa próspera', 'Thriving Town'), desc: t('Ten 30 aldeanos a la vez.', 'Have 30 villagers at once.'), icon: 'villager', reward: 10, done: (g) => g.villagers.length >= 30 },
  { id: 'army', name: t('Gran ejército', 'Grand Army'), desc: t('Ten 50 tropas a la vez.', 'Have 50 troops at once.'), icon: 'soldier', reward: 12, done: (g) => g.troops.length >= 50 },
  { id: 'eager', name: t('Impaciente', 'Impatient'), desc: t('Adelanta 6 asaltos y supera el asalto 6.', 'Call 6 raids early and clear raid 6.'), icon: 'hourglass', reward: 12, done: (g) => g.calls >= 6 && g.cleared >= 6 },
  { id: 'towers', name: t('Cinturón de piedra', 'Ring of Stone'), desc: t('Ten torres en 5 yacimientos.', 'Have towers at 5 sites.'), icon: 'tower', reward: 15, done: (g) => sites(g, 'tower') >= 5 },
  { id: 'empire', name: t('Dueño de la frontera', 'Master of the Frontier'), desc: t('Ten un campamento en cada yacimiento.', 'Have a camp at every site.'), icon: 'camp', reward: 15, done: (g) => sites(g, 'camp') === g.sites.length },
  { id: 'imperial', name: t('Emperador', 'Emperor'), desc: t('Llega a la Edad Imperial.', 'Reach the Imperial Age.'), icon: 'sword', reward: 15, done: (g) => g.age >= 3 },
  { id: 'slayer', name: t('Azote de la horda', 'Scourge of the Horde'), desc: t('Vence a 120 enemigos en una partida.', 'Defeat 120 enemies in one run.'), icon: 'ram', reward: 20, done: (g) => g.kills >= 120 },
  { id: 'mason', name: t('Primera piedra', 'First Stone'), desc: t('Termina la primera fase de una Maravilla.', 'Finish the first stage of a Wonder.'), icon: 'wonder', reward: 20, done: (g) => g.wonder.stage >= 1 },
  { id: 'ballista', name: t('Mata gigantes', 'Giant Slayer'), desc: t('Termina la Gran balista.', 'Finish the Great Ballista.'), icon: 'ballista', reward: 30, done: (g) => g.wonder.stage >= 3 },
  { id: 'breaker', name: t('Rompeataques', 'Attack Breaker'), desc: t('Rompe 3 grandes ataques de un jefe en una partida.', 'Break 3 great attacks of a boss in one run.'), icon: 'horn', reward: 30, done: (g) => g.breaks >= 3 },
  { id: 'forged', name: t('Decreto legendario', 'Legendary Decree'), desc: t('Une dos decretos en uno legendario.', 'Join two decrees into a legendary one.'), icon: 'crown', reward: 25, done: (g) => g.unions.length > 0 },
  { id: 'glorious', name: t('Gloria eterna', 'Eternal Glory'), desc: t(`Llega a Gloria ×${GLORY.max}.`, `Reach Glory ×${GLORY.max}.`), icon: 'legacy', reward: 50, done: (g) => g.glory >= GLORY.max },
  { id: 'khan', name: t('El fin del Kan', 'End of the Khan'), desc: t('Conquista El Valle.', 'Conquer The Valley.'), icon: 'khan', reward: 40, done: (g) => won(g) },
  { id: 'monk', name: t('Austero', 'Austere'), desc: t('Conquista una tierra con 25 aldeanos o menos.', 'Conquer a land with 25 villagers or fewer.'), icon: 'food', reward: 60, done: (g) => won(g) && g.villagers.length <= 25 },
  { id: 'blitz', name: t('Guerra relámpago', 'Lightning War'), desc: t('Conquista una tierra en menos de 6 minutos a velocidad normal.', 'Conquer a land in under 6 minutes at normal speed.'), icon: 'boot', reward: 60, done: (g) => won(g) && g.time < 6 * MINUTE },
  { id: 'stone', name: t('Castillo intacto', 'Spotless Castle'), desc: t('Conquista una tierra sin que nadie toque el castillo.', 'Conquer a land with an untouched castle.'), icon: 'town', reward: 80, done: (g) => won(g) && g.tcHits === 0 },
  { id: 'host', name: t('La Gran Hueste', 'The Great Host'), desc: t('Ten 150 tropas a la vez.', 'Have 150 troops at once.'), icon: 'shield', reward: 60, done: (g) => g.troops.length >= 150 },
  { id: 'reaper', name: t('Mil batallas', 'A Thousand Battles'), desc: t('Vence a 500 enemigos en una partida.', 'Defeat 500 enemies in one run.'), icon: 'skull', reward: 80, done: (g) => g.kills >= 500 },
  { id: 'steppe', name: t('Viento del este', 'East Wind'), desc: t(`Conquista ${LANDS[1].name}.`, `Conquer ${LANDS[1].name}.`), icon: 'khatun', reward: 100, done: (g) => won(g, 1) },
  { id: 'north', name: t('Corazón de hielo', 'Heart of Ice'), desc: t(`Conquista ${LANDS[2].name}.`, `Conquer ${LANDS[2].name}.`), icon: 'jarl', reward: 200, done: (g) => won(g, 2) },
  { id: 'desert', name: t('Rey de las arenas', 'King of the Sands'), desc: t(`Conquista ${LANDS[3].name}.`, `Conquer ${LANDS[3].name}.`), icon: 'sultan', reward: 400, done: (g) => won(g, 3) },
  { id: 'horde', name: t('Dueño del mundo', 'Master of the World'), desc: t(`Conquista ${LANDS[4].name}.`, `Conquer ${LANDS[4].name}.`), icon: 'greatkhan', reward: 800, done: (g) => won(g, 4) },
  { id: 'era', name: t('El tiempo vuelve', 'Time Returns'), desc: t('Supera un asalto en una Nueva Era.', 'Clear a raid in a New Era.'), icon: 'hourglass', reward: 100, done: (g, meta) => meta.era > 0 && g.cleared >= 1 },
  { id: 'crowned', name: t('El Rey en persona', 'The King Himself'), desc: t('Conquista una tierra con el Rey en el campo.', 'Conquer a land with the King on the field.'), icon: 'king', reward: 150, done: (g) => won(g) && g.mods.king > 0 },
  { id: 'legend', name: t('Leyenda', 'Legend'), desc: t('Llega a la tercera Nueva Era y supera un asalto.', 'Reach the third New Era and clear a raid.'), icon: 'phoenix', reward: 1000, done: (g, meta) => meta.era >= 3 && g.cleared >= 1 },
];
