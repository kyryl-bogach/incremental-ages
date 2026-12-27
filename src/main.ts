import '@fontsource/jacquard-24';
import '@fontsource/jersey-20';
// Pixi builds functions from text, and the security policy of the server blocks that. This module replaces them.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import './ui/style.css';
import { playBuy, playClick, playEvent, playVictory, setMusic, setMuted, unlockAudio } from './audio.ts';
import { LANGUAGE, t } from './language.ts';
import { PACE } from './clock.ts';
import { FONT, Scene } from './render/scene.ts';
import { cursor } from './render/sprites.ts';
import { SITES } from './sim/data.ts';
import { Game, STEP, type GameEvent, type Point } from './sim/game.ts';
import { levelOf, modsFor, newMeta, parseMeta, type Meta } from './sim/meta.ts';
import { $, setText, touch, updateTip } from './ui/dom.ts';
import { installFrames } from './ui/frames.ts';
import { fillScreen, isFull, toggleFull } from './ui/fullscreen.ts';
import { ACTIONS, Hud } from './ui/hud.ts';
import { createHints, type Progress } from './ui/hints.ts';
import { hideScreen, showLandmarks, showPause, showResults, showTitle, showTree } from './ui/screens.ts';

document.documentElement.lang = LANGUAGE;
$('#rotate').innerHTML = `<div class="sheet"><h2>${t('Partida en pausa', 'Game paused')}</h2>${t('Gira el móvil para jugar en horizontal.', 'Turn your phone sideways to play.')}</div>`;

const SAVE = 'incremental-ages.save';
const MUTE = 'incremental-ages.muted';
const MUSIC = 'incremental-ages.music';
const SPEED = 'incremental-ages.speed';

function load(): Meta {
  const text = localStorage.getItem(SAVE) ?? localStorage.getItem('frontera.save'); // The first name of the game.
  if (text === null) return newMeta();
  const meta = parseMeta(text);
  if (meta) return meta;
  // Keep the text of a broken save, so the next save does not destroy it.
  localStorage.setItem(`${SAVE}.broken`, text);
  console.warn('The save is not valid. A copy is in', `${SAVE}.broken`);
  return newMeta();
}

const meta = load();
const save = () => localStorage.setItem(SAVE, JSON.stringify(meta));

type Mode = 'title' | 'run' | 'paused' | 'ending' | 'menu';
let mode: Mode = 'title';
/** The tactical pause stops the clock and still accepts orders. */
let frozen = false;
let game: Game;
let hint = createHints();
let progress: Progress = { rallied: false, moved: false };
let endIn = 0;
let debt = 0;
let elapsed = 0;
let speed = localStorage.getItem(SPEED) === '1.5' ? 1.5 : 1;
const portrait = matchMedia('(orientation: portrait)');
const needsRotation = () => touch && portrait.matches && mode === 'run' && !game.choosing;
let armed = false;
let rallyTarget: Point | null = null;
let muted = localStorage.getItem(MUTE) === '1';
let music = localStorage.getItem(MUSIC) !== '0';
let bannerLeft = 0;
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
if (touch) app.ticker.maxFPS = 30;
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
  playClick(run(game));
  if (game.choosing) openLandmarks();
};

const hud = new Hud({
  act,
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
    speed = speed === 1 ? 1.5 : 1;
    localStorage.setItem(SPEED, String(speed));
    playClick(true);
  },
  ghost: (site, what) => { scene.ghost = what ? { site, what } : null; },
  game: () => game,
});

const CURSORS = { rally: cursor('horn', 1, 9), chest: cursor('hand', 5, 0) };

function armRally(): void {
  if (mode !== 'run' || game.rally.cooldown > 0) return;
  placing = -1;
  armed = !armed;
  if (touch) rallyTarget = SITES.find((s) => game.aim(s)?.kind === 'rally') ?? game.troops[0] ?? null;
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
  localStorage.setItem(MUTE, muted ? '1' : '0');
  setMuted(muted);
  hud.setMuted(muted);
}

function toggleMusic(): void {
  music = !music;
  localStorage.setItem(MUSIC, music ? '1' : '0');
  setMusic(music);
  hud.setMusic(music);
}

function newGame(): Game {
  const seed = Number(new URLSearchParams(location.search).get('seed')) || Math.floor(Math.random() * 2 ** 31);
  return new Game(modsFor(meta), { bestWave: meta.bestWave, bestAge: meta.bestAge }, seed);
}

function start(): void {
  void fillScreen();
  hideScreen();
  scene.reset();
  hud.selectSite(-1);
  game = newGame();
  hint = createHints();
  progress = { rallied: false, moved: false };
  frozen = false;
  placing = -1;
  drag = null;
  scene.close = false;
  scene.ghost = null;
  debt = elapsed = 0;
  armed = false;
  mode = 'run';
  document.body.classList.add('playing');
}

function pause(): void {
  if (mode !== 'run' || game.choosing) return;
  drag = null;
  mode = 'paused';
  showPause({ resume: () => { void fillScreen(); hideScreen(); mode = 'run'; }, surrender: () => { hideScreen(); game.over = 'defeat'; finish(); } });
}

function openLandmarks(): void {
  showLandmarks(game, (i) => { game.chooseLandmark(i); hideScreen(); });
}

/** Moves the result of the run into the permanent progress. */
function bank(): number {
  const previousBest = meta.bestWave;
  meta.runs++;
  meta.legacy += game.legacy;
  meta.bestWave = Math.max(meta.bestWave, game.cleared);
  meta.bestAge = Math.max(meta.bestAge, game.age);
  if (game.over === 'victory') meta.wins++;
  save();
  return previousBest;
}

function finish(): void {
  mode = 'menu';
  document.body.classList.remove('playing');
  const previousBest = bank();
  showResults(game, meta, previousBest, elapsed, { play: start, tree: openTree });
}

function openTree(): void {
  mode = 'menu';
  showTree(meta, { play: start, bought: (node) => { save(); playBuy(levelOf(meta, node.id)); } });
}

function react(e: GameEvent): void {
  scene.handle(e);
  playEvent(e);
  if (e.type === 'wave') announce(t(`Asalto ${e.n}`, `Raid ${e.n}`), 'danger');
  else if (e.type === 'cleared') announce(t(`Asalto ${e.n} superado`, `Raid ${e.n} cleared`), 'good');
  else if (e.type === 'frenzy') announce(t('¡Frenesí!', 'Frenzy!'), 'frenzy');
  else if (e.type === 'phoenix') announce(t('El fénix renace', 'The phoenix rises'), 'frenzy');
  else if (e.type === 'age') announce(game.landmarks.at(-1)!, 'good');
  else if (e.type === 'over') {
    mode = 'ending';
    endIn = 1.7;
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
  const lift = 32;
  const destination = (e: PointerEvent) => {
    if (drag?.moved) return scene.toMap(e.clientX, e.clientY - lift);
    const marker = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.marker');
    const p = scene.toMap(e.clientX, e.clientY);
    if (!marker) return p;
    const site = SITES[Number(marker.dataset.marker)];
    // A banner at the centre of a site can block the Arenga.
    return armed && game.aim(site)?.kind !== 'rally' ? p : site;
  };

  field.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || mode !== 'run' || needsRotation() || game.choosing) return;
    field.setPointerCapture(e.pointerId);
    const p = scene.toMap(e.clientX, e.clientY);
    if (armed) { rallyTarget = destination(e); return; }
    if (placing >= 0) return;
    // The handle stays at least 48 CSS pixels wide, even on the smallest map.
    const radius = 24 / scene.view.k;
    let banner = -1, nearest = Infinity;
    game.banners.forEach((b, i) => {
      const dx = Math.abs(p.x - b.x - 18), dy = Math.abs(p.y - b.y + 31);
      if (dx <= radius && dy <= Math.max(radius, 43) && dx + dy < nearest) {
        banner = i;
        nearest = dx + dy;
      }
    });
    if (banner >= 0) drag = { banner, x: e.clientX, y: e.clientY, moved: false };
  });
  field.addEventListener('pointermove', (e) => {
    if (!field.hasPointerCapture(e.pointerId)) return;
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
      drag.moved = true;
      pointer = { x: e.clientX, y: e.clientY - lift };
    }
    if (armed) rallyTarget = destination(e);
  });
  const cancel = () => { pointer = null; drag = null; };
  field.addEventListener('pointercancel', cancel);
  field.addEventListener('pointerup', (e) => {
    if (!field.hasPointerCapture(e.pointerId)) return;
    const p = destination(e), moved = drag?.moved ? drag.banner : placing;
    cancel();
    if (mode !== 'run' || needsRotation() || game.choosing) return;
    if (moved >= 0) { putBanner(moved, p); return; }
    if (armed) {
      rallyTarget = p;
      if (game.click(p) === 'rally') { progress.rallied = true; armed = false; }
      return;
    }
    const at = scene.toMap(e.clientX, e.clientY);
    if (game.chest && Math.hypot(at.x - game.chest.x, at.y - game.chest.y) * scene.view.k <= 24) {
      game.click(game.chest);
      return;
    }
    // A tap on the resource itself also opens its marker.
    hud.selectSite(SITES.findIndex((s) => Math.hypot(p.x - s.x, p.y - s.y) * scene.view.k < 24));
  });
}

function installMouse(): void {
  app.canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'run') return;
    const p = scene.toMap(e.clientX, e.clientY);
    if (e.button === 2) { game.order(p); armed = false; placing = -1; progress.moved = true; playClick(true); return; }
    if (e.button !== 0) return;
    if (placing >= 0) { putBanner(placing, p); return; }
    const aim = game.aim(p);
    if (aim?.kind === 'banner') {
      armed = false;
      drag = { banner: aim.index, x: e.clientX, y: e.clientY, moved: false };
      app.canvas.setPointerCapture(e.pointerId);
    } else if (game.click(p) === 'rally') {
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
window.addEventListener('contextmenu', (e) => e.preventDefault());
// A focused button would take the space bar and Enter during a run.
document.addEventListener('click', () => { if (mode === 'run') (document.activeElement as HTMLElement | null)?.blur(); });

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (e.code === 'KeyN') { toggleMusic(); return; }
  if (mode === 'paused') { if (e.code === 'Escape') { hideScreen(); mode = 'run'; } return; }
  if (mode === 'menu') {
    // Enter on a focused upgrade buys it. Anywhere else it starts the next run.
    if (e.code === 'Enter' && document.activeElement === document.body) start();
    return;
  }
  if (mode !== 'run' || needsRotation()) return;
  if (game.choosing) {
    if (e.code === 'Digit1' || e.code === 'Digit2') { game.chooseLandmark(e.code === 'Digit1' ? 0 : 1); hideScreen(); }
    return;
  }
  const action = ACTIONS.find((a) => a.code === e.code);
  const site = /^Digit[1-6]$/.test(e.code) ? Number(e.code.at(-1)) - 1 : -1;
  if (action) act(action.run);
  else if (site >= 0 && site < SITES.length) act((g) => (e.shiftKey ? g.recall(site) : g.send(site)));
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
  if (document.hidden) { pause(); app.stop(); }
  else { app.resize(); app.start(); }
});
// A closed tab ends the run, and the player keeps the Legacy already earned.
window.addEventListener('pagehide', () => {
  if (mode === 'run' || mode === 'paused' || mode === 'ending') { mode = 'menu'; bank(); }
});
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

function orderHint(): string | null {
  if (armed) {
    if (!touch) return t('Haz clic dentro del círculo dorado para usar la Arenga. Esc para cancelar.', 'Click inside the gold circle to Rally. Press Esc to cancel.');
    return scene.preview
      ? t('Toca el destino. Toca Arenga de nuevo para cancelar.', 'Tap a target. Tap Rally again to cancel.')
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
  return frozen ? t('Tiempo detenido. Da las órdenes que quieras.', 'Time is frozen. You can still give orders.') : null;
}

// ---- The loop ----

app.ticker.add((ticker) => {
  const dt = Math.min(0.1, ticker.deltaMS / 1000);
  const scaled = dt * PACE * speed;
  const rotating = needsRotation();
  if (touch) $('#rotate').hidden = !rotating;
  if (mode === 'run' && !rotating && !frozen && !game.choosing) {
    elapsed += dt;
    for (debt += scaled; debt >= STEP; debt -= STEP) game.step();
  }
  for (const e of game.events.splice(0)) react(e);
  if (mode === 'ending' && (endIn -= dt) <= 0) finish();

  const at = pointer && mode === 'run' ? scene.toMap(pointer.x, pointer.y) : null;
  const held = drag?.moved ? drag.banner : placing;
  scene.placing = at && held >= 0 ? { banner: held, at } : null;
  const aim = at && held < 0 ? game.aim(at) : null;
  scene.hovered = aim?.kind === 'banner' ? aim.index : -1;
  const preview = touch ? (armed && rallyTarget ? game.aim(rallyTarget) : null) : aim;
  scene.preview = preview?.kind === 'rally' ? preview.at : null;
  const shape = held >= 0 ? 'grabbing' : aim?.kind === 'banner' ? 'grab' : aim ? CURSORS[aim.kind] : armed ? 'crosshair' : '';
  if (app.canvas.dataset.shape !== shape) { app.canvas.dataset.shape = shape; app.canvas.style.cursor = shape; }

  scene.draw(game, mode === 'paused' || rotating || frozen ? 0 : scaled, dt);
  hud.update(game, { frozen, armed, speed, placing });
  hud.place(scene.view);
  updateTip();

  const lesson = mode === 'run' && !frozen && !armed && held < 0 && !game.choosing && meta.runs === 0 ? hint(game, progress) : null;
  const text = orderHint() ?? lesson?.text ?? null;
  $('#hint').hidden = text === null;
  if (text !== null) setText($('#hint'), text);
  const target = lesson?.target ? document.querySelector(lesson.target) : null;
  if (target !== pointed) { pointed?.classList.remove('pointed'); target?.classList.add('pointed'); pointed = target; }
  if (bannerLeft > 0 && (bannerLeft -= dt) <= 0) $('#banner').hidden = true;
});

setMuted(muted);
hud.setMuted(muted);
setMusic(music);
hud.setMusic(music);
document.addEventListener('fullscreenchange', () => hud.setFull(isFull()));
game = newGame();
showTitle(meta, { play: start, tree: openTree });

// For automatic checks in development. The build removes it.
if (import.meta.env.DEV) Object.assign(window, { ages: { get game() { return game; }, meta, start, openTree } });
