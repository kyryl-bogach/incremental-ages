import { read, write } from '../store.ts';
import { touch } from './dom.ts';

const KEY = 'incremental-ages.vibration';
/** The iPhone has no vibration for a page. */
export const canBuzz = touch && 'vibrate' in navigator;
let buzzOn = read(KEY) !== '0';

export const buzzes = (): boolean => buzzOn;
export function toggleBuzz(): boolean {
  buzzOn = !buzzOn;
  write(KEY, buzzOn ? '1' : '0');
  buzz(30);
  return buzzOn;
}

/** A short vibration. A battle has many hits, so two vibrations never come closer than a quarter of a second. */
let last = 0;
export function buzz(pattern: number | number[]): void {
  if (!canBuzz || !buzzOn || performance.now() - last < 250) return;
  last = performance.now();
  navigator.vibrate(pattern);
}

let lock: WakeLockSentinel | null = null;
/** The screen of a phone must not turn off while the player watches a raid. */
export async function keepAwake(on: boolean): Promise<void> {
  if (!touch || !('wakeLock' in navigator)) return;
  try {
    if (!on) { await lock?.release(); lock = null; }
    else if (!lock || lock.released) lock = await navigator.wakeLock.request('screen');
  } catch {
    // The phone refuses with a low battery. The game does not need it.
  }
}

/** Keeps a copy of the game in the phone, so an installed game opens without a connection. */
export async function keepOffline(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const files = performance.getEntriesByType('resource').map((it) => it.name).filter((url) => url.startsWith(`${location.origin}/assets/`));
    const cache = await caches.open('ages');
    await cache.addAll([...new Set(files)]);
    // The page goes last, and only with all its files. Half of a new version must not replace a complete old one.
    const page = await fetch('/'), main = document.querySelector<HTMLScriptElement>('script[type=module]')!;
    if (page.ok && (await page.clone().text()).includes(new URL(main.src).pathname)) await cache.put('/', page);
  } catch (error) {
    console.info('No offline copy:', error);
  }
}
