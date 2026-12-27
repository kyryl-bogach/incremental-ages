import { seconds } from '../clock.ts';
import { AGES, baseMods, TREE, WAVES, type Mods, type TreeNode } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { buy, canBuy, isUnlocked, levelOf, nextCost, type Meta } from '../sim/meta.ts';
import { icon } from '../render/sprites.ts';
import { $, decimal } from './dom.ts';

const screen = () => $('#screen');

export function hideScreen(): void { screen().hidden = true; screen().innerHTML = ''; }

function show(html: string, kind: string): HTMLElement {
  const el = screen();
  el.className = kind;
  el.innerHTML = html;
  el.hidden = false;
  el.querySelector<HTMLElement>('[data-first]')?.focus({ focusVisible: false } as FocusOptions);
  return el;
}

const on = (root: HTMLElement, name: string, run: () => void) => root.querySelector(`[data-go=${name}]`)?.addEventListener('click', run);

const HELP = `
  <ul class="help" hidden>
    <li>${icon('villager-food-0', 2)}<span><b>Recolecta.</b> Crea aldeanos y repártelos con los carteles del mapa o las teclas <kbd>1</kbd> a <kbd>6</kbd>.</span></li>
    <li>${icon('camp', 2)}<span><b>Expándete.</b> Lo lejano es más rico, pero necesita campamento y atrae los asaltos.</span></li>
    <li>${icon('soldier', 2)}<span><b>Defiende.</b> Las flechas rojas avisan de quién viene y a dónde. Arrastra los estandartes o pulsa <kbd>G</kbd> y haz clic. El ejército se reparte entre ellos.</span></li>
    <li>${icon('horn', 2)}<span><b>Arenga.</b> Haz clic en el mapa para acelerar la recolección y reforzar a las tropas del círculo. También puedes pulsar <kbd>X</kbd> antes. Haz clic en los cofres para abrirlos.</span></li>
  </ul>`;

export function showTitle(meta: Meta, go: { play: () => void; tree: () => void }): void {
  const el = show(`
    <div class="title">
      <h1>Incremental Ages</h1>
      <p>Levanta un pueblo. Defiéndelo hasta que caiga. Vuelve más fuerte y vence al Kan.</p>
      <div class="buttons">
        <button class="btn big primary" data-go="play" data-first>${meta.runs ? 'Jugar otra vez' : 'Empezar'}</button>
        ${meta.runs ? `<button class="btn big" data-go="tree">Árbol de Legado<span class="cost">${icon('legacy', 2)}${meta.legacy}</span></button>` : ''}
        <button class="btn big" data-go="help">Cómo se juega</button></div>
      ${HELP}
      ${meta.runs ? `<p class="record">Tu récord es el asalto ${meta.bestWave} de ${WAVES.last}, en ${meta.runs} partida${meta.runs === 1 ? '' : 's'}.</p>` : ''}
    </div>`, 'front');
  on(el, 'play', go.play);
  on(el, 'tree', go.tree);
  on(el, 'help', () => { const h = $('.help', el); h.hidden = !h.hidden; });
}

export function showPause(go: { resume: () => void; surrender: () => void }): void {
  const el = show(`
    <div class="sheet"><h2>Pausa</h2>${HELP.replace(' hidden', '')}
      <div class="buttons"><button class="btn big primary" data-go="resume" data-first>Seguir</button><button class="btn big" data-go="surrender">Rendirse y cobrar el Legado</button></div>
    </div>`, 'over');
  on(el, 'resume', go.resume);
  on(el, 'surrender', go.surrender);
}

export function showLandmarks(g: Game, choose: (i: 0 | 1) => void): void {
  const age = AGES[g.age];
  const el = show(`
    <div class="ages"><h2>${age.name}</h2><p>Elige un monumento para esta partida.</p>
      <div class="choices">${age.landmarks.map((l, i) => `<button class="choice" data-pick="${i}">${icon(`monument-${g.age * 2 + i}`, 4)}<b>${l.name}</b><span>${l.desc}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>
    </div>`, 'over');
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.pick) as 0 | 1)));
}

/** The nearest upgrade that the player cannot pay yet. */
function nearMiss(meta: Meta): string {
  const node = TREE.filter((n) => isUnlocked(meta, n) && nextCost(meta, n) !== null && nextCost(meta, n)! > meta.legacy)
    .sort((a, b) => nextCost(meta, a)! - nextCost(meta, b)!)[0];
  return node ? `Te faltan ${nextCost(meta, node)! - meta.legacy} de Legado para «${node.name}».` : '';
}

export function showResults(g: Game, meta: Meta, previousBest: number, elapsed: number, go: { play: () => void; tree: () => void }): void {
  const canSpend = TREE.some((n) => canBuy(meta, n)), won = g.over === 'victory';
  const record = g.cleared > previousBest, gap = previousBest - g.cleared + 1;
  const verdict = won ? 'El Kan ha caído. La frontera es tuya.'
    : record ? 'Has llegado más lejos que nunca.'
    : gap === 1 ? 'Te faltó un asalto para batir tu récord.' : `Te faltaron ${gap} asaltos para batir tu récord.`;
  const time = `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  const el = show(`
    <div class="sheet result${won ? ' won' : ''}"><h2>${won ? 'Victoria' : 'El pueblo ha caído'}</h2><p>${verdict}</p>
      <div class="road">${Array.from({ length: WAVES.last }, (_, i) => `<i class="${i < g.cleared ? 'past' : ''}${i === previousBest - 1 ? ' best' : ''}" style="--i:${i}">${i === WAVES.last - 1 ? icon('skull', 2) : i + 1}</i>`).join('')}</div>
      <div class="gain">${icon('legacy', 5)}<b>+0</b><span>de Legado</span></div>
      <dl><div><dt>Asaltos superados</dt><dd>${g.cleared}</dd></div><div><dt>Enemigos vencidos</dt><dd>${g.kills}</dd></div><div><dt>Duración</dt><dd>${time}</dd></div></dl>
      ${canSpend ? '' : `<p>${nearMiss(meta)}</p>`}
      <div class="buttons"><button class="btn big ${canSpend ? 'primary' : ''}" data-go="tree" ${canSpend ? 'data-first' : ''}>Gastar Legado<span class="cost">${icon('legacy', 2)}${meta.legacy}</span></button>
      <button class="btn big ${canSpend ? '' : 'primary'}" data-go="play" ${canSpend ? '' : 'data-first'}>Otra vez</button></div>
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
  startVillagers: ['Aldeanos al empezar', String], startStock: ['Comida y madera al empezar', plus], startSoldiers: ['Soldados al empezar', String],
  startCamps: ['Campamentos al empezar', String], carry: ['Carga por viaje', times], villagerSpeed: ['Velocidad de los aldeanos', times],
  troopDamage: ['Daño de las tropas', times], troopHp: ['Vida de las tropas', times], tcHp: ['Vida del castillo', times],
  towerDamage: ['Daño de torres y castillo', times], rallyDuration: ['Duración de la Arenga', duration], rallyCooldown: ['Recarga de la Arenga', duration],
  rallyBonus: ['Daño extra de la Arenga', (n) => `+${Math.round(n * 100)}%`], chestRate: ['Frecuencia de los cofres', times], chestValue: ['Valor de los cofres', times], legacy: ['Legado por asalto', times],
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
    return `<button class="node ${state} ${BRANCH[n.id]}${level ? ' owned' : ''}" data-id="${n.id}" style="left:${n.x}%;top:${n.y}%" aria-label="${open ? `${n.name}. ${n.desc}` : 'Mejora oculta'}">
      <span class="face">${open ? icon(n.icon, ICON_SCALE[n.icon] ?? 4) : icon('lock', 3)}</span>
      <span class="pips">${n.costs.map((_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>
      ${open ? `<b>${n.name}</b>` : ''}<span class="price">${!open ? '' : cost === null ? 'Completa' : `${icon('legacy', 2)}${cost}`}</span></button>`;
  }).join('');
  const el = show(`
    <div class="tree">
      <header><h2>Árbol de Legado</h2><div class="purse">${icon('legacy', 3)}<b>${meta.legacy}</b></div><button class="btn big primary" data-go="play">Otra vez<kbd>Intro</kbd></button></header>
      <div class="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
      <aside class="detail"></aside>
    </div>`, 'full');
  const describe = (id: string) => {
    const n = at.get(id)!, cost = nextCost(meta, n), level = levelOf(meta, id);
    $('.detail', el).innerHTML = isUnlocked(meta, n)
      ? `<h3>${n.name}</h3><p>${n.desc}</p><dl>${effect(n, level)}</dl><p class="price">${cost === null ? 'Ya está completa.' : canBuy(meta, n) ? `Pulsa la mejora para comprarla por ${cost}.` : `Cuesta ${cost}. Te faltan ${cost - meta.legacy}.`}</p>`
      : `<h3>Mejora oculta</h3><p>Compra antes «${at.get(n.requires!)!.name}» para descubrirla.</p>`;
    el.querySelectorAll('.node').forEach((b) => b.classList.toggle('chosen', (b as HTMLElement).dataset.id === id));
  };
  el.querySelectorAll<HTMLElement>('.node').forEach((b) => {
    const n = at.get(b.dataset.id!)!;
    b.addEventListener('pointerenter', () => describe(n.id));
    b.addEventListener('focus', () => describe(n.id));
    b.addEventListener('click', () => {
      if (!buy(meta, n)) return;
      go.bought(n);
      showTree(meta, go, n.id);
      $(`[data-id=${n.id}]`, el).classList.add('bought');
    });
  });
  on(el, 'play', go.play);
  describe(selected);
}
