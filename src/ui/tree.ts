import { t } from '../language.ts';
import { seconds } from '../clock.ts';
import { AGES, baseMods, CIVS, CROWNS, TREE, type Mods, type TreeNode } from '../sim/data.ts';
import { buy, canBuy, isUnlocked, levelOf, nextCost, type Meta, type Purse } from '../sim/meta.ts';
import { icon } from '../render/sprites.ts';
import { fit, picture } from './art.ts';
import { $, decimal, format, touch } from './dom.ts';
import { crownCost, hasCrowns, legacyCost, on, show } from './screen.ts';

const times = (n: number) => `×${n < 1000 ? decimal(n) : format(n)}`, plus = (n: number) => `+${Math.round(n)}`, duration = (n: number) => `${decimal(seconds(n))} s`;
const percent = (n: number) => `${Math.round(n * 100)}%`;
/** What each number of the rules means for the player. */
const FIELDS: Partial<Record<keyof Mods, [label: string, format: (n: number) => string]>> = {
  startVillagers: [t('Aldeanos al empezar', 'Starting villagers'), String], startStock: [t('Comida y madera al empezar', 'Starting food and wood'), plus], startSoldiers: [t('Soldados al empezar', 'Starting soldiers'), String],
  startCamps: [t('Campamentos al empezar', 'Starting camps'), String], carry: [t('Carga por viaje', 'Load per trip'), times], villagerSpeed: [t('Velocidad de los aldeanos', 'Villager speed'), times],
  troopDamage: [t('Daño de las tropas', 'Troop damage'), times], troopHp: [t('Vida de las tropas', 'Troop health'), times], tcHp: [t('Vida del castillo', 'Castle health'), times],
  towerDamage: [t('Daño de torres y castillo', 'Tower and castle damage'), times], rallyDuration: [t('Duración de la Arenga', 'Rally duration'), duration], rallyCooldown: [t('Recarga de la Arenga', 'Rally cooldown'), duration],
  rallyBonus: [t('Daño extra de la Arenga', 'Rally damage bonus'), (n) => `+${percent(n)}`], chestRate: [t('Frecuencia de los cofres', 'Chest frequency'), times], chestValue: [t('Valor de los cofres', 'Chest value'), times], legacy: [t('Legado por asalto', 'Legacy per raid'), times], rerolls: [t('Cambios de decreto', 'Decree rerolls'), String],
  tributeRate: [t('Tributo de tus tierras', 'Tribute of your lands'), times], marchTroops: [t('Tropas que marchan contigo', 'Troops that march with you'), String], wonderCost: [t('Precio de la Maravilla', 'Price of the Wonder'), percent],
  king: [t('Fuerza del Rey', 'Strength of the King'), (n) => (n === 0 ? t('Sin rey', 'No king') : times(n))], startDecrees: [t('Decretos al empezar', 'Starting decrees'), String],
};
const tile = (art: string, name: string) => `<span>${fit(art, 28)}${name}</span>`;
/** Some upgrades change something that no number tells. */
const MORE: Record<string, (level: number) => string> = {
  memory: (level) => `<div><dt>${t('Niveles que guarda cada Nueva Era', 'Levels that each New Era keeps')}</dt><dd>${level}${level < 3 ? ` <em>→ ${level + 1}</em>` : ''}</dd></div>`,
  lineage: () => `<div class="tiles">${CIVS.map((c) => tile(c.icon, c.name)).join('')}</div>`,
  heritage: () => `<div class="tiles">${AGES[0].landmarks.map((l) => tile(l.icon, l.name)).join('')}</div>`,
};

function effect(node: TreeNode, level: number): string {
  const at = (l: number) => { const m = baseMods(); if (l > 0) node.apply(m, l); return m; };
  const now = at(level), next = at(level + 1), max = level >= node.costs.length;
  return (MORE[node.id]?.(level) ?? '') + (Object.keys(FIELDS) as (keyof Mods)[]).filter((k) => at(1)[k] !== baseMods()[k]).map((k) => {
    const [label, fmt] = FIELDS[k]!;
    return `<div><dt>${label}</dt><dd>${fmt(now[k] as number)}${max ? '' : ` <em>→ ${fmt(next[k] as number)}</em>`}</dd></div>`;
  }).join('');
}

const BRANCHES: Record<string, string[]> = {
  root: ['hearth'], land: ['bags', 'boots', 'pantry', 'settlers', 'foreman', 'steward', 'caravans'], war: ['edge', 'leather', 'veterans', 'fletcher', 'walls', 'march', 'masons'],
  king: ['fist', 'speech', 'luck'], lore: ['chronicle', 'watch', 'phoenix', 'council', 'dynasty'], crown: CROWNS.map((n) => n.id),
};
const BRANCH = Object.fromEntries(Object.entries(BRANCHES).flatMap(([name, ids]) => ids.map((id) => [id, name])));

export interface TreeActions {
  play: () => void;
  bought: (node: TreeNode) => void;
  /** Opens the other tree. */
  turn: () => void;
  /** An open run waits in the title. */
  back: boolean;
}

export function showTree(meta: Meta, go: TreeActions, purse: Purse = 'legacy', selected = purse === 'legacy' ? 'hearth' : 'glory'): void {
  const crowns = purse === 'crowns', NODES = crowns ? CROWNS : TREE, price = crowns ? crownCost : legacyCost;
  const at = new Map(NODES.map((n) => [n.id, n]));
  const lines = NODES.filter((n) => n.requires).map((n) => {
    const from = at.get(n.requires!)!;
    return `<line x1="${from.x}" y1="${from.y}" x2="${n.x}" y2="${n.y}" class="${BRANCH[n.id]}${levelOf(meta, n.id, purse) ? ' owned' : isUnlocked(meta, n, purse) ? ' open' : ''}" />`;
  }).join('');
  const nodes = NODES.map((n) => {
    const level = levelOf(meta, n.id, purse), cost = nextCost(meta, n, purse), open = isUnlocked(meta, n, purse);
    const state = !open ? 'locked' : cost === null ? 'max' : canBuy(meta, n, purse) ? 'can' : 'poor';
    // The crowns are a promise, so their tree hides nothing.
    const known = open || crowns;
    return `<button class="node ${state} ${BRANCH[n.id]}${level ? ' owned' : ''}" data-id="${n.id}" style="left:${n.x}%;top:${n.y}%" aria-label="${known ? `${n.name}. ${n.desc}` : t('Mejora oculta', 'Hidden upgrade')}">
      <span class="face">${known ? picture(n.icon) : icon('lock', 3)}</span>
      <span class="pips">${n.costs.length > 6 ? (level || '') : n.costs.map((_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>
      ${known ? `<b>${n.name}</b>` : ''}<span class="price">${!known ? '' : cost === null ? t('Completa', 'Maxed') : price(cost)}</span></button>`;
  }).join('');
  const travels = meta.conquered > 0 || meta.era > 0, both = hasCrowns(meta);
  const el = show(`
    <div class="tree${both ? ' two' : ''}">
      <header><h2>${crowns ? t('Árbol de Coronas', 'Crown Tree') : t('Árbol de Legado', 'Legacy Tree')}</h2><div class="purse">${icon(crowns ? 'crown' : 'legacy', 3)}<b>${format(meta[purse])}</b></div>
        ${both ? `<button class="btn big turn ${crowns ? '' : 'royal'}" data-go="turn">${crowns ? t('Legado', 'Legacy') : t('Coronas', 'Crowns')}${crowns ? legacyCost(meta.legacy) : crownCost(meta.crowns, 2)}</button>` : ''}
        <button class="btn big primary" data-go="play">${go.back ? t('Volver', 'Back') : travels ? t('Al mapa', 'To the map') : meta.runs ? t('Otra vez', 'Play again') : t('Empezar', 'Start')}<kbd>${t('Intro', 'Enter')}</kbd></button></header>
      <div class="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
      <aside class="detail"></aside>
    </div>`, crowns ? 'full night' : 'full');
  const purchase = (n: TreeNode) => {
    if (!buy(meta, n, purse)) return;
    go.bought(n);
    showTree(meta, go, purse, n.id);
    $(`[data-id=${n.id}]`, el).classList.add('bought');
  };
  const describe = (id: string) => {
    const n = at.get(id)!, cost = nextCost(meta, n, purse), level = levelOf(meta, id, purse), open = isUnlocked(meta, n, purse), before = n.requires ? at.get(n.requires)!.name : '';
    const gap = cost === null ? 0 : cost - meta[purse];
    const deal = !open ? t(`Compra antes «${before}».`, `Buy “${before}” first.`)
      : cost === null ? t('Ya está completa.', 'Fully upgraded.')
      : gap > 0 ? t(`Cuesta ${format(cost)}. Te ${gap === 1 ? 'falta' : 'faltan'} ${format(gap)}.`, `Costs ${format(cost)}. You need ${format(gap)} more.`)
      : touch ? `<button class="btn primary" data-go="buy">${t('Comprar', 'Buy')} ${price(cost)}</button>`
      : t(`Pulsa la mejora para comprarla por ${format(cost)}.`, `Click this upgrade to buy it for ${format(cost)}.`);
    $('.detail', el).innerHTML = open || crowns
      ? `<h3>${n.name}</h3><p>${n.desc}</p><dl>${effect(n, level)}</dl><p class="price">${deal}</p>`
      : `<h3>${t('Mejora oculta', 'Hidden upgrade')}</h3><p>${t(`Compra antes «${before}» para descubrirla.`, `Buy “${before}” first to reveal this upgrade.`)}</p>`;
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
  on(el, 'turn', go.turn);
  describe(selected);
}
