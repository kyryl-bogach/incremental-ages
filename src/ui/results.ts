import './results.css';
import { t } from '../language.ts';
import { seconds } from '../clock.ts';
import { icon } from '../render/sprites.ts';
import { BOSS_NAME, ENEMY, LANDS, RESOURCES, STAGES, TREE, TROOP_KINDS, TROOPS, WONDER, type TroopKind } from '../sim/data.ts';
import { FEATS, type Feat } from '../sim/feats.ts';
import type { Game } from '../sim/game.ts';
import { canBuy, canStartEra, isUnlocked, nextCost, type Meta } from '../sim/meta.ts';
import { emblem, fit, picture } from './art.ts';
import { $, capital, format, touch } from './dom.ts';
import { nextPart, pathOf, stepsDone } from './path.ts';
import { legacyCost, on, show, tributeHtml } from './screen.ts';

/** What the run left behind. `feats` are the ones that it completed. `bonus` is what the first conquest pays over the Legacy of the run. */
export interface Outcome { previousBest: number; elapsed: number; feats: Feat[]; conquered: boolean; bonus: number; /** The troops that go on to the next land, or null. */ army: number | null }
export interface ResultActions { play: () => void; tree: () => void; campaign: () => void; era: () => void; feats: () => void }

/** The nearest upgrade that the player cannot pay yet. */
function nearMiss(meta: Meta): string {
  const node = TREE.filter((n) => isUnlocked(meta, n) && nextCost(meta, n) !== null && nextCost(meta, n)! > meta.legacy)
    .sort((a, b) => nextCost(meta, a)! - nextCost(meta, b)!)[0];
  if (!node) return '';
  const gap = nextCost(meta, node)! - meta.legacy;
  return t(`Te ${gap === 1 ? 'falta' : 'faltan'} ${format(gap)} de Legado para «${node.name}».`, `You need ${format(gap)} more Legacy for “${node.name}”.`);
}

/** How many troops of this kind the stock would still pay. Each one costs more than the last. */
function affordable(g: Game, kind: TroopKind): number {
  const cost = g.troopCost(kind), left = { ...g.stock };
  for (let n = 0; ; n++) {
    const k = TROOPS[kind].costGrowth ** n;
    if (n === 99 || RESOURCES.some((r) => (cost[r] ?? 0) * k > left[r])) return n;
    for (const r of RESOURCES) left[r] -= (cost[r] ?? 0) * k;
  }
}

/** One sentence about the end of the run, and only the most useful one. */
function lesson(g: Game): string {
  const { stage, left } = g.wonder, who = BOSS_NAME[g.place.boss]!, percent = (n: number) => `${Math.max(1, Math.round(n * 100))}%`;
  if (g.tc.hp > 0) return t('Te retiraste con el castillo en pie.', 'You withdrew while the castle still stood.');
  if (g.final) {
    const boss = g.enemies.find((e) => ENEMY[e.kind].boss);
    return boss ? t(`${capital(who)} resistió con un ${percent(boss.hp / boss.maxHp)} de su vida${boss.lives > 1 ? ', y aún podía levantarse' : ''}.`, `${who} held on with ${percent(boss.hp / boss.maxHp)} health${boss.lives > 1 ? ', and could still rise again' : ''}.`) : '';
  }
  const near = g.enemies.filter((e) => Math.hypot(e.x - g.town.x, e.y - g.town.y) < 200), answer = near.filter((e) => e.wave === 0).length;
  if (answer > 0 && answer * 2 >= near.length) return t('La horda responde a cada fase de la Maravilla. Prepara el ejército antes de pagar la siguiente.', 'The horde answers to each stage of the Wonder. Prepare your army before you pay for the next one.');
  if (left > 0 && left < WONDER.time / 2) {
    const n = Math.ceil(seconds(left)), { name } = STAGES[stage];
    return t(`${n === 1 ? 'Faltaba 1 segundo' : `Faltaban ${n} segundos`} para terminar «${name}».`, `You were ${n} ${n === 1 ? 'second' : 'seconds'} away from “${name}”.`);
  }
  if (stage === STAGES.length - 1 && left === 0) {
    const part = nextPart(g), price = part < 0.2 ? '' : t(` Tenías el ${percent(part)} del precio.`, ` You had ${percent(part)} of the price.`);
    return t('A la Maravilla le faltaba una sola fase.', 'The Wonder was one stage away.') + price;
  }
  const rams = g.enemies.filter((e) => ENEMY[e.kind].siege && Math.hypot(e.x - g.town.x, e.y - g.town.y) < 130).length;
  if (rams > 0) return t(`${rams === 1 ? 'Un ariete echó' : `${rams} arietes echaron`} abajo el castillo. Las tropas que los rodean los frenan: ponles delante un estandarte.`, `${rams === 1 ? 'A ram' : `${rams} rams`} broke the castle. The troops around them hold them back, so put a banner in their way.`);
  const [kind, spare] = TROOP_KINDS.filter((k) => g.unlocked(k)).map((k) => [k, affordable(g, k)] as const).reduce((a, b) => (b[1] > a[1] ? b : a));
  const troops = `${TROOPS[kind].name.toLowerCase()}s`;
  if (spare >= 4) return t(`Quedaron recursos sin gastar para ${spare} ${troops} más.`, `You still had the resources for ${spare} more ${troops}.`);
  const tower = Math.min(...g.sites.map((_, i) => g.towerCost(i)?.wood ?? Infinity));
  if (g.stock.wood > tower * 3) return t(`Quedaron ${format(g.stock.wood)} de madera sin gastar. Una torre cuesta ${format(tower)}.`, `${format(g.stock.wood)} wood was left unspent. A tower costs ${format(tower)}.`);
  if (g.troops.length === 0) return t('No quedaba ninguna tropa para defender el castillo.', 'No troops were left to defend the castle.');
  return t(`Quedaban ${g.enemies.length} enemigos frente a ${g.troops.length} tropas.`, `${g.enemies.length} enemies stood against ${g.troops.length} troops.`);
}

const confetti = () => `<div class="confetti">${Array.from({ length: 34 }, (_, i) => `<i style="--x:${(i * 37) % 101};--d:${((i * 53) % 29) / 10}s;--t:${2.6 + ((i * 17) % 20) / 10}s;--c:var(--${['gold', 'red', 'blue', 'green', 'bone'][i % 5]})"></i>`).join('')}</div>`;

export function showResults(g: Game, meta: Meta, outcome: Outcome, go: ResultActions): void {
  const { elapsed, feats, previousBest, bonus, conquered } = outcome, won = g.over === 'victory', { name } = g.place;
  // The speeds are a list of rewards in main.ts. This one comes with the first conquest of the save.
  const faster = conquered && meta.wins === 1;
  const next = LANDS[g.land + 1], marches = outcome.army !== null && next !== undefined, era = won && !next && canStartEra(meta);
  const canSpend = TREE.some((n) => canBuy(meta, n)), record = g.cleared > previousBest, travels = meta.conquered > 0 || meta.era > 0;
  const time = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  const stat = (label: string, value: string | number, note = '') => `<div><dt>${label}</dt><dd>${value}${note ? ` <em>${note}</em>` : ''}</dd></div>`;
  const path = pathOf(g), done = stepsDone(g), goal = path[done];
  const main = marches || era ? '' : canSpend ? 'tree' : 'play', style = (it: string) => (it === main ? 'primary" data-first' : '"');
  const head = won ? `
      <div class="trophy"><div class="rays"></div>${emblem(g.land, touch ? 126 : 210)}<span class="won">${icon('flag', touch ? 2 : 3)}</span></div>
      <h2>${t(`¡${name} es ${name.startsWith('El ') ? 'tuyo' : 'tuya'}!`, `${name} is yours!`)}</h2>`
    : `<h2>${g.tc.hp > 0 ? t('Retirada', 'Withdrawal') : t('El pueblo ha caído', 'The village fell')}</h2><p class="lesson">${lesson(g)}</p>
      <ol class="steps">${path.map((s, i) => `<li class="${i < done ? 'past' : i === done ? 'now' : ''}" style="--i:${i}">${fit(s.icon, touch ? 26 : 36)}</li>`).join('')}</ol>
      ${goal ? `<p class="goal"><b>${t('Próxima meta', 'Next goal')}</b>${g.final ? t(`Vencer a tu rival`, 'Defeat your rival') : goal.name}</p>` : ''}`;
  const el = show(`
    ${won ? confetti() : ''}
    <div class="sheet result${won ? ' won' : ''}">${head}
      <div class="gain">${icon('legacy', 5)}<b>+0</b><span>${t('de Legado', 'Legacy')}</span>${conquered ? `<strong class="bonus" hidden>${t('Primera conquista', 'First conquest')} +${format(bonus)}</strong>` : ''}</div>
      ${conquered ? `<div class="pays"><b>${t('Su tributo es tuyo', 'Its tribute is yours')}</b>${tributeHtml(meta, g.land)}</div>` : ''}
      ${faster ? `<p class="faster">${icon('boot', 2)}${t('Nueva velocidad: 2×', 'New speed: 2×')}</p>` : ''}
      <dl>${stat(t('Asaltos superados', 'Raids cleared'), g.cleared, won ? '' : record ? t('¡récord!', 'record!') : previousBest === 0 ? '' : t(`récord ${previousBest}`, `best ${previousBest}`))}${stat(t('Enemigos vencidos', 'Enemies defeated'), format(g.kills))}${stat(t('Duración', 'Time'), time)}</dl>
      ${feats.length ? `<div class="news">${[...feats].sort((a, b) => b.reward - a.reward).map((f) => `<p>${picture(f.icon, 2)}${f.name}<span class="cost">${icon('legacy', 2)}+${format(f.reward)}</span></p>`).join('')}</div><p class="more"></p>` : ''}
      ${canSpend ? '' : `<p>${nearMiss(meta)}</p>`}
      <div class="buttons">
        ${marches ? `<button class="btn big primary march" data-go="play" data-first>${fit(`land-${next.id}`, touch ? 42 : 84)}<span>${t(`Marchar a ${next.name}`, `March to ${next.name}`)}<small>${t(`Contigo van ${outcome.army} tropas y tus decretos`, `${outcome.army} troops and your decrees go with you`)}</small></span></button>`
          : era ? `<button class="btn big primary march glow" data-go="era" data-first>${icon('era', touch ? 2 : 3)}<span>${t('Empezar una Nueva Era', 'Start a New Era')}<small>${t('Has conquistado el mundo entero', 'You conquered the whole world')}</small></span></button>` : ''}
        <button class="btn big ${style('tree')} data-go="tree">${t('Gastar Legado', 'Spend Legacy')}${legacyCost(meta.legacy)}</button>
        ${marches ? '' : `<button class="btn big ${style('play')} data-go="play">${t('Otra vez', 'Play again')}</button>`}
        ${travels ? `<button class="btn big" data-go="campaign">${t('Mapa', 'Map')}</button>` : ''}
        <button class="btn big" data-go="feats">${t('Hazañas', 'Feats')} ${meta.feats.length}/${FEATS.length}</button></div>
    </div>`, `over${won ? ' victory' : ''}`);

  const list = el.querySelector<HTMLElement>('.news'), more = el.querySelector<HTMLElement>('.more');
  if (list && more) {
    // The layout decides how many feats fit, so the count comes from the page.
    const tell = () => {
      const end = list.getBoundingClientRect().bottom, n = [...list.children].filter((it) => it.getBoundingClientRect().bottom > end + 6).length;
      more.textContent = n > 0 ? t(`y ${n} más`, `and ${n} more`) : '';
    };
    list.addEventListener('scroll', tell, { passive: true });
    new ResizeObserver(tell).observe(list);
  }

  const counter = $('.gain b', el), extra = el.querySelector<HTMLElement>('.bonus'), start = performance.now() + (won ? 700 : 0), LENGTH = 900, PAUSE = 450;
  const ease = (ms: number) => 1 - (1 - Math.max(0, Math.min(1, ms / LENGTH))) ** 3;
  const count = (now: number) => {
    if (!counter.isConnected) return;
    const late = now - start - LENGTH - PAUSE;
    counter.textContent = `+${format(Math.round(g.legacy * ease(now - start) + (extra ? bonus * ease(late) : 0)))}`;
    if (extra && late > 0) extra.hidden = false;
    if (now - start < LENGTH || (extra && late < LENGTH)) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  on(el, 'feats', go.feats);
  on(el, 'tree', go.tree);
  on(el, 'play', go.play);
  on(el, 'campaign', go.campaign);
  on(el, 'era', go.era);
}
