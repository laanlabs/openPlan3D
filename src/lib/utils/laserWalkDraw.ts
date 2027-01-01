/** Walk-and-Draw laser mode helpers and Bowditch proportional room closure adjustment. */

import type { Point, Wall } from '$lib/models/types';
import { MIN_WALL_LENGTH, WALL_JOIN_TOLERANCE, wallLength } from './wallEditing';

export interface WalkDrawState {
  active: boolean;
  origin: Point | null;
  cursor: Point | null;
  headingDeg: number;
  wallIds: string[];
}

export const INITIAL_WALK_DRAW: WalkDrawState = {
  active: false,
  origin: null,
  cursor: null,
  headingDeg: 0,
  wallIds: [],
};

export function normalizeHeading(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let value = deg % 360;
  if (value < 0) value += 360;
  return value;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Compute the next wall segment from `cursor` along `headingDeg` (0 = right/+x, 90 = down/+y),
 * snapping cleanly to `origin` when the end lands within `closeSnapCm`.
 */
export function nextWalkSegment(
  cursor: Point,
  lengthCm: number,
  headingDeg: number,
  origin: Point | null,
  existingWallCount: number,
  closeSnapCm = 25,
): { start: Point; end: Point; closed: boolean } {
  const rad = (normalizeHeading(headingDeg) * Math.PI) / 180;
  const start = { x: r2(cursor.x), y: r2(cursor.y) };
  let end = {
    x: r2(cursor.x + Math.cos(rad) * lengthCm),
    y: r2(cursor.y + Math.sin(rad) * lengthCm),
  };
  let closed = false;
  if (origin && existingWallCount >= 2 && Math.hypot(end.x - origin.x, end.y - origin.y) <= closeSnapCm) {
    end = { x: r2(origin.x), y: r2(origin.y) };
    closed = true;
  }
  return { start, end, closed };
}

export interface ChainClosureReport {
  wallCount: number;
  startPoint: Point;
  endPoint: Point;
  dx: number;
  dy: number;
  gapCm: number;
  isClosed: boolean;
}

/** Measure the closure gap of an ordered chain of walls created during a laser survey. */
export function analyzeChainClosure(walls: Wall[], chainWallIds: string[]): ChainClosureReport | null {
  const ordered = chainWallIds
    .map((id) => walls.find((w) => w.id === id))
    .filter((w): w is Wall => !!w);
  if (ordered.length < 2) return null;

  const startPoint = ordered[0].start;
  const endPoint = ordered[ordered.length - 1].end;
  const dx = endPoint.x - startPoint.x;
  const dy = endPoint.y - startPoint.y;
  const gapCm = r2(Math.hypot(dx, dy));
  return {
    wallCount: ordered.length,
    startPoint: { ...startPoint },
    endPoint: { ...endPoint },
    dx: r2(dx),
    dy: r2(dy),
    gapCm,
    isClosed: gapCm <= WALL_JOIN_TOLERANCE,
  };
}

/**
 * Plan endpoint updates to close a surveyed wall chain.
 * - `'distribute'` (Bowditch rule): shifts each intermediate vertex proportionally to cumulative length.
 * - `'snap-last'`: moves only the final wall's end onto the first wall's start.
 */
export function planChainClosureAdjustment(
  walls: Wall[],
  chainWallIds: string[],
  mode: 'distribute' | 'snap-last' = 'distribute',
): Map<string, Partial<Wall>> {
  const ordered = chainWallIds
    .map((id) => walls.find((w) => w.id === id))
    .filter((w): w is Wall => !!w);
  const minWalls = mode === 'distribute' ? 3 : 2;
  if (ordered.length < minWalls) {
    throw new Error(`Need at least ${minWalls} walls to close the surveyed chain.`);
  }
  const locked = ordered.find((w) => w.locked);
  if (locked) {
    throw new Error(`Wall "${locked.id}" is locked. Unlock it before closing the room.`);
  }

  const origin = ordered[0].start;
  const lastEnd = ordered[ordered.length - 1].end;
  const dx = lastEnd.x - origin.x;
  const dy = lastEnd.y - origin.y;
  const changes = new Map<string, Partial<Wall>>();
  if (Math.hypot(dx, dy) < 0.01) return changes;

  if (mode === 'snap-last') {
    const last = ordered[ordered.length - 1];
    if (Math.hypot(origin.x - last.start.x, origin.y - last.start.y) < MIN_WALL_LENGTH) {
      throw new Error('Snapping the last wall would collapse it.');
    }
    changes.set(last.id, { end: { x: r2(origin.x), y: r2(origin.y) } });
    return changes;
  }

  const lengths = ordered.map((w) => Math.max(MIN_WALL_LENGTH, wallLength(w)));
  const totalLen = lengths.reduce((sum, l) => sum + l, 0);
  const vertices: Point[] = [{ x: r2(origin.x), y: r2(origin.y) }];
  let cum = 0;
  for (let i = 0; i < ordered.length; i++) {
    cum += lengths[i];
    if (i === ordered.length - 1) {
      vertices.push({ x: r2(origin.x), y: r2(origin.y) });
    } else {
      const ratio = cum / totalLen;
      vertices.push({
        x: r2(ordered[i].end.x - dx * ratio),
        y: r2(ordered[i].end.y - dy * ratio),
      });
    }
  }

  for (let i = 0; i < ordered.length; i++) {
    const start = vertices[i];
    const end = vertices[i + 1];
    if (Math.hypot(end.x - start.x, end.y - start.y) < MIN_WALL_LENGTH) {
      throw new Error('Closing the chain would collapse one of the walls.');
    }
    changes.set(ordered[i].id, { start, end });
  }
  return changes;
}
