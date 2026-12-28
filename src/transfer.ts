import { parseMeta, type Meta } from './sim/meta.ts';

/** All the progress of a player. The open run and the army that waits keep the text of the storage. */
export interface Save { meta: Meta; run: string | null; march: string | null }

/** One line of plain characters, so a chat or a mail cannot change it. */
export const pack = ({ meta, run, march }: Save): string => btoa(JSON.stringify({ meta: JSON.stringify(meta), run, march }));

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
/** Returns null when the code is not complete. The game checks the run and the army when it loads them. */
export function unpack(code: string): Save | null {
  try {
    const raw = JSON.parse(atob(code.replace(/\s/g, ''))) as Record<string, unknown> | null;
    const meta = parseMeta(text(raw?.meta) ?? '');
    return meta && { meta, run: text(raw?.run), march: text(raw?.march) };
  } catch {
    return null;
  }
}
