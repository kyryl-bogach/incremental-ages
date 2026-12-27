import { t } from '../language.ts';
import { seconds } from '../clock.ts';
import { AGES, baseMods, TREE, WAVES, type Mods, type TreeNode } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { buy, canBuy, isUnlocked, levelOf, nextCost, type Meta } from '../sim/meta.ts';
import { icon } from '../render/sprites.ts';
import { $, decimal, touch } from './dom.ts';

const screen = () => $('#screen');

export function hideScreen(): void {
  if (touch) $('#corner').append($('#settings'));
  screen().hidden = true;
  screen().innerHTML = '';
}

function show(html: string, kind: string): HTMLElement {
  const el = screen();
  el.className = kind;
  el.innerHTML = html;
  el.hidden = false;
  el.querySelector<HTMLElement>('[data-first]')?.focus({ focusVisible: false } as FocusOptions);
  if (touch) el.scrollTop = 0;
  return el;
}

const on = (root: HTMLElement, name: string, run: () => void) => root.querySelector(`[data-go=${name}]`)?.addEventListener('click', run);

const HELP = touch ? `
  <ul class="help" hidden>
    <li>${icon('villager-food-0', 2)}<span>${t('<b>Recolecta.</b> Toca un yacimiento y pulsa + o −. Los aldeanos nuevos van al marcador azul.', '<b>Gather.</b> Tap a site and use + or −. New villagers go to the blue marker.')}</span></li>
    <li>${icon('camp', 2)}<span>${t('<b>Expándete.</b> Construye campamentos en los yacimientos lejanos. Mantén pulsado un control para ver la ayuda.', '<b>Expand.</b> Build camps at distant sites. Hold a control to see what it does.')}</span></li>
    <li>${icon('soldier', 2)}<span>${t('<b>Defiende.</b> Arrastra el estandarte al círculo rojo o toca su número y luego el destino.', '<b>Defend.</b> Drag a banner to the red circle or tap its number and then the destination.')}</span></li>
    <li>${icon('horn', 2)}<span>${t('<b>Arenga.</b> Toca Arenga y luego el mapa para reforzar a tus tropas y aldeanos. Toca los cofres para abrirlos.', '<b>Rally.</b> Tap Rally, then the map, to boost your troops and villagers. Tap chests to open them.')}</span></li>
  </ul>` : `
  <ul class="help" hidden>
    <li>${icon('villager-food-0', 2)}<span>${t('<b>Recolecta.</b> Crea aldeanos y repártelos con los carteles del mapa o las teclas <kbd>1</kbd> a <kbd>6</kbd>.', '<b>Gather.</b> Train villagers and assign them with the map signs or keys <kbd>1</kbd> to <kbd>6</kbd>.')}</span></li>
    <li>${icon('camp', 2)}<span>${t('<b>Expándete.</b> Lo lejano es más rico, pero necesita campamento y atrae los asaltos.', '<b>Expand.</b> Distant sites are richer, but they need camps and attract more raids.')}</span></li>
    <li>${icon('soldier', 2)}<span>${t('<b>Defiende.</b> Las flechas rojas avisan de quién viene y a dónde. Arrastra los estandartes o pulsa <kbd>G</kbd> y haz clic. El ejército se reparte entre ellos.', '<b>Defend.</b> Red arrows show where enemies will attack. Drag a banner or press <kbd>G</kbd> and click. Your army splits between banners.')}</span></li>
    <li>${icon('horn', 2)}<span>${t('<b>Arenga.</b> Haz clic en el mapa para acelerar la recolección y reforzar a las tropas del círculo. También puedes pulsar <kbd>X</kbd> antes. Haz clic en los cofres para abrirlos.', '<b>Rally.</b> Click the map to boost production and damage inside the circle. You can also press <kbd>X</kbd> first. Click chests to open them.')}</span></li>
  </ul>`;

export function showTitle(meta: Meta, go: { play: () => void; tree: () => void }): void {
  const el = show(`
    <div class="title">
      <h1>Incremental Ages</h1>
      <p>${t('Levanta un pueblo. Defiéndelo hasta que caiga. Vuelve más fuerte y vence al Kan.', 'Build a village. Defend it until it falls. Come back stronger and defeat the Khan.')}</p>
      <div class="buttons">
        <button class="btn big primary" data-go="play" data-first>${meta.runs ? t('Jugar otra vez', 'Play again') : t('Empezar', 'Start')}</button>
        ${meta.runs ? `<button class="btn big" data-go="tree">${t('Árbol de Legado', 'Legacy Tree')}<span class="cost">${icon('legacy', 2)}${meta.legacy}</span></button>` : ''}
        <button class="btn big" data-go="help">${t('Cómo se juega', 'How to play')}</button></div>
      ${HELP}
      ${meta.runs ? `<p class="record">${t(
        `Tu récord es el asalto ${meta.bestWave} de ${WAVES.last}, en ${meta.runs} ${meta.runs === 1 ? 'partida' : 'partidas'}.`,
        `Best raid: ${meta.bestWave} of ${WAVES.last} in ${meta.runs} ${meta.runs === 1 ? 'run' : 'runs'}.`,
      )}</p>` : ''}
    </div>`, 'front');
  on(el, 'play', go.play);
  on(el, 'tree', go.tree);
  on(el, 'help', () => { const h = $('.help', el); h.hidden = !h.hidden; });
}

export function showPause(go: { resume: () => void; surrender: () => void }): void {
  const el = show(`
    <div class="sheet"><h2>${t('Pausa', 'Pause')}</h2>${HELP.replace(' hidden', '')}
      <div class="buttons"><button class="btn big primary" data-go="resume" data-first>${t('Seguir', 'Resume')}</button><button class="btn big" data-go="surrender">${t('Rendirse y cobrar el Legado', 'Surrender and collect Legacy')}</button></div>
    </div>`, 'over');
  if (touch) $('.sheet h2', el).after($('#settings'));
  on(el, 'resume', go.resume);
  on(el, 'surrender', go.surrender);
}

export function showLandmarks(g: Game, choose: (i: 0 | 1) => void): void {
  const age = AGES[g.age];
  const el = show(`
    <div class="ages"><h2>${age.name}</h2><p>${t('Elige un monumento para esta partida.', 'Choose a landmark for this run.')}</p>
      <div class="choices">${age.landmarks.map((l, i) => `<button class="choice" data-pick="${i}">${icon(`monument-${g.age * 2 + i}`, 4)}<b>${l.name}</b><span>${l.desc}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>
    </div>`, 'over');
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.pick) as 0 | 1)));
}

/** The nearest upgrade that the player cannot pay yet. */
function nearMiss(meta: Meta): string {
  const node = TREE.filter((n) => isUnlocked(meta, n) && nextCost(meta, n) !== null && nextCost(meta, n)! > meta.legacy)
    .sort((a, b) => nextCost(meta, a)! - nextCost(meta, b)!)[0];
  if (!node) return '';
  const gap = nextCost(meta, node)! - meta.legacy;
  return t(`Te ${gap === 1 ? 'falta' : 'faltan'} ${gap} de Legado para «${node.name}».`, `You need ${gap} more Legacy for “${node.name}”.`);
}

export function showResults(g: Game, meta: Meta, previousBest: number, elapsed: number, go: { play: () => void; tree: () => void }): void {
  const canSpend = TREE.some((n) => canBuy(meta, n)), won = g.over === 'victory';
  const record = g.cleared > previousBest, gap = previousBest - g.cleared + 1;
  const verdict = won ? t('El Kan ha caído. La frontera es tuya.', 'The Khan has fallen. The frontier is yours.')
    : record ? t('Has llegado más lejos que nunca.', 'A new record!')
    : gap === 1 ? t('Te faltó un asalto para batir tu récord.', 'One more raid would have set a new record.') : t(`Te faltaron ${gap} asaltos para batir tu récord.`, `You were ${gap} raids short of a new record.`);
  const time = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  const el = show(`
    <div class="sheet result${won ? ' won' : ''}"><h2>${won ? t('Victoria', 'Victory') : t('El pueblo ha caído', 'The village fell')}</h2><p>${verdict}</p>
      <div class="road">${Array.from({ length: WAVES.last }, (_, i) => `<i class="${i < g.cleared ? 'past' : ''}${i === previousBest - 1 ? ' best' : ''}" style="--i:${i}">${i === WAVES.last - 1 ? icon('skull', 2) : i + 1}</i>`).join('')}</div>
      <div class="gain">${icon('legacy', 5)}<b>+0</b><span>${t('de Legado', 'Legacy')}</span></div>
      <dl><div><dt>${t('Asaltos superados', 'Raids cleared')}</dt><dd>${g.cleared}</dd></div><div><dt>${t('Enemigos vencidos', 'Enemies defeated')}</dt><dd>${g.kills}</dd></div><div><dt>${t('Duración', 'Time')}</dt><dd>${time}</dd></div></dl>
      ${canSpend ? '' : `<p>${nearMiss(meta)}</p>`}
      <div class="buttons"><button class="btn big ${canSpend ? 'primary' : ''}" data-go="tree" ${canSpend ? 'data-first' : ''}>${t('Gastar Legado', 'Spend Legacy')}<span class="cost">${icon('legacy', 2)}${meta.legacy}</span></button>
      <button class="btn big ${canSpend ? '' : 'primary'}" data-go="play" ${canSpend ? '' : 'data-first'}>${t('Otra vez', 'Play again')}</button></div>
    </div>`, 'over');
  const counter = $('.gain b', el), from = performance.now();
  const count = (now: number) => {
    if (!counter.isConnected) return;
    const k = Math.min(1, (now - from) / 900);
    counter.textContent = `+${Math.round(g.legacy * (1 - (1 - k) ** 3))}`;
    if (k < 1) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  on(el, 'tree', go.tree);
  on(el, 'play', go.play);
}

const times = (n: number) => `×${decimal(n)}`, plus = (n: number) => `+${Math.round(n)}`, duration = (n: number) => `${decimal(seconds(n))} s`;
/** What each number of the rules means for the player. */
const FIELDS: Partial<Record<keyof Mods, [label: string, format: (n: number) => string]>> = {
  startVillagers: [t('Aldeanos al empezar', 'Starting villagers'), String], startStock: [t('Comida y madera al empezar', 'Starting food and wood'), plus], startSoldiers: [t('Soldados al empezar', 'Starting soldiers'), String],
  startCamps: [t('Campamentos al empezar', 'Starting camps'), String], carry: [t('Carga por viaje', 'Load per trip'), times], villagerSpeed: [t('Velocidad de los aldeanos', 'Villager speed'), times],
  troopDamage: [t('Daño de las tropas', 'Troop damage'), times], troopHp: [t('Vida de las tropas', 'Troop health'), times], tcHp: [t('Vida del castillo', 'Castle health'), times],
  towerDamage: [t('Daño de torres y castillo', 'Tower and castle damage'), times], rallyDuration: [t('Duración de la Arenga', 'Rally duration'), duration], rallyCooldown: [t('Recarga de la Arenga', 'Rally cooldown'), duration],
  rallyBonus: [t('Daño extra de la Arenga', 'Rally damage bonus'), (n) => `+${Math.round(n * 100)}%`], chestRate: [t('Frecuencia de los cofres', 'Chest frequency'), times], chestValue: [t('Valor de los cofres', 'Chest value'), times], legacy: [t('Legado por asalto', 'Legacy per raid'), times],
};

function effect(node: TreeNode, level: number): string {
  const at = (l: number) => { const m = baseMods(); if (l > 0) node.apply(m, l); return m; };
  const now = at(level), next = at(level + 1), max = level >= node.costs.length;
  return (Object.keys(FIELDS) as (keyof Mods)[]).filter((k) => at(1)[k] !== baseMods()[k]).map((k) => {
    const [label, fmt] = FIELDS[k]!;
    return `<div><dt>${label}</dt><dd>${fmt(now[k] as number)}${max ? '' : ` <em>→ ${fmt(next[k] as number)}</em>`}</dd></div>`;
  }).join('');
}

/** The large sprites need a smaller scale than the icons. */
const ICON_SCALE: Record<string, number> = { villager: 2, soldier: 2, camp: 2, chest: 2, tower: 1 };

const BRANCH: Record<string, string> = {
  hearth: 'root', bags: 'land', boots: 'land', pantry: 'land', settlers: 'land', foreman: 'land', edge: 'war', leather: 'war', veterans: 'war', fletcher: 'war', walls: 'war',
  fist: 'king', speech: 'king', luck: 'king', chronicle: 'lore', watch: 'lore', phoenix: 'lore',
};

export function showTree(meta: Meta, go: { play: () => void; bought: (node: TreeNode) => void }, selected = 'hearth'): void {
  const at = new Map(TREE.map((n) => [n.id, n]));
  const lines = TREE.filter((n) => n.requires).map((n) => {
    const from = at.get(n.requires!)!;
    return `<line x1="${from.x}" y1="${from.y}" x2="${n.x}" y2="${n.y}" class="${BRANCH[n.id]}${levelOf(meta, n.id) ? ' owned' : isUnlocked(meta, n) ? ' open' : ''}" />`;
  }).join('');
  const nodes = TREE.map((n) => {
    const level = levelOf(meta, n.id), cost = nextCost(meta, n), open = isUnlocked(meta, n);
    const state = !open ? 'locked' : cost === null ? 'max' : canBuy(meta, n) ? 'can' : 'poor';
    return `<button class="node ${state} ${BRANCH[n.id]}${level ? ' owned' : ''}" data-id="${n.id}" style="left:${n.x}%;top:${n.y}%" aria-label="${open ? `${n.name}. ${n.desc}` : t('Mejora oculta', 'Hidden upgrade')}">
      <span class="face">${open ? icon(n.icon, ICON_SCALE[n.icon] ?? 4) : icon('lock', 3)}</span>
      <span class="pips">${n.costs.map((_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>
      ${open ? `<b>${n.name}</b>` : ''}<span class="price">${!open ? '' : cost === null ? t('Completa', 'Maxed') : `${icon('legacy', 2)}${cost}`}</span></button>`;
  }).join('');
  const el = show(`
    <div class="tree">
      <header><h2>${t('Árbol de Legado', 'Legacy Tree')}</h2><div class="purse">${icon('legacy', 3)}<b>${meta.legacy}</b></div><button class="btn big primary" data-go="play">${t('Otra vez', 'Play again')}<kbd>${t('Intro', 'Enter')}</kbd></button></header>
      <div class="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
      <aside class="detail"></aside>
    </div>`, 'full');
  const purchase = (n: TreeNode) => {
    if (!buy(meta, n)) return;
    go.bought(n);
    showTree(meta, go, n.id);
    $(`[data-id=${n.id}]`, el).classList.add('bought');
  };
  const describe = (id: string) => {
    const n = at.get(id)!, cost = nextCost(meta, n), level = levelOf(meta, id);
    const price = cost === null ? t('Ya está completa.', 'Fully upgraded.')
      : !canBuy(meta, n) ? t(`Cuesta ${cost}. Te ${cost - meta.legacy === 1 ? 'falta' : 'faltan'} ${cost - meta.legacy}.`, `Costs ${cost}. You need ${cost - meta.legacy} more.`)
      : touch ? `<button class="btn primary" data-go="buy">${t('Comprar', 'Buy')} ${icon('legacy', 2)}${cost}</button>`
      : t(`Pulsa la mejora para comprarla por ${cost}.`, `Click this upgrade to buy it for ${cost}.`);
    $('.detail', el).innerHTML = isUnlocked(meta, n)
      ? `<h3>${n.name}</h3><p>${n.desc}</p><dl>${effect(n, level)}</dl><p class="price">${price}</p>`
      : `<h3>${t('Mejora oculta', 'Hidden upgrade')}</h3><p>${t(`Compra antes «${at.get(n.requires!)!.name}» para descubrirla.`, `Buy “${at.get(n.requires!)!.name}” first to reveal this upgrade.`)}</p>`;
    on(el, 'buy', () => purchase(n));
    el.querySelectorAll('.node').forEach((b) => b.classList.toggle('chosen', (b as HTMLElement).dataset.id === id));
  };
  el.querySelectorAll<HTMLElement>('.node').forEach((b) => {
    const n = at.get(b.dataset.id!)!;
    if (touch) b.addEventListener('click', () => describe(n.id));
    else {
      b.addEventListener('pointerenter', () => describe(n.id));
      b.addEventListener('focus', () => describe(n.id));
      b.addEventListener('click', () => purchase(n));
    }
  });
  on(el, 'play', go.play);
  describe(selected);
}
