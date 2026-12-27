/** One number from 0 to 1 for each state (mulberry32). The caller keeps the state, so a saved run continues the same way. */
export const RNG_STEP = 0x6d2b79f5;

export function random(state: number): number {
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
