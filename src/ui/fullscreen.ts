import { touch } from './dom.ts';

const KEY = 'incremental-ages.fullscreen';
// Safari on the iPhone has no fullscreen for a page. There, the player installs the game from the share menu.
export const canFill = touch && document.fullscreenEnabled;

export const isFull = (): boolean => document.fullscreenElement !== null;

/** Fills the phone screen and turns it sideways. The browser accepts this only during a tap. */
export async function fillScreen(): Promise<void> {
  if (!canFill || isFull() || localStorage.getItem(KEY) === '0') return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // The type library does not include this method, because some browsers do not have it.
    await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
  } catch (error) {
    // The game also works in a normal page, and the player can turn the phone.
    console.info('No fullscreen or no rotation:', error);
  }
}

/** The choice stays for the next runs. */
export function toggleFull(): void {
  localStorage.setItem(KEY, isFull() ? '0' : '1');
  if (isFull()) void document.exitFullscreen(); else void fillScreen();
}
