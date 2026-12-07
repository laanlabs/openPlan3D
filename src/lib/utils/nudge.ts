import { lockedWallIds } from './wallLock';
import type { Floor, Point, Wall } from '$lib/models/types';
import { connectedWallEndpoints, MIN_WALL_LENGTH, type WallEndpoint } from './wallEditing';
import { projectOntoWall } from './wallProjection';

/**
 * Arrow-key nudging of the 2D plan's selection: exact steps that ignore grid, wall and object snapping.
 * The canvas decides when a key press is a nudge; this file decides what moves and how far.
 */
export type NudgeKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';
export type NudgeUnits = 'metric' | 'imperial';

export function isNudgeKey(key: string): key is NudgeKey {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
}

/** One press in cm: 1 cm, or 10 cm with Shift. In feet and inches: 1/2 inch, or 6 inches with Shift. */
export function nudgeStep(units: NudgeUnits, large: boolean): number {
  if (units === 'imperial') return large ? 15.24 : 1.27;
  return large ? 10 : 1;
}

/** The step as the shortcut list and the screen reader announcement state it. */
export function nudgeStepLabel(units: NudgeUnits, large: boolean): string {
  if (units === 'imperial') return large ? '6"' : '1/2"';
  return large ? '10 cm' : '1 cm';
}

/** Plan coordinates grow to the right and down the screen. */
export function nudgeDelta(key: NudgeKey, step: number): Point {
  if (key === 'ArrowLeft') return { x: -step, y: 0 };
  if (key === 'ArrowRight') return { x: step, y: 0 };
  return { x: 0, y: key === 'ArrowUp' ? -step : step };
}

/** The keys a nudge answers to: plain arrows, Shift allowed; Ctrl, Cmd and Alt belong to the browser and system. */
export function nudgeKeyOf(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): NudgeKey | null {
  return !event.ctrlKey && !event.metaKey && !event.altKey && isNudgeKey(event.key) ? event.key : null;
}

/**
 * Where a door or window lands when nudged by `delta` (one axis, plan cm). It slides along its wall by exactly
 * the step when the key's axis is the one closer to the wall's direction on screen (left/right at exactly 45°),
 * and stays put for the other two keys. Like a drag it stops 10% short of each wall end; an opening already
 * nearer an end than that can only move away from it.
 */
/** Direction of travel along the wall at `t` (not normalised), and the point there; a curved wall is a quadratic through its control point. */
function wallAt(wall: Wall, t: number): { point: Point; tangent: Point } {
  const { start, end, curvePoint: c } = wall, u = 1 - t;
  if (!c) return { point: { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t }, tangent: { x: end.x - start.x, y: end.y - start.y } };
  return {
    point: { x: u * u * start.x + 2 * u * t * c.x + t * t * end.x, y: u * u * start.y + 2 * u * t * c.y + t * t * end.y },
    tangent: { x: 2 * u * (c.x - start.x) + 2 * t * (end.x - c.x), y: 2 * u * (c.y - start.y) + 2 * t * (end.y - c.y) },
  };
}

export function nudgedOpeningPosition(wall: Wall, position: number, delta: Point): number {
  const step = Math.hypot(delta.x, delta.y);
  if (!Number.isFinite(step) || step === 0 || !Number.isFinite(position)) return position;
  const { point, tangent } = wallAt(wall, position);
  const speed = Math.hypot(tangent.x, tangent.y);
  if (!(speed > 0)) return position;
  const alongKey = delta.x !== 0 ? tangent.x : tangent.y;
  const wallIsHorizontal = Math.abs(tangent.x) >= Math.abs(tangent.y);
  if (wallIsHorizontal !== (delta.x !== 0) || alongKey === 0) return position;
  const sign = Math.sign(alongKey * (delta.x || delta.y));
  const low = Math.min(0.1, position), high = Math.max(0.9, position);
  if (wall.curvePoint) {
    if ((position <= 0.1 && sign < 0) || (position >= 0.9 && sign > 0)) return position;
    // The step is laid along the tangent and brought back onto the curve, the way a drag follows the pointer.
    const target = { x: point.x + tangent.x / speed * sign * step, y: point.y + tangent.y / speed * sign * step };
    return projectOntoWall(target, wall, 0.1, 0.9)?.position ?? position;
  }
  return Math.max(low, Math.min(high, position + sign * step / speed));
}

export interface NudgeOutcome {
  /** Selected elements that changed place. */
  moved: number;
  /** Selected furniture and symbols left where they are because they are locked. */
  locked: number;
  /** The selection holds a locked wall, so nothing moved (as when it is dragged). */
  wallLocked?: boolean;
  /** True when nothing was moved because a wall joined to the selection would have collapsed. */
  blocked: boolean;
}

const chord = (wall: Pick<Wall, 'start' | 'end'>) => Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);

/**
 * Wall changes for moving the walls in `ids` by `delta`: each moves rigidly (a curve keeps its shape), and the
 * ends of other walls joined to its corners follow, as they do when one wall is dragged. Null when a joined
 * wall would be left shorter than a wall may be.
 */
function planWallNudge(walls: Wall[], ids: ReadonlySet<string>, delta: Point): Map<string, Partial<Pick<Wall, 'start' | 'end' | 'curvePoint'>>> | null {
  const changes = new Map<string, Partial<Pick<Wall, 'start' | 'end' | 'curvePoint'>>>();
  const shifted = (p: Point): Point => ({ x: p.x + delta.x, y: p.y + delta.y });
  const locked = lockedWallIds(walls);
  for (const wall of walls) {
    if (!ids.has(wall.id)) continue;
    changes.set(wall.id, { start: shifted(wall.start), end: shifted(wall.end), ...(wall.curvePoint ? { curvePoint: shifted(wall.curvePoint) } : {}) });
  }
  for (const wall of walls) {
    if (!ids.has(wall.id)) continue;
    for (const endpoint of ['start', 'end'] as WallEndpoint[]) {
      for (const joined of connectedWallEndpoints(walls, wall[endpoint], wall.id)) {
        // A locked wall's end stays where it is; the moving wall lets go of that corner, as in a drag.
        if (ids.has(joined.wallId) || locked.has(joined.wallId)) continue;
        changes.set(joined.wallId, { ...changes.get(joined.wallId), [joined.endpoint]: shifted(wall[endpoint]) });
      }
    }
  }
  for (const [id, change] of changes) {
    if (ids.has(id)) continue;
    const wall = walls.find(item => item.id === id)!;
    // A wall held at both ends by the selection travels with it, so its curve does too.
    if (change.start && change.end && wall.curvePoint) change.curvePoint = shifted(wall.curvePoint);
    const after = { start: change.start ?? wall.start, end: change.end ?? wall.end };
    if (chord(after) < MIN_WALL_LENGTH && chord(wall) >= MIN_WALL_LENGTH) return null;
  }
  return changes;
}

/**
 * Move the elements of `floor` named in `ids` by `delta` (one axis, plan cm), in place.
 *
 * Furniture, symbols, stairs, columns, notes, measurements and dimensions move by exactly `delta`. Walls move
 * with their joined corners. A door or window whose wall is not moving slides along it (nudgedOpeningPosition);
 * one whose wall moves goes with the wall. A guide moves only across its own direction. Locked furniture and
 * symbols stay put.
 */
export function nudgeFloor(floor: Floor, ids: ReadonlySet<string>, delta: Point): NudgeOutcome {
  const outcome: NudgeOutcome = { moved: 0, locked: 0, blocked: false };
  if (!ids.size || !Number.isFinite(delta.x) || !Number.isFinite(delta.y) || (delta.x === 0 && delta.y === 0)) return outcome;

  if (lockedWallIds(floor.walls, [...ids]).size) return { ...outcome, blocked: true, wallLocked: true };
  const wallChanges = planWallNudge(floor.walls, ids, delta);
  if (!wallChanges) return { ...outcome, blocked: true };
  // Openings are placed against the walls as they are before anything moves.
  const openingChanges = new Map<string, number>();
  for (const opening of [...floor.doors, ...floor.windows]) {
    if (!ids.has(opening.id)) continue;
    if (ids.has(opening.wallId)) { outcome.moved++; continue; }
    const wall = floor.walls.find(item => item.id === opening.wallId);
    const position = wall ? nudgedOpeningPosition(wall, opening.position, delta) : opening.position;
    if (position !== opening.position) openingChanges.set(opening.id, position);
  }

  for (const wall of floor.walls) {
    const change = wallChanges.get(wall.id);
    if (!change) continue;
    Object.assign(wall, change);
    if (ids.has(wall.id)) outcome.moved++;
  }
  for (const opening of [...floor.doors, ...floor.windows]) {
    const position = openingChanges.get(opening.id);
    if (position !== undefined) { opening.position = position; outcome.moved++; }
  }
  for (const item of [...floor.furniture, ...floor.entourage ?? []]) {
    if (!ids.has(item.id)) continue;
    if (item.locked) { outcome.locked++; continue; }
    item.position = { x: item.position.x + delta.x, y: item.position.y + delta.y };
    outcome.moved++;
  }
  for (const item of [...floor.stairs ?? [], ...floor.columns ?? []]) {
    if (!ids.has(item.id)) continue;
    item.position = { x: item.position.x + delta.x, y: item.position.y + delta.y };
    outcome.moved++;
  }
  for (const note of floor.textAnnotations ?? []) {
    if (!ids.has(note.id)) continue;
    note.x += delta.x; note.y += delta.y;
    outcome.moved++;
  }
  for (const line of [...floor.measurements ?? [], ...floor.annotations ?? []]) {
    if (!ids.has(line.id)) continue;
    line.x1 += delta.x; line.y1 += delta.y; line.x2 += delta.x; line.y2 += delta.y;
    outcome.moved++;
  }
  for (const guide of floor.guides ?? []) {
    const across = guide.orientation === 'horizontal' ? delta.y : delta.x;
    if (!ids.has(guide.id) || across === 0) continue;
    guide.position += across;
    outcome.moved++;
  }
  return outcome;
}
