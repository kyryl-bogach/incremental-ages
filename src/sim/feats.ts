import { PACE } from '../clock.ts';
import { t } from '../language.ts';
import { BOSS_WAVES, SITES, WAVES } from './data.ts';
import type { Game } from './game.ts';

/** A goal that pays Legacy once. It gives a reason to play in another way. */
export interface Feat {
  id: string;
  name: string;
  desc: string;
  icon: string;
  reward: number;
  done: (g: Game) => boolean;
}

const won = (g: Game) => g.over === 'victory';
const sites = (g: Game, what: 'camp' | 'tower') => g.sites.filter((s) => s[what]).length;
/** The time that the player sees at normal speed. */
const MINUTE = 60 * PACE;

export const FEATS: Feat[] = [
  { id: 'blood', name: t('Primera sangre', 'First Blood'), desc: t('Supera un asalto.', 'Clear a raid.'), icon: 'raider', reward: 2, done: (g) => g.cleared >= 1 },
  { id: 'pioneer', name: t('Pionero', 'Pioneer'), desc: t('Monta un campamento en un yacimiento lejano.', 'Build a camp at a distant site.'), icon: 'camp', reward: 4, done: (g) => g.sites.some((s, i) => s.camp && SITES[i].rich) },
  { id: 'feudal', name: t('Señor feudal', 'Feudal Lord'), desc: t('Llega a la Edad Feudal.', 'Reach the Feudal Age.'), icon: 'flag', reward: 4, done: (g) => g.age >= 1 },
  { id: 'warlord', name: t('Cazacaudillos', 'Warlord Hunter'), desc: t('Supera el asalto del caudillo.', 'Clear the raid of the warlord.'), icon: 'warlord', reward: 8, done: (g) => g.cleared >= BOSS_WAVES[0] },
  { id: 'untouched', name: t('Ni un rasguño', 'Not a Scratch'), desc: t('Supera el asalto 6 sin que nadie toque el castillo.', 'Clear raid 6 with an untouched castle.'), icon: 'shield', reward: 12, done: (g) => g.cleared >= 6 && g.tcHits === 0 },
  { id: 'treasure', name: t('Buscatesoros', 'Treasure Hunter'), desc: t('Abre 8 cofres en una partida.', 'Open 8 chests in one run.'), icon: 'chest', reward: 8, done: (g) => g.chests >= 8 },
  { id: 'crowd', name: t('Villa próspera', 'Thriving Town'), desc: t('Ten 30 aldeanos a la vez.', 'Have 30 villagers at once.'), icon: 'villager', reward: 10, done: (g) => g.villagers.length >= 30 },
  { id: 'army', name: t('Gran ejército', 'Grand Army'), desc: t('Ten 50 tropas a la vez.', 'Have 50 troops at once.'), icon: 'soldier', reward: 12, done: (g) => g.troops.length >= 50 },
  { id: 'eager', name: t('Impaciente', 'Impatient'), desc: t('Adelanta 6 asaltos y supera el asalto 6.', 'Call 6 raids early and clear raid 6.'), icon: 'hourglass', reward: 12, done: (g) => g.calls >= 6 && g.cleared >= 6 },
  { id: 'towers', name: t('Cinturón de piedra', 'Ring of Stone'), desc: t('Ten torres en 5 yacimientos.', 'Have towers at 5 sites.'), icon: 'tower', reward: 15, done: (g) => sites(g, 'tower') >= 5 },
  { id: 'empire', name: t('Dueño de la frontera', 'Master of the Frontier'), desc: t('Ten un campamento en cada yacimiento.', 'Have a camp at every site.'), icon: 'camp', reward: 15, done: (g) => sites(g, 'camp') === SITES.length },
  { id: 'imperial', name: t('Emperador', 'Emperor'), desc: t('Llega a la Edad Imperial.', 'Reach the Imperial Age.'), icon: 'sword', reward: 15, done: (g) => g.age >= 3 },
  { id: 'slayer', name: t('Azote de la horda', 'Scourge of the Horde'), desc: t('Vence a 120 enemigos en una partida.', 'Defeat 120 enemies in one run.'), icon: 'ram', reward: 20, done: (g) => g.kills >= 120 },
  { id: 'khan', name: t('El fin del Kan', 'End of the Khan'), desc: t(`Supera el asalto ${WAVES.last}.`, `Clear raid ${WAVES.last}.`), icon: 'khan', reward: 40, done: won },
  { id: 'monk', name: t('Austero', 'Austere'), desc: t('Vence al Kan con 25 aldeanos o menos.', 'Defeat the Khan with 25 villagers or fewer.'), icon: 'food', reward: 50, done: (g) => won(g) && g.villagers.length <= 25 },
  { id: 'blitz', name: t('Guerra relámpago', 'Lightning War'), desc: t('Vence al Kan en menos de 8 minutos a velocidad normal.', 'Defeat the Khan in under 8 minutes at normal speed.'), icon: 'boot', reward: 50, done: (g) => won(g) && g.time < 8 * MINUTE },
  { id: 'fury1', name: t('Sin miedo', 'Fearless'), desc: t('Vence al Kan con furia 1.', 'Defeat the Khan at fury 1.'), icon: 'skull', reward: 60, done: (g) => won(g) && g.fury >= 1 },
  { id: 'fury3', name: t('Leyenda', 'Legend'), desc: t('Vence al Kan con furia 3.', 'Defeat the Khan at fury 3.'), icon: 'phoenix', reward: 120, done: (g) => won(g) && g.fury >= 3 },
  { id: 'fury6', name: t('Rey de reyes', 'King of Kings'), desc: t('Vence al Kan con furia 6.', 'Defeat the Khan at fury 6.'), icon: 'crown', reward: 300, done: (g) => won(g) && g.fury >= 6 },
];
