import { SITES } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';

export interface Progress { rallied: boolean; moved: boolean }

export interface Hint {
  text: string;
  /** The element that the hint talks about. The interface makes it blink. */
  target?: string;
  when: (g: Game) => boolean;
  done: (g: Game, p: Progress) => boolean;
}

/** The first run teaches one thing at a time, when it is useful. */
const HINTS: Hint[] = [
  { text: 'Crea un aldeano. Las cartas se encienden en dorado cuando puedes pagarlas.', target: '[data-act=villager]', when: () => true, done: (g) => g.villagers.length > 2 || g.time > 40 },
  { text: 'Haz clic para usar la Arenga. El círculo aumenta la producción y el daño.', target: '#rally', when: () => true, done: (g, p) => p.rallied || g.time > 75 },
  { text: 'Nadie recoge oro. Pasa el ratón por el Filón y pulsa +, o la tecla 3, para mandar a alguien.', target: '[data-site="2"]', when: (g) => g.villagers.length > 3, done: (g) => g.workers(2) > 0 },
  { text: 'Las flechas rojas marcan el próximo asalto. Crea un soldado.', target: '[data-act=soldier]', when: (g) => g.next.n === 1 && g.next.eta < 16, done: (g) => g.troops.length > 0 || g.next.n > 2 },
  { text: 'Tus soldados siguen al estandarte azul. Arrástralo hasta el círculo rojo, o haz clic derecho allí.', when: (g) => g.troops.length > 0, done: (_, p) => p.moved },
  { text: 'Un campamento multiplica lo que trae cada aldeano. Constrúyelo donde tengas más gente.', target: '.sign:has(.build .ready)', when: (g) => g.stock.wood >= 35 && g.next.n > 1, done: (g) => g.sites.some((s) => s.camp) },
  { text: 'Fuera de la zona del castillo hay yacimientos ricos. Con campamento dan el doble que los cercanos. ¿Te atreves?', target: '[data-site="3"]', when: (g) => g.villagers.length > 8, done: (g) => SITES.some((s, i) => s.rich && g.workers(i) > 0) },
  { text: 'Tienes otro estandarte y el ejército se ha dividido. Pon uno en cada círculo rojo.', when: (g) => g.banners.length > 1 && g.next.eta < 14 && g.next.groups.length > 1, done: (g) => g.banners.length > 1 && g.next.groups.length > 1 && g.next.groups.every((it) => it.target < 0 || g.guards(it.target) > 0) },
];

export const createHints = () => {
  let i = 0;
  return (g: Game, p: Progress): Hint | null => {
    while (i < HINTS.length && HINTS[i].done(g, p)) i++;
    const hint = HINTS[i];
    return hint?.when(g) ? hint : null;
  };
};
