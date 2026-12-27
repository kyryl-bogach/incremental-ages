import { AWAY, CARAVAN, ERA, RESOURCES } from '../sim/data.ts';
import { modsFor, type Meta } from '../sim/meta.ts';
import { icon } from '../render/sprites.ts';
import { t } from '../language.ts';
import { seconds } from '../clock.ts';
import { RESOURCE_ICON } from './art.ts';
import { $, decimal, format, rate, touch } from './dom.ts';

// What all the screens share. A screen covers the map and has buttons with `data-go`.

export const screen = () => $('#screen');

export function hideScreen(): void {
  if (touch) $('#corner').append($('#settings'));
  screen().hidden = true;
  screen().innerHTML = '';
}

export function show(html: string, kind: string): HTMLElement {
  const el = screen();
  el.className = kind;
  el.innerHTML = html;
  el.hidden = false;
  el.querySelector<HTMLElement>('[data-first]')?.focus({ focusVisible: false, preventScroll: true } as FocusOptions);
  el.scrollTop = 0;
  return el;
}

export const on = (root: HTMLElement, name: string, run: () => void) => root.querySelector(`[data-go=${name}]`)?.addEventListener('click', run);

export const legacyCost = (n: number, scale = 2) => `<span class="cost">${icon('legacy', scale)}${format(n)}</span>`;
export const crownCost = (n: number, scale = 1) => `<span class="cost crowns">${icon('crown', scale)}${format(n)}</span>`;

/** The player who has an era or crowns knows the crown tree. */
export const hasCrowns = (meta: Meta): boolean => meta.era > 0 || meta.crowns > 0 || Object.keys(meta.crownLevels).length > 0;

/** What the conquered land number `order` pays, in runs and while the player is away. */
export function tributeHtml(meta: Meta, order: number): string {
  const goods = CARAVAN.amount * CARAVAN.growth ** order * modsFor(meta).tributeRate, legacy = AWAY.perHour * AWAY.growth ** order * ERA.legacy ** meta.era;
  return `<span class="goods">${RESOURCES.map((r) => icon(RESOURCE_ICON[r], 2)).join('')}<b>+${format(goods)}</b> ${t(`cada ${decimal(seconds(CARAVAN.every))} s`, `every ${decimal(seconds(CARAVAN.every))} s`)}</span>
    <span class="goods">${icon('legacy', 2)}<b>+${rate(legacy).replace(/[.,]0$/, '')}</b> ${t('por hora, también sin jugar', 'per hour, even while away')}</span>`;
}
