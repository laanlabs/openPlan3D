// The wall heights of one floor, for Settings → Project → Heights: which height the floor's walls
// share, the height a new wall starts with, and giving every wall of the floor one height.
import { getWallEndHeight, getWallStartHeight, validWallHeight, type Wall } from '$lib/models/types';

/** The height of a wall on a floor that has no wall to take it from, in cm. */
export const DEFAULT_WALL_HEIGHT = 280;
/** Heights closer together than this are the same height, in cm. */
const SAME = 0.01;

/** The lowest and the highest wall end of a floor, in cm; null on a floor without walls. `level` is the
 *  height all walls have at both ends, when they share one. */
export function floorWallHeights(walls: Wall[]): { min: number; max: number; level: number | null } | null {
  if (!walls.length) return null;
  let min = Infinity, max = -Infinity;
  for (const wall of walls) for (const height of [getWallStartHeight(wall), getWallEndHeight(wall)]) {
    min = Math.min(min, height);
    max = Math.max(max, height);
  }
  return { min, max, level: max - min < SAME ? max : null };
}

/** The height a new wall takes: the one most walls of its floor have. Only level walls count (a sloped
 *  wall has no one height); among equally common heights the one used last wins. Without a level wall
 *  it is 280 cm. */
export function newWallHeight(walls: Wall[]): number {
  const counts = new Map<number, number>();
  let height = DEFAULT_WALL_HEIGHT, most = 0;
  for (const wall of walls) {
    const start = getWallStartHeight(wall);
    if (!(start > 0) || Math.abs(getWallEndHeight(wall) - start) >= SAME) continue;
    const key = Math.round(start * 100) / 100, count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    if (count >= most) { most = count; height = start; }
  }
  return height;
}

/** Give every wall this height at both ends, so a sloped wall becomes level. Returns whether a wall changed;
 *  an invalid height changes nothing, and a wall that already has the height is left as it is stored. */
export function levelWalls(walls: Wall[], height: number): boolean {
  if (!validWallHeight(height)) return false;
  let changed = false;
  for (const wall of walls) {
    if (wall.height === height && getWallStartHeight(wall) === height && getWallEndHeight(wall) === height) continue;
    wall.height = wall.startHeight = wall.endHeight = height;
    changed = true;
  }
  return changed;
}
