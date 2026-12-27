import { read, write } from '../store.ts';
import { touch } from './dom.ts';

const KEY = 'incremental-ages.fullscreen';
// Safari on the iPhone has no fullscreen for a page. There, the player installs the game from the share menu.
export const canFill = touch && document.fullscreenEnabled;

export const isFull = (): boolean => document.fullscreenElement !== null;

/** Fills the phone screen. The browser accepts this only during a tap. */
export async function fillScreen(): Promise<void> {
  if (!canFill || isFull() || read(KEY) === '0') return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch (error) {
    // The game also works in a normal page, and the player can turn the phone.
    console.info('No fullscreen:', error);
  }
}

/** The choice stays for the next runs. */
export function toggleFull(): void {
  write(KEY, isFull() ? '0' : '1');
  if (isFull()) void document.exitFullscreen(); else void fillScreen();
}
