import { wallEdgeInsets } from './canvasRenderer';
import { planWallResize, wallLength, MIN_WALL_LENGTH, type WallEndpoint } from './wallEditing';
import type { Point, Wall } from '$lib/models/types';

export type WallMeasureMode = 'centerline' | 'edge';

/** Whether a wall's stated length is its clear span: the same test the dimension line uses. */
export function measuresClearSpan(wall: Pick<Wall, 'curvePoint'>, mode: WallMeasureMode): boolean {
  return mode === 'edge' && !wall.curvePoint;
}

/** The length every readout states for a wall: the number on its dimension line (issue #121). */
export function wallStatedLength(wall: Wall, walls: Wall[], mode: WallMeasureMode): number {
  const length = wallLength(wall);
  if (!measuresClearSpan(wall, mode)) return length;
  const inset = wallEdgeInsets(wall, walls);
  return Math.max(0, length - inset.start - inset.end);
}

/** Where a wall's dimension line starts and ends along it, and the length it states. */
export function wallStatedSpan(wall: Wall, walls: Wall[], mode: WallMeasureMode): { from: number; to: number; length: number } {
  const length = wallLength(wall);
  if (!measuresClearSpan(wall, mode)) return { from: 0, to: length, length };
  const inset = wallEdgeInsets(wall, walls), span = Math.max(0, length - inset.start - inset.end);
  return span > 0 ? { from: inset.start, to: length - inset.end, length: span } : { from: length / 2, to: length / 2, length: 0 };
}

/** planWallResize, with `length` meaning the stated length. The corners that follow the moving end
 * can change which walls abut it, so the insets are read again from the planned result. */
export function planStatedWallResize(walls: Wall[], id: string, length: number, fixed: WallEndpoint = 'start', mode: WallMeasureMode = 'centerline'): Map<string, Partial<Wall>> {
  const wall = walls.find(w => w.id === id);
  if (!wall || !measuresClearSpan(wall, mode) || !(length >= MIN_WALL_LENGTH)) return planWallResize(walls, id, length, fixed);
  let inset = wallEdgeInsets(wall, walls), changes = new Map<string, Partial<Wall>>();
  for (let attempt = 0; attempt < 4; attempt++) {
    changes = planWallResize(walls, id, length + inset.start + inset.end, fixed);
    const planned = walls.map(w => changes.has(w.id) ? { ...w, ...changes.get(w.id) } : w);
    const next = wallEdgeInsets(planned.find(w => w.id === id)!, planned);
    if (next.start === inset.start && next.end === inset.end) break;
    inset = next;
  }
  return changes;
}

const PREVIEW_ID = '\u0000wall-being-drawn';
const preview = (start: Point, end: Point): Wall => ({ id: PREVIEW_ID, start, end, thickness: 15, height: 280, color: '' });

/** The stated length a wall drawn from `start` to `end` would have once placed. */
export function drawnWallStatedLength(start: Point, end: Point, walls: Wall[], mode: WallMeasureMode): number {
  return wallStatedLength(preview(start, end), walls, mode);
}

/** The end of a wall drawn from `start` towards `toward` whose stated length is `length`. */
export function drawnWallEnd(start: Point, toward: Point, length: number, walls: Wall[], mode: WallMeasureMode): Point {
  const dx = toward.x - start.x, dy = toward.y - start.y, distance = Math.hypot(dx, dy);
  if (distance < 0.001) return toward;
  const at = (centreline: number): Point => ({ x: start.x + dx / distance * centreline, y: start.y + dy / distance * centreline });
  if (mode !== 'edge') return at(length);
  const insetAt = (end: Point) => wallEdgeInsets(preview(start, end), walls);
  // The start meets what is already there. The far end is free unless the typed span ends at the
  // face of a wall that is already there, half its thickness short of that wall's corner.
  const startInset = insetAt(at(length)).start;
  for (const half of new Set(walls.map(w => w.thickness / 2))) {
    const joined = at(length + startInset + half);
    if (insetAt(joined).end === half) return joined;
  }
  return at(length + startInset);
}
