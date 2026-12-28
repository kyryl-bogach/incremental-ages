import { t } from '../language.ts';
import { BOSS_NAME, ENEMY, WONDER } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { read, write } from '../store.ts';
import { touch } from './dom.ts';

export interface Progress { rallied: boolean; moved: boolean }

export interface Hint {
  id: string;
  text: string;
  /** About the economy. It waits while the enemy goes for the castle. */
  calm?: true;
  /** The element that the hint talks about. The interface makes it blink. */
  target?: string;
  when: (g: Game) => boolean;
  done: (g: Game, p: Progress) => boolean;
}

/** The first run teaches one thing at a time, when it is useful. */
const HINTS: Hint[] = [
  { id: 'learn-villager', calm: true, text: touch
      ? t('Crea un aldeano. Mantén pulsado para ver la ayuda.', 'Train a villager. Hold a card for help.')
      : t('Crea un aldeano. Las cartas se encienden en dorado cuando puedes pagarlas.', 'Train a villager. Cards turn gold when you can afford them.'),
    target: '[data-act=villager]', when: () => true, done: (g) => g.villagers.length > 2 || g.time > 40 },
  { id: 'learn-rally', text: touch
      ? t('Toca Arenga y luego un yacimiento.', 'Tap Rally, then a site to boost production.')
      : t('Haz clic para usar la Arenga. El círculo aumenta la producción y el daño.', 'Click to Rally. The circle boosts production and damage.'),
    target: '#rally', when: () => true, done: (g, p) => p.rallied || g.time > 75 },
  { id: 'learn-gold', calm: true, text: touch
      ? t('Toca la moneda junto al castillo y pulsa +.', 'Tap the coin by the castle, then + to mine gold.')
      : t('Nadie recoge oro. Pasa el ratón por el yacimiento de oro cercano y pulsa +, o la tecla 3, para mandar a alguien.', 'Nobody is mining gold. Hover over the nearby gold site and click +, or press 3 to send a villager.'),
    target: touch ? '[data-marker="2"]' : '[data-site="2"]', when: (g) => g.villagers.length > 2, done: (g) => g.workers(2) > 0 },
  { id: 'learn-soldier', text: touch
      ? t('Prepara la defensa. Crea un soldado con comida y oro.', 'Prepare to defend. Train a soldier with food and gold.')
      : t('Las flechas rojas marcan el próximo asalto. Prepara la defensa: crea un soldado con comida y oro.', 'Red arrows mark the next raid. Prepare to defend: train a soldier with food and gold.'),
    target: '[data-act=soldier]', when: (g) => g.next.n === 1 && g.next.eta < 22, done: (g) => g.troops.length > 0 || g.next.n > 2 },
  { id: 'learn-banner', text: touch
      ? t('Arrastra el estandarte azul hasta el círculo rojo.', 'Drag the blue banner to the red circle.')
      : t('Tus soldados siguen al estandarte azul. Arrástralo hasta el círculo rojo, o haz clic derecho allí.', 'Soldiers follow the blue banner. Drag it to the red circle or right-click there.'),
    when: (g) => g.troops.length > 0, done: (_, p) => p.moved },
  { id: 'learn-legacy', calm: true, text: touch
      ? t('Has ganado Legado. Al caer, compra mejoras para siempre.', 'You earned Legacy. When you fall, it buys permanent upgrades.')
      : t('Has ganado Legado. Cuando el pueblo caiga, compra con él mejoras para siempre.', 'You earned Legacy. When the village falls, it buys permanent upgrades.'),
    target: '.legacy', when: (g) => g.legacy > 0, done: (g) => g.next.n > 2 && g.next.eta < 14 },
  { id: 'learn-camp', calm: true, text: touch
      ? t('Toca un yacimiento activo y crea un campamento.', 'Tap a site with workers and build a camp.')
      : t('Un campamento multiplica lo que trae cada aldeano. Constrúyelo donde tengas más gente.', 'A camp boosts each delivery. Build one at your busiest site.'),
    target: '.sign:has(.build .ready)', when: (g) => g.stock.wood >= 35 && g.next.n > 1, done: (g) => g.sites.some((s) => s.camp) },
  { id: 'learn-rich', calm: true, text: touch
      ? t('Los yacimientos lejanos con campamento dan el doble.', 'Distant sites with camps yield twice as much.')
      : t('Fuera de la zona del castillo hay yacimientos ricos. Con campamento dan el doble que los cercanos. ¿Te atreves?', 'Rich sites lie beyond the castle walls. With a camp, they yield twice as much as nearby sites. Worth the risk?'),
    target: touch ? '[data-marker="3"]' : '[data-site="3"]', when: (g) => g.villagers.length > 8, done: (g) => g.map.some((s, i) => s.rich && g.workers(i) > 0) },
  { id: 'learn-banners', text: touch
      ? t('Tienes otro estandarte. Pon uno en cada círculo rojo.', 'You have a new banner. Put one in each red circle.')
      : t('Tienes otro estandarte y el ejército se ha dividido. Pon uno en cada círculo rojo.', 'Your army has split between two banners. Put one in each red circle.'),
    when: (g) => g.banners.length > 1 && g.next.eta < 14 && g.next.groups.length > 1, done: (g) => g.banners.length > 1 && g.next.groups.length > 1 && g.next.groups.every((it) => it.target < 0 || g.guards(it.target).ready + g.guards(it.target).coming > 0) },
];

/** What appears later. Each one shows once in the life of a save, in any run, for a short time. */
interface News { id: string; calm?: true; text: string | ((g: Game) => string); target?: string; when: (g: Game) => boolean; done?: (g: Game) => boolean }
const NEWS: News[] = [
  { id: 'boss', text: (g) => t(`Vence a tu rival y la tierra es tuya. Lleva todos los estandartes al castillo.`, `Defeat ${BOSS_NAME[g.place.boss]!.replace(/^The/, 'the')} and the land is yours. Bring every banner to the castle.`), when: (g) => g.final },
  { id: 'strike', text: touch
      ? t('El jefe prepara un gran ataque. Toca Arenga para romperlo.', 'The boss prepares a great attack. Tap Rally to break it.')
      : t('El jefe prepara un gran ataque. Pulsa X para romperlo y aturdirlo, o saca a tus tropas de lo rojo.', 'The boss prepares a great attack. Press X to break it and stun him, or take your troops off the red ground.'),
    target: '#rally', when: (g) => g.strike !== null, done: (g) => g.strike === null },
  { id: 'glory', calm: true, text: touch
      ? t('Gloria: cada asalto limpio refuerza a tus tropas. Que no toquen el castillo.', 'Glory: each clean raid makes your troops stronger. Keep the castle safe.')
      : t('Has ganado Gloria. Cada asalto limpio refuerza a tus tropas y da más Legado. Si tocan el castillo o derriban un edificio, la pierdes.', 'You earned Glory. Each clean raid makes your troops stronger and gives more Legacy. A hit on the castle or a lost building ends it.'),
    target: '.chip.glory', when: (g) => g.glory > 0 },
  { id: 'wall', calm: true, text: touch
      ? t('Con el escudo en el estandarte, tus tropas aguantan más. Se pierde al moverlo.', 'With the shield on a banner, your troops take less damage. Moving it breaks the wall.')
      : t('Escudo en el estandarte: tus soldados han formado un muro y reciben menos daño. Si lo mueves, tardan un poco en formar otra vez.', 'A shield on the banner: your soldiers formed a wall and take less damage. If you move it, they need a moment to form again.'),
    when: (g) => g.time > 60 && g.next.n > 2 && g.banners.some((_, i) => g.walled(i) && g.troops.some((it) => g.walls(it) && it.squad === i)) },
  { id: 'ram', text: touch
      ? t('Un ariete va al castillo. Rodéalo con tropas y no avanzará.', 'A ram heads for the castle. Surround it to hold it.')
      : t('Un ariete va hacia el castillo. Lleva allí un estandarte: las tropas que lo rodean lo frenan, y los soldados lo rompen.', 'A ram heads for the castle. Bring a banner: the troops around it hold it back, and soldiers break it.'),
    when: (g) => g.enemies.some((e) => ENEMY[e.kind].siege && e.target < 0 && Math.hypot(e.x - g.town.x, e.y - g.town.y) < 420), done: (g) => g.enemies.every((e) => !ENEMY[e.kind].siege) },
  { id: 'storm', text: touch
      ? t('Ventisca: todos van despacio y el trabajo rinde la mitad.', 'Blizzard: everybody is slow and the work yields half.')
      : t('Ventisca. Todos andan despacio, también la horda, y el trabajo rinde la mitad hasta que pase.', 'Blizzard. Everybody walks slowly, the horde too, and the work yields half until it ends.'), when: (g) => g.storm > 0 },
  { id: 'pay', calm: true, text: touch
      ? t('Ya puedes pagar la Maravilla. La horda responderá.', 'You can pay for the Wonder now. The horde will answer.')
      : t('Ya puedes pagar la primera fase de la Maravilla. La horda verá las obras, así que prepara la defensa.', 'You can pay for the first stage of the Wonder. The horde will see the works, so prepare to defend.'),
    target: '[data-act=age]', when: (g) => g.canPay(g.wonderCost), done: (g) => g.wonder.left > 0 || g.wonder.stage > 0 },
  { id: 'wonder', calm: true, text: touch
      ? t('Ahora levanta la Maravilla. Cada fase da un poder.', 'Now raise the Wonder. Each stage gives a power.')
      : t('Ahora levanta la Maravilla. Cada fase da un poder para la batalla final, y la última la adelanta.', 'Now raise the Wonder. Each stage gives a power for the final battle, and the last one brings it early.'),
    target: '[data-act=age]', when: (g) => g.age >= WONDER.age, done: (g) => g.wonder.left > 0 || g.wonder.stage > 0 },
  { id: 'king', text: touch
      ? t('El Rey acude donde lances la Arenga.', 'The King goes where you Rally.')
      : t('El Rey lucha contigo. Acude al lugar donde lances la Arenga, y vuelve si cae.', 'The King fights with you. He goes where you Rally, and he comes back if he falls.'),
    target: '#rally', when: (g) => g.mods.king > 0 && g.time > 4, done: (g) => g.rally.cooldown > 0 && g.time > 10 },
  ...([
    ['steppe', 'east', t('Aquí todos los asaltos vienen del este. Pon ahí tus estandartes.', 'Every raid comes from the east here. Move your banners there.')],
    ['north', 'bridges', t('Los asaltos cruzan el río por dos puentes. Defiéndelos.', 'Raids cross the river on two bridges. Hold the bridges.')],
    ['desert', 'passes', t('Los asaltos entran por las dos bocas del cañón. Defiéndelas.', 'Raids enter through the two ends of the canyon. Hold them.')],
    ['horde', 'moat', t('Tres puentes cruzan la lava. Los asaltos al castillo pasan por ellos.', 'Three bridges cross the lava. Raids on the castle must use them.')],
  ] as const).map(([land, id, text]): News => ({ id, text, when: (g) => g.place.id === land && g.time > 4 })),
  { id: 'caravan', calm: true, text: touch
      ? t('Tus tierras mandan caravanas con recursos.', 'Your lands send caravans with goods.')
      : t('Las tierras conquistadas mandan caravanas con recursos. Cuantas más tierras, más traen.', 'The conquered lands send caravans with goods. More lands bring more.'),
    target: '#stock', when: (g) => g.mods.tribute.gold > 0 && g.time > 9 },
];
const SEEN = 'incremental-ages.news';
/** Seconds of the run that one of them stays. */
const STAY = 7;

/** `lessons` is false when the player already knows the basics. What is new shows in any run. */
export const createHints = (lessons = true) => {
  const seen = new Set((read(SEEN) ?? '').split(','));
  const save = () => write(SEEN, [...seen].filter(Boolean).join(','));
  let now: News | null = null, until = 0;
  return (g: Game, p: Progress): Pick<Hint, 'text' | 'target'> | null => {
    const siege = g.enemies.some((e) => e.target < 0);
    if (now && (g.time > until || now.done?.(g))) now = null;
    // It comes back when the castle is safe.
    if (now?.calm && siege) { seen.delete(now.id); now = null; }
    if (!now && (now = NEWS.find((n) => !seen.has(n.id) && !(n.calm && siege) && n.when(g) && !n.done?.(g)) ?? null)) {
      seen.add(now.id);
      save();
      until = g.time + STAY;
    }
    // A lesson can be done before its turn, or in an earlier run. It never shows after that.
    if (lessons) for (const h of HINTS) if (!seen.has(h.id) && h.done(g, p)) { seen.add(h.id); save(); }
    if (now) return { text: typeof now.text === 'string' ? now.text : now.text(g), target: now.target };
    if (!lessons) return null;
    const hint = HINTS.find((h) => !seen.has(h.id));
    return hint?.when(g) && !(hint.calm && siege) ? hint : null;
  };
};
