import { read, write } from './store.ts';

export type Language = 'es' | 'en';
const KEY = 'incremental-ages.language';
const known = (it: string | null | undefined): it is Language => it === 'es' || it === 'en';

/** The tests run without a browser. */
const chosen = typeof document === 'undefined' ? null : read(KEY);
/** The choice of the player, or the first language of the browser that the game has. Other languages get English. */
export const LANGUAGE: Language = known(chosen) ? chosen : navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find(known) ?? 'en';

/** Both texts stay together, so a change to one shows the other. */
export const t = (es: string, en: string): string => (LANGUAGE === 'es' ? es : en);

/** All the texts exist once, at the start, so the page loads again. */
export function switchLanguage(): void {
  write(KEY, LANGUAGE === 'es' ? 'en' : 'es');
  location.reload();
}
