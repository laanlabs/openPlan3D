import type { Floor, Stair } from '$lib/models/types';
import { floorElevations } from './floors';

/** Rise used when there is no neighbouring floor to reach (the 3D viewer's historic height). */
export const DEFAULT_STAIR_RISE = 260;

export interface StairRises { up: number; down: number }

/** Floor-to-floor rises from one floor's surface, in cm. An up stair climbs to the next floor's
 * surface; a down stair descends to the floor below. Missing or non-ascending neighbours fall back
 * to the default rise, so single-floor plans keep their existing stairs. */
export function stairRises(floors: Floor[], floorId: string): StairRises {
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  if (index < 0) return { up: DEFAULT_STAIR_RISE, down: DEFAULT_STAIR_RISE };
  const here = entries[index].elevation;
  const gap = (other: number | undefined) => other !== undefined && other > 0 ? other : DEFAULT_STAIR_RISE;
  return {
    up: gap(entries[index + 1] && entries[index + 1].elevation - here),
    down: gap(entries[index - 1] && here - entries[index - 1].elevation),
  };
}

/** Limits of a custom stair height, in cm: one low step up to a 20 m flight. */
export const MIN_STAIR_HEIGHT = 10;
export const MAX_STAIR_HEIGHT = 2000;

/** A custom height the stair can use; anything else falls back to the automatic rise. */
export function customStairHeight(stair: Pick<Stair, 'height'>): number | undefined {
  const height = stair.height;
  return typeof height === 'number' && height >= MIN_STAIR_HEIGHT && height <= MAX_STAIR_HEIGHT ? height : undefined;
}

/** The stair's total rise in cm: its own height when one is set, otherwise the distance to the floor it
 * leads to (above for an up stair, below for a down stair). */
export function stairRise(stair: Pick<Stair, 'direction' | 'height'>, rises: StairRises): number {
  return customStairHeight(stair) ?? (stair.direction === 'down' ? rises.down : rises.up);
}

/** Vertical extent relative to the stair's own floor surface. Direction does not change the
 * stair's shape, as on the plan: an up stair starts at its floor, a down stair ends at it. A custom
 * height keeps that end on the floor and moves the other, so the stair may stop short of the
 * neighbouring floor or pass it. */
export function stairSpan(stair: Pick<Stair, 'direction' | 'height'>, rises: StairRises): { base: number; rise: number } {
  const rise = stairRise(stair, rises);
  return stair.direction === 'down' ? { base: -rise, rise } : { base: 0, rise };
}

/** Whether there is a floor for the stair's automatic rise to reach (otherwise it is the default rise). */
export function stairReachesFloor(floors: Floor[], floorId: string, direction: Stair['direction']): boolean {
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  if (index < 0) return false;
  const here = entries[index].elevation, other = entries[index + (direction === 'down' ? -1 : 1)];
  return !!other && (direction === 'down' ? here - other.elevation : other.elevation - here) > 0;
}

/** The floor directly below, by elevation. */
export function floorBelow(floors: Floor[], floorId: string): Floor | undefined {
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  return index > 0 ? entries[index - 1].floor : undefined;
}
