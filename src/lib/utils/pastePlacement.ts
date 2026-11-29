import type { Point, Wall } from '$lib/models/types';
import { wallPointAt, wallTangentAt } from './canvasRenderer';
import { wallPathProfile } from './wallProfiles';
import { projectOntoWall } from './wallProjection';

type WallPath = ReturnType<typeof wallPathProfile>;

/** How near the pointer must be to the wall pasted onto for the paste to land under it: the reach of an opening drop. */
export const PASTE_POINTER_RADIUS = 100;
/** How far beside a wall's face an opening from another floor may sit and still count as over that wall. */
const UNDER_WALL_SLACK = 15;
/** Cosine of the largest angle between the opening's own wall and the wall found under it (about 25°). */
const UNDER_WALL_ALIGNMENT = 0.9;

/** Inverse of distanceAt: saved positions are curve parameters spread evenly over the spans. */
export function positionAtDistance(path: WallPath, distance: number): number {
  const target = Math.max(0, Math.min(path.length, distance));
  const index = path.spans.findIndex(span => span.length > 0 && target <= span.to), span = path.spans[index];
  return span ? (index + (target - span.from) / span.length) / path.spans.length : .5;
}

/** The centre nearest `centre` that keeps a `width` opening wholly on a path `length` long; one wider than the path is centred on it. */
export function centreOnWall(length: number, width: number, centre: number): number {
  const half = Math.min(length, width > 0 ? width : 0) / 2;
  return Math.max(half, Math.min(length - half, centre));
}

/** Distance along `wall` of the point nearest the pointer, or null when the pointer is absent or out of reach. */
export function pointerDistanceOnWall(wall: Wall, pointer: Point | null | undefined): number | null {
  if (!pointer || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) return null;
  const hit = projectOntoWall(pointer, wall);
  return hit && hit.distance <= PASTE_POINTER_RADIUS ? wallPathProfile(wall).distanceAt(hit.position) : null;
}

export interface PastedOpening { id: string; wallId: string; position: number; width: number }

/**
 * Positions on `wall` for openings copied from other walls.
 *
 * Openings copied from one wall stay together: they keep their spacing in centimetres, and the
 * run as a whole is centred at `at` (a distance along `wall`, the pointer's) or, without one, at
 * the same fraction of the wall it held on its own. The run is then moved back onto the wall if
 * it overhangs an end; one longer than the wall is centred on it and its members stop at the ends.
 * Lengths follow the faceted path the viewer draws, so a curved wall is measured along its arc.
 */
export function openingPositionsOnWall(wall: Wall, openings: readonly PastedOpening[], sourceWall: (id: string) => Wall | undefined, at: number | null = null): Map<string, number> {
  const positions = new Map<string, number>(), path = wallPathProfile(wall);
  if (!(path.length > 0)) return positions;
  const runs = new Map<string, PastedOpening[]>();
  for (const opening of openings) runs.set(opening.wallId, [...runs.get(opening.wallId) ?? [], opening]);
  for (const [wallId, run] of runs) {
    const from = sourceWall(wallId), fromPath = from ? wallPathProfile(from) : null;
    // Without its own wall an opening's position can only be read as a fraction of the new one.
    const own = fromPath && fromPath.length > 0 ? fromPath : path;
    const members = run.map(opening => ({ opening, centre: own.distanceAt(opening.position), half: Math.max(0, opening.width) / 2 }))
      .filter(member => Number.isFinite(member.centre));
    if (!members.length) continue;
    const low = Math.min(...members.map(m => m.centre - m.half)), high = Math.max(...members.map(m => m.centre + m.half));
    const middle = (low + high) / 2;
    const target = centreOnWall(path.length, high - low, at ?? middle / own.length * path.length);
    for (const { opening, centre } of members) {
      positions.set(opening.id, positionAtDistance(path, centreOnWall(path.length, opening.width, target + centre - middle)));
    }
  }
  return positions;
}

/**
 * The wall on another floor lying under an opening's place on its own floor (`wall` at `position`):
 * the nearest centreline within half the wall's thickness plus a little slack that runs the same
 * way, so an opening next to a corner is not handed to the wall crossing there.
 */
export function wallUnderOpening(wall: Wall, position: number, walls: readonly Wall[]): { wall: Wall; position: number } | null {
  const point = wallPointAt(wall, position), along = wallTangentAt(wall, position);
  let best: { wall: Wall; position: number } | null = null, nearest = Infinity;
  for (const candidate of walls) {
    const hit = projectOntoWall(point, candidate);
    const reach = (candidate.thickness > 0 ? candidate.thickness : 15) / 2 + UNDER_WALL_SLACK;
    if (!hit || hit.distance > reach || hit.distance >= nearest) continue;
    const other = wallTangentAt(candidate, hit.position);
    if (Math.abs(along.x * other.x + along.y * other.y) < UNDER_WALL_ALIGNMENT) continue;
    best = { wall: candidate, position: hit.position };
    nearest = hit.distance;
  }
  return best;
}
