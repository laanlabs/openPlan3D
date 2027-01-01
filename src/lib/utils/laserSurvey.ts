/** Field-survey helpers for laser measuring workflows: inclination projection and sequential wall walking. */

import type { Wall } from '$lib/models/types';
import { connectedWallEndpoints, type WallEndpoint } from './wallEditing';

export type LaserTargetField = 'auto' | 'length' | 'height' | 'width' | 'sillHeight' | 'distA' | 'distB';

/** Project a sloped distance onto the horizontal plane using an inclination angle in degrees (d * cos(θ)). */
export function applyInclinationProjection(lengthCm: number, inclinationDeg: number | null | undefined): number {
  if (typeof inclinationDeg !== 'number' || !Number.isFinite(inclinationDeg) || Math.abs(inclinationDeg) >= 85) {
    return lengthCm;
  }
  const rad = (inclinationDeg * Math.PI) / 180;
  return Math.round(lengthCm * Math.cos(rad) * 100) / 100;
}

function clockwiseTurnAngle(inDx: number, inDy: number, outDx: number, outDy: number): number {
  // Angle in [0, 2π) measured clockwise from the incoming direction in screen/plan coords (x right, y down).
  const inAngle = Math.atan2(inDy, inDx);
  const outAngle = Math.atan2(outDy, outDx);
  let delta = outAngle - inAngle;
  while (delta < 0) delta += Math.PI * 2;
  while (delta >= Math.PI * 2) delta -= Math.PI * 2;
  return delta;
}

/**
 * Pick the next connected wall starting from the moving corner of `currentWallId`,
 * returning that wall with its junction corner anchored as `fixedEndpoint`.
 */
export function findNextConnectedWall(
  walls: Wall[],
  currentWallId: string,
  fixedEndpoint: WallEndpoint,
  visitedIds: ReadonlySet<string> = new Set(),
): { wallId: string; fixedEndpoint: WallEndpoint } | null {
  const current = walls.find((w) => w.id === currentWallId);
  if (!current) return null;
  const moving: WallEndpoint = fixedEndpoint === 'start' ? 'end' : 'start';
  const junction = current[moving];
  const neighbors = connectedWallEndpoints(walls, junction, currentWallId);
  if (!neighbors.length) return null;

  const unlocked = neighbors.filter((n) => !walls.find((w) => w.id === n.wallId)?.locked);
  const base = unlocked.length ? unlocked : neighbors;
  const unvisited = base.filter((n) => !visitedIds.has(n.wallId));
  const pool = unvisited.length ? unvisited : base;

  const inDx = junction.x - current[fixedEndpoint].x;
  const inDy = junction.y - current[fixedEndpoint].y;

  let best = pool[0];
  let bestTurn = Infinity;
  for (const candidate of pool) {
    const wall = walls.find((w) => w.id === candidate.wallId);
    if (!wall) continue;
    const otherEnd: WallEndpoint = candidate.endpoint === 'start' ? 'end' : 'start';
    const outDx = wall[otherEnd].x - wall[candidate.endpoint].x;
    const outDy = wall[otherEnd].y - wall[candidate.endpoint].y;
    const turn = clockwiseTurnAngle(inDx, inDy, outDx, outDy);
    if (turn < bestTurn) {
      bestTurn = turn;
      best = candidate;
    }
  }

  return { wallId: best.wallId, fixedEndpoint: best.endpoint };
}
