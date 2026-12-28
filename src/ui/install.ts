import { t } from '../language.ts';
import { read, write } from '../store.ts';
import { touch } from './dom.ts';

// A page cannot fill the screen when it opens. An installed game can, so the title offers it once.

const KEY = 'incremental-ages.install';
/** Chromium has this event, and TypeScript does not know it. */
interface InstallEvent extends Event { prompt(): Promise<unknown> }

// Read this once: a page that fills the screen after a tap also matches `fullscreen`.
const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
/** Only the iPhone has `standalone` and no fullscreen for a page. */
const iPhone = touch && 'standalone' in navigator && !document.fullscreenEnabled;

let offer: InstallEvent | null = null;
let draw = (): void => {};
if (touch) {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; draw(); });
  window.addEventListener('appinstalled', () => { offer = null; draw(); });
}

/** The text and the button of the line, or null when there is nothing to offer. */
function line(played: boolean, move: () => void): { text: string; label?: string; run?: () => void } | null {
  if (read(KEY) === '0') return null;
  if (offer) return {
    text: t('Instala el juego para abrirlo a pantalla completa.', 'Install the game to open it in full screen.'), label: t('Instalar', 'Install'),
    // The browser accepts each offer only once.
    run: () => { void offer?.prompt(); offer = null; draw(); },
  };
  if (!iPhone) return null;
  // The iPhone gives the installed game its own storage, so it starts empty.
  if (installed) return played ? null : { text: t('¿Ya jugabas en el navegador? Trae tu progreso.', 'Did you play in the browser? Bring your progress.'), label: t('Traer', 'Bring'), run: move };
  const how = t('Sin barras: pulsa Compartir y «Añadir a pantalla de inicio».', 'No browser bars: tap Share, then “Add to Home Screen”.');
  return played ? { text: `${how} ${t('Allí empiezas de cero, así que copia antes tu progreso.', 'It starts empty there, so copy your progress first.')}`, label: t('Copiar', 'Copy'), run: move } : { text: how };
}

/** Fills `slot` now, and again when the browser changes its offer. */
export function offerInstall(slot: HTMLElement, played: boolean, move: () => void): void {
  draw = () => {
    const it = line(played, move);
    slot.hidden = it === null;
    if (!it) return;
    slot.innerHTML = `<p>${it.text}</p>${it.label ? `<button class="btn">${it.label}</button>` : ''}<button class="btn" aria-label="${t('No mostrar más', 'Do not show again')}">×</button>`;
    const buttons = slot.querySelectorAll('button');
    if (it.run) buttons[0].addEventListener('click', it.run);
    buttons[buttons.length - 1].addEventListener('click', () => { write(KEY, '0'); draw(); });
  };
  draw();
}
