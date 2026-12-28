import { t } from '../language.ts';
import { perSecond, seconds } from '../clock.ts';
import { AGES, BOSS_CALLS, BOSS_NAME, CARAVAN, ENEMY, FORGE, GLORY, KING, LAST_RAID, MAP, RALLY, RESOURCES, RESOURCE_NAME, STAGES, START_AGE, TC, TOOLS, TROOP_AGE, TROOPS, WAVE_NAME, WONDER, type Cost, type Resource, type TroopKind } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { mapOf } from '../render/layout.ts';
import type { View } from '../render/view.ts';
import { icon } from '../render/sprites.ts';
import { fit, RESOURCE_ICON } from './art.ts';
import { $, capital, duration, format, rate, short, setClass, setHtml, setText, setTip, setVar, touch } from './dom.ts';
import { canFill } from './fullscreen.ts';
import { AGE_STEPS, nextPart, paid, pathOf, stepsDone } from './path.ts';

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
  /** How many the next order buys. */
  count?: (g: Game) => number;
  run: (g: Game) => boolean;
}

/** The top of the field on a phone, in pixels. The messages show there, so no warning goes in. */
const LANE = 30;

/** The noun of the name. Spanish puts it first, and English puts it last. */
const shortName = (name: string): string => t(name.split(' ')[0], name.split(' of ')[0].split(' ').at(-1)!);

const percent = (n: number) => `${Math.round(n * 100)}%`;

const TROOP_TIP: Record<TroopKind, string> = {
  soldier: t('Aguanta en primera línea, frena a los arietes y les hace el triple de daño.', 'Holds the front line, holds rams back and deals them triple damage.'),
  archer: t('Dispara de lejos y es frágil. Ponlo detrás de los soldados. Contra los arietes rinde menos.', 'Fragile but deadly at range. Keep archers behind soldiers. They do less to rams.'),
  rider: t('No sigue ningún estandarte: acude solo, y rápido, al punto que esté bajo ataque.', 'Ignores banners and rushes to defend any site under attack.'),
};

const troop = (kind: TroopKind, code: string, key: string): Action => {
  const def = TROOPS[kind];
  return {
    id: kind, code, key, art: (g) => icon(`${kind}-${Math.max(g.ageOf(kind), g.age)}-0`, kind === 'rider' ? 2 : 3), name: () => def.name,
    locked: (g) => !g.unlocked(kind), note: (g) => (g.unlocked(kind) ? t(`Tienes ${g.count(kind)}`, `You have ${g.count(kind)}`) : AGES[g.ageOf(kind) - 1].name),
    tip: (g) => `<b>${def.ranks[Math.max(g.ageOf(kind), g.age)]}</b>${TROOP_TIP[kind]} ${g.unlocked(kind) ? t(`Cada edad da a todas las tropas un ${percent(TROOP_AGE - 1)} más de vida y daño.`, `Each age gives all troops ${percent(TROOP_AGE - 1)} more health and damage.`) + t(' Un pueblo rico entrena varias a la vez.', ' A rich town trains several at a time.') : t(`Se desbloquea en la ${AGES[g.ageOf(kind) - 1].name}.`, `Unlocks in the ${AGES[g.ageOf(kind) - 1].name}.`)}`,
    cost: (g) => g.batch(kind).cost, count: (g) => (g.unlocked(kind) ? g.batch(kind).count : 1), run: (g) => g.trainBatch(kind),
  };
};

export const ACTIONS: Action[] = [
  { id: 'villager', code: 'KeyQ', key: 'Q', art: () => icon('villager-wood-0', 3), name: () => t('Aldeano', 'Villager'), note: (g) => t(`Tienes ${g.villagers.length}`, `You have ${g.villagers.length}`),
    tip: (g) => t(`<b>Aldeano</b>Recolecta. Va directo a ${g.map[g.gatherSite].name}, el yacimiento con la etiqueta azul. Cada uno cuesta un poco más que el anterior.`, `<b>Villager</b>Gathers resources at ${g.map[g.gatherSite].name}, the site marked in blue. Each new villager costs a little more.`), cost: (g) => g.villagerCost, run: (g) => g.trainVillager() },
  troop('soldier', 'KeyW', 'W'),
  troop('archer', 'KeyE', 'E'),
  troop('rider', 'KeyR', 'R'),
  { id: 'tools', code: 'KeyA', key: 'A', small: true, art: () => icon('tools', 2), name: () => t('Útiles', 'Tools'), note: (g) => `+${percent(TOOLS.bonus * g.tools)}`,
    tip: (g) => t(`<b>Herramientas, nivel ${g.tools}</b>Todos los aldeanos traen un ${percent(TOOLS.bonus)} más en cada viaje.`, `<b>Tools, level ${g.tools}</b>Villagers carry ${percent(TOOLS.bonus)} more per trip.`), cost: (g) => g.toolsCost, run: (g) => g.buyTools() },
  { id: 'forge', code: 'KeyS', key: 'S', small: true, art: () => icon('sword', 2), name: () => t('Forja', 'Forge'), note: (g) => `+${percent(FORGE.bonus * g.forge)}`,
    tip: (g) => t(`<b>Forja, nivel ${g.forge}</b>Un ${percent(FORGE.bonus)} más de daño para tropas, torres y castillo.`, `<b>Forge, level ${g.forge}</b>Troops, towers and the castle deal ${percent(FORGE.bonus)} more damage.`), cost: (g) => g.forgeCost, run: (g) => g.buyForge() },
  { id: 'age', code: 'KeyF', key: 'F',
    art: (g) => (inWonder(g) ? fit(g.wonder.stage < STAGES.length ? STAGES[g.wonder.stage].icon : 'wonder', 64) : icon(`town-${g.age + 1}`, 1)),
    name: (g) => {
      if (inWonder(g)) return STAGES[g.wonder.stage]?.name ?? t('Maravilla', 'Wonder');
      const { name } = AGES[g.age];
      return touch ? name.replace(/^(Edad de los |Edad )| Age$/, '') : name;
    },
    note: (g) => {
      const { stage, left } = g.wonder;
      if (!inWonder(g)) return '';
      return left > 0 ? t(`En obras: ${percent(nextPart(g))}`, `Building: ${percent(nextPart(g))}`)
        : stage < STAGES.length ? t(`Maravilla ${stage + 1}/${STAGES.length}`, `Wonder ${stage + 1}/${STAGES.length}`) : t('En pie', 'Complete');
    },
    tip: (g) => (inWonder(g) ? wonderTip(g) : ageTip(g)),
    cost: (g) => g.ageCost ?? g.wonderCost, run: (g) => (inWonder(g) ? g.buildWonder() : g.ageUp()) },
];

/** After the last age the same card builds the Wonder. */
const inWonder = (g: Game): boolean => g.age >= WONDER.age;

function ageTip(g: Game): string {
  const age = AGES[g.age], unit = (Object.keys(TROOPS) as TroopKind[]).find((kind) => g.ageOf(kind) === g.age + 1);
  return t(
    `<b>${age.name}</b>Eliges un monumento y ganas un estandarte más. Tus tropas mejoran${unit ? ` y llega el ${TROOPS[unit].name.toLowerCase()}` : ''}. El castillo se repara y cada yacimiento admite 2 aldeanos más.`,
    `<b>${age.name}</b>Choose a landmark and gain a banner. Your troops grow stronger.${unit ? ` You unlock the ${TROOPS[unit].name}.` : ''} Your castle heals and each site can hold 2 more villagers.`,
  );
}

function wonderTip(g: Game): string {
  const { stage, left } = g.wonder, next = STAGES[stage], { wonder } = g.place;
  if (!next) return t(`<b>${wonder}</b>La Maravilla está en pie. Vence a tu rival y la tierra es tuya.`, `<b>${wonder}</b>The Wonder stands. Defeat your rival and the land is yours.`);
  const cost = left > 0 ? '' : `<br><span class="costs">${costHtml(g.wonderCost!, g)}</span>`;
  const answer = stage === STAGES.length - 1 ? '' : left > 0 ? t(' La horda ya responde a las obras.', ' The horde is already on its way.')
    : t(' La horda verá las obras y mandará un asalto extra.', ' The horde will see the works and send an extra raid.');
  return `<b>${wonder}</b>${t(`Fase ${stage + 1} de ${STAGES.length}: ${next.name}.`, `Stage ${stage + 1} of ${STAGES.length}: ${next.name}.`)} ${next.desc}${answer}${cost}`;
}

export const costHtml = (cost: Cost, g?: Game, whole?: number): string =>
  RESOURCES.filter((r) => cost[r]).map((r) => `<span class="cost${g && g.stock[r] < cost[r]! ? ' short' : ''}">${icon(RESOURCE_ICON[r], 2)}${format(cost[r]!, whole)}</span>`).join('');

/** The cost on a small card. Three prices do not fit there, so each resource fills up to its price, and the tip has the numbers. */
function shortCost(cost: Cost, g: Game): string {
  const needs = RESOURCES.filter((r) => cost[r]);
  if (needs.length < 3) return costHtml(cost, g, 1000);
  return needs.map((r) => {
    const part = Math.min(1, g.stock[r] / cost[r]!);
    return `<span class="fill${part === 1 ? ' full' : ''}" style="--part:${Math.floor(part * 100)}%">${icon(RESOURCE_ICON[r])}</span>`;
  }).join('');
}

/** The helpers of the trees. The player can stop each one. */
export const HELPERS = [
  { id: 'autoTrain', art: 'villager', name: t('Auto aldeanos', 'Auto villagers'), tip: t('Crea aldeanos solo en cuanto hay comida.', 'Trains villagers as soon as you have enough food.') },
  { id: 'autoForge', art: 'tools', name: t('Auto mejoras', 'Auto upgrades'), tip: t('Compra útiles y forja solo cuando cuestan poco para ti.', 'Buys tools and forge levels when they are cheap for you.') },
  { id: 'autoArmy', art: 'soldier', name: t('Auto tropas', 'Auto troops'), tip: t('Entrena tropas solo cuando te sobran recursos.', 'Trains troops when you have resources to spare.') },
] as const;

export interface HudHandlers {
  act: (run: (g: Game) => boolean) => void;
  helper: (id: typeof HELPERS[number]['id']) => void;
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
  private signs: HTMLElement[] = [];
  private signAt: { x: number; y: number }[] = [];
  private markers: HTMLElement[] = [];
  /** The browser tells it when it changes. To ask on each frame makes the page measure everything again. */
  private statusWidth = 0;
  private readonly selectors: HTMLElement[] = [];
  private readonly entries: HTMLElement[];
  private readonly seen: Record<Resource, number> = { food: 0, wood: 0, gold: 0 };
  private wave?: Game['next'];
  private wasFinal = false;
  private placement = '';
  private wasReady: boolean[] = [];
  /** A phone has one in the pause menu and one beside the map. */
  private readonly speeds: HTMLElement[];

  private readonly on: HudHandlers;

  constructor(on: HudHandlers) {
    this.on = on;
    const g = on.game;
    $('#stock').innerHTML = RESOURCES.map((r) => `<div class="res" data-res="${r}">${icon(RESOURCE_ICON[r], 3)}<b></b><small></small></div>`).join('');
    for (const r of RESOURCES) {
      const use = {
        food: t('Para aldeanos, soldados y edades.', 'Train villagers and soldiers or advance an age.'),
        wood: t('Para campamentos y torres.', 'Build camps and towers.'),
        gold: t('Para soldados, mejoras y edades.', 'Train soldiers, buy upgrades or advance an age.'),
      }[r];
      setTip($(`[data-res=${r}]`), () => {
        const now = rate(perSecond(g().income[r])), { tribute, tributeRate } = g().mods, goods = format(tribute[r] * tributeRate);
        return `<b>${RESOURCE_NAME[r]}</b>${use} ${t(`Entra una media de ${now} por segundo.`, `You earn ${now} per second on average.`)}`
          + (tribute[r] > 0 ? t(` Las caravanas de tus tierras traen ${goods} cada ${duration(CARAVAN.every)}.`, ` The caravans of your lands bring ${goods} every ${duration(CARAVAN.every)}.`) : '');
      });
    }
    $('#raid').innerHTML = `
      <div id="path"></div>
      <div id="boss" hidden></div>
      <div class="raid-main"><b id="eta"></b><div><strong id="wave-title"></strong><span id="wave-who"></span></div>
      <button id="call" class="btn"><span>${t('Adelantar', 'Call early')}</span><span class="cost" id="call-gold"></span><kbd>V</kbd></button></div>`;
    setTip($('#call'), () => t('<b>Adelantar el asalto</b>Viene ya mismo, y el tiempo que ahorras se te paga en oro. No puedes si ya hay dos asaltos en el mapa.', '<b>Call early</b>Start the raid now. Earn gold for the time you save. You cannot call with two raids on the map.'));
    $('#corner').innerHTML = `
      <div class="legacy">${icon('legacy', 3)}<b id="run-legacy"></b></div>
      <button id="speed" class="btn"></button>
      <button id="music" class="btn square" aria-label="${t('Música', 'Music')}"></button>
      <button id="mute" class="btn square" aria-label="${t('Sonido', 'Sound')}"></button>
      <button id="pause" class="btn square" aria-label="${t('Pausa', 'Pause')}">${icon('pause', 2)}</button>`;
    setTip($('#path'), () => (inWonder(g())
      ? t(`<b>Camino a la conquista</b>${capital(BOSS_NAME[g().place.boss]!)} llega en el asalto ${LAST_RAID}, o antes si terminas la Maravilla. Cada fase te da un poder contra él. Si cae, la tierra es tuya.`, `<b>Path to the conquest</b>${BOSS_NAME[g().place.boss]} comes with raid ${LAST_RAID}, or before if you finish the Wonder. Each stage gives you a power for that battle. Win it and the land is yours.`)
      : t(`<b>Camino a la conquista</b>Llega a la ${AGES.at(-1)!.name} y levanta la Maravilla antes del asalto ${LAST_RAID}, porque con él viene ${BOSS_NAME[g().place.boss]}.`, `<b>Path to the conquest</b>Reach the ${AGES.at(-1)!.name} and raise the Wonder before raid ${LAST_RAID}, because ${BOSS_NAME[g().place.boss]!.replace(/^The/, 'the')} comes with it.`)));
    setTip($('.legacy'), () => t('<b>Legado de esta partida</b>Lo cobras al acabar. Cada asalto superado da más que el anterior, y conquistar la tierra da mucho más.', '<b>Legacy this run</b>Collect it when the run ends. Each raid you clear earns more than the last, and a conquest earns much more.'));
    $('#status').innerHTML = `<div id="helpers">${HELPERS.map((h) => `<button class="btn" data-helper="${h.id}" aria-label="${h.name}" hidden>${fit(h.art, 26)}<span>${h.name}</span><b></b></button>`).join('')}</div>
      <div class="chip king" hidden>${fit('king', 40)}<div><b></b><div class="bar"><i></i></div></div></div>
      <div class="chip glory" hidden>${icon('flag', 2)}<b></b></div>
      <div class="chip storm" hidden>${icon('storm', 2)}<b></b></div>`;
    for (const h of HELPERS) {
      const b = $(`[data-helper=${h.id}]`);
      b.addEventListener('click', () => on.helper(h.id));
      setTip(b, () => `<b>${h.name}</b>${h.tip} ${g()[h.id] ? t('Pulsa para apagarlo.', 'Press to turn it off.') : t('Pulsa para encenderlo.', 'Press to turn it on.')}`);
    }
    setTip($('.king'), () => t(`<b>El Rey</b>Va al lugar de tu última Arenga y golpea a todos los de alrededor. Si cae, vuelve en ${duration(KING.away)}.`, `<b>The King</b>He goes to the place of your last Rally and hits everyone around him. If he falls, he returns in ${duration(KING.away)}.`));
    setTip($('.glory'), () => t(`<b>Gloria ×${g().glory}</b>Tus tropas hacen un ${percent(GLORY.each * g().glory)} más de daño, y los asaltos dan ese mismo extra de Legado. Sube con cada asalto limpio, y el doble si lo adelantas mucho. Si tocan el castillo o derriban un edificio, la pierdes.`,
      `<b>Glory ×${g().glory}</b>Your troops deal ${percent(GLORY.each * g().glory)} more damage, and raids give as much extra Legacy. It grows with each clean raid, twice as fast if you call it very early. You lose it if the enemy hits the castle or destroys a building.`));
    setTip($('.storm'), () => t('<b>Ventisca</b>Todos andan más despacio y el trabajo rinde la mitad.', '<b>Blizzard</b>Everybody walks slower and the work yields half.'));
    setTip($('#pause'), () => touch ? t('<b>Pausa</b>Ajustes y ayuda.', '<b>Pause</b>Settings and help.') : t('<b>Pausa</b><kbd>Esc</kbd>', '<b>Pause</b><kbd>Esc</kbd>'));
    setTip($('#speed'), () => t('<b>Velocidad</b>La primera conquista abre 2×, y la primera Nueva Era, 3×. Los rendimientos y las duraciones se indican a 1×.', '<b>Speed</b>The first conquest opens 2×, and the first New Era opens 3×. Yields and durations assume 1×.'));
    setTip($('#music'), () => touch ? t('<b>Música</b>Activa o desactiva la música.', '<b>Music</b>Turn music on or off.') : t('<b>Música</b><kbd>N</kbd>', '<b>Music</b><kbd>N</kbd>'));
    setTip($('#mute'), () => touch ? t('<b>Sonido</b>Activa o desactiva el sonido.', '<b>Sound</b>Turn sound on or off.') : t('<b>Sonido</b><kbd>M</kbd>', '<b>Sound</b><kbd>M</kbd>'));

    $('#dock').innerHTML = ACTIONS.map((a) => `<button class="card${a.small ? ' small' : ''}" data-act="${a.id}"><kbd>${a.key}</kbd><span class="art"></span><span class="text"><b></b><small></small><i></i></span>${a.count ? '<em class="batch" hidden></em>' : ''}</button>`).join('')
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
      const lasts = duration(m.rallyDuration), cooldown = duration(m.rallyCooldown);
      return t(
        `<b>Arenga</b>${touch ? 'Toca Arenga y luego el mapa.' : 'Haz clic en el mapa.'} Durante ${lasts}, los yacimientos del círculo producen ×${short(RALLY.work)} y las tropas infligen un ${percent(m.rallyBonus)} más de daño. Recarga en ${cooldown} desde el uso.${touch ? '' : '<br>Arrastra los estandartes o pulsa <kbd>G</kbd> para moverlos.'}`,
        `<b>Rally</b>${touch ? 'Tap Rally, then the map.' : 'Click the map.'} For ${lasts}, sites in the circle yield ${short(RALLY.work)}× as much and troops deal ${percent(m.rallyBonus)} more damage. Ready again in ${cooldown}.${touch ? '' : '<br>Drag banners or press <kbd>G</kbd> to move them.'}`,
      );
    });
    setTip($('#freeze'), () => t('<b>Parar el tiempo</b>Todo se detiene, y puedes seguir dando órdenes.', '<b>Freeze time</b>Stop the clock while you give orders.'));

    $('#map-ui').innerHTML = `<div class="ring-label">${t('Zona protegida por el castillo', 'Protected by the castle')}</div>`
      + `<button class="btn idle" hidden></button>`
      + Array.from({ length: 3 }, () => '<div class="entry" hidden></div>').join('') + '<div id="signs"></div>';
    this.entries = [...document.querySelectorAll<HTMLElement>('.entry')];
    if (touch) this.setupTouch(on);
    new ResizeObserver(([it]) => { this.statusWidth = it.contentRect.width; }).observe($('#status'));
    this.speeds = [...document.querySelectorAll<HTMLElement>('#speed, #quick')];
    $('.idle').addEventListener('click', () => on.act((it) => { let any = false; while (it.idle > 0 && it.send(it.gatherSite)) any = true; return any; }));
    $('#call').addEventListener('click', () => on.act((it) => it.callWave()));
    $('#bell').addEventListener('click', () => on.act((it) => { it.toggleBell(); return true; }));
    $('#rally').addEventListener('click', on.rally);
    this.speeds.forEach((b) => b.addEventListener('click', on.speed));
    $('#freeze').addEventListener('click', on.freeze);
    $('#pause').addEventListener('click', on.pause);
    $('#mute').addEventListener('click', on.mute);
    $('#music').addEventListener('click', on.music);
  }

  private setupTouch(on: HudHandlers): void {
    const settings = document.createElement('div');
    settings.id = 'settings';
    settings.append($('.legacy'), $('#speed'), $('#music'), $('#mute'));
    $('#corner').append(settings);
    $('#field').append($('#status'));
    // Out of the field, because the field captures each touch.
    $('#hud').insertAdjacentHTML('beforeend', `<button id="quick" class="btn" aria-label="${t('Velocidad', 'Speed')}" hidden></button>`);
    if (canFill) {
      settings.insertAdjacentHTML('beforeend', `<button id="full" class="btn square" aria-label="${t('Pantalla completa', 'Full screen')}">${icon('full', 2)}</button>`);
      $('#full').addEventListener('click', on.full);
      setTip($('#full'), () => t('<b>Pantalla completa</b>Oculta las barras del móvil.', '<b>Full screen</b>Hides the bars of the phone.'));
    }
    $('#stock').insertAdjacentHTML('beforeend', `<div id="health" class="panel">${icon('town-0', 1)}<span></span></div>`);
    const orders = $('.orders');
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
  }

  /** Builds the signs of the land. Call it when a run opens. */
  setLand(g: Game): void {
    const { on } = this;
    this.signAt = mapOf(g.land, false).signs;
    const { x, y } = g.town;
    $('.ring-label').style.cssText = `left:${x}px;top:${y - TC.range - 14}px`;
    if (!touch) $('.idle').style.cssText = `left:${x}px;top:${y + 62}px`;
    this.wave = undefined;
    this.placement = '';
    for (const el of [...this.signs, ...this.markers]) el.remove();
    $('#signs').innerHTML = g.map.map((s, i) => `
      <div class="sign ${s.rich ? 'far' : 'near'}" data-site="${i}" data-new="${t('Nuevos aquí', 'New villagers')}" style="left:${this.signAt[i].x}px;top:${this.signAt[i].y}px">
        <div class="head">${icon(RESOURCE_ICON[s.resource], 2)}<div><b>${s.name}</b><small class="sum"></small><small class="state"></small></div>
          <span class="can"><span class="can-camp">${icon('camp', 1)}</span><span class="can-tower">${icon('tower-2', 1)}</span></span></div>
        <div class="crew"><button data-do="recall" aria-label="${t(`Quitar un aldeano de ${s.name}`, `Recall a villager from ${s.name}`)}">−</button><span><b></b><small></small></span><button data-do="send" aria-label="${t(`Enviar un aldeano a ${s.name}`, `Send a villager to ${s.name}`)}">+<kbd>${i + 1}</kbd></button></div>
        <div class="build"><button data-do="camp">${icon('camp', 1)}<b></b><span></span></button><button data-do="tower">${icon('tower-2', 1)}<b></b><span></span></button></div>
      </div>`).join('');
    this.signs = [...document.querySelectorAll<HTMLElement>('.sign')];
    this.signs.forEach((p, i) => {
      const s = g.map[i];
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
        if (on.game().sites[i].camp) return t('<b>Campamento construido</b>Se repara solo si nadie lo ataca.', '<b>Camp built</b>Repairs itself when safe.');
        const before = rate(perSecond(on.game().yieldOf(i, false))), after = rate(perSecond(on.game().yieldOf(i, true)));
        return t(
          `<b>Campamento</b>Los aldeanos entregan aquí, sin volver al castillo. Cada uno pasa de ${before} a ${after} por segundo. Los enemigos vendrán a destruirlo.`,
          `<b>Camp</b>Villagers deliver here instead of returning to the castle. Each villager brings in ${after} per second instead of ${before}. Enemies will try to destroy the camp.`,
        );
      });
      bind('tower', (it) => it.buildTower(i), () => {
        const level = on.game().sites[i].tower?.level ?? 0;
        if (level >= 3) return t('<b>Torre al máximo</b>', '<b>Tower at max level</b>');
        const title = level ? t(`Mejorar torre a nivel ${level + 1}`, `Upgrade tower to level ${level + 1}`) : t('Torre', 'Tower');
        return `<b>${title}</b>${t('Dispara a los saqueadores que se acerquen. Contra los arietes apenas sirve: para eso están los soldados.', 'Shoots nearby raiders. Use soldiers against rams instead.')}`;
      });
    });
    if (touch) this.setMarkers(g);
    const { boss } = g.place;
    $('#boss').innerHTML = `<span class="face">${fit(boss, 60)}</span><div><strong>${capital(BOSS_NAME[boss]!)}</strong><span class="lives"></span><em></em>
      <div class="bar"><i></i>${BOSS_CALLS.map((part) => `<u style="left:${part * 100}%"></u>`).join('')}</div></div>`;
  }

  private setMarkers(g: Game): void {
    const dock = $('#dock');
    this.markers = this.signs.map((sign, i) => {
      dock.append(sign);
      const s = g.map[i], marker = document.createElement('button');
      marker.className = 'marker';
      marker.dataset.marker = String(i);
      marker.setAttribute('aria-label', s.name);
      marker.innerHTML = `<span>${icon(RESOURCE_ICON[s.resource])}<b></b></span>`;
      $('#map-ui').append(marker);
      return marker;
    });
    this.selectSite(-1);
  }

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
    const key = [transform, width, height, g.next.n, idle.hidden, idle.textContent, hint.hidden, hint.textContent, this.statusWidth, $('#quick').hidden].join();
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
    const status = $('#status');
    if (status.offsetWidth > 0) occupied.push({ x: status.offsetLeft + status.offsetWidth / 2, y: status.offsetTop + status.offsetHeight / 2, w: status.offsetWidth, h: status.offsetHeight });
    const quick = $('#quick');
    if (!quick.hidden) occupied.push({ x: width - quick.offsetWidth / 2, y: quick.offsetHeight / 2, w: quick.offsetWidth, h: quick.offsetHeight });
    // Leave room for the tall silhouettes at the edge of a cropped field.
    for (const p of map.towers) occupied.push({ x: x + p.x * k, y: y + (p.y - 36) * k, w: 54 * k, h: 110 * k });
    if (!idle.hidden) place(idle, map.tall ? width * 0.26 : width / 2, height - 24);
    else if (!hint.hidden) occupied.push({ x: map.tall ? width * 0.26 : width / 2, y: height - hint.offsetHeight / 2, w: hint.offsetWidth, h: hint.offsetHeight });
    this.entries.forEach((node, i) => {
      if (node.hidden) return;
      const from = map.project(g.next.groups[i]);
      const w = node.offsetWidth, h = node.offsetHeight;
      const cx = x + from.x * k, cy = y + from.y * k;
      const left = w / 2 + 2, top = h / 2 + LANE, low = height - h / 2 - 2;
      // Find the closest free spot along the field edges, even when two groups enter together.
      let best = Infinity, px = left, py = top;
      const tryAt = (a: number, b: number) => {
        const d = (a - cx) ** 2 + (b - cy) ** 2;
        if (d >= best || occupied.some(r => Math.abs(r.x - a) < (r.w + w) / 2 + 2 && Math.abs(r.y - b) < (r.h + h) / 2 + 2)) return;
        best = d;
        px = a;
        py = b;
      };
      tryAt(Math.max(left, Math.min(width - left, cx)), Math.max(top, Math.min(low, cy)));
      for (let a = left; a <= width - left; a += 4) { tryAt(a, top); tryAt(a, low); }
      for (let b = top; b <= low; b += 4) { tryAt(left, b); tryAt(width - left, b); }
      place(node, px, py);
    });
  }

  /** How many speeds the player has. From the third on, a phone shows the button beside the map. */
  setSpeeds(count: number): void { if (touch) $('#quick').hidden = count < 3; }

  setFull(on: boolean): void { if (canFill) setClass($('#full'), 'on', on); }

  setMusic(on: boolean): void { setHtml($('#music'), icon(on ? 'music' : 'music-off', 2)); }

  setMuted(muted: boolean): void { setHtml($('#mute'), icon(muted ? 'mute' : 'sound', 2)); }

  update(g: Game, state: { frozen: boolean; armed: boolean; placing: number; speed: number }): void {
    for (const r of RESOURCES) {
      const el = $(`[data-res=${r}]`), now = Math.floor(g.stock[r]);
      setText($('b', el), format(now));
      setText($('small', el), `+${rate(perSecond(g.income[r]))}/s`);
      setClass(el, 'gain', now > this.seen[r]);
      this.seen[r] = now;
    }
    if (touch) {
      setText($('#health span'), percent(Math.max(0, g.tc.hp / g.tc.maxHp)));
      setClass($('#health'), 'worn', g.tc.hp < g.tc.maxHp * 0.7);
      setClass($('#health'), 'urgent', g.tc.hp < g.tc.maxHp * 0.35);
      this.selectors.forEach((b, i) => {
        b.hidden = i >= g.banners.length;
        setClass(b, 'on', i === state.placing);
      });
    }
    this.updateRaid(g, state.speed);
    this.updatePath(g);
    this.updateStatus(g, state.speed);
    for (const b of this.speeds) {
      setText(b, `${short(state.speed)}×`);
      setClass(b, 'on', state.speed > 1);
    }
    setText($('#run-legacy'), format(g.legacy));
    ACTIONS.forEach((a, i) => {
      const b = this.actions[i], cost = a.cost(g), locked = a.locked?.(g) ?? false, ready = !locked && cost !== null && g.canPay(cost);
      setText($('b', b), a.name(g));
      setText($('small', b), a.note(g));
      const working = a.id === 'age' && g.wonder.left > 0;
      setHtml($('i', b), locked ? icon('lock', 2) : cost ? (touch ? shortCost(cost, g) : costHtml(cost, g)) : working && touch ? percent(nextPart(g)) : '');
      setHtml($('.art', b), a.art(g));
      if (a.count) {
        const badge = $('.batch', b), count = a.count(g);
        badge.hidden = count === 1;
        setText(badge, `×${count}`);
      }
      if (touch) setClass(b, 'dense', !!cost && Object.keys(cost).length > 1 && Object.values(cost).some(n => n >= 1000));
      setClass(b, 'wonder', a.id === 'age' && inWonder(g));
      setClass(b, 'working', working);
      setClass(b, 'locked', locked);
      setClass(b, 'ready', ready);
      setClass(b, 'done', cost === null && !working);
      setVar(b, '--paid', locked ? '0%' : percent(working ? nextPart(g) : paid(g, cost)));
      // The card jumps once when the player reaches the price.
      if (!touch && ready && !this.wasReady[i]) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
      this.wasReady[i] = ready;
    });
    setText($('#bell span'), g.bell && touch ? t('Salir', 'Leave') : g.bell ? t('A trabajar', 'Go to work') : t('Refugiar', 'Shelter'));
    setClass($('#bell'), 'on', g.bell);
    const rally = $<HTMLButtonElement>('#rally'), left = g.rally.cooldown;
    if (rally.disabled !== (left > 0)) rally.disabled = left > 0;
    setClass(rally, 'on', state.armed);
    // The moment to break the great attack of a boss.
    const breaks = left === 0 && g.strike !== null;
    setClass(rally, 'breaks', breaks);
    setVar(rally, '--charge', percent(1 - left / g.mods.rallyCooldown));
    const cooldown = Math.ceil(seconds(left, state.speed));
    setText($('span', rally), left > 0 && touch ? `${cooldown} s` : left > 0 ? t(`Arenga ${cooldown} s`, `Rally ${cooldown} s`) : breaks ? t('¡Rómpelo!', 'Break it!') : t('Arenga', 'Rally'));
    setText($('#freeze span'), state.frozen ? t('Seguir', 'Resume') : t('Parar', 'Freeze'));
    setClass($('#freeze'), 'on', state.frozen);
    const idle = $('.idle');
    idle.hidden = g.idle === 0 || g.bell || (touch && (state.armed || state.placing >= 0));
    setText(idle, touch ? t(`Enviar ${g.idle} a ${shortName(g.map[g.gatherSite].name)}`, `Send ${g.idle} to ${shortName(g.map[g.gatherSite].name)}`) : t(`${g.idle} sin trabajo. Enviar a ${g.map[g.gatherSite].name}`, `${g.idle} idle. Send to ${g.map[g.gatherSite].name}`));
    // The Wonder rises where this label is.
    $('.ring-label').hidden = g.age > 0;
    this.updateSigns(g);
  }

  private updatePath(g: Game): void {
    const all = pathOf(g), late = inWonder(g), from = late ? AGE_STEPS : 0, steps = late ? all.slice(from) : all.slice(0, AGE_STEPS);
    const done = stepsDone(g) - from, el = $('#path');
    // Before the last age, the end of the path is the Wonder.
    const goal = late ? '' : `<em>${fit('wonder', 30)}</em>`;
    setHtml(el, steps.map((s) => `<i>${touch ? '' : late ? fit(s.icon, 30) : ''}</i>`).join('') + goal);
    setVar(el, '--part', percent(nextPart(g)));
    [...el.children].forEach((it, i) => {
      setClass(it as HTMLElement, 'past', i < done);
      setClass(it as HTMLElement, 'now', i === done);
    });
    setClass(el, 'working', g.wonder.left > 0);
  }

  private updateStatus(g: Game, speed: number): void {
    for (const h of HELPERS) {
      const b = $(`[data-helper=${h.id}]`);
      b.hidden = !g.mods[h.id];
      setClass(b, 'on', g[h.id]);
      setText($('b', b), g[h.id] ? 'ON' : 'OFF');
      b.ariaPressed = String(g[h.id]);
    }
    const king = $('.chip.king'), storm = $('.chip.storm'), alive = g.mods.king > 0 ? g.troops.find((it) => it.kind === 'king') : undefined;
    king.hidden = g.mods.king === 0;
    setClass(king, 'away', !alive);
    setText($('b', king), alive ? percent(alive.hp / alive.maxHp) : t(`Vuelve en ${Math.ceil(seconds(g.kingIn, speed))} s`, `Back in ${Math.ceil(seconds(g.kingIn, speed))} s`));
    setVar($('i', king), 'width', alive ? percent(alive.hp / alive.maxHp) : percent(1 - g.kingIn / KING.away));
    const glory = $('.chip.glory');
    if (glory.hidden === g.glory > 0) glory.hidden = g.glory === 0;
    setText($('b', glory), touch ? `×${g.glory}` : t(`Gloria ×${g.glory}`, `Glory ×${g.glory}`));
    storm.hidden = g.storm === 0;
    setText($('b', storm), t(`Ventisca ${Math.ceil(seconds(g.storm, speed))} s`, `Blizzard ${Math.ceil(seconds(g.storm, speed))} s`));
  }

  private updateBoss(g: Game): void {
    const boss = g.enemies.find((e) => ENEMY[e.kind].boss), part = boss ? Math.max(0, boss.hp / boss.maxHp) : 0, el = $('#boss');
    setVar($('.bar i', el), 'width', `${(part * 100).toFixed(1)}%`);
    setText($('em', el), percent(part));
    el.querySelectorAll<HTMLElement>('u').forEach((u, i) => setClass(u, 'past', (boss?.calls ?? 0) > i));
    const lives = (boss?.lives ?? 1) - 1;
    setHtml($('.lives', el), icon('skull', 2).repeat(lives) + (lives > 0 ? t('Se levantará', 'He will rise') : ''));
  }

  private updateRaid(g: Game, speed: number): void {
    const { next, final } = g, panel = $('#raid');
    const eta = Math.ceil(seconds(next.eta, speed));
    setClass(panel, 'urgent', !final && next.eta < 7);
    setClass(panel, 'final', final);
    $('#boss').hidden = !final;
    $('#call').hidden = final;
    if (final) this.updateBoss(g);
    // With a full map the button waits, and a dead button without a reason would look broken.
    setClass($('#call'), 'off', !g.canCall);
    setHtml($('#call-gold'), `${icon('coin', 2)}+${format(g.callBonus)}`);
    setText($('#eta'), touch ? `${eta}s` : String(eta));
    if (this.wave === next && this.wasFinal === final) return;
    this.wave = next;
    this.wasFinal = final;
    this.placement = '';
    const last = next.kind === 'boss', boss = capital(BOSS_NAME[g.place.boss]!);
    setText($('#wave-title'), touch ? (last ? boss : t(`Asalto ${next.n}/${LAST_RAID}`, `Raid ${next.n}/${LAST_RAID}`))
      : last ? t(`Batalla final. ${boss}`, `Final battle. ${boss}`) : t(`Asalto ${next.n}/${LAST_RAID}. ${WAVE_NAME[next.kind]}`, `Raid ${next.n}/${LAST_RAID}. ${WAVE_NAME[next.kind]}`));
    const compact = touch && next.groups.length > 1;
    const where = [...new Set(next.groups.map(({ target }) => {
      if (target < 0) return compact ? t('Castillo', 'Castle') : t('el castillo', 'the castle');
      return compact ? shortName(g.map[target].name) : g.map[target].name;
    }))];
    const target = touch && where.length > 1 ? where.join(' · ') : where.length > 2
      ? t(`Hacia ${where.length} sitios a la vez`, `Attacking ${where.length} sites at once`)
      : t(`Hacia ${where.join(' y ')}`, `Heading for ${where.join(' and ')}`);
    setText($('#wave-who'), target);
    // On desktop the hint changes sides to avoid a warning.
    const covers = (top: boolean) => !final && next.groups.some((it) => (top ? it.y < 48 : it.y > MAP.h - 34) && Math.abs(it.x - MAP.w / 2) < 480);
    if (!touch) setClass($('#hint'), 'flip', covers(true) && !covers(false));
    this.entries.forEach((el, i) => {
      const group = next.groups[i];
      el.hidden = final || !group;
      if (!group) return;
      const units = Object.entries(group.units);
      setHtml(el, units.filter(([, n]) => n > 0).map(([name, n]) => `<span>${icon(name, 1)}<b>${n}</b></span>`).join(''));
      if (touch) return;
      let y = Math.min(MAP.h - 34, Math.max(48, group.y));
      let x = Math.min(MAP.w - 52, Math.max(52, group.x));
      // The warning must not cover a sign, so it moves to the side of it.
      const sign = this.signAt.find((at) => Math.abs(x - at.x) < 150 && y > at.y - 20 && y < at.y + 70);
      if (sign) x = sign.x + (x > sign.x ? 150 : -150);
      // A late raid can include three kinds of enemies in the same warning.
      const edge = Math.max(52, Math.ceil(el.offsetWidth * 0.62));
      if (edge > 80 && (x < edge || x > MAP.w - edge)) {
        const near = this.signAt.find(at => Math.abs(at.x - x) < edge * 2 && Math.abs(y - at.y) < 70);
        if (near) y = near.y - 78;
      }
      el.style.left = `${Math.max(edge, Math.min(MAP.w - edge, x))}px`;
      el.style.top = `${y}px`;
      const at = el.getBoundingClientRect(), status = $('#status').getBoundingClientRect();
      if (at.right > status.left && at.top < status.bottom) el.style.top = `${y + ((status.bottom - at.top + 8) * el.offsetWidth) / at.width}px`;
    });
  }

  private updateSigns(g: Game): void {
    const targets = new Set(g.final ? [] : g.next.groups.map((it) => it.target));
    this.signs.forEach((p, i) => {
      const { camp, tower } = g.sites[i], s = g.map[i], n = g.workers(i);
      const one = perSecond(g.yieldOf(i, camp !== null)), threat = targets.has(i);
      const { ready, coming } = threat ? g.guards(i) : { ready: 0, coming: 0 }, guards = ready + coming;
      const defence = guards === 0 ? t('¡Sin defensa!', 'Unguarded!') : ready === 0 ? t(`${coming} en camino`, `${coming} on the way`)
        : ready === 1 ? t('1 defiende', '1 guard') : t(`${ready} defienden`, `${ready} guards`);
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
      setText($('.sum', p), threat ? defence : `${n > 0 ? `+${rate(one * n)}/s` : t('Vacío', 'Empty')} · ${n}/${g.slots(i)}`);
      setClass(p, 'busy', n > 0);
      // A sign steps back while a fight goes on behind it.
      const quiet = g.enemies.some((e) => Math.abs(e.x - this.signAt[i].x) < 125 && Math.abs(e.y - this.signAt[i].y - 20) < 95);
      setClass(p, 'quiet', quiet);
      if (touch) setClass(this.markers[i], 'quiet', quiet);
      setClass(p, 'threat', threat);
      setClass(p, 'exposed', threat && guards === 0);
      setClass(p, 'safe', !threat && (tower !== null || !s.rich));
      setClass(p, 'chosen', g.gatherSite === i);
      setText($('.crew b', p), n > 0 ? `+${rate(one * n)}/s` : `${rate(one)}/s`);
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
