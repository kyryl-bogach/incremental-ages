import { t } from '../language.ts';
import { perSecond, seconds } from '../clock.ts';
import { AGES, FORGE, MAP, RALLY, RESOURCES, RESOURCE_NAME, SITES, START_AGE, TC, TOOLS, TROOP_AGE, TROOPS, WAVE_NAME, type Cost, type Resource, type TroopKind } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { landscapeMap, type View } from '../render/view.ts';
import { icon, type SpriteName } from '../render/sprites.ts';
import { $, decimal, format, setClass, setHtml, setText, setTip, setVar, touch } from './dom.ts';
import { canFill } from './fullscreen.ts';

export const RESOURCE_ICON: Record<Resource, SpriteName> = { food: 'food', wood: 'wood', gold: 'coin' };

/** The key is the physical position, so shortcuts work with any keyboard layout. */
export interface Action {
  id: string;
  code: string;
  key: string;
  /** The picture changes with the age. */
  art: (g: Game) => string;
  /** Two small cards share the space of one. */
  small?: true;
  locked?: (g: Game) => boolean;
  name: (g: Game) => string;
  tip: (g: Game) => string;
  note: (g: Game) => string;
  cost: (g: Game) => Cost | null;
  run: (g: Game) => boolean;
}

const SIGN_AT = landscapeMap.signs;
const SHORT_SITES = [t('Huerto', 'Field'), t('Arboleda', 'Grove'), t('Filón', 'Seam'), t('Pradera', 'Meadow'), t('Bosque', 'Forest'), t('Veta', 'Lode')];

const percent = (n: number) => `${Math.round(n * 100)}%`;

const TROOP_TIP: Record<TroopKind, string> = {
  soldier: t('Aguanta en primera línea y hace el doble de daño a los arietes.', 'Holds the front line and deals double damage to rams.'),
  archer: t('Dispara de lejos y es frágil. Ponlo detrás de los soldados. Contra los arietes apenas sirve.', 'Fragile but deadly at range. Keep archers behind soldiers. They barely scratch rams.'),
  rider: t('No sigue ningún estandarte: acude solo, y rápido, al punto que esté bajo ataque.', 'Ignores banners and rushes to defend any site under attack.'),
};

const troop = (kind: TroopKind, code: string, key: string): Action => {
  const def = TROOPS[kind];
  return {
    id: kind, code, key, art: (g) => icon(`${kind}-${Math.max(def.age, g.age)}-0`, kind === 'rider' ? 2 : 3), name: () => def.name,
    locked: (g) => !g.unlocked(kind), note: (g) => (g.unlocked(kind) ? t(`Tienes ${g.count(kind)}`, `You have ${g.count(kind)}`) : AGES[def.age - 1].name),
    tip: (g) => `<b>${def.ranks[Math.max(def.age, g.age)]}</b>${TROOP_TIP[kind]} ${g.unlocked(kind) ? t(`Cada edad da a todas las tropas un ${percent(TROOP_AGE - 1)} más de vida y daño.`, `Each age gives all troops ${percent(TROOP_AGE - 1)} more health and damage.`) : t(`Se desbloquea en la ${AGES[def.age - 1].name}.`, `Unlocks in the ${AGES[def.age - 1].name}.`)}`,
    cost: (g) => g.troopCost(kind), run: (g) => g.trainTroop(kind),
  };
};

export const ACTIONS: Action[] = [
  { id: 'villager', code: 'KeyQ', key: 'Q', art: () => icon('villager-wood-0', 3), name: () => t('Aldeano', 'Villager'), note: (g) => t(`Tienes ${g.villagers.length}`, `You have ${g.villagers.length}`),
    tip: (g) => t(`<b>Aldeano</b>Recolecta. Va directo a ${SITES[g.gatherSite].name}, el yacimiento con la etiqueta azul. Cada uno cuesta un poco más que el anterior.`, `<b>Villager</b>Gathers resources at ${SITES[g.gatherSite].name}, the site marked in blue. Each new villager costs a little more.`), cost: (g) => g.villagerCost, run: (g) => g.trainVillager() },
  troop('soldier', 'KeyW', 'W'),
  troop('archer', 'KeyE', 'E'),
  troop('rider', 'KeyR', 'R'),
  { id: 'tools', code: 'KeyA', key: 'A', small: true, art: () => icon('tools', 2), name: () => t('Útiles', 'Tools'), note: (g) => `+${percent(TOOLS.bonus * g.tools)}`,
    tip: (g) => t(`<b>Herramientas, nivel ${g.tools}</b>Todos los aldeanos traen un ${percent(TOOLS.bonus)} más en cada viaje.`, `<b>Tools, level ${g.tools}</b>Villagers carry ${percent(TOOLS.bonus)} more per trip.`), cost: (g) => g.toolsCost, run: (g) => g.buyTools() },
  { id: 'forge', code: 'KeyS', key: 'S', small: true, art: () => icon('sword', 2), name: () => t('Forja', 'Forge'), note: (g) => `+${percent(FORGE.bonus * g.forge)}`,
    tip: (g) => t(`<b>Forja, nivel ${g.forge}</b>Un ${percent(FORGE.bonus)} más de daño para tropas, torres y castillo.`, `<b>Forge, level ${g.forge}</b>Troops, towers and the castle deal ${percent(FORGE.bonus)} more damage.`), cost: (g) => g.forgeCost, run: (g) => g.buyForge() },
  { id: 'age', code: 'KeyF', key: 'F', art: (g) => icon(`town-${Math.min(3, g.age + 1)}`, 1), name: (g) => {
      const name = AGES[g.age]?.name ?? AGES.at(-1)!.name;
      return touch ? name.replace(/^(Edad de los |Edad )| Age$/, '') : name;
    }, note: (g) => (AGES[g.age] ? '' : t('En la cima', 'Max age')),
    tip: (g) => {
      const age = AGES[g.age];
      if (!age) return t('<b>Edad Imperial</b>No hay más edades.', '<b>Imperial Age</b>You have reached the last age.');
      const unit = Object.values(TROOPS).find((unit) => unit.age === g.age + 1);
      return t(
        `<b>${age.name}</b>Eliges un monumento y ganas un estandarte más. Tus tropas mejoran${unit ? ` y llega el ${unit.name.toLowerCase()}` : ''}. El castillo se repara y cada yacimiento admite 2 aldeanos más.`,
        `<b>${age.name}</b>Choose a landmark and gain a banner. Your troops grow stronger.${unit ? ` You unlock the ${unit.name}.` : ''} Your castle heals and each site can hold 2 more villagers.`,
      );
    }, cost: (g) => g.ageCost, run: (g) => g.ageUp() },
];

export const costHtml = (cost: Cost, g?: Game): string =>
  RESOURCES.filter((r) => cost[r]).map((r) => `<span class="cost${g && g.stock[r] < cost[r]! ? ' short' : ''}">${icon(RESOURCE_ICON[r], 2)}${format(cost[r]!)}</span>`).join('');

/** How much of the price the player already has, from 0 to 1. */
const paid = (g: Game, cost: Cost | null): number =>
  cost ? Math.min(1, ...RESOURCES.filter((r) => cost[r]).map((r) => g.stock[r] / cost[r]!)) : 0;

export interface HudHandlers {
  act: (run: (g: Game) => boolean) => void;
  pause: () => void;
  mute: () => void;
  music: () => void;
  full: () => void;
  freeze: () => void;
  rally: () => void;
  banner: (i: number) => void;
  speed: () => void;
  ghost: (site: number, what: 'camp' | 'tower' | null) => void;
  game: () => Game;
}

export class Hud {
  private readonly actions: HTMLButtonElement[];
  private readonly signs: HTMLElement[];
  private readonly markers: HTMLElement[] = [];
  private readonly selectors: HTMLElement[] = [];
  private readonly entries: HTMLElement[];
  private readonly seen: Record<Resource, number> = { food: 0, wood: 0, gold: 0 };
  private wave?: Game['next'];
  private placement = '';
  private wasReady: boolean[] = [];

  constructor(on: HudHandlers) {
    const g = on.game;
    $('#stock').innerHTML = RESOURCES.map((r) => `<div class="res" data-res="${r}">${icon(RESOURCE_ICON[r], 3)}<b></b><small></small></div>`).join('');
    for (const r of RESOURCES) {
      const use = {
        food: t('Para aldeanos, soldados y edades.', 'Train villagers and soldiers or advance an age.'),
        wood: t('Para campamentos y torres.', 'Build camps and towers.'),
        gold: t('Para soldados, mejoras y edades.', 'Train soldiers, buy upgrades or advance an age.'),
      }[r];
      setTip($(`[data-res=${r}]`), () => {
        const rate = decimal(perSecond(g().income[r]));
        return `<b>${RESOURCE_NAME[r]}</b>${use} ${t(`Entra una media de ${rate} por segundo.`, `You earn ${rate} per second on average.`)}`;
      });
    }
    $('#raid').innerHTML = `
      <div class="track">${Array.from({ length: 15 }, () => '<i></i>').join('')}</div>
      <div class="raid-main"><b id="eta"></b><div><strong id="wave-title"></strong><span id="wave-who"></span></div>
      <button id="call" class="btn"><span>${t('Adelantar', 'Call early')}</span><span class="cost" id="call-gold"></span><kbd>V</kbd></button></div>`;
    setTip($('#call'), () => t('<b>Adelantar el asalto</b>Viene ya mismo, y el tiempo que ahorras se te paga en oro. No puedes si ya hay dos asaltos en el mapa.', '<b>Call early</b>Start the raid now. Earn gold for the time you save. You cannot call with two raids on the map.'));
    $('#corner').innerHTML = `
      <div class="legacy">${icon('legacy', 3)}<b id="run-legacy"></b></div>
      <button id="auto" class="btn" hidden></button>
      <button id="speed" class="btn"></button>
      <button id="music" class="btn square" aria-label="${t('Música', 'Music')}"></button>
      <button id="mute" class="btn square" aria-label="${t('Sonido', 'Sound')}"></button>
      <button id="pause" class="btn square" aria-label="${t('Pausa', 'Pause')}">${icon('pause', 2)}</button>`;
    setTip($('.legacy'), () => t('<b>Legado de esta partida</b>Lo cobras al caer. Cada asalto superado da más que el anterior.', '<b>Legacy this run</b>Collect it when your village falls. Each raid you clear earns more than the last.'));
    setTip($('#auto'), () => t('<b>Capataz</b>Crea aldeanos solo en cuanto hay comida.', '<b>Foreman</b>Trains villagers as soon as you have enough food.'));
    setTip($('#pause'), () => touch ? t('<b>Pausa</b>Ajustes y ayuda.', '<b>Pause</b>Settings and help.') : t('<b>Pausa</b><kbd>Esc</kbd>', '<b>Pause</b><kbd>Esc</kbd>'));
    setTip($('#speed'), () => t('<b>Velocidad</b>Alterna entre 1× y 1,5×. La cuenta atrás se ajusta a la velocidad. Los rendimientos y las duraciones se indican a 1×.', '<b>Speed</b>Switch between 1× and 1.5×. The countdown adjusts to your speed. Yields and durations assume 1×.'));
    setTip($('#music'), () => touch ? t('<b>Música</b>Activa o desactiva la música.', '<b>Music</b>Turn music on or off.') : t('<b>Música</b><kbd>N</kbd>', '<b>Music</b><kbd>N</kbd>'));
    setTip($('#mute'), () => touch ? t('<b>Sonido</b>Activa o desactiva el sonido.', '<b>Sound</b>Turn sound on or off.') : t('<b>Sonido</b><kbd>M</kbd>', '<b>Sound</b><kbd>M</kbd>'));

    $('#dock').innerHTML = ACTIONS.map((a) => `<button class="card${a.small ? ' small' : ''}" data-act="${a.id}"><kbd>${a.key}</kbd><span class="art"></span><span class="text"><b></b><small></small><i></i></span></button>`).join('')
      + `<div class="orders">
        <button class="btn" id="bell">${icon('bell', 2)}<span></span><kbd>C</kbd></button>
        <button class="btn" id="rally">${icon('horn', 2)}<span>${t('Arenga', 'Rally')}</span><kbd>X</kbd></button>
        <button class="btn" id="freeze">${icon('hourglass', 2)}<span></span><kbd class="wide">${t('Espacio', 'Space')}</kbd></button></div>`;
    this.actions = [...document.querySelectorAll<HTMLButtonElement>('.card')];
    this.actions.forEach((b, i) => {
      const action = ACTIONS[i];
      b.addEventListener('click', () => on.act(action.run));
      setTip(b, () => {
        const note = touch ? action.note(g()) : '';
        return action.tip(g()) + (note ? `<br>${note}` : '');
      });
    });
    setTip($('#bell'), () => t('<b>Campana</b>Los aldeanos corren al castillo y nadie puede herirlos, pero dejan de recolectar.', '<b>Bell</b>Villagers shelter in the castle. They are safe but stop gathering.'));
    setTip($('#rally'), () => {
      const m = g().mods;
      const duration = decimal(seconds(m.rallyDuration)), cooldown = decimal(seconds(m.rallyCooldown));
      return t(
        `<b>Arenga</b>${touch ? 'Toca Arenga y luego el mapa.' : 'Haz clic en el mapa.'} Durante ${duration} s, los yacimientos del círculo producen ×${decimal(RALLY.work)} y las tropas infligen un ${percent(m.rallyBonus)} más de daño. Recarga en ${cooldown} s desde el uso.${touch ? '' : '<br>Arrastra los estandartes o pulsa <kbd>G</kbd> para moverlos.'}`,
        `<b>Rally</b>${touch ? 'Tap Rally, then the map.' : 'Click the map.'} For ${duration} s, sites in the circle yield ${decimal(RALLY.work)}× as much and troops deal ${percent(m.rallyBonus)} more damage. Ready again in ${cooldown} s.${touch ? '' : '<br>Drag banners or press <kbd>G</kbd> to move them.'}`,
      );
    });
    setTip($('#freeze'), () => t('<b>Parar el tiempo</b>Todo se detiene, y puedes seguir dando órdenes.', '<b>Freeze time</b>Stop the clock while you give orders.'));

    $('#map-ui').innerHTML = `<div class="ring-label" style="left:${TC.x}px;top:${TC.y - TC.range + 22}px">${t('Zona protegida por el castillo', 'Protected by the castle')}</div>`
      + `<button class="btn idle" style="left:${TC.x}px;top:${TC.y + 62}px" hidden></button>`
      + SITES.map((s, i) => `
      <div class="sign ${s.rich ? 'far' : 'near'}" data-site="${i}" data-new="${t('Nuevos aquí', 'New villagers')}" style="left:${SIGN_AT[i].x}px;top:${SIGN_AT[i].y}px">
        <div class="head">${icon(RESOURCE_ICON[s.resource], 2)}<div><b>${s.name}</b><small class="sum"></small><small class="state"></small></div>
          <span class="can"><span class="can-camp">${icon('camp', 1)}</span><span class="can-tower">${icon('tower-2', 1)}</span></span></div>
        <div class="crew"><button data-do="recall" aria-label="${t(`Quitar un aldeano de ${s.name}`, `Recall a villager from ${s.name}`)}">−</button><span><b></b><small></small></span><button data-do="send" aria-label="${t(`Enviar un aldeano a ${s.name}`, `Send a villager to ${s.name}`)}">+<kbd>${i + 1}</kbd></button></div>
        <div class="build"><button data-do="camp">${icon('camp', 1)}<b></b><span></span></button><button data-do="tower">${icon('tower-2', 1)}<b></b><span></span></button></div>
      </div>`).join('')
      + Array.from({ length: 3 }, () => '<div class="entry" hidden></div>').join('');
    this.signs = [...document.querySelectorAll<HTMLElement>('.sign')];
    this.entries = [...document.querySelectorAll<HTMLElement>('.entry')];
    this.signs.forEach((p, i) => {
      const s = SITES[i];
      const bind = (name: string, run: (g: Game) => boolean, tip?: () => string) => {
        const b = $(`[data-do=${name}]`, p);
        b.addEventListener('click', () => on.act(run));
        if (tip) setTip(b, tip);
        if (!touch && (name === 'camp' || name === 'tower')) {
          b.addEventListener('pointerenter', () => on.ghost(i, name));
          b.addEventListener('pointerleave', () => on.ghost(i, null));
        }
      };
      setTip($('.head', p), () => (s.rich
        ? t(`<b>${s.name}</b>Yacimiento rico, pero lejos. Sin campamento, el viaje se come la ventaja. Con él rinde más del doble que uno cercano. Atrae el doble de asaltos y el castillo no llega a cubrirlo.`, `<b>${s.name}</b>A rich but distant site. Build a camp to cut travel time and more than double the yield of a nearby site. It attracts twice as many raids and lies beyond castle range.`)
        : t(`<b>${s.name}</b>Yacimiento modesto. El castillo dispara a quien se acerque.`, `<b>${s.name}</b>A modest site. The castle fires at nearby enemies.`)));
      bind('recall', (it) => it.recall(i));
      bind('send', (it) => it.send(i));
      bind('camp', (it) => it.buildCamp(i), () => {
        if (g().sites[i].camp) return t('<b>Campamento construido</b>Se repara solo si nadie lo ataca.', '<b>Camp built</b>Repairs itself when safe.');
        const before = decimal(perSecond(g().yieldOf(i, false))), after = decimal(perSecond(g().yieldOf(i, true)));
        return t(
          `<b>Campamento</b>Los aldeanos entregan aquí, sin volver al castillo. Cada uno pasa de ${before} a ${after} por segundo. Los enemigos vendrán a destruirlo.`,
          `<b>Camp</b>Villagers deliver here instead of returning to the castle. Each villager brings in ${after} per second instead of ${before}. Enemies will try to destroy the camp.`,
        );
      });
      bind('tower', (it) => it.buildTower(i), () => {
        const level = g().sites[i].tower?.level ?? 0;
        if (level >= 3) return t('<b>Torre al máximo</b>', '<b>Tower at max level</b>');
        const title = level ? t(`Mejorar torre a nivel ${level + 1}`, `Upgrade tower to level ${level + 1}`) : t('Torre', 'Tower');
        return `<b>${title}</b>${t('Dispara a los saqueadores que se acerquen. Contra los arietes apenas sirve: para eso están los soldados.', 'Shoots nearby raiders. Use soldiers against rams instead.')}`;
      });
    });
    if (touch) this.setupTouch(on);
    $('.idle').addEventListener('click', () => on.act((it) => { let any = false; while (it.idle > 0 && it.send(it.gatherSite)) any = true; return any; }));
    $('#call').addEventListener('click', () => on.act((it) => it.callWave()));
    $('#auto').addEventListener('click', () => on.act((it) => { it.autoTrain = !it.autoTrain; return true; }));
    $('#bell').addEventListener('click', () => on.act((it) => { it.toggleBell(); return true; }));
    $('#rally').addEventListener('click', on.rally);
    $('#speed').addEventListener('click', on.speed);
    $('#freeze').addEventListener('click', on.freeze);
    $('#pause').addEventListener('click', on.pause);
    $('#mute').addEventListener('click', on.mute);
    $('#music').addEventListener('click', on.music);
  }

  private setupTouch(on: HudHandlers): void {
    const settings = document.createElement('div');
    settings.id = 'settings';
    settings.append($('.legacy'), $('#auto'), $('#speed'), $('#music'), $('#mute'));
    $('#corner').append(settings);
    if (canFill) {
      settings.insertAdjacentHTML('beforeend', `<button id="full" class="btn square" aria-label="${t('Pantalla completa', 'Full screen')}">${icon('full', 2)}</button>`);
      $('#full').addEventListener('click', on.full);
      setTip($('#full'), () => t('<b>Pantalla completa</b>Oculta las barras del móvil.', '<b>Full screen</b>Hides the bars of the phone.'));
    }
    $('#stock').insertAdjacentHTML('beforeend', `<div id="health" class="panel">${icon('town-0', 1)}<span></span></div>`);
    const orders = $('.orders');
    $('.idle').removeAttribute('style');
    $('#hud').append(orders);
    orders.append($('#call'));
    orders.insertAdjacentHTML('beforeend', `<div id="flags">${Array.from({ length: AGES.length + 1 }, (_, i) =>
      `<button class="btn" aria-label="${t(`Estandarte ${i + 1}`, `Banner ${i + 1}`)}">${icon('flag', 1)}${i + 1}</button>`).join('')}</div>`);
    this.selectors.push(...orders.querySelectorAll<HTMLElement>('#flags button'));
    this.selectors.forEach((b, i) => {
      b.addEventListener('click', () => on.banner(i));
      setTip(b, () => t(`<b>Estandarte ${i + 1}</b>Tropas: ${on.game().squadSize(i)}. Toca el número y luego el destino.`, `<b>Banner ${i + 1}</b>Troops: ${on.game().squadSize(i)}. Tap the number, then the destination.`));
    });

    const dock = $('#dock');
    dock.insertAdjacentHTML('beforeend', `<button id="back" class="btn">‹ ${t('Volver', 'Back')}</button>`);
    $('#back').addEventListener('click', () => this.selectSite(-1));
    this.signs.forEach((sign, i) => {
      dock.append(sign);
      const s = SITES[i];
      const marker = document.createElement('button');
      marker.className = 'marker';
      marker.dataset.marker = String(i);
      marker.setAttribute('aria-label', s.name);
      marker.innerHTML = `<span>${icon(RESOURCE_ICON[s.resource])}<b></b></span>`;
      $('#map-ui').append(marker);
      this.markers.push(marker);
    });
  }

  /** Builds the signs of the land. Call it when a run opens. */
  setLand(g: Game): void { void g; }

  selectSite(site: number): void {
    if (!touch) return;
    setClass($('#dock'), 'site-open', site >= 0);
    this.signs.forEach((sign, i) => {
      sign.hidden = i !== site;
      setClass(this.markers[i], 'selected', i === site);
    });
  }

  place(view: View, g: Game): void {
    const transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
    const el = $('#map-ui');
    // The signs stay readable when the map gets small.
    setVar(el, '--s', String(touch ? 1 / view.k : Math.max(1, 0.98 / view.k)));
    if (el.style.transform !== transform) el.style.transform = transform;
    if (!touch) return;
    const { map, k, x, y, width, height } = view;
    const idle = $('.idle'), hint = $('#hint');
    const key = [transform, width, height, g.next.n, idle.hidden, idle.textContent, hint.hidden, hint.textContent].join();
    if (this.placement === key) return;
    this.placement = key;
    el.style.width = `${map.w}px`;
    el.style.height = `${map.h}px`;
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    // Work in CSS pixels here. The markers and warnings keep their size at any zoom.
    const place = (node: HTMLElement, cx: number, cy: number) => {
      node.style.left = `${(cx - x) / k}px`;
      node.style.top = `${(cy - y) / k}px`;
      occupied.push({ x: cx, y: cy, w: node.offsetWidth, h: node.offsetHeight });
    };
    this.markers.forEach((m, i) => {
      const sign = view.marker(i);
      place(m, x + sign.x * k, y + sign.y * k);
    });
    // Leave room for the tall silhouettes at the edge of a cropped field.
    for (const p of map.towers) occupied.push({ x: x + p.x * k, y: y + (p.y - 36) * k, w: 54 * k, h: 110 * k });
    if (!idle.hidden) place(idle, map.tall ? width * 0.26 : width / 2, height - 24);
    else if (!hint.hidden) occupied.push({ x: map.tall ? width * 0.26 : width / 2, y: height - hint.offsetHeight / 2, w: hint.offsetWidth, h: hint.offsetHeight });
    this.entries.forEach((node, i) => {
      if (node.hidden) return;
      const from = map.project(g.next.groups[i]);
      const w = node.offsetWidth, h = node.offsetHeight;
      const cx = x + from.x * k, cy = y + from.y * k;
      const left = w / 2 + 2, top = h / 2 + 2;
      // Find the closest free spot along the field edges, even when two groups enter together.
      let best = Infinity, px = left, py = top;
      const tryAt = (a: number, b: number) => {
        const d = (a - cx) ** 2 + (b - cy) ** 2;
        if (d >= best || occupied.some(r => Math.abs(r.x - a) < (r.w + w) / 2 + 2 && Math.abs(r.y - b) < (r.h + h) / 2 + 2)) return;
        best = d;
        px = a;
        py = b;
      };
      tryAt(Math.max(left, Math.min(width - left, cx)), Math.max(top, Math.min(height - top, cy)));
      for (let a = left; a <= width - left; a += 4) { tryAt(a, top); tryAt(a, height - top); }
      for (let b = top; b <= height - top; b += 4) { tryAt(left, b); tryAt(width - left, b); }
      place(node, px, py);
    });
  }

  setFull(on: boolean): void { if (canFill) setClass($('#full'), 'on', on); }

  setMusic(on: boolean): void { setHtml($('#music'), icon(on ? 'music' : 'music-off', 2)); }

  setMuted(muted: boolean): void { setHtml($('#mute'), icon(muted ? 'mute' : 'sound', 2)); }

  update(g: Game, state: { frozen: boolean; armed: boolean; placing: number; speed: number }): void {
    for (const r of RESOURCES) {
      const el = $(`[data-res=${r}]`), now = Math.floor(g.stock[r]);
      setText($('b', el), format(now));
      setText($('small', el), `+${decimal(perSecond(g.income[r]))}/s`);
      setClass(el, 'gain', now > this.seen[r]);
      this.seen[r] = now;
    }
    if (touch) {
      setText($('#health span'), percent(Math.max(0, g.tc.hp / g.tc.maxHp)));
      setClass($('#health'), 'urgent', g.tc.hp < g.tc.maxHp * 0.35);
      this.selectors.forEach((b, i) => {
        b.hidden = i >= g.banners.length;
        setClass(b, 'on', i === state.placing);
      });
    }
    this.updateRaid(g, state.speed);
    setText($('#speed'), state.speed === 1 ? '1×' : `${decimal(state.speed)}×`);
    setClass($('#speed'), 'on', state.speed > 1);
    setText($('#run-legacy'), String(g.legacy));
    const auto = $('#auto');
    auto.hidden = !g.mods.autoTrain;
    setText(auto, g.autoTrain ? t('Capataz activo', 'Foreman on') : t('Capataz parado', 'Foreman off'));
    setClass(auto, 'on', g.autoTrain);

    ACTIONS.forEach((a, i) => {
      const b = this.actions[i], cost = a.cost(g), locked = a.locked?.(g) ?? false, ready = !locked && cost !== null && g.canPay(cost);
      setText($('b', b), a.name(g));
      setText($('small', b), a.note(g));
      setHtml($('i', b), cost && !locked ? costHtml(cost, g) : locked ? icon('lock', 2) : '');
      setHtml($('.art', b), a.art(g));
      if (touch) setClass(b, 'dense', !!cost && Object.keys(cost).length > 1 && Object.values(cost).some(n => n >= 1000));
      setClass(b, 'locked', locked);
      setClass(b, 'ready', ready);
      setClass(b, 'done', cost === null);
      setVar(b, '--paid', locked ? '0%' : `${Math.round(paid(g, cost) * 100)}%`);
      // The card jumps once when the player reaches the price.
      if (!touch && ready && !this.wasReady[i]) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      this.wasReady[i] = ready;
    });
    setText($('#bell span'), g.bell && touch ? t('Salir', 'Leave') : g.bell ? t('A trabajar', 'Go to work') : t('Refugiar', 'Shelter'));
    setClass($('#bell'), 'on', g.bell);
    const rally = $<HTMLButtonElement>('#rally'), left = g.rally.cooldown;
    if (rally.disabled !== (left > 0)) rally.disabled = left > 0;
    setClass(rally, 'on', state.armed);
    setVar(rally, '--charge', percent(1 - left / g.mods.rallyCooldown));
    const cooldown = Math.ceil(seconds(left, state.speed));
    setText($('span', rally), left > 0 && touch ? `${cooldown} s` : left > 0 ? t(`Arenga ${cooldown} s`, `Rally ${cooldown} s`) : t('Arenga', 'Rally'));
    setText($('#freeze span'), state.frozen ? t('Seguir', 'Resume') : t('Parar', 'Freeze'));
    setClass($('#freeze'), 'on', state.frozen);
    const idle = $('.idle');
    idle.hidden = g.idle === 0 || g.bell || (touch && (state.armed || state.placing >= 0));
    setText(idle, touch ? t(`Enviar ${g.idle} a ${SHORT_SITES[g.gatherSite]}`, `Send ${g.idle} to ${SHORT_SITES[g.gatherSite]}`) : t(`${g.idle} sin trabajo. Enviar a ${SITES[g.gatherSite].name}`, `${g.idle} idle. Send to ${SITES[g.gatherSite].name}`));
    this.updateSigns(g);
  }

  private updateRaid(g: Game, speed: number): void {
    const { next } = g, done = g.final;
    const eta = Math.ceil(seconds(next.eta, speed));
    setClass($('#raid'), 'urgent', !done && next.eta < 7);
    // With a full map the button waits, and a dead button without a reason would look broken.
    setClass($('#call'), 'off', !g.canCall);
    setHtml($('#call-gold'), `${icon('coin', 2)}+${g.callBonus}`);
    setText($('#eta'), done ? '!' : touch ? `${eta}s` : String(eta));
    if (this.wave === next) return;
    this.wave = next;
    this.placement = '';
    document.querySelectorAll<HTMLElement>('.track i').forEach((el, i) => {
      setClass(el, 'past', i < next.n - 1);
      setClass(el, 'now', i === next.n - 1);
    });
    setText($('#wave-title'), touch && !done ? t(`Asalto ${next.n}`, `Raid ${next.n}`) : done ? t('Último asalto', 'Final raid') : t(`Asalto ${next.n}. ${WAVE_NAME[next.kind]}`, `Raid ${next.n}. ${WAVE_NAME[next.kind]}`));
    const compact = touch && next.groups.length > 1;
    const where = [...new Set(next.groups.map(({ target }) => {
      if (target < 0) return compact ? t('Castillo', 'Castle') : t('el castillo', 'the castle');
      return compact ? SHORT_SITES[target] : SITES[target].name;
    }))];
    const target = touch && where.length > 1 ? where.join(' · ') : where.length > 2
      ? t(`Hacia ${where.length} sitios a la vez`, `Attacking ${where.length} sites at once`)
      : t(`Hacia ${where.join(' y ')}`, `Heading for ${where.join(' and ')}`);
    setText($('#wave-who'), done && touch ? t('Derrota al Kan', 'Defeat the Khan') : done ? t('Aguanta hasta que caiga el Kan', 'Hold out until the Khan falls') : target);
    $('#call').hidden = done;
    // On desktop the hint changes sides to avoid a warning.
    const covers = (top: boolean) => !done && next.groups.some((it) => (top ? it.y < 48 : it.y > MAP.h - 34) && Math.abs(it.x - MAP.w / 2) < 480);
    if (!touch) setClass($('#hint'), 'flip', covers(true) && !covers(false));
    this.entries.forEach((el, i) => {
      const group = next.groups[i];
      el.hidden = done || !group;
      if (!group) return;
      const units = Object.entries(group.units);
      setHtml(el, units.filter(([, n]) => n > 0).map(([name, n]) => `<span>${icon(name, 1)}<b>${n}</b></span>`).join(''));
      if (touch) return;
      let y = Math.min(MAP.h - 34, Math.max(48, group.y));
      let x = Math.min(MAP.w - 52, Math.max(52, group.x));
      // The warning must not cover a sign, so it moves to the side of it.
      const sign = SIGN_AT.find((at) => Math.abs(x - at.x) < 150 && y > at.y - 20 && y < at.y + 70);
      if (sign) x = sign.x + (x > sign.x ? 150 : -150);
      // A late raid can include three kinds of enemies in the same warning.
      const edge = Math.max(52, Math.ceil(el.offsetWidth * 0.62));
      if (edge > 80 && (x < edge || x > MAP.w - edge)) {
        const near = SIGN_AT.find(at => Math.abs(at.x - x) < edge * 2 && Math.abs(y - at.y) < 70);
        if (near) y = near.y - 78;
      }
      el.style.left = `${Math.max(edge, Math.min(MAP.w - edge, x))}px`;
      el.style.top = `${y}px`;
    });
  }

  private updateSigns(g: Game): void {
    const targets = new Set(g.final ? [] : g.next.groups.map((it) => it.target));
    this.signs.forEach((p, i) => {
      const { camp, tower } = g.sites[i], s = SITES[i], n = g.workers(i);
      const one = perSecond(g.yieldOf(i, camp !== null)), threat = targets.has(i);
      const guards = threat ? g.guards(i) : 0, defence = guards === 0 ? t('¡Sin defensa!', 'Unguarded!')
        : guards === 1 ? t('1 defiende', '1 guard') : t(`${guards} defienden`, `${guards} guards`);
      if (touch) {
        const marker = this.markers[i];
        setText($('b', marker), String(n));
        setClass(marker, 'threat', threat);
        setClass(marker, 'chosen', g.gatherSite === i);
        setClass(marker, 'exposed', threat && guards === 0);
      }
      const status = touch
        ? s.rich ? t('Rico, expuesto', 'Rich, exposed') : t('Protegido', 'Protected')
        : s.rich ? t('Rico y sin protección', 'Rich, exposed') : t('Modesto y protegido', 'Modest, protected');
      setText($('.state', p), threat ? defence : tower ? t(`Torre de nivel ${tower.level}`, `Level ${tower.level} tower`) : status);
      setText($('.sum', p), threat ? defence : `${n > 0 ? `+${decimal(one * n)}/s` : t('Vacío', 'Empty')} · ${n}/${g.slots(i)}`);
      setClass(p, 'busy', n > 0);
      setClass(p, 'threat', threat);
      setClass(p, 'exposed', threat && guards === 0);
      setClass(p, 'safe', !threat && (tower !== null || !s.rich));
      setClass(p, 'chosen', g.gatherSite === i);
      setText($('.crew b', p), n > 0 ? `+${decimal(one * n)}/s` : `${decimal(one)}/s`);
      setText($('.crew small', p), n > 0 ? t(`${n} de ${g.slots(i)} aldeanos`, `${n} of ${g.slots(i)} villagers`) : t('por aldeano', 'per villager'));
      setClass($('.crew', p), 'busy', n > 0);
      setClass($('[data-do=send]', p), 'off', n >= g.slots(i));
      setClass($('[data-do=recall]', p), 'off', n === 0);
      const campB = $('[data-do=camp]', p), towerB = $('[data-do=tower]', p), towerCost = g.towerCost(i);
      campB.hidden = camp !== null;
      setText($('b', campB), `${touch ? t('Camp. ', 'Camp ') : ''}×${Math.round(g.yieldOf(i, true) / g.yieldOf(i, false))}`);
      setHtml($('span', campB), costHtml(g.campCost(i), g));
      const canCamp = !camp && n > 0 && g.canPay(g.campCost(i)), canTower = n > 0 && g.canPay(towerCost);
      setClass(campB, 'ready', canCamp);
      setClass($('.can-camp', p), 'on', canCamp);
      setClass($('.can-tower', p), 'on', !canCamp && canTower && (threat || camp !== null));
      const towerLabel = !tower ? t('Torre', 'Tower') : towerCost ? t(`Nivel ${tower.level + 1}`, `Level ${tower.level + 1}`) : touch ? t('Máximo', 'Max') : t('Torre al máximo', 'Tower maxed');
      setText($('b', towerB), camp || touch ? towerLabel : '');
      setHtml($('span', towerB), towerCost ? costHtml(towerCost, g) : '');
      setClass(towerB, 'ready', canTower);
    });
  }

  /** The name of the current age, for the messages. */
  static age(g: Game): string { return g.age === 0 ? START_AGE : AGES[g.age - 1].name; }
}
