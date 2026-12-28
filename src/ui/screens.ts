import './screens.css';
import { LANGUAGE, switchLanguage, t } from '../language.ts';
import { AGES, DECREES, LANDS, LAST_RAID, RARITY, UNIONS, unionsOf } from '../sim/data.ts';
import { FEATS, type Feat } from '../sim/feats.ts';
import type { Game } from '../sim/game.ts';
import type { Meta } from '../sim/meta.ts';
import { icon } from '../render/sprites.ts';
import { keeps } from '../store.ts';
import { emblem, picture } from './art.ts';
import { $, format, roman, touch } from './dom.ts';
import { offerInstall } from './install.ts';
import { buzzes, canBuzz, toggleBuzz } from './phone.ts';
import { crownCost, hasCrowns, hideScreen, legacyCost, on, screen, show } from './screen.ts';

export { hideScreen };
export { showCampaign, showEra } from './campaign.ts';
export { showMove } from './move.ts';
export { showResults, type Outcome } from './results.ts';
export { showTree } from './tree.ts';

const HELP = touch ? `
  <ul class="help" hidden>
    <li>${icon('villager-food-0', 2)}<span>${t('<b>Recolecta.</b> Toca un yacimiento y pulsa + o −. Los aldeanos nuevos van al marcador azul.', '<b>Gather.</b> Tap a site and use + or −. New villagers go to the blue marker.')}</span></li>
    <li>${icon('camp', 2)}<span>${t('<b>Expándete.</b> Construye campamentos en los yacimientos lejanos. Mantén pulsado un control para ver la ayuda.', '<b>Expand.</b> Build camps at distant sites. Hold a control to see what it does.')}</span></li>
    <li>${icon('soldier', 2)}<span>${t('<b>Defiende.</b> Arrastra el estandarte al círculo rojo o toca su número y luego el destino.', '<b>Defend.</b> Drag a banner to the red circle or tap its number and then the destination.')}</span></li>
    <li>${icon('horn', 2)}<span>${t('<b>Arenga.</b> Toca Arenga y luego el mapa para reforzar a tus tropas y aldeanos. Toca los cofres para abrirlos.', '<b>Rally.</b> Tap Rally, then the map, to boost your troops and villagers. Tap chests to open them.')}</span></li>
    <li>${icon('skull', 2)}<span>${t('<b>Rompe el ataque.</b> Cuando un jefe marca el suelo de rojo, toca Arenga para aturdirlo, o saca de ahí a tus tropas.', '<b>Break the attack.</b> When a boss marks the ground in red, tap Rally to stun him, or move your troops away.')}</span></li>
    <li>${icon('wonder', 2)}<span>${t(`<b>Conquista.</b> El jefe llega en el asalto ${LAST_RAID}: véncelo y la tierra es tuya. En la Edad Imperial, la Maravilla te da poderes contra él.`, `<b>Conquer.</b> The boss comes with raid ${LAST_RAID}. Defeat him and the land is yours. In the Imperial Age, the Wonder gives you powers for that battle.`)}</span></li>
  </ul>` : `
  <ul class="help" hidden>
    <li>${icon('villager-food-0', 2)}<span>${t('<b>Recolecta.</b> Crea aldeanos y repártelos con los carteles del mapa o las teclas <kbd>1</kbd> a <kbd>6</kbd>.', '<b>Gather.</b> Train villagers and assign them with the map signs or keys <kbd>1</kbd> to <kbd>6</kbd>.')}</span></li>
    <li>${icon('camp', 2)}<span>${t('<b>Expándete.</b> Lo lejano es más rico, pero necesita campamento y atrae los asaltos.', '<b>Expand.</b> Distant sites are richer, but they need camps and attract more raids.')}</span></li>
    <li>${icon('soldier', 2)}<span>${t('<b>Defiende.</b> Las flechas rojas avisan de quién viene y a dónde. Arrastra los estandartes o pulsa <kbd>G</kbd> y haz clic. El ejército se reparte entre ellos.', '<b>Defend.</b> Red arrows show where enemies will attack. Drag a banner or press <kbd>G</kbd> and click. Your army splits between banners.')}</span></li>
    <li>${icon('horn', 2)}<span>${t('<b>Arenga.</b> Haz clic en el mapa para acelerar la recolección y reforzar a las tropas del círculo. También puedes pulsar <kbd>X</kbd> antes. Haz clic en los cofres para abrirlos.', '<b>Rally.</b> Click the map to boost production and damage inside the circle. You can also press <kbd>X</kbd> first. Click chests to open them.')}</span></li>
    <li>${icon('skull', 2)}<span>${t('<b>Rompe el ataque.</b> Cuando un jefe marca el suelo de rojo, pulsa <kbd>X</kbd> para aturdirlo, o saca de ahí a tus tropas.', '<b>Break the attack.</b> When a boss marks the ground in red, press <kbd>X</kbd> to stun him, or move your troops away.')}</span></li>
    <li>${icon('wonder', 3)}<span>${t(`<b>Conquista.</b> El jefe llega en el asalto ${LAST_RAID}: véncelo y la tierra es tuya. En la Edad Imperial, la carta <kbd>F</kbd> levanta la Maravilla, y cada fase te da un poder contra él.`, `<b>Conquer.</b> The boss comes with raid ${LAST_RAID}. Defeat him and the land is yours. In the Imperial Age, the card <kbd>F</kbd> raises the Wonder, and each stage gives you a power for that battle.`)}</span></li>
  </ul>`;

export interface TitleActions { play: () => void; tree: () => void; feats: () => void; move: () => void; resume: (() => void) | null }

/** `saved` is the run that waits, or null. `away` is the Legacy that the lands paid while the page was closed. */
export function showTitle(meta: Meta, { saved, away }: { saved: { land: number; raid: number } | null; away: number }, go: TitleActions): void {
  const travels = meta.conquered > 0 || meta.era > 0;
  const el = show(`
    <div class="title${meta.runs ? ' known' : ''}">
      <h1>Incremental Ages</h1>
      ${travels ? `<div class="lands"><span>${t('Era', 'Era')} ${roman(meta.era + 1)}</span>${LANDS.map((_, i) => `<i class="${i < meta.conquered ? 'done' : i === meta.conquered ? 'open' : ''}">${emblem(i, 42)}</i>`).join('')}</div>`
        : `<p>${t('Levanta un pueblo, defiéndelo y construye una Maravilla. Conquista cinco tierras.', 'Build a village, defend it and raise a Wonder. Conquer five lands.')}</p>`}
      ${away > 0 ? `<div class="paid">${icon('tribute', touch ? 2 : 3)}<p>${t(`Tus tierras han pagado <b>+${format(away)}</b> de Legado mientras no estabas.`, `Your lands paid <b>+${format(away)}</b> Legacy while you were away.`)}</p></div>` : ''}
      <div class="buttons">
        ${saved === null ? '' : `<button class="btn big primary resume" data-go="resume" data-first>${emblem(saved.land, 42)}<span>${t('Continuar', 'Continue')}<small>${LANDS[saved.land].name}, ${t(`asalto ${saved.raid}`, `raid ${saved.raid}`)}</small></span></button>`}
        <button class="btn big ${saved === null ? 'primary' : ''}" data-go="play" ${saved === null ? 'data-first' : ''}>${travels ? t('Mapa de conquista', 'Conquest map') : saved !== null ? t('Partida nueva', 'New run') : meta.runs ? t('Jugar otra vez', 'Play again') : t('Empezar', 'Start')}</button>
        ${meta.runs ? `<button class="btn big" data-go="tree">${touch ? t('Legado', 'Legacy') : t('Árbol de Legado', 'Legacy Tree')}${legacyCost(meta.legacy)}${hasCrowns(meta) && !touch ? crownCost(meta.crowns, 2) : ''}</button>` : ''}
        <button class="btn big" data-go="feats">${t('Hazañas', 'Feats')} ${meta.feats.length}/${FEATS.length}</button>
        <button class="btn big" data-go="help">${t('Cómo se juega', 'How to play')}</button>
        <button class="btn big" data-go="language" lang="${LANGUAGE === 'es' ? 'en' : 'es'}">${LANGUAGE === 'es' ? 'English' : 'Español'}</button></div>
      <div class="install" hidden></div>
      ${HELP.replace('</ul>', `<li><button class="btn" data-go="move">${t('Copiar o traer mi progreso', 'Copy or bring my progress')}</button></li></ul>`)}
      ${meta.runs && !travels ? `<p class="record">${t(
        `Tu récord es el asalto ${meta.best[0]}, en ${meta.runs} ${meta.runs === 1 ? 'partida' : 'partidas'}.`,
        `Best raid: ${meta.best[0]} in ${meta.runs} ${meta.runs === 1 ? 'run' : 'runs'}.`,
      )}</p>` : ''}
      ${keeps() ? '' : `<p class="record">${t('Este navegador no deja guardar. Si cierras la página, pierdes el progreso.', 'This browser blocks saves. If you close the page, you lose your progress.')}</p>`}
    </div>`, 'front');
  on(el, 'play', go.play);
  if (go.resume) on(el, 'resume', go.resume);
  on(el, 'tree', go.tree);
  on(el, 'feats', go.feats);
  on(el, 'move', go.move);
  offerInstall($('.install', el), meta.runs > 0 || saved !== null, go.move);
  on(el, 'language', switchLanguage);
  on(el, 'help', () => { const h = $('.help', el); h.hidden = !h.hidden; h.scrollIntoView({ block: 'nearest' }); });
}

/** The landmarks and the decrees of the run. */
function taken(g: Game): string {
  const unions = UNIONS.filter((u) => g.unions.includes(u.id)).map((u) => `<span class="union">${icon(u.icon, 1)}${u.name}</span>`);
  const names = [...g.landmarks.map((pick, age) => AGES[age].landmarks[pick].name), ...DECREES.filter((d) => g.decrees[d.id]).map((d) => d.name + (g.decrees[d.id] > 1 ? ` ×${g.decrees[d.id]}` : ''))];
  return names.length ? `<div class="taken">${unions.join('')}${names.map((n) => `<span>${n}</span>`).join('')}</div>` : '';
}

export function showPause(g: Game, go: { resume: () => void; surrender: () => void }): void {
  const el = show(`
    <div class="sheet"><h2>${t('Pausa', 'Pause')}</h2>
      <div class="buttons"><button class="btn big primary" data-go="resume" data-first>${t('Seguir', 'Resume')}</button><button class="btn big" data-go="surrender">${t('Rendirse y cobrar', 'Surrender and collect')}${legacyCost(g.legacy)}</button></div>
      ${taken(g)}${HELP.replace(' hidden', '')}
    </div>`, 'over');
  if (touch) {
    $('.sheet h2', el).after($('#settings'));
    if (canBuzz) {
      const b = document.createElement('button');
      const label = () => { b.textContent = buzzes() ? t('Vibración: sí', 'Vibration: on') : t('Vibración: no', 'Vibration: off'); };
      b.className = 'btn';
      b.addEventListener('click', () => { toggleBuzz(); label(); });
      label();
      $('.sheet > .buttons', el).append(b);
    }
  }
  on(el, 'resume', go.resume);
  on(el, 'surrender', go.surrender);
}

/** The offer can open while the player taps the map or presses a key, so it ignores the first moment. */
const GUARD = 450;
let offeredAt = 0;
export const offerReady = (): boolean => !screen().hidden && performance.now() - offeredAt > GUARD;

/** What a decree gives at once, in numbers. */
function gift(g: Game, id: string): string {
  if (id === 'levy') return `<span class="gift">${icon('soldier', 1)}+${g.levySize}</span>`;
  if (id === 'supplies') return `<span class="gift">${icon('food', 2)}+${format(g.supply('food'))} ${icon('wood', 2)}+${format(g.supply('wood'))} ${icon('coin', 2)}+${format(g.supply('gold'))}</span>`;
  return '';
}

/** Two decrees can join into a legendary one. The card tells the partner, or what it completes now. */
function bond(g: Game, id: string): string {
  const now = g.completes(id);
  if (now) return `<span class="bond now"><strong>${t('Completa', 'Completes')} ${t(`«${now.name}»`, `“${now.name}”`)}</strong>${now.desc}</span>`;
  const next = unionsOf(id).find((u) => !g.unions.includes(u.id) && !g.decrees[id]);
  if (!next) return '';
  const other = DECREES.find((d) => d.id === next.pair.find((it) => it !== id))!;
  return `<span class="bond">${t(`Con ${other.name}: «${next.name}»`, `With ${other.name}: “${next.name}”`)}</span>`;
}

export function showDecrees(g: Game, go: { choose: (i: number) => void; reroll: () => void }): void {
  const cards = g.offer!.map((id, i) => {
    const d = DECREES.find((it) => it.id === id)!, owned = g.decrees[id] ?? 0;
    return `<button class="choice ${d.rarity}${g.completes(id) ? ' joins' : ''}" data-pick="${i}" style="--i:${i}"><em class="rarity">${RARITY[d.rarity].name}${owned ? t(`. Ya tienes ${owned}`, `. You have ${owned}`) : ''}</em>${picture(d.icon)}<b>${d.name}</b><span>${d.desc}</span>${gift(g, id)}${bond(g, id)}<kbd>${i + 1}</kbd></button>`;
  }).join('');
  const left = g.mods.rerolls;
  offeredAt = performance.now();
  const el = show(`
    <div class="ages decrees"><h2>${t('Decreto real', 'Royal Decree')}</h2><p>${g.cleared ? t(`Asalto ${g.cleared} superado. Elige uno para esta partida.`, `Raid ${g.cleared} cleared. Choose one for this run.`) : t('El Oráculo te da uno al empezar.', 'The Oracle gives you one at the start.')}</p>
      <div class="choices">${cards}</div>
      ${left > 0 ? `<button class="btn big" data-go="reroll">${t(`Cambiar los tres (${left})`, `Reroll all three (${left})`)}<kbd>R</kbd></button>` : ''}
    </div>`, 'over');
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => { if (offerReady()) go.choose(Number(b.dataset.pick)); }));
  on(el, 'reroll', () => { if (offerReady()) go.reroll(); });
}

export function showFeats(meta: Meta, back: () => void): void {
  const row = (f: Feat) => `<li class="feat${meta.feats.includes(f.id) ? ' done' : ''}">${picture(f.icon)}<div><b>${f.name}</b>${f.desc}</div>${legacyCost(f.reward)}</li>`;
  const el = show(`
    <div class="sheet feats"><header><h2>${t('Hazañas', 'Feats')}</h2><span>${meta.feats.length}/${FEATS.length}</span></header>
      <ul>${FEATS.map(row).join('')}</ul>
      <div class="buttons"><button class="btn big primary" data-go="play" data-first>${t('Volver', 'Back')}</button></div>
    </div>`, 'over');
  on(el, 'play', back);
}

export function toast(feat: Feat): void {
  document.querySelector('#toast')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="toast" role="status">${picture(feat.icon, 2)}<span>${feat.name}</span><span class="cost">${icon('legacy', 2)}+${feat.reward}</span></div>`);
  const el = $('#toast');
  el.addEventListener('animationend', () => el.remove());
}

/** Two open tabs would overwrite each other, so only the last one plays. */
export function showElsewhere(): void {
  const el = show(`
    <div class="sheet"><h2>${t('Abierto en otra pestaña', 'Open in another tab')}</h2><p>${t('La partida sigue allí. Puedes traerla aquí.', 'The run goes on there. You can bring it here.')}</p>
      <div class="buttons"><button class="btn big primary" data-go="play" data-first>${t('Jugar aquí', 'Play here')}</button></div></div>`, 'over');
  on(el, 'play', () => location.reload());
}

export function showLandmarks(g: Game, choose: (i: 0 | 1) => void): void {
  const age = AGES[g.age];
  const el = show(`
    <div class="ages"><h2>${age.name}</h2><p>${t('Elige un monumento para esta partida.', 'Choose a landmark for this run.')}</p>
      <div class="choices">${age.landmarks.map((l, i) => `<button class="choice" data-pick="${i}">${icon(`monument-${g.age * 2 + i}`, 4)}<b>${l.name}</b><span>${l.desc}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>
    </div>`, 'over');
  el.querySelectorAll<HTMLElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.pick) as 0 | 1)));
}
