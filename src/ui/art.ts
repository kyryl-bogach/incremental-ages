import { image, icon, type SpriteName } from '../render/sprites.ts';
import { LANDS, type Resource } from '../sim/data.ts';

export const RESOURCE_ICON: Record<Resource, SpriteName> = { food: 'food', wood: 'wood', gold: 'coin' };

/** A sprite in a square of this many pixels. The scale is a whole number, so the pixels stay square. */
export function fit(name: SpriteName, size: number): string {
  const { width, height } = image(name);
  return icon(name, Math.max(1, Math.floor(size / Math.max(width, height))));
}

/** The large sprites need a smaller scale than the icons. */
const ICON_SCALE: Record<string, number> = { villager: 2, soldier: 2, archer: 2, raider: 2, camp: 2, chest: 2, frenzy: 2, 'house-0': 2, crown: 4, scroll: 4 };
export const picture = (name: SpriteName, scale = 4): string => {
  const { width, height } = image(name);
  return icon(name, Math.min(scale, ICON_SCALE[name] ?? Math.max(1, Math.floor(60 / Math.max(width, height)))));
};

export const emblem = (land: number, size: number): string => fit(`land-${LANDS[land].id}`, size);
