import './campaign.css';
import { LANGUAGE, t } from '../language.ts';
import { portrait } from '../render/view.ts';
import { icon } from '../render/sprites.ts';
import { BOSS_NAME, CIVS, ERA, LANDS, type EnemyKind } from '../sim/data.ts';
import { canStartEra, eraCrowns, hasCivs, isOpen, levelOf, type Meta } from '../sim/meta.ts';
import { emblem, fit } from './art.ts';
import { $, capital, roman, touch } from './dom.ts';
import { crownCost, hasCrowns, legacyCost, on, show, tributeHtml } from './screen.ts';
import { paintWorld, roadAt, spotsOf } from './world.ts';

/** The army that waits at the border of a land. */
export interface Army { land: number; troops: number; decrees: number }
export interface CampaignActions { play: () => void; tree: () => void; crowns: () => void; era: () => void; back: () => void; changed: () => void }

/** The place after the last land. */
const GATE = LANDS.length;
const eraName = (n: number) => t(`Era ${roman(n + 1)}`, `Era ${roman(n + 1)}`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const ENEMY_NAME: Partial<Record<EnemyKind, string>> = {
  raider: t('Saqueadores', 'Raiders'), ram: t('Arietes', 'Rams'), outrider: t('Jinetes', 'Outriders'), warlord: t('Caudillos', 'Warlords'),
  bowrider: t('Arqueros a caballo', 'Horse archers'), berserker: t('Berserkers', 'Berserkers'), elephant: t('Elefantes', 'Elephants'),
};
const foesOf = (land: number): EnemyKind[] => ['raider', 'ram', ...(LANDS[land].cavalry > 0 ? ['outrider' as const] : []), 'warlord', ...LANDS[land].elites];

function armyHtml({ troops, decrees }: Army): string {
  return `<div class="army">${icon('march', 2)}<p><b>${t('Tu ejército espera', 'Your army awaits')}</b>${plural(troops, t('tropa', 'troop'), t('tropas', 'troops'))} ${decrees ? `${t('y', 'and')} ${plural(decrees, t('decreto', 'decree'), t('decretos', 'decrees'))}` : ''}</p></div>`;
}

function civsHtml(meta: Meta): string {
  const civ = CIVS.find((c) => c.id === meta.civ)!;
  return `<div class="civs"><div>${CIVS.map((c) => `<button data-civ="${c.id}" class="${c === civ ? 'on' : ''}" aria-label="${c.name}" aria-pressed="${c === civ}">${fit(c.icon, 36)}</button>`).join('')}</div><p><b>${civ.name}.</b> ${civ.desc}</p></div>`;
}

function landHtml(meta: Meta, land: number, army: Army | null): string {
  const def = LANDS[land], open = isOpen(meta, land), done = land < meta.conquered, best = meta.best[land];
  const state = done ? `<span class="tag done">${t('Conquistada', 'Conquered')}</span>` : open ? `<span class="tag">${t('Por conquistar', 'To conquer')}</span>` : `<span class="tag closed">${icon('lock', 1)}${t('Cerrada', 'Locked')}</span>`;
  const waits = army?.land === land;
  const verb = waits ? t(`Marchar a ${def.name}`, `March to ${def.name}`) : done ? t('Defenderla otra vez', 'Defend it again') : best > 0 ? t(`Volver a ${def.name}`, `Return to ${def.name}`) : t(`Atacar ${def.name}`, `Attack ${def.name}`);
  return `<div class="info">
      <header><h3>${def.name}</h3>${state}</header>
      ${waits ? armyHtml(army) : ''}
      <p class="about">${def.about}</p>
      <p class="rule">${def.rule}</p>
      ${open && hasCivs(meta) ? civsHtml(meta) : ''}
      <div class="foes">${foesOf(land).map((k) => `<span title="${ENEMY_NAME[k]}">${fit(k, 44)}</span>`).join('')}<span class="chief">${fit(def.boss, 58)}<b>${capital(BOSS_NAME[def.boss]!)}</b></span></div>
      <dl><div><dt>${t('Mejor asalto de esta era', 'Best raid of this era')}</dt><dd>${best || t('Ninguno', 'None')}</dd></div>
      <div><dt>${done ? t('Paga de tributo', 'Pays as tribute') : t('Pagará de tributo', 'Will pay as tribute')}</dt><dd class="tribute">${tributeHtml(meta, land)}</dd></div></dl>
    </div>
    ${open ? `<button class="btn big primary" data-go="play" data-first>${icon('sword', 2)}${verb}</button>`
      : `<button class="btn big" data-go="play" data-first>${t(`Conquista antes ${LANDS[land - 1].name}`, `Conquer ${LANDS[land - 1].name} first`)}</button>`}`;
}

function gateHtml(meta: Meta): string {
  const ready = canStartEra(meta);
  return `<div class="info gate">
      <header><h3>${t('Nueva Era', 'New Era')}</h3><span class="tag ${ready ? 'done' : 'closed'}">${meta.conquered}/${LANDS.length}</span></header>
      <p class="about">${t('El final del camino, y el principio de otro mundo.', 'The end of the road, and the start of another world.')}</p>
      <ul>${LANDS.map((l, i) => `<li class="${i < meta.conquered ? 'done' : ''}">${i < meta.conquered ? icon('flag', 1) : icon('lock', 2)}${l.name}</li>`).join('')}</ul>
      <p class="rule">${t('El mundo vuelve a empezar, más duro. Ganas coronas, que compran poderes para siempre:', 'The world starts again, harder. You earn crowns, and they buy powers that last forever:')} ${crownCost(eraCrowns(meta), 2)}</p>
    </div>
    <button class="btn big ${ready ? 'primary glow' : ''}" data-go="play" data-first>${ready ? icon('era', 2) + t('Empezar la Nueva Era', 'Start the New Era')
      : (() => { const n = LANDS.length - meta.conquered; return n === 1 ? t('Falta una tierra', 'One land to go') : t(`Faltan ${n} tierras`, `${n} lands to go`); })()}</button>`;
}

export function showCampaign(meta: Meta, army: Army | null, go: CampaignActions): void {
  const ready = canStartEra(meta);
  let selected = army ? army.land : ready ? GATE : Math.min(meta.land, meta.conquered);
  const nodes = LANDS.map((l, i) => {
    const state = i < meta.conquered ? 'done' : isOpen(meta, i) ? 'open' : 'closed';
    return `<button class="realm ${state}" data-land="${i}" aria-label="${l.name}"><span class="scene">${emblem(i, touch ? 84 : 126)}${state === 'closed' ? `<i>${icon('lock', 3)}</i>` : ''}</span>${state === 'done' ? `<span class="won">${icon('flag', touch ? 1 : 2)}</span>` : ''}<b>${l.name}</b></button>`;
  }).join('');
  const el = show(`
    <div class="campaign">
      <header><h2>${t('La Conquista', 'The Conquest')}</h2><span class="age">${eraName(meta.era)}</span>
        <nav><button class="btn big" data-go="tree">${t('Árbol', 'Tree')}${legacyCost(meta.legacy)}</button>
        ${hasCrowns(meta) ? `<button class="btn big royal" data-go="crowns">${t('Coronas', 'Crowns')}${crownCost(meta.crowns, 2)}</button>` : ''}
        <button class="btn big" data-go="back">${t('Salir', 'Leave')}</button></nav></header>
      <div class="world"><div class="ground"><canvas></canvas>${nodes}
        <button class="realm gate ${ready ? 'open glow' : 'closed'}" data-land="${GATE}" aria-label="${t('Nueva Era', 'New Era')}"><span class="scene">${icon('era', touch ? 3 : 4)}</span><b>${t('Nueva Era', 'New Era')}</b></button>
        ${army ? `<div class="host">${icon('soldier-3-1', 1)}${icon('march', 2)}${icon('rider-3-1', 1)}<b>${army.troops}</b></div>` : ''}
      </div></div>
      <aside class="detail"></aside>
    </div>`, 'full map');
  const world = $('.world', el), ground = $('.ground', el), canvas = $<HTMLCanvasElement>('canvas', el), host = el.querySelector<HTMLElement>('.host');

  const lay = () => {
    const tall = touch && portrait.matches, spots = spotsOf(tall);
    ground.querySelectorAll<HTMLElement>('.realm').forEach((b, i) => { b.style.left = `${spots[i].x}%`; b.style.top = `${spots[i].y}%`; });
    if (host && army) {
      const p = roadAt(spots, army.land - 1, 0.45);
      host.style.left = `${p.x}%`;
      host.style.top = `${p.y}%`;
    }
    paintWorld(canvas, tall, meta.conquered, ready);
    reach();
  };
  const reach = () => { const b = $(`[data-land="${selected}"]`, el); world.scrollTop = b.offsetTop - world.clientHeight / 2; };
  const select = (land: number, focus = true) => {
    selected = land;
    if (isOpen(meta, land) && meta.land !== land) { meta.land = land; go.changed(); }
    el.querySelectorAll<HTMLElement>('.realm').forEach((b) => b.classList.toggle('chosen', Number(b.dataset.land) === land));
    const aside = $('.detail', el);
    aside.innerHTML = land === GATE ? gateHtml(meta) : landHtml(meta, land, army);
    const main = $('[data-go=play]', aside);
    main.addEventListener('click', () => {
      if (land === GATE && ready) go.era();
      else if (isOpen(meta, land)) go.play();
      else { select(army?.land ?? Math.min(meta.conquered, GATE - 1)); reach(); }
    });
    if (focus) main.focus({ focusVisible: false } as FocusOptions);
    aside.querySelectorAll<HTMLElement>('[data-civ]').forEach((b) => b.addEventListener('click', () => { meta.civ = b.dataset.civ!; go.changed(); select(land); }));
  };
  el.querySelectorAll<HTMLElement>('.realm').forEach((b) => b.addEventListener('click', () => select(Number(b.dataset.land))));
  $('.campaign', el).addEventListener('keydown', (e) => {
    const step = e.code === 'ArrowRight' || e.code === 'ArrowUp' ? 1 : e.code === 'ArrowLeft' || e.code === 'ArrowDown' ? -1 : 0;
    if (e.code === 'Escape') go.back();
    if (!step) return;
    e.preventDefault();
    select(Math.max(0, Math.min(GATE, selected + step)));
    reach();
  });
  on(el, 'tree', go.tree);
  on(el, 'crowns', go.crowns);
  on(el, 'back', go.back);
  select(selected);
  // The observer also calls for the first size. A phone can turn, and a window can change its size.
  const watch = new ResizeObserver(() => { if (canvas.isConnected) lay(); else watch.disconnect(); });
  watch.observe(ground);
}

export function showEra(meta: Meta, go: { start: () => void; back: () => void }): void {
  const memory = levelOf(meta, 'memory', 'crowns'), next = meta.era + 1, crowns = eraCrowns(meta);
  const factor = (n: number) => `×${n.toLocaleString(LANGUAGE)}`;
  const list = (rows: [string, string][]) => rows.map(([art, text]) => `<li>${fit(art, 34)}<span>${text}</span></li>`).join('');
  const el = show(`
    <div class="newera"><div class="rays"></div>
      <h2>${eraName(next)}</h2>
      <p class="lead">${t('El mundo es tuyo. Déjalo ir, y vuelve a por uno más grande.', 'The world is yours. Let it go, and come back for a greater one.')}</p>
      <div class="prize">${icon('crown', touch ? 4 : 6)}<b>+${crowns}</b><span>${t('coronas para poderes que nadie te quita', 'crowns for powers that nobody takes away')}</span></div>
      <div class="deal">
        <section class="lose"><h3>${t('Dejas atrás', 'You leave behind')}</h3><ul>${list([
          ['map', t(`Las ${LANDS.length} tierras y su tributo`, `The ${LANDS.length} lands and their tribute`)],
          ['legacy', memory > 0 ? t(`El Legado, y las mejoras por encima del nivel ${memory}`, `The Legacy, and the upgrades above level ${memory}`) : t('El Legado y su árbol', 'The Legacy and its tree')]])}</ul></section>
        <section class="keep"><h3>${t('Te llevas', 'You take along')}</h3><ul>${list([
          ['crown', t('Las coronas y su árbol', 'The crowns and their tree')],
          ['scroll', t('Las hazañas', 'The feats')],
          ...(memory > 0 ? [['book', t(`${memory} ${memory === 1 ? 'nivel' : 'niveles'} de cada mejora`, `${memory} ${memory === 1 ? 'level' : 'levels'} of each upgrade`)] as [string, string]] : []),
          ...(meta.era === 0 ? [['boot', t('La velocidad 3×', 'The 3× speed')] as [string, string]] : [])])}</ul></section>
        <section class="hard"><h3>${t('El mundo responde', 'The world answers')}</h3><ul>${list([
          ['raider', t(`Enemigos con ${factor(ERA.hp)} de vida y ${factor(ERA.damage)} de daño`, `Enemies with ${factor(ERA.hp)} health and ${factor(ERA.damage)} damage`)],
          ['wonder', t(`Las edades y la Maravilla cuestan ${factor(ERA.cost)}`, `The ages and the Wonder cost ${factor(ERA.cost)}`)],
          ['legacy', t(`Todo el Legado vale ${factor(ERA.legacy)}`, `All the Legacy is worth ${factor(ERA.legacy)}`)]])}</ul></section>
      </div>
      <div class="buttons"><button class="btn big primary glow" data-go="start" data-first ${canStartEra(meta) ? '' : 'disabled'}>${icon('era', 2)}${t(`Empezar la ${eraName(next)}`, `Start ${eraName(next)}`)}</button>
        <button class="btn big" data-go="play">${t('Todavía no', 'Not yet')}</button></div>
    </div>`, 'full era');
  on(el, 'start', go.start);
  on(el, 'play', go.back);
}
