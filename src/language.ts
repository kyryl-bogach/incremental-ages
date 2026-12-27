const SPOKEN = navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase());
/** The first language of the browser that the game has. Other languages get English. */
export const LANGUAGE = SPOKEN.find((it) => it === 'es' || it === 'en') ?? 'en';

/** Both texts stay together, so a change to one shows the other. */
export const t = (es: string, en: string): string => (LANGUAGE === 'es' ? es : en);
