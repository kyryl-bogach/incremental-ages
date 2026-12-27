/** A private window or a full disk can refuse the storage. The values then live until the page closes. */
const memory = new Map<string, string>();
let works = true;

/** False after the browser refused to keep something. */
export const keeps = (): boolean => works;

export function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    works = false;
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    memory.delete(key);
    works = true;
  } catch {
    works = false;
    memory.set(key, value);
  }
}

export function remove(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    works = false;
  }
}
