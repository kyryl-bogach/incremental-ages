import { t } from '../language.ts';
import { SITES } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { touch } from './dom.ts';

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
  { text: touch
      ? t('Crea un aldeano. Mantén pulsado para ver la ayuda.', 'Train a villager. Hold a card for help.')
      : t('Crea un aldeano. Las cartas se encienden en dorado cuando puedes pagarlas.', 'Train a villager. Cards turn gold when you can afford them.'),
    target: '[data-act=villager]', when: () => true, done: (g) => g.villagers.length > 2 || g.time > 40 },
  { text: touch
      ? t('Toca Arenga y luego un yacimiento.', 'Tap Rally, then a site to boost production.')
      : t('Haz clic para usar la Arenga. El círculo aumenta la producción y el daño.', 'Click to Rally. The circle boosts production and damage.'),
    target: '#rally', when: () => true, done: (g, p) => p.rallied || g.time > 75 },
  { text: touch
      ? t('Toca la moneda del Filón y pulsa +.', 'Tap the coin by the castle, then + to mine gold.')
      : t('Nadie recoge oro. Pasa el ratón por el Filón y pulsa +, o la tecla 3, para mandar a alguien.', 'Nobody is mining gold. Hover over the Gold Seam and click +, or press 3 to send a villager.'),
    target: touch ? '[data-marker="2"]' : '[data-site="2"]', when: (g) => g.villagers.length > 2, done: (g) => g.workers(2) > 0 },
  { text: touch
      ? t('Prepara la defensa. Crea un soldado con comida y oro.', 'Prepare to defend. Train a soldier with food and gold.')
      : t('Las flechas rojas marcan el próximo asalto. Prepara la defensa: crea un soldado con comida y oro.', 'Red arrows mark the next raid. Prepare to defend: train a soldier with food and gold.'),
    target: '[data-act=soldier]', when: (g) => g.next.n === 1 && g.next.eta < 22, done: (g) => g.troops.length > 0 || g.next.n > 2 },
  { text: touch
      ? t('Arrastra el estandarte azul hasta el círculo rojo.', 'Drag the blue banner to the red circle.')
      : t('Tus soldados siguen al estandarte azul. Arrástralo hasta el círculo rojo, o haz clic derecho allí.', 'Soldiers follow the blue banner. Drag it to the red circle or right-click there.'),
    when: (g) => g.troops.length > 0, done: (_, p) => p.moved },
  { text: touch
      ? t('Has ganado Legado. Al caer, compra mejoras para siempre.', 'You earned Legacy. When you fall, it buys permanent upgrades.')
      : t('Has ganado Legado. Cuando el pueblo caiga, compra con él mejoras para siempre.', 'You earned Legacy. When the village falls, it buys permanent upgrades.'),
    target: '.legacy', when: (g) => g.legacy > 0, done: (g) => g.next.n > 2 && g.next.eta < 14 },
  { text: touch
      ? t('Toca un yacimiento activo y crea un campamento.', 'Tap a site with workers and build a camp.')
      : t('Un campamento multiplica lo que trae cada aldeano. Constrúyelo donde tengas más gente.', 'A camp boosts each delivery. Build one at your busiest site.'),
    target: '.sign:has(.build .ready)', when: (g) => g.stock.wood >= 35 && g.next.n > 1, done: (g) => g.sites.some((s) => s.camp) },
  { text: touch
      ? t('Los yacimientos lejanos con campamento dan el doble.', 'Distant sites with camps yield twice as much.')
      : t('Fuera de la zona del castillo hay yacimientos ricos. Con campamento dan el doble que los cercanos. ¿Te atreves?', 'Rich sites lie beyond the castle walls. With a camp, they yield twice as much as nearby sites. Worth the risk?'),
    target: touch ? '[data-marker="3"]' : '[data-site="3"]', when: (g) => g.villagers.length > 8, done: (g) => SITES.some((s, i) => s.rich && g.workers(i) > 0) },
  { text: touch
      ? t('Tienes otro estandarte. Pon uno en cada círculo rojo.', 'You have a new banner. Put one in each red circle.')
      : t('Tienes otro estandarte y el ejército se ha dividido. Pon uno en cada círculo rojo.', 'Your army has split between two banners. Put one in each red circle.'),
    when: (g) => g.banners.length > 1 && g.next.eta < 14 && g.next.groups.length > 1, done: (g) => g.banners.length > 1 && g.next.groups.length > 1 && g.next.groups.every((it) => it.target < 0 || g.guards(it.target) > 0) },
];

export const createHints = () => {
  let i = 0;
  return (g: Game, p: Progress): Hint | null => {
    while (i < HINTS.length && HINTS[i].done(g, p)) i++;
    const hint = HINTS[i];
    return hint?.when(g) ? hint : null;
  };
};
