import '@fontsource/jacquard-24';
import '@fontsource/jersey-20';
// Pixi builds functions from text, and the security policy of the server blocks that. This module replaces them.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import './ui/style.css';
import { playAlarm, playArrival, playBuy, playClick, playEra, playEvent, playFeat, playVictory, setMood, setMusic, setMuted, unlockAudio } from './audio.ts';
import { LANGUAGE, t } from './language.ts';
import { PACE } from './clock.ts';
import { read, remove, write } from './store.ts';
import { portrait } from './render/view.ts';
import { FONT, Scene } from './render/scene.ts';
import { cursor } from './render/sprites.ts';
import { AGES, BOSS_NAME, DECREES, ENEMY, MAP, SKILL_NAME, STAGES, TROOP_KINDS, UNIONS } from './sim/data.ts';
import type { Feat } from './sim/feats.ts';
import { Game, STEP, type GameEvent, type March, type Point } from './sim/game.ts';
import { bank, bankOld, canStartEra, claimFeats, collectAway, firstConquest, isOpen, levelOf, modsFor, newMeta, parseMeta, startEra, type Meta, type Purse } from './sim/meta.ts';
import { pack, type Save } from './transfer.ts';
import { $, setText, touch, updateTip } from './ui/dom.ts';
import { installFrames } from './ui/frames.ts';
import { fillScreen, isFull, toggleFull } from './ui/fullscreen.ts';
import { ACTIONS, HELPERS, Hud } from './ui/hud.ts';
import { createHints, type Progress } from './ui/hints.ts';
import { buzz, keepAwake, keepOffline } from './ui/phone.ts';
import { hideScreen, offerReady, showCampaign, showDecrees, showElsewhere, showEra, showFeats, showLandmarks, showMove, showPause, showResults, showTitle, showTree, toast, type Outcome } from './ui/screens.ts';

document.documentElement.lang = LANGUAGE;

const SAVE = 'incremental-ages.save.2';
/** Older versions keep their own copy, so a page that still runs one of them cannot break this one. */
const OLD_SAVES = ['incremental-ages.save', 'frontera.save'];
const MUTE = 'incremental-ages.muted';
const MUSIC = 'incremental-ages.music';
const SPEED = 'incremental-ages.speed';
/** The helpers that the player turned off. They stay off in the next runs. */
const HELPERS_OFF = 'incremental-ages.helpers-off';
const RUN = 'incremental-ages.run';
const MARCH = 'incremental-ages.march';

function load(): Meta {
  const text = [SAVE, ...OLD_SAVES].map(read).find((it) => it !== null) ?? null;
  if (text === null) return newMeta();
  const meta = parseMeta(text);
  if (meta) return meta;
  // Keep the text of a broken save, so the next save does not destroy it.
  write(`${SAVE}.broken`, text);
  console.warn('The save is not valid. A copy is in', `${SAVE}.broken`);
  return newMeta();
}

const meta = load();
/** Another tab plays now, and this one must not write over its progress. */
let stale = false;
const save = (): boolean => !stale && write(SAVE, JSON.stringify(meta));
// The browser tells only the other tabs about a change. A tab that still loads has to listen too.
let ready = false;
window.addEventListener('storage', (e) => {
  if (stale || (e.key !== SAVE && e.key !== RUN)) return;
  stale = true;
  if (ready) leave();
});
/** Closes this tab for the game, because another one plays. */
function leave(): void {
  mode = 'menu';
  document.body.classList.remove('playing');
  void keepAwake(false);
  hideScreen();
  showElsewhere();
}

/** A run with its real time. The name tells if it already paid. */
interface Open { id: string; game: Game; elapsed: number }

/** The run that the player left open. */
function loadRun(): Open | null {
  try {
    const { id, run, elapsed } = JSON.parse(read(RUN) ?? 'null') as { id: string; run: string; elapsed: number };
    if (!id || id === meta.lastRun) return null;
    const game = Game.load(run);
    // An older version wrote this run. Nobody can play it on, but its Legacy counts.
    if (!game && bankOld(meta, id, run) && save()) remove(RUN);
    return game && { id, game, elapsed: Number.isFinite(elapsed) ? elapsed : 0 };
  } catch {
    return null;
  }
}
let waiting = loadRun();

/** The army that waits at the border of the next land after a victory. */
interface Campaign { land: number; march: March }
function loadMarch(): Campaign | null {
  try {
    const { land, march } = JSON.parse(read(MARCH) ?? 'null') as Campaign;
    const known = Object.entries(march.decrees).every(([id, n]) => DECREES.some((d) => d.id === id && n > 0 && n <= d.max));
    return isOpen(meta, land) && known && march.troops.length <= 60 && march.troops.every((k) => TROOP_KINDS.includes(k)) ? { land, march } : null;
  } catch {
    return null;
  }
}
let marching = loadMarch();
function keepMarch(next: Campaign | null): void {
  marching = next;
  if (stale) return;
  if (next) write(MARCH, JSON.stringify(next));
  else remove(MARCH);
}
/** What the conquered lands paid while the page was closed. The title tells it once. */
let away = collectAway(meta, Date.now());

type Mode = 'title' | 'run' | 'paused' | 'ending' | 'menu';
let mode: Mode = 'title';
/** The tactical pause stops the clock and still accepts orders. */
let frozen = false;
let game: Game;
let runId = '';
let outcome: Outcome | null = null;
let hint = createHints();
let progress: Progress = { rallied: false, moved: false };
let endIn = 0;
let debt = 0;
let elapsed = 0;
/** The fast speeds are a reward: one for the first victory, and one for the first New Era. */
const speeds = () => [1, 1.5, ...(meta.wins > 0 ? [2] : []), ...(meta.era > 0 ? [3] : [])];
let speed = Number(read(SPEED));
if (!speeds().includes(speed)) speed = 1;
let feats: Feat[] = [];
let checkIn = 0;
let saveIn = 0;
let armed = false;
let rallyTarget: Point | null = null;
let muted = read(MUTE) === '1';
let music = read(MUSIC) !== '0';
const helpersOff = new Set((read(HELPERS_OFF) ?? '').split(','));
let bannerLeft = 0;
/** Seconds since the last hit to the castle. */
let calm = Infinity;
/** The banner that the next click on the map moves, or -1. */
let placing = -1;
/** A banner that the pointer holds. */
let drag: { banner: number; x: number; y: number; moved: boolean } | null = null;
let pointer: { x: number; y: number } | null = null;
let pointed: Element | null = null;

installFrames();
// The canvas text needs the fonts before the first frame.
await Promise.all([document.fonts.load(`24px '${FONT}'`), document.fonts.load("24px 'Jacquard 24'")]);

const app = new Application();
await app.init({ resizeTo: $('#stage'), background: '#1f4a3a', antialias: false, autoDensity: true, resolution: touch ? Math.min(1.5, devicePixelRatio) : devicePixelRatio });
$('#stage').append(app.canvas);
// A steady 30 looks better on a slow phone than a 60 that jumps, and it saves battery.
let slow = 0;
if (touch) app.ticker.maxFPS = 60;
function easePace(ms: number): void {
  if (!touch || app.ticker.maxFPS !== 60 || mode !== 'run') return;
  slow = Math.max(0, slow + (ms > 22 ? 1 : -1));
  if (slow > 90) app.ticker.maxFPS = 30;
}
if (document.hidden) app.stop();
const scene = new Scene(app, touch);
// Pixi follows only the window, and the bars around the stage also change its size.
new ResizeObserver(() => { if (!document.hidden) app.resize(); }).observe($('#stage'));

function announce(text: string, kind = ''): void {
  const el = $('#banner');
  el.className = kind;
  el.textContent = text;
  el.hidden = false;
  // Restart the animation.
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  bannerLeft = 1.8;
}

const act = (run: (g: Game) => boolean): void => {
  if (mode !== 'run') return;
  const done = run(game);
  playClick(done);
  if (done) buzz(8);
};

const hud = new Hud({
  act,
  helper: (id) => {
    if (mode !== 'run') return;
    game[id] = !game[id];
    if (game[id]) helpersOff.delete(id);
    else helpersOff.add(id);
    write(HELPERS_OFF, [...helpersOff].join());
    playClick(true);
  },
  pause: () => pause(),
  mute: () => toggleMute(),
  music: () => toggleMusic(),
  full: toggleFull,
  freeze: () => { if (mode === 'run') { frozen = !frozen; playClick(true); } },
  rally: armRally,
  banner: (i) => {
    armed = false;
    placing = placing === i ? -1 : i;
    playClick(true);
  },
  speed: () => {
    speed = speeds()[(speeds().indexOf(speed) + 1) % speeds().length];
    write(SPEED, String(speed));
    playClick(true);
  },
  ghost: (site, what) => { scene.ghost = what ? { site, what } : null; },
  game: () => game,
});

const CURSORS = { rally: cursor('horn', 1, 9), chest: cursor('hand', 5, 0) };

const clamp = (v: number, most: number) => Math.max(0, Math.min(most, v));
function armRally(): void {
  if (mode !== 'run' || game.rally.cooldown > 0) return;
  // While a boss prepares his great attack, one touch of the button breaks it.
  const boss = game.strike && game.enemies.find((e) => ENEMY[e.kind].boss);
  placing = -1;
  // He can come from outside of the map, where no Rally can land.
  if (boss && game.click({ x: clamp(boss.x, MAP.w), y: clamp(boss.y, MAP.h) }, true)) { armed = false; progress.rallied = true; return; }
  armed = !armed;
  if (touch) rallyTarget = game.map.find((s) => game.aim(s, true)?.kind === 'rally') ?? game.troops[0] ?? null;
  playClick(true);
}

/** Takes the first banner, then the next one, and then none. */
function nextBanner(): void {
  armed = false;
  placing = placing + 1 < game.banners.length ? placing + 1 : -1;
  playClick(true);
}

function toggleMute(): void {
  muted = !muted;
  write(MUTE, muted ? '1' : '0');
  setMuted(muted);
  hud.setMuted(muted);
}

function toggleMusic(): void {
  music = !music;
  write(MUSIC, music ? '1' : '0');
  setMusic(music);
  hud.setMusic(music);
}

function newGame(land: number, march?: March): Game {
  const seed = Number(new URLSearchParams(location.search).get('seed')) || Math.floor(Math.random() * 2 ** 31);
  const g = new Game(modsFor(meta, land), { bestWave: meta.best[land], bestAge: meta.bestAge }, seed, land, march);
  for (const { id } of HELPERS) if (helpersOff.has(id)) g[id] = false;
  return g;
}

/** Starts a run in the land that the player chose. The army that waits for that land joins. */
function start(): void {
  // A new run closes the old one, and its Legacy is not lost.
  if (waiting) settle(waiting);
  if (!isOpen(meta, meta.land)) meta.land = 0;
  const { land } = meta, army = marching?.land === land ? marching.march : undefined;
  save();
  play({ id: `${Date.now()}-${Math.random()}`, game: newGame(land, army), elapsed: 0 });
  // The run has the army now. If the browser refused to keep the run, the army still waits.
  if (army && saveRun()) keepMarch(null);
}

function play(run: Open): void {
  void fillScreen();
  void keepAwake(true);
  hideScreen();
  scene.reset();
  hud.selectSite(-1);
  waiting = null;
  ({ id: runId, game } = run);
  hud.setLand(game);
  hud.setSpeeds(speeds().length);
  setMood(game.place.id);
  hint = createHints(meta.bestAge === 0);
  progress = { rallied: false, moved: false };
  frozen = false;
  calm = Infinity;
  placing = -1;
  drag = null;
  scene.close = false;
  scene.ghost = null;
  debt = 0;
  elapsed = run.elapsed;
  feats = [];
  armed = false;
  mode = 'run';
  document.body.classList.add('playing');
  saveRun();
  announce(game.place.name, 'good');
}

/** A phone can close a hidden page without a warning, so the run is always on the disk. */
function saveRun(): boolean {
  if (stale || (mode !== 'run' && mode !== 'paused') || game.over) return false;
  saveIn = 10;
  return write(RUN, JSON.stringify({ id: runId, run: game.save(), elapsed }));
}

function pause(): void {
  if (mode !== 'run' || game.stopped) return;
  drag = null;
  mode = 'paused';
  showPause(game, { resume, surrender: () => { hideScreen(); game.over = 'defeat'; end(); finish(); } });
}

function resume(): void {
  void fillScreen();
  void keepAwake(true);
  hideScreen();
  mode = 'run';
}

/** Shows the choice that stops the clock. */
function openChoice(): void {
  armed = false;
  placing = -1;
  drag = null;
  if (game.choosing) showLandmarks(game, chooseLandmark);
  else showDecrees(game, { choose: chooseDecree, reroll });
}
function chooseLandmark(i: 0 | 1): void { if (game.chooseLandmark(i)) hideScreen(); }
function chooseDecree(i: number): void { if (game.chooseDecree(i)) { hideScreen(); buzz(20); } }
function reroll(): void { playClick(game.reroll()); openChoice(); }

function checkFeats(): Feat[] {
  const done = claimFeats(meta, game);
  if (done.length === 0) return done;
  save();
  feats.push(...done);
  playFeat();
  return done;
}

/** Pays a run that ends. It happens at once, because a phone can close the page during the last animation. */
function settle(run: Open): Outcome {
  const { land } = run.game, previousBest = meta.best[land];
  // The lands pay until now at the old rate. A new land counts from this moment.
  collectAway(meta, Date.now());
  const conquered = bank(meta, run.game), done = claimFeats(meta, run.game);
  meta.lastRun = run.id;
  // The army goes on to the next land, and the player can spend the Legacy first. An old victory never replaces an army that waits further on.
  const marches = run.game.over === 'victory' && isOpen(meta, land + 1) && (conquered || !marching);
  if (marches) {
    meta.land = land + 1;
    keepMarch({ land: land + 1, march: run.game.marchAway() });
  }
  if (save()) remove(RUN);
  return { army: marches ? marching!.march.troops.length : null, previousBest, elapsed: run.elapsed, feats: done, conquered, bonus: conquered ? firstConquest(run.game) : 0 };
}

function end(): void {
  mode = 'ending';
  // The fall of a boss takes a moment to enjoy.
  endIn = game.over === 'victory' ? 3 : 1.7;
  outcome = settle({ id: runId, game, elapsed });
  outcome.feats.unshift(...feats);
}

function finish(): void {
  mode = 'menu';
  document.body.classList.remove('playing');
  void keepAwake(false);
  setMood('menu');
  const results = () => showResults(game, meta, outcome!, { play: start, tree: () => openTree(), campaign: openCampaign, era: openEra, feats: () => showFeats(meta, results) });
  results();
}

/** The first land needs no map. After its conquest the player chooses where to go. */
const travels = () => meta.conquered > 0 || meta.era > 0;

function openTitle(): void {
  mode = 'title';
  const run = waiting;
  showTitle(meta, { saved: run && { land: run.game.land, raid: run.game.raid }, away }, {
    play: travels() ? openCampaign : start, tree: () => openTree(), feats: () => showFeats(meta, openTitle), move: openMove, resume: run && (() => play(run)),
  });
  away = 0;
}

function openMove(): void {
  showMove(pack({ meta, run: waiting && read(RUN), march: marching && read(MARCH) }), { bring, back: openTitle });
}

/** Puts the progress of another browser in the place of this one, and starts the page again with it. */
function bring({ meta: next, run, march }: Save): boolean {
  write(`${SAVE}.before`, JSON.stringify(meta));
  if (!write(SAVE, JSON.stringify(next))) return false;
  for (const [key, text] of [[RUN, run], [MARCH, march]] as const) if (text) write(key, text); else remove(key);
  // This page still has the old progress and must not save it again.
  stale = true;
  location.reload();
  return true;
}

/** The map of the lands. `marching` is the land where an army waits, or null. */
function openCampaign(): void {
  mode = 'menu';
  showCampaign(meta, marching && { land: marching.land, troops: marching.march.troops.length, decrees: Object.values(marching.march.decrees).reduce((a, b) => a + b, 0) }, {
    play: start, tree: () => openTree(), crowns: () => openTree('crowns'), era: openEra, back: openTitle, changed: save,
  });
}

function openTree(purse: Purse = 'legacy'): void {
  mode = 'menu';
  const back = waiting !== null;
  showTree(meta, {
    play: back ? openTitle : travels() ? openCampaign : start, back, turn: () => openTree(purse === 'legacy' ? 'crowns' : 'legacy'),
    bought: (node) => { save(); playBuy(levelOf(meta, node.id, purse)); buzz(12); },
  }, purse);
}

/** The New Era costs all the lands and the Legacy, so the screen asks first. */
function openEra(): void {
  mode = 'menu';
  showEra(meta, {
    back: openCampaign,
    start: () => {
      if (!canStartEra(meta)) return;
      // An open run belongs to the old world.
      if (waiting) settle(waiting);
      waiting = null;
      startEra(meta);
      keepMarch(null);
      save();
      playEra();
      buzz([60, 60, 200]);
      openTree('crowns');
    },
  });
}

const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

function react(e: GameEvent): void {
  scene.handle(e);
  playEvent(e);
  if (e.type === 'wave' || e.type === 'answer' || e.type === 'bossCalls') {
    const wave = e.type === 'wave' ? e.n : 0;
    playArrival(game.enemies.filter((it) => it.wave === wave).map((it) => it.kind));
  }
  if (e.type === 'tcHit') {
    if (calm > 12) { playAlarm(); announce(t('¡Atacan el castillo!', 'The castle is under attack!'), 'danger'); }
    calm = 0;
  }
  if (e.type === 'wave') buzz([40, 60, 40]);
  else if (e.type === 'tcHit' || e.type === 'destroyed') buzz(35);
  else if (e.type === 'over' || e.type === 'boss') buzz([80, 60, 160]);
  else if (e.type === 'wonder' || e.type === 'answer' || e.type === 'bossRises') buzz(70);
  if (e.type === 'wave') announce(t(`Asalto ${e.n}`, `Raid ${e.n}`), 'danger');
  else if (e.type === 'cleared') announce(t(`Asalto ${e.n} superado`, `Raid ${e.n} cleared`), 'good');
  else if (e.type === 'frenzy') announce(t('¡Frenesí!', 'Frenzy!'), 'frenzy');
  else if (e.type === 'phoenix') announce(t('El fénix renace', 'The phoenix rises'), 'frenzy');
  else if (e.type === 'age') announce(AGES[game.age - 1].landmarks[game.landmarks.at(-1)!].name, 'good');
  else if (e.type === 'answer') announce(t('¡La horda ha visto las obras!', 'The horde has seen the works!'), 'danger');
  else if (e.type === 'wonder' && e.what === 'done') announce(t(`${STAGES[e.stage - 1].name}, en pie`, `${STAGES[e.stage - 1].name} complete`), 'good');
  else if (e.type === 'boss') { announce(upper(BOSS_NAME[e.who]!), 'title'); setMood('boss'); }
  else if (e.type === 'bossAims') {
    const ready = game.rally.cooldown === 0, name = SKILL_NAME[e.skill];
    announce(!ready ? t(`${name}. ¡Sal de lo rojo!`, `${name}. Leave the red ground!`) : touch ? t(`${name}. ¡Toca Arenga!`, `${name}. Tap Rally!`) : t(`${name}. ¡Pulsa X!`, `${name}. Press X!`), 'danger');
  }
  else if (e.type === 'bossBroken') announce(t('Aturdido. ¡A por él!', 'Stunned. Strike now!'), 'good');
  else if (e.type === 'union') announce(t(`Decreto legendario. ${UNIONS.find((u) => u.id === e.id)!.name}`, `Legendary decree. ${UNIONS.find((u) => u.id === e.id)!.name}`), 'legend');
  else if (e.type === 'glory' && e.n === 0) announce(t('Gloria perdida', 'Glory lost'), 'danger');
  else if (e.type === 'bossCalls') announce(t(`${upper(BOSS_NAME[e.who]!)} pide refuerzos`, `${BOSS_NAME[e.who]} calls for help`), 'danger');
  else if (e.type === 'bossRises') announce(t(`${upper(BOSS_NAME[e.who]!)} se levanta`, `${BOSS_NAME[e.who]} rises again`), 'danger');
  else if (e.type === 'storm' && e.on) announce(t('Ventisca', 'Blizzard'), 'frenzy');
  else if (e.type === 'over') {
    end();
    if (game.over === 'victory') playVictory();
  }
}

// ---- Input ----

// A mouse unlocks the sound when it goes down. A finger unlocks it only when it goes up.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, unlockAudio, true);

function putBanner(i: number, p: Point): void {
  game.moveBanner(i, p);
  placing = -1;
  progress.moved = true;
  playClick(true);
}

function installTouch(): void {
  const field = $('#field');
  let active: number | null = null;
  const lift = 32;
  const destination = (e: PointerEvent) => {
    if (drag?.moved) return scene.toMap(e.clientX, e.clientY - lift);
    const marker = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.marker');
    const p = scene.toMap(e.clientX, e.clientY);
    if (!marker) return p;
    const site = game.map[Number(marker.dataset.marker)];
    // A banner at the centre of a site can block the Arenga.
    return armed && game.aim(site, true)?.kind !== 'rally' ? p : site;
  };

  field.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || mode !== 'run' || game.stopped) return;
    if (e.target instanceof Element && e.target.closest('.idle, #helpers')) return;
    active = e.pointerId;
    field.setPointerCapture(e.pointerId);
    const p = scene.toMap(e.clientX, e.clientY);
    if (armed) { rallyTarget = destination(e); return; }
    if (placing >= 0) return;
    // The handle stays at least 48 CSS pixels wide, even on the smallest map.
    const radius = 24 / scene.view.k, hand = scene.view.map.project(p);
    let banner = -1, nearest = Infinity;
    game.banners.forEach((b, i) => {
      const at = scene.view.map.project(b);
      const dx = Math.abs(hand.x - at.x - 18), dy = Math.abs(hand.y - at.y + 31);
      if (dx <= radius && dy <= Math.max(radius, 43) && dx + dy < nearest) {
        banner = i;
        nearest = dx + dy;
      }
    });
    if (banner >= 0) drag = { banner, x: e.clientX, y: e.clientY, moved: false };
  });
  field.addEventListener('pointermove', (e) => {
    if (e.pointerId !== active || !field.hasPointerCapture(e.pointerId)) return;
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.moved = true;
      pointer = { x: e.clientX, y: e.clientY - lift };
    }
    if (armed) rallyTarget = destination(e);
  });
  const cancel = () => { active = null; pointer = null; drag = null; };
  field.addEventListener('pointercancel', (e) => { if (active === e.pointerId) cancel(); });
  // A release after rotation belongs to the old field. Keep the banner selected for a fresh tap.
  portrait.addEventListener('change', () => {
    if (drag?.moved) placing = drag.banner;
    cancel();
  });
  field.addEventListener('pointerup', (e) => {
    if (e.pointerId !== active || !field.hasPointerCapture(e.pointerId)) return;
    const p = destination(e), moved = drag?.moved ? drag.banner : placing;
    cancel();
    if (mode !== 'run' || game.stopped) return;
    if (moved >= 0) { putBanner(moved, p); return; }
    if (armed) {
      rallyTarget = p;
      if (game.click(p, true) === 'rally') { progress.rallied = true; armed = false; }
      return;
    }
    const site = game.map.findIndex((s) => s === p);
    if (site >= 0) { hud.selectSite(site); return; }
    if (game.chest) {
      const chest = scene.view.chest(game.chest), at = scene.view.map.project(p);
      if (Math.hypot(at.x - chest.x, at.y - chest.y) * scene.view.k <= 24) {
        game.click(game.chest);
        return;
      }
    }
    // A tap on the resource itself also opens its marker.
    hud.selectSite(game.map.findIndex((s) => Math.hypot(p.x - s.x, p.y - s.y) * scene.view.k < 24));
  });
}

function installMouse(): void {
  app.canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'run') return;
    const p = scene.toMap(e.clientX, e.clientY);
    if (e.button === 2) { game.order(p); armed = false; placing = -1; progress.moved = true; playClick(true); return; }
    if (e.button !== 0) return;
    if (placing >= 0) { putBanner(placing, p); return; }
    const aim = game.aim(p, armed);
    if (aim?.kind === 'banner') {
      armed = false;
      drag = { banner: aim.index, x: e.clientX, y: e.clientY, moved: false };
      app.canvas.setPointerCapture(e.pointerId);
    } else if (game.click(p, armed) === 'rally') {
      progress.rallied = true;
      armed = false;
    }
  });

  app.canvas.addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
  });
  app.canvas.addEventListener('pointerup', (e) => {
    if (!drag || e.button !== 0) return;
    const p = scene.toMap(e.clientX, e.clientY);
    if (mode === 'run' && drag.moved) putBanner(drag.banner, p);
    drag = null;
  });
  app.canvas.addEventListener('pointercancel', () => { drag = null; });
  app.canvas.addEventListener('pointerleave', () => { pointer = null; });
}
if (touch) installTouch();
else installMouse();
/** The box for a code needs the menu and the keys of the browser. */
const writes = (e: Event) => e.target instanceof HTMLTextAreaElement;
window.addEventListener('contextmenu', (e) => { if (!writes(e)) e.preventDefault(); });
// A focused button would take the space bar and Enter during a run.
document.addEventListener('click', () => { if (mode === 'run') (document.activeElement as HTMLElement | null)?.blur(); });

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || writes(e)) return;
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'KeyN') { toggleMusic(); return; }
  if (mode === 'paused') { if (e.code === 'Escape') resume(); return; }
  if (mode === 'menu') {
    // Enter on a focused upgrade buys it. Anywhere else it starts the next run.
    if (e.code === 'Enter' && document.activeElement === document.body) $('[data-go=play]').click();
    return;
  }
  if (mode !== 'run') return;
  if (game.stopped) {
    const pick = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (game.choosing) { if (pick === 0 || pick === 1) chooseLandmark(pick); }
    else if (!offerReady()) return;
    else if (pick >= 0) chooseDecree(pick);
    else if (e.code === 'KeyR') reroll();
    return;
  }
  const action = ACTIONS.find((a) => a.code === e.code);
  const site = /^Digit[1-6]$/.test(e.code) ? Number(e.code.at(-1)) - 1 : -1;
  if (action) act(action.run);
  else if (site >= 0 && site < game.map.length) act((g) => (e.shiftKey ? g.recall(site) : g.send(site)));
  else if (e.code === 'KeyV') act((g) => g.callWave());
  else if (e.code === 'KeyC') act((g) => { g.toggleBell(); return true; });
  else if (e.code === 'KeyX') armRally();
  else if (e.code === 'KeyG') nextBanner();
  else if (e.code === 'Escape' && (armed || placing >= 0)) { armed = false; placing = -1; }
  else if (e.code === 'Escape') pause();
  else if (e.code === 'Space') { frozen = !frozen; playClick(true); }
  else return;
  e.preventDefault();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveRun(); pause(); app.stop(); }
  else { app.resize(); app.start(); }
});
window.addEventListener('pagehide', saveRun);
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

function orderHint(): string | null {
  if (armed) {
    if (!touch) return t('Haz clic dentro del círculo dorado para usar la Arenga. Esc para cancelar.', 'Click inside the gold circle to Rally. Press Esc to cancel.');
    return scene.preview
      ? t('Toca el destino o Arenga para cancelar.', 'Tap a target or Rally to cancel.')
      : t('Apunta a un aldeano activo o a una tropa.', 'Aim at a working villager or a troop.');
  }
  if (placing >= 0) {
    const n = placing + 1, total = game.banners.length;
    if (touch) return t(`Estandarte ${n}. Toca el destino.`, `Banner ${n}. Tap a destination.`);
    return t(
      `Estandarte ${n} de ${total}. Haz clic donde deba defender.${total > 1 ? ' Pulsa G para elegir otro.' : ''}`,
      `Banner ${n} of ${total}. Click where you want it to defend.${total > 1 ? ' Press G to switch banners.' : ''}`,
    );
  }
  if (touch && frozen) return t('Tiempo detenido. Da órdenes.', 'Time frozen. Give orders.');
  return frozen ? t('Tiempo detenido. Da las órdenes que quieras.', 'Time is frozen. You can still give orders.') : null;
}

// ---- The loop ----

app.ticker.add((ticker) => {
  const dt = Math.min(0.1, ticker.deltaMS / 1000);
  const scaled = dt * PACE * speed * scene.pace;
  easePace(ticker.elapsedMS);
  if (mode === 'run' && !frozen && !game.stopped) {
    elapsed += dt;
    for (debt += scaled; debt >= STEP; debt -= STEP) game.step();
  }
  for (const e of game.events.splice(0)) react(e);
  if (!frozen && !game.stopped) calm += dt;
  document.body.classList.toggle('siege', mode === 'run' && calm < 1.5);
  if (mode === 'ending' && (endIn -= dt) <= 0) finish();
  if (mode === 'run') {
    if (game.stopped && $('#screen').hidden) openChoice();
    // A feat waits while a great moment is on the screen.
    if ((checkIn -= dt) <= 0 && scene.pace === 1) { checkIn = 0.5; checkFeats().forEach(toast); }
    if ((saveIn -= dt) <= 0) saveRun();
  }

  const at = pointer && mode === 'run' ? scene.toMap(pointer.x, pointer.y) : null;
  const held = drag?.moved ? drag.banner : placing;
  scene.placing = at && held >= 0 ? { banner: held, at } : null;
  const aim = at && held < 0 ? game.aim(at, armed) : null;
  scene.hovered = aim?.kind === 'banner' ? aim.index : -1;
  const preview = touch ? (armed && rallyTarget ? game.aim(rallyTarget, true) : null) : aim;
  scene.preview = preview?.kind === 'rally' ? preview.at : null;
  const shape = held >= 0 ? 'grabbing' : aim?.kind === 'banner' ? 'grab' : aim ? CURSORS[aim.kind] : armed ? 'crosshair' : '';
  if (app.canvas.dataset.shape !== shape) { app.canvas.dataset.shape = shape; app.canvas.style.cursor = shape; }

  scene.draw(game, mode === 'paused' || game.stopped || frozen ? 0 : scaled, dt);
  hud.update(game, { frozen, armed, speed, placing });
  updateTip();

  const lesson = mode === 'run' && !frozen && !armed && held < 0 && !game.stopped ? hint(game, progress) : null;
  const text = orderHint() ?? lesson?.text ?? null;
  $('#hint').hidden = text === null;
  if (text !== null) setText($('#hint'), text);
  hud.place(scene.view, game);
  const target = lesson?.target ? document.querySelector(lesson.target) : null;
  if (target !== pointed) { pointed?.classList.remove('pointed'); target?.classList.add('pointed'); pointed = target; }
  if (bannerLeft > 0 && (bannerLeft -= dt) <= 0) $('#banner').hidden = true;
});

setMuted(muted);
hud.setMuted(muted);
setMusic(music);
hud.setMusic(music);
document.addEventListener('fullscreenchange', () => hud.setFull(isFull()));
// The town of the open run is the backdrop of the title.
game = waiting?.game ?? newGame(isOpen(meta, meta.land) ? meta.land : 0);
hud.setLand(game);
if (away > 0) save();
ready = true;
if (stale) leave();
else openTitle();
if (import.meta.env.PROD) void keepOffline();

// For automatic checks in development. The build removes it.
if (import.meta.env.DEV) Object.assign(window, { ages: { get game() { return game; }, meta, start, openTree, openCampaign, openEra, finish, openTitle, save } });
