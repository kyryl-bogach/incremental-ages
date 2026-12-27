import '@fontsource/jacquard-24';
import '@fontsource/jersey-20';
// Pixi builds functions from text, and the security policy of the server blocks that. This module replaces them.
import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import './ui/style.css';
import { playBuy, playClick, playEvent, playVictory, setMusic, setMuted, unlockAudio } from './audio.ts';
import { PACE } from './clock.ts';
import { FONT, Scene } from './render/scene.ts';
import { cursor } from './render/sprites.ts';
import { SITES } from './sim/data.ts';
import { Game, STEP, type GameEvent } from './sim/game.ts';
import { levelOf, modsFor, newMeta, parseMeta, type Meta } from './sim/meta.ts';
import { $, setText, updateTip } from './ui/dom.ts';
import { installFrames } from './ui/frames.ts';
import { ACTIONS, Hud } from './ui/hud.ts';
import { createHints, type Progress } from './ui/hints.ts';
import { hideScreen, showLandmarks, showPause, showResults, showTitle, showTree } from './ui/screens.ts';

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
let armed = false;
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
await app.init({ resizeTo: $('#stage'), background: '#1f4a3a', antialias: false, autoDensity: true, resolution: window.devicePixelRatio });
$('#stage').append(app.canvas);
const scene = new Scene(app);
// Pixi follows only the window, and the bars around the stage also change its size.
new ResizeObserver(() => app.resize()).observe($('#stage'));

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
  freeze: () => { if (mode === 'run') { frozen = !frozen; playClick(true); } },
  rally: armRally,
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
  hideScreen();
  scene.reset();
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
  mode = 'paused';
  showPause({ resume: () => { hideScreen(); mode = 'run'; }, surrender: () => { hideScreen(); game.over = 'defeat'; finish(); } });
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
  if (e.type === 'wave') announce(`Asalto ${e.n}`, 'danger');
  else if (e.type === 'cleared') announce(`Asalto ${e.n} superado`, 'good');
  else if (e.type === 'frenzy') announce('¡Frenesí!', 'frenzy');
  else if (e.type === 'phoenix') announce('El fénix renace', 'frenzy');
  else if (e.type === 'age') announce(game.landmarks.at(-1)!, 'good');
  else if (e.type === 'over') {
    mode = 'ending';
    endIn = 1.7;
    if (game.over === 'victory') playVictory();
  }
}

// ---- Input ----

window.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', unlockAudio);

app.canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'run') return;
  const p = scene.toMap(e.clientX, e.clientY);
  if (e.button === 2) { game.order(p); armed = false; placing = -1; progress.moved = true; playClick(true); return; }
  if (e.button !== 0) return;
  if (placing >= 0) { game.moveBanner(placing, p); placing = -1; progress.moved = true; playClick(true); return; }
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
  if (mode === 'run' && drag.moved) { game.moveBanner(drag.banner, p); progress.moved = true; playClick(true); }
  drag = null;
});
app.canvas.addEventListener('pointercancel', () => { drag = null; });
app.canvas.addEventListener('pointerleave', () => { pointer = null; });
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
  if (mode !== 'run') return;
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

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// A closed tab ends the run, and the player keeps the Legacy already earned.
window.addEventListener('pagehide', () => {
  if (mode === 'run' || mode === 'paused' || mode === 'ending') { mode = 'menu'; bank(); }
});
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

// ---- The loop ----

app.ticker.add((ticker) => {
  const dt = Math.min(0.1, ticker.deltaMS / 1000);
  const scaled = dt * PACE * speed;
  if (mode === 'run' && !frozen && !game.choosing) {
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
  scene.preview = aim?.kind === 'rally' ? aim.at : null;
  const shape = held >= 0 ? 'grabbing' : aim?.kind === 'banner' ? 'grab' : aim ? CURSORS[aim.kind] : armed ? 'crosshair' : '';
  if (app.canvas.dataset.shape !== shape) { app.canvas.dataset.shape = shape; app.canvas.style.cursor = shape; }

  scene.draw(game, mode === 'paused' || frozen ? 0 : scaled, dt);
  hud.update(game, { frozen, armed, speed });
  hud.place(scene.view);
  updateTip();

  const lesson = mode === 'run' && !frozen && !armed && held < 0 && !game.choosing && meta.runs === 0 ? hint(game, progress) : null;
  const text = armed ? 'Haz clic dentro del círculo dorado para usar la Arenga. Esc para cancelar.'
    : placing >= 0 ? `Estandarte ${placing + 1} de ${game.banners.length}. Haz clic donde deba defender.${game.banners.length > 1 ? ' Pulsa G para elegir otro.' : ''}` : frozen ? 'Tiempo detenido. Da las órdenes que quieras.' : lesson?.text ?? null;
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
game = newGame();
showTitle(meta, { play: start, tree: openTree });

// For automatic checks in development. The build removes it.
if (import.meta.env.DEV) Object.assign(window, { ages: { get game() { return game; }, meta, start, openTree } });
