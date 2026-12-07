import type { Point, Wall } from '$lib/models/types';
import { MIN_WALL_LENGTH, WALL_JOIN_TOLERANCE, finitePoint } from './wallEditing';
import { interiorRoomExtent } from './interiorArea';
import { resolveRoomGeometry } from './roomDetection';

export type WallMeasureMode = 'centerline' | 'edge';
export type RoomAxis = 'width' | 'depth';
/** The corner that stays where it is. Left/right and top/bottom are along the room's own axes. */
export type RoomAnchor = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export const ROOM_ANCHORS: readonly RoomAnchor[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** A rectangular room outline in its own frame. `u` is the width axis: the side direction nearest
 * to plan east. `v` is the depth axis, a quarter turn on from `u`, towards plan south (y grows
 * downward). A point p sits at (p·u, p·v); the sides are at minU/maxU (left/right) and minV/maxV
 * (top/bottom). Lengths are centre-line cm. */
export interface RoomRectangle {
  u: Point; v: Point;
  minU: number; maxU: number; minV: number; maxV: number;
  width: number; depth: number;
}

/** Corners may be this far from square (degrees). */
export const RECTANGLE_ANGLE_TOLERANCE = 1;
const SIN_TOLERANCE = Math.sin(RECTANGLE_ANGLE_TOLERANCE * Math.PI / 180);

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < WALL_JOIN_TOLERANCE;

/** The outline's corners: repeated points and points along a straight side (T junctions with
 * neighbouring walls, or a side made of several walls in line) are left out. */
export function outlineCorners(polygon: Point[]): Point[] {
  let points = polygon.filter((p, i) => !near(p, polygon[(i + 1) % polygon.length]));
  let removed = true;
  while (removed && points.length > 3) {
    removed = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[(i + points.length - 1) % points.length], b = points[i], c = points[(i + 1) % points.length];
      const chord = sub(c, a), length = Math.hypot(chord.x, chord.y);
      const along = length ? dot(sub(b, a), chord) / length : 0;
      const off = length ? Math.abs((b.x - a.x) * chord.y - (b.y - a.y) * chord.x) / length : 0;
      if (off < WALL_JOIN_TOLERANCE / 2 && along > 0 && along < length) {
        points = points.filter((_, j) => j !== i); removed = true; break;
      }
    }
  }
  return points;
}

/** The rectangle a room outline describes, at any rotation, or null for every other shape. */
export function roomRectangle(polygon: Point[]): RoomRectangle | null {
  if (polygon.length < 4 || polygon.some(p => !finitePoint(p))) return null;
  const corners = outlineCorners(polygon);
  if (corners.length !== 4) return null;
  const sides = corners.map((p, i) => sub(corners[(i + 1) % 4], p));
  const lengths = sides.map(s => Math.hypot(s.x, s.y));
  if (lengths.some(length => length < MIN_WALL_LENGTH)) return null;
  for (let i = 0; i < 4; i++) {
    const cosine = dot(sides[i], sides[(i + 1) % 4]) / (lengths[i] * lengths[(i + 1) % 4]);
    if (Math.abs(cosine) > SIN_TOLERANCE) return null;
  }
  // The width axis is the side direction nearest to east; at 45° the one that also points south.
  const candidates = [0, 1].flatMap(i => [1, -1].map(sign => ({ x: sign * sides[i].x / lengths[i], y: sign * sides[i].y / lengths[i] })));
  const u = candidates.reduce((best, c) => c.x > best.x + 1e-9 || (Math.abs(c.x - best.x) <= 1e-9 && c.y > best.y) ? c : best);
  const v = { x: -u.y, y: u.x };
  // Each side sits at the mean of its two corners, so a slightly skew outline still gets one size.
  const us = corners.map(p => dot(p, u)).sort((a, b) => a - b), vs = corners.map(p => dot(p, v)).sort((a, b) => a - b);
  const minU = (us[0] + us[1]) / 2, maxU = (us[2] + us[3]) / 2, minV = (vs[0] + vs[1]) / 2, maxV = (vs[2] + vs[3]) / 2;
  return { u, v, minU, maxU, minV, maxV, width: maxU - minU, depth: maxV - minV };
}

const toFrame = (rect: Pick<RoomRectangle, 'u' | 'v'>, p: Point): Point => ({ x: dot(p, rect.u), y: dot(p, rect.v) });
const fromFrame = (rect: Pick<RoomRectangle, 'u' | 'v'>, p: Point): Point => ({ x: p.x * rect.u.x + p.y * rect.v.x, y: p.x * rect.u.y + p.y * rect.v.y });

/** The rectangle's corners in plan coordinates: top-left, top-right, bottom-right, bottom-left. */
export function rectangleCorners(rect: RoomRectangle): Point[] {
  return [[rect.minU, rect.minV], [rect.maxU, rect.minV], [rect.maxU, rect.maxV], [rect.minU, rect.maxV]].map(([x, y]) => fromFrame(rect, { x, y }));
}

/** The room's clear size between wall faces along its own axes, or null when it cannot be worked out.
 * For a room square to the plan this is what its dimension label shows in Edge to edge mode. */
function clearSize(rect: RoomRectangle, walls: Wall[]): { width: number; depth: number } | null {
  const turned = walls.map(w => ({ ...w, start: toFrame(rect, w.start), end: toFrame(rect, w.end), ...(w.curvePoint ? { curvePoint: toFrame(rect, w.curvePoint) } : {}) }));
  const ring = [{ x: rect.minU, y: rect.minV }, { x: rect.maxU, y: rect.minV }, { x: rect.maxU, y: rect.maxV }, { x: rect.minU, y: rect.maxV }];
  const extent = interiorRoomExtent(ring, turned);
  return extent ? { width: extent.maxX - extent.minX, depth: extent.maxY - extent.minY } : null;
}

/** The size the Width and Depth fields state: between wall centre lines, or with walls measured
 * edge to edge the clear size between wall faces (`clear`). A room whose interior cannot be worked
 * out keeps its centre-line size, as its area does. */
export function roomStatedSize(rect: RoomRectangle, walls: Wall[], mode: WallMeasureMode | undefined): { width: number; depth: number; clear: boolean } {
  const clear = mode === 'edge' ? clearSize(rect, walls) : null;
  return clear ? { ...clear, clear: true } : { width: rect.width, depth: rect.depth, clear: false };
}

/** The lock-walls feature marks a wall with `locked: true`. This is the one place the room resize
 * asks whether a wall may change; replace the test here when that feature's own helper exists. */
export function wallIsLocked(wall: Wall): boolean {
  return (wall as { locked?: unknown }).locked === true;
}

export const ROOM_RESIZE_ERRORS = {
  minimum: 'Room size must be at least 1 cm.',
  notRectangle: 'This room is not a rectangle.',
  noWall: 'No straight wall lies along the side that would move.',
  locked: 'A locked wall would have to move. Unlock it or keep another corner fixed.',
  collapse: 'This size would collapse a joined wall. Choose another size or fixed corner.',
  broken: 'This size would break the room\'s outline. Choose another size or fixed corner.',
  invalid: 'This size would create invalid wall coordinates.',
} as const;

type EndpointName = 'start' | 'end';

/** Plan a rectangular room's new centre-line width or depth. The side opposite the anchor moves:
 * - every straight wall lying along that side moves with it, whole, so a neighbour sharing the
 *   wall changes too;
 * - a wall ending anywhere along a moved wall (a T junction) keeps its end on it;
 * - at the far ends of the moved walls, the walls running in the direction of the move stretch or
 *   shrink to keep the corner joined. Other walls meeting there stay where they are; when leaving
 *   them would open their corner (nothing stretches back over it), the adjoining wall stays too and
 *   the moved wall ends against it instead.
 * Openings keep their relative positions, as with the wall Length field. Throws without changing
 * anything when the result would not be the wanted rectangle. */
export function planRoomResize(walls: Wall[], polygon: Point[], axis: RoomAxis, size: number, anchor: RoomAnchor = 'top-left'): Map<string, Partial<Wall>> {
  if (!Number.isFinite(size) || size < MIN_WALL_LENGTH) throw new Error(ROOM_RESIZE_ERRORS.minimum);
  const rect = roomRectangle(polygon);
  if (!rect) throw new Error(ROOM_RESIZE_ERRORS.notRectangle);
  const changes = new Map<string, Partial<Wall>>();
  const delta = size - rect[axis];
  if (Math.abs(delta) < 1e-6) return changes;

  const along = axis === 'width' ? rect.u : rect.v, across = axis === 'width' ? rect.v : rect.u;
  // The far side: right or bottom unless the anchor is on that side.
  const farIsMax = axis === 'width' ? anchor.endsWith('left') : anchor.startsWith('top');
  const line = axis === 'width' ? (farIsMax ? rect.maxU : rect.minU) : (farIsMax ? rect.maxV : rect.minV);
  const [lo, hi] = axis === 'width' ? [rect.minV, rect.maxV] : [rect.minU, rect.maxU];
  const sign = farIsMax ? 1 : -1;
  const d = { x: along.x * delta * sign, y: along.y * delta * sign };

  const onLine = (p: Point) => Math.abs(dot(p, along) - line) < WALL_JOIN_TOLERANCE;
  const moving = walls.filter(w => {
    if (w.curvePoint || !onLine(w.start) || !onLine(w.end)) return false;
    const a = dot(w.start, across), b = dot(w.end, across);
    return Math.min(Math.max(a, b), hi) - Math.max(Math.min(a, b), lo) > WALL_JOIN_TOLERANCE;
  });
  if (!moving.length) throw new Error(ROOM_RESIZE_ERRORS.noWall);
  const movingIds = new Set(moving.map(w => w.id));
  for (const w of moving) changes.set(w.id, { start: add(w.start, d), end: add(w.end, d) });

  // Ends of the moved run that no other moved wall continues from.
  const movingEnds = moving.flatMap(w => [w.start, w.end]);
  const farEnds = movingEnds.filter((p, i) => !movingEnds.some((q, j) => j !== i && near(p, q)));
  const onMovedWall = (p: Point) => moving.some(w => {
    const span = sub(w.end, w.start), length = Math.hypot(span.x, span.y);
    const t = dot(sub(p, w.start), span) / length;
    return t > -WALL_JOIN_TOLERANCE && t < length + WALL_JOIN_TOLERANCE && Math.abs((p.x - w.start.x) * span.y - (p.y - w.start.y) * span.x) / length < WALL_JOIN_TOLERANCE;
  });
  const follow = (wall: Wall, endpoint: EndpointName) => changes.set(wall.id, { ...changes.get(wall.id), [endpoint]: add(wall[endpoint], d) });

  const others = walls.filter(w => !movingIds.has(w.id));
  const atFarEnd = farEnds.map(() => [] as { wall: Wall; endpoint: EndpointName }[]);
  for (const wall of others) for (const endpoint of ['start', 'end'] as const) {
    const corner = farEnds.findIndex(p => near(p, wall[endpoint]));
    if (corner >= 0) atFarEnd[corner].push({ wall, endpoint });
    else if (onMovedWall(wall[endpoint])) follow(wall, endpoint);
  }
  const moveLength = Math.abs(delta);
  for (const attached of atFarEnd) {
    // Walls running in the direction of the move can take it up by changing length.
    const inLine = attached.filter(({ wall }) => {
      const span = sub(wall.end, wall.start), length = Math.hypot(span.x, span.y);
      return !wall.curvePoint && length > 0 && Math.abs(span.x * d.y - span.y * d.x) / (length * moveLength) < SIN_TOLERANCE * 2;
    });
    const staying = attached.length - inLine.length;
    // A wall whose body lies behind the move stretches back over the corner it leaves.
    const stretches = inLine.some(({ wall, endpoint }) => dot(sub(wall[endpoint === 'start' ? 'end' : 'start'], wall[endpoint]), d) < 0);
    if (!staying || stretches) for (const { wall, endpoint } of inLine) follow(wall, endpoint);
  }

  for (const [id, updates] of changes) {
    const wall = walls.find(w => w.id === id)!, changed = { ...wall, ...updates };
    if (wallIsLocked(wall)) throw new Error(ROOM_RESIZE_ERRORS.locked);
    if (!finitePoint(changed.start) || !finitePoint(changed.end)) throw new Error(ROOM_RESIZE_ERRORS.invalid);
    if (Math.hypot(changed.end.x - changed.start.x, changed.end.y - changed.start.y) < MIN_WALL_LENGTH) throw new Error(ROOM_RESIZE_ERRORS.collapse);
  }

  // The plan must leave this room a closed rectangle of the wanted size with its anchor in place.
  const wanted = resizedRectangle(rect, axis, size, farIsMax);
  const planned = walls.map(w => changes.has(w.id) ? { ...w, ...changes.get(w.id) } : w);
  const corners = rectangleCorners(wanted);
  const kept = resolveRoomGeometry({ walls: planned, rooms: [] }).some(face => {
    const found = outlineCorners(face.polygon);
    return found.length === 4 && corners.every(c => found.some(p => Math.hypot(p.x - c.x, p.y - c.y) < WALL_JOIN_TOLERANCE * 2));
  });
  if (!kept) throw new Error(ROOM_RESIZE_ERRORS.broken);
  return changes;
}

function resizedRectangle(rect: RoomRectangle, axis: RoomAxis, size: number, farIsMax: boolean): RoomRectangle {
  const next = { ...rect, [axis]: size };
  if (axis === 'width') { if (farIsMax) next.maxU = rect.minU + size; else next.minU = rect.maxU - size; }
  else if (farIsMax) next.maxV = rect.minV + size; else next.minV = rect.maxV - size;
  return next;
}

/** planRoomResize, with `size` meaning what the field states: the clear size between wall faces
 * when walls are measured edge to edge. Moving a side can change which walls meet it, so the clear
 * size is measured again on the planned result. */
export function planStatedRoomResize(walls: Wall[], polygon: Point[], axis: RoomAxis, size: number, anchor: RoomAnchor = 'top-left', mode: WallMeasureMode = 'centerline'): Map<string, Partial<Wall>> {
  if (!Number.isFinite(size) || size < MIN_WALL_LENGTH) throw new Error(ROOM_RESIZE_ERRORS.minimum);
  const rect = roomRectangle(polygon);
  if (!rect) throw new Error(ROOM_RESIZE_ERRORS.notRectangle);
  const stated = roomStatedSize(rect, walls, mode);
  if (!stated.clear) return planRoomResize(walls, polygon, axis, size, anchor);
  const farIsMax = axis === 'width' ? anchor.endsWith('left') : anchor.startsWith('top');
  let centreline = rect[axis] + size - stated[axis], changes = new Map<string, Partial<Wall>>();
  for (let attempt = 0; attempt < 4; attempt++) {
    changes = planRoomResize(walls, polygon, axis, centreline, anchor);
    const planned = walls.map(w => changes.has(w.id) ? { ...w, ...changes.get(w.id) } : w);
    const result = clearSize(resizedRectangle(rect, axis, centreline, farIsMax), planned);
    if (!result) throw new Error(ROOM_RESIZE_ERRORS.broken);
    if (Math.abs(result[axis] - size) < 1e-6) break;
    centreline += size - result[axis];
  }
  return changes;
}
