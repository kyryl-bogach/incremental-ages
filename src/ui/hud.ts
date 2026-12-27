import { perSecond, seconds } from '../clock.ts';
import { AGES, FORGE, MAP, RALLY, RESOURCES, RESOURCE_NAME, SITES, START_AGE, TC, TOOLS, TROOP_AGE, TROOPS, WAVES, WAVE_NAME, type Cost, type Resource, type TroopKind } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { icon, type SpriteName } from '../render/sprites.ts';
import { $, decimal, format, setClass, setHtml, setText, setTip, setVar } from './dom.ts';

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

const SIGN_AT = SITES.map((s) => ({ x: s.x, y: s.y + (s.rich ? 48 : s.y > TC.y ? 30 : 40) }));

const percent = (n: number) => `${Math.round(n * 100)}%`;

const TROOP_TIP: Record<TroopKind, string> = {
  soldier: 'Aguanta en primera línea y hace el doble de daño a los arietes.',
  archer: 'Dispara de lejos y es frágil. Ponlo detrás de los soldados. Contra los arietes apenas sirve.',
  rider: 'No sigue ningún estandarte: acude solo, y rápido, al punto que esté bajo ataque.',
};

const troop = (kind: TroopKind, code: string, key: string): Action => {
  const def = TROOPS[kind];
  return {
    id: kind, code, key, art: (g) => icon(`${kind}-${Math.max(def.age, g.age)}-0`, kind === 'rider' ? 2 : 3), name: () => def.name,
    locked: (g) => !g.unlocked(kind), note: (g) => (g.unlocked(kind) ? `Tienes ${g.count(kind)}` : AGES[def.age - 1].name),
    tip: (g) => `<b>${def.ranks[Math.max(def.age, g.age)]}</b>${TROOP_TIP[kind]} ${g.unlocked(kind) ? `Cada edad da a todas las tropas un ${percent(TROOP_AGE - 1)} más de vida y daño.` : `Se desbloquea en la ${AGES[def.age - 1].name}.`}`,
    cost: (g) => g.troopCost(kind), run: (g) => g.trainTroop(kind),
  };
};

export const ACTIONS: Action[] = [
  { id: 'villager', code: 'KeyQ', key: 'Q', art: () => icon('villager-wood-0', 3), name: () => 'Aldeano', note: (g) => `Tienes ${g.villagers.length}`,
    tip: (g) => `<b>Aldeano</b>Recolecta. Va directo a ${SITES[g.gatherSite].name}, el yacimiento con la etiqueta azul. Cada uno cuesta un poco más que el anterior.`, cost: (g) => g.villagerCost, run: (g) => g.trainVillager() },
  troop('soldier', 'KeyW', 'W'),
  troop('archer', 'KeyE', 'E'),
  troop('rider', 'KeyR', 'R'),
  { id: 'tools', code: 'KeyA', key: 'A', small: true, art: () => icon('tools', 2), name: () => 'Útiles', note: (g) => `+${percent(TOOLS.bonus * g.tools)}`,
    tip: (g) => `<b>Herramientas, nivel ${g.tools}</b>Todos los aldeanos traen un ${percent(TOOLS.bonus)} más en cada viaje.`, cost: (g) => g.toolsCost, run: (g) => g.buyTools() },
  { id: 'forge', code: 'KeyS', key: 'S', small: true, art: () => icon('sword', 2), name: () => 'Forja', note: (g) => `+${percent(FORGE.bonus * g.forge)}`,
    tip: (g) => `<b>Forja, nivel ${g.forge}</b>Un ${percent(FORGE.bonus)} más de daño para tropas, torres y castillo.`, cost: (g) => g.forgeCost, run: (g) => g.buyForge() },
  { id: 'age', code: 'KeyF', key: 'F', art: (g) => icon(`town-${Math.min(3, g.age + 1)}`, 1), name: (g) => AGES[g.age]?.name ?? 'Edad Imperial', note: (g) => (AGES[g.age] ? '' : 'En la cima'),
    tip: (g) => (AGES[g.age] ? `<b>${AGES[g.age].name}</b>Eliges un monumento y ganas un estandarte más. Tus tropas mejoran${Object.values(TROOPS).filter((t) => t.age === g.age + 1).map((t) => ` y llega el ${t.name.toLowerCase()}`).join('')}. El castillo se repara y cada yacimiento admite 2 aldeanos más.` : '<b>Edad Imperial</b>No hay más edades.'), cost: (g) => g.ageCost, run: (g) => g.ageUp() },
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
  freeze: () => void;
  rally: () => void;
  speed: () => void;
  ghost: (site: number, what: 'camp' | 'tower' | null) => void;
  game: () => Game;
}

export class Hud {
  private readonly actions: HTMLButtonElement[];
  private readonly signs: HTMLElement[];
  private readonly entries: HTMLElement[];
  private readonly seen: Record<Resource, number> = { food: 0, wood: 0, gold: 0 };
  private wasReady: boolean[] = [];

  constructor(on: HudHandlers) {
    const g = on.game;
    $('#stock').innerHTML = RESOURCES.map((r) => `<div class="res" data-res="${r}">${icon(RESOURCE_ICON[r], 3)}<b></b><small></small></div>`).join('');
    for (const r of RESOURCES) {
      setTip($(`[data-res=${r}]`), () => `<b>${RESOURCE_NAME[r]}</b>${{ food: 'Para aldeanos, soldados y edades.', wood: 'Para campamentos y torres.', gold: 'Para soldados, mejoras y edades.' }[r]} Entra una media de ${decimal(perSecond(g().income[r]))} por segundo.`);
    }
    $('#raid').innerHTML = `
      <div class="track">${Array.from({ length: WAVES.last }, (_, i) => `<i>${i === WAVES.last - 1 ? icon('skull', 2) : ''}</i>`).join('')}</div>
      <div class="raid-main"><b id="eta"></b><div><strong id="wave-title"></strong><span id="wave-who"></span></div>
      <button id="call" class="btn"><span>Adelantar</span><span class="cost" id="call-gold"></span><kbd>V</kbd></button></div>`;
    setTip($('#call'), () => '<b>Adelantar el asalto</b>Viene ya mismo, y el tiempo que ahorras se te paga en oro.');
    $('#corner').innerHTML = `
      <div class="legacy">${icon('legacy', 3)}<b id="run-legacy"></b></div>
      <button id="auto" class="btn" hidden></button>
      <button id="speed" class="btn"></button>
      <button id="music" class="btn square" aria-label="Música"></button>
      <button id="mute" class="btn square" aria-label="Sonido"></button>
      <button id="pause" class="btn square" aria-label="Pausa">${icon('pause', 2)}</button>`;
    setTip($('.legacy'), () => '<b>Legado de esta partida</b>Lo cobras al caer. Cada asalto superado da más que el anterior.');
    setTip($('#auto'), () => '<b>Capataz</b>Crea aldeanos solo en cuanto hay comida.');
    setTip($('#pause'), () => '<b>Pausa</b><kbd>Esc</kbd>');
    setTip($('#speed'), () => '<b>Velocidad</b>Alterna entre 1× y 1,5×. La cuenta atrás se ajusta a la velocidad. Los rendimientos y las duraciones se indican a 1×.');
    setTip($('#music'), () => '<b>Música</b><kbd>N</kbd>');
    setTip($('#mute'), () => '<b>Sonido</b><kbd>M</kbd>');

    $('#dock').innerHTML = ACTIONS.map((a) => `<button class="card${a.small ? ' small' : ''}" data-act="${a.id}"><kbd>${a.key}</kbd><span class="art"></span><span class="text"><b></b><small></small><i></i></span></button>`).join('')
      + `<div class="orders">
        <button class="btn" id="bell">${icon('bell', 2)}<span></span><kbd>C</kbd></button>
        <button class="btn" id="rally">${icon('horn', 2)}<span>Arenga</span><kbd>X</kbd></button>
        <button class="btn" id="freeze">${icon('hourglass', 2)}<span></span><kbd class="wide">Espacio</kbd></button></div>`;
    this.actions = [...document.querySelectorAll<HTMLButtonElement>('.card')];
    this.actions.forEach((b, i) => { b.addEventListener('click', () => on.act(ACTIONS[i].run)); setTip(b, () => ACTIONS[i].tip(g())); });
    setTip($('#bell'), () => '<b>Campana</b>Los aldeanos corren al castillo y nadie puede herirlos, pero dejan de recolectar.');
    setTip($('#rally'), () => {
      const m = g().mods;
      return `<b>Arenga</b>Haz clic en el mapa. Durante ${decimal(seconds(m.rallyDuration))} s, los yacimientos del círculo producen ×${decimal(RALLY.work)} y las tropas infligen un ${percent(m.rallyBonus)} más de daño. Recarga en ${decimal(seconds(m.rallyCooldown))} s desde el uso.<br>Arrastra los estandartes o pulsa <kbd>G</kbd> para moverlos.`;
    });
    setTip($('#freeze'), () => '<b>Parar el tiempo</b>Todo se detiene, y puedes seguir dando órdenes.');

    $('#map-ui').innerHTML = `<div class="ring-label" style="left:${TC.x}px;top:${TC.y - TC.range + 22}px">Zona protegida por el castillo</div>`
      + `<button class="btn idle" style="left:${TC.x}px;top:${TC.y + 62}px" hidden></button>`
      + SITES.map((s, i) => `
      <div class="sign ${s.rich ? 'far' : 'near'}" data-site="${i}" style="left:${SIGN_AT[i].x}px;top:${SIGN_AT[i].y}px">
        <div class="head">${icon(RESOURCE_ICON[s.resource], 2)}<div><b>${s.name}</b><small class="sum"></small><small class="state"></small></div>
          <span class="can"><span class="can-camp">${icon('camp', 1)}</span><span class="can-tower">${icon('tower-2', 1)}</span></span></div>
        <div class="crew"><button data-do="recall" aria-label="Quitar un aldeano de ${s.name}">−</button><span><b></b><small></small></span><button data-do="send" aria-label="Enviar un aldeano a ${s.name}">+<kbd>${i + 1}</kbd></button></div>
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
        if (name === 'camp' || name === 'tower') {
          b.addEventListener('pointerenter', () => on.ghost(i, name));
          b.addEventListener('pointerleave', () => on.ghost(i, null));
        }
      };
      setTip($('.head', p), () => (s.rich
        ? `<b>${s.name}</b>Yacimiento rico, pero lejos. Sin campamento, el viaje se come la ventaja. Con él rinde más del doble que uno cercano. Atrae el doble de asaltos y el castillo no llega a cubrirlo.`
        : `<b>${s.name}</b>Yacimiento modesto. El castillo dispara a quien se acerque.`));
      bind('recall', (it) => it.recall(i));
      bind('send', (it) => it.send(i));
      bind('camp', (it) => it.buildCamp(i), () => (g().sites[i].camp ? '<b>Campamento construido</b>Se repara solo si nadie lo ataca.'
        : `<b>Campamento</b>Los aldeanos entregan aquí, sin volver al castillo. Cada uno pasa de ${decimal(perSecond(g().yieldOf(i, false)))} a ${decimal(perSecond(g().yieldOf(i, true)))} por segundo. Los enemigos vendrán a destruirlo.`));
      bind('tower', (it) => it.buildTower(i), () => {
        const level = g().sites[i].tower?.level ?? 0;
        return level >= 3 ? '<b>Torre al máximo</b>' : `<b>${level ? `Mejorar torre a nivel ${level + 1}` : 'Torre'}</b>Dispara a los saqueadores que se acerquen. Contra los arietes apenas sirve: para eso están los soldados.`;
      });
    });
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

  place(view: { k: number; x: number; y: number }): void {
    const transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
    const el = $('#map-ui');
    // The signs stay readable when the map gets small.
    setVar(el, '--s', String(Math.max(1, 0.98 / view.k)));
    if (el.style.transform !== transform) el.style.transform = transform;
  }

  setMusic(on: boolean): void { setHtml($('#music'), icon(on ? 'music' : 'music-off', 2)); }

  setMuted(muted: boolean): void { setHtml($('#mute'), icon(muted ? 'mute' : 'sound', 2)); }

  update(g: Game, state: { frozen: boolean; armed: boolean; speed: number }): void {
    for (const r of RESOURCES) {
      const el = $(`[data-res=${r}]`), now = Math.floor(g.stock[r]);
      setText($('b', el), format(now));
      setText($('small', el), `+${decimal(perSecond(g.income[r]))}/s`);
      setClass(el, 'gain', now > this.seen[r]);
      this.seen[r] = now;
    }
    this.updateRaid(g, state.speed);
    setText($('#speed'), state.speed === 1 ? '1×' : '1,5×');
    setClass($('#speed'), 'on', state.speed > 1);
    setText($('#run-legacy'), String(g.legacy));
    const auto = $('#auto');
    auto.hidden = !g.mods.autoTrain;
    setText(auto, g.autoTrain ? 'Capataz activo' : 'Capataz parado');
    setClass(auto, 'on', g.autoTrain);

    ACTIONS.forEach((a, i) => {
      const b = this.actions[i], cost = a.cost(g), locked = a.locked?.(g) ?? false, ready = !locked && cost !== null && g.canPay(cost);
      setText($('b', b), a.name(g));
      setText($('small', b), a.note(g));
      setHtml($('i', b), cost && !locked ? costHtml(cost, g) : locked ? icon('lock', 2) : '');
      setHtml($('.art', b), a.art(g));
      setClass(b, 'locked', locked);
      setClass(b, 'ready', ready);
      setClass(b, 'done', cost === null);
      setVar(b, '--paid', locked ? '0%' : `${Math.round(paid(g, cost) * 100)}%`);
      // The card jumps once when the player reaches the price.
      if (ready && !this.wasReady[i]) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      this.wasReady[i] = ready;
    });
    setText($('#bell span'), g.bell ? 'A trabajar' : 'Refugiar');
    setClass($('#bell'), 'on', g.bell);
    const rally = $<HTMLButtonElement>('#rally'), left = g.rally.cooldown;
    if (rally.disabled !== (left > 0)) rally.disabled = left > 0;
    setClass(rally, 'on', state.armed);
    setVar(rally, '--charge', percent(1 - left / g.mods.rallyCooldown));
    setText($('span', rally), left > 0 ? `Arenga ${Math.ceil(seconds(left, state.speed))} s` : 'Arenga');
    setText($('#freeze span'), state.frozen ? 'Seguir' : 'Parar');
    setClass($('#freeze'), 'on', state.frozen);
    const idle = $('.idle');
    idle.hidden = g.idle === 0 || g.bell;
    setText(idle, `${g.idle} sin trabajo. Enviar a ${SITES[g.gatherSite].name}`);
    this.updateSigns(g);
  }

  private updateRaid(g: Game, speed: number): void {
    const { next } = g, done = next.n > WAVES.last;
    document.querySelectorAll<HTMLElement>('.track i').forEach((el, i) => {
      setClass(el, 'past', i < next.n - 1);
      setClass(el, 'now', i === next.n - 1);
    });
    setText($('#eta'), done ? '!' : String(Math.ceil(seconds(next.eta, speed))));
    setText($('#wave-title'), done ? 'Último asalto' : `Asalto ${next.n}. ${WAVE_NAME[next.kind]}`);
    const total = { raider: 0, ram: 0, khan: 0 };
    for (const it of next.groups) { total.raider += it.raiders; total.ram += it.rams; total.khan += it.khan; }
    const where = [...new Set(next.groups.map((it) => (it.target < 0 ? 'el castillo' : SITES[it.target].name)))];
    setText($('#wave-who'), done ? 'Aguanta hasta que caiga el Kan' : `Hacia ${where.length > 2 ? `${where.length} sitios a la vez` : where.join(' y ')}`);
    setClass($('#raid'), 'urgent', !done && next.eta < 7);
    $('#call').hidden = done;
    setHtml($('#call-gold'), `${icon('coin', 2)}+${g.callBonus}`);
    this.entries.forEach((el, i) => {
      const group = next.groups[i];
      el.hidden = done || !group;
      if (!group) return;
      const units: [SpriteName, number][] = [['raider', group.raiders], ['ram', group.rams], ['khan', group.khan]];
      setHtml(el, units.filter(([, n]) => n > 0).map(([name, n]) => `<span>${icon(name, 1)}<b>${n}</b></span>`).join(''));
      const y = Math.min(MAP.h - 34, Math.max(48, group.y));
      let x = Math.min(MAP.w - 52, Math.max(52, group.x));
      // The warning must not cover a sign, so it moves to the side of it.
      const sign = SIGN_AT.find((at) => Math.abs(x - at.x) < 150 && y > at.y - 20 && y < at.y + 70);
      if (sign) x = sign.x + (x > sign.x ? 150 : -150);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    });
  }

  private updateSigns(g: Game): void {
    const targets = new Set(g.next.n > WAVES.last ? [] : g.next.groups.map((it) => it.target));
    this.signs.forEach((p, i) => {
      const { camp, tower } = g.sites[i], s = SITES[i], n = g.workers(i);
      const one = perSecond(g.yieldOf(i, camp !== null)), threat = targets.has(i);
      const guards = threat ? g.guards(i) : 0, defence = guards > 0 ? `${guards} defienden` : '¡Sin defensa!';
      setText($('.state', p), threat ? defence : tower ? `Torre de nivel ${tower.level}` : s.rich ? 'Rico y sin protección' : 'Modesto y protegido');
      setText($('.sum', p), threat ? defence : `${n > 0 ? `+${decimal(one * n)}/s` : 'Vacío'} · ${n}/${g.slots(i)}`);
      setClass(p, 'busy', n > 0);
      setClass(p, 'threat', threat);
      setClass(p, 'exposed', threat && guards === 0);
      setClass(p, 'safe', !threat && (tower !== null || !s.rich));
      setClass(p, 'chosen', g.gatherSite === i);
      setText($('.crew b', p), n > 0 ? `+${decimal(one * n)}/s` : `${decimal(one)}/s`);
      setText($('.crew small', p), n > 0 ? `${n} de ${g.slots(i)} aldeanos` : 'por aldeano');
      setClass($('.crew', p), 'busy', n > 0);
      setClass($('[data-do=send]', p), 'off', n >= g.slots(i));
      setClass($('[data-do=recall]', p), 'off', n === 0);
      const campB = $('[data-do=camp]', p), towerB = $('[data-do=tower]', p), towerCost = g.towerCost(i);
      campB.hidden = camp !== null;
      setText($('b', campB), `×${Math.round(g.yieldOf(i, true) / g.yieldOf(i, false))}`);
      setHtml($('span', campB), costHtml(g.campCost(i), g));
      const canCamp = !camp && n > 0 && g.canPay(g.campCost(i)), canTower = n > 0 && g.canPay(towerCost);
      setClass(campB, 'ready', canCamp);
      setClass($('.can-camp', p), 'on', canCamp);
      setClass($('.can-tower', p), 'on', !canCamp && canTower && (threat || camp !== null));
      setText($('b', towerB), camp ? (tower ? (towerCost ? `Nivel ${tower.level + 1}` : 'Torre al máximo') : 'Torre') : '');
      setHtml($('span', towerB), towerCost ? costHtml(towerCost, g) : '');
      setClass(towerB, 'ready', canTower);
    });
  }

  /** The name of the current age, for the messages. */
  static age(g: Game): string { return g.age === 0 ? START_AGE : AGES[g.age - 1].name; }
}
