import { t } from '../language.ts';
import { LANDS } from '../sim/data.ts';
import { FEATS } from '../sim/feats.ts';
import { unpack, type Save } from '../transfer.ts';
import { $, format, roman } from './dom.ts';
import { on, show } from './screen.ts';

/** Moves the progress to another phone or browser with a code. `bring` returns false when the browser cannot save. */
export function showMove(code: string, go: { bring: (progress: Save) => boolean; back: () => void }): void {
  const el = show(`
    <div class="sheet move"><h2>${t('Tu progreso', 'Your progress')}</h2>
      <p>${t('Copia el código y pégalo en el otro móvil o navegador.', 'Copy the code and paste it in the other phone or browser.')}</p>
      <div class="buttons"><button class="btn big primary" data-go="copy">${t('Copiar mi código', 'Copy my code')}</button></div>
      <textarea rows="3" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${t('Código', 'Code')}" placeholder="${t('Pega aquí un código', 'Paste a code here')}"></textarea>
      <p role="status"></p>
      <div class="buttons"><button class="btn big" data-go="bring" hidden>${t('Reemplazar mi progreso', 'Replace my progress')}</button><button class="btn big" data-go="back">${t('Volver', 'Back')}</button></div>
    </div>`, 'over');
  const box = $<HTMLTextAreaElement>('textarea', el), status = $('[role=status]', el), replace = $<HTMLButtonElement>('[data-go=bring]', el);
  let found: Save | null = null;
  box.addEventListener('input', () => {
    found = unpack(box.value);
    replace.hidden = found === null;
    status.textContent = found ? t(
      `El código tiene: era ${roman(found.meta.era + 1)}, ${found.meta.conquered} de ${LANDS.length} tierras, ${format(found.meta.legacy)} de Legado y ${found.meta.feats.length} de ${FEATS.length} hazañas. Sustituye lo que tienes aquí.`,
      `The code has: era ${roman(found.meta.era + 1)}, ${found.meta.conquered} of ${LANDS.length} lands, ${format(found.meta.legacy)} Legacy and ${found.meta.feats.length} of ${FEATS.length} feats. It replaces what you have here.`,
    ) : box.value.trim() ? t('El código no es válido. Cópialo entero.', 'The code is not valid. Copy all of it.') : '';
  });
  on(el, 'copy', async () => {
    try {
      await navigator.clipboard.writeText(code);
      status.textContent = t('Código copiado.', 'Code copied.');
    } catch {
      // The browser can refuse the clipboard. The player can still copy the text by hand.
      box.value = code;
      box.select();
      status.textContent = t('Copia el texto del cuadro.', 'Copy the text in the box.');
    }
  });
  on(el, 'bring', () => { if (found && !go.bring(found)) status.textContent = t('Este navegador no deja guardar.', 'This browser blocks saves.'); });
  on(el, 'back', go.back);
}
