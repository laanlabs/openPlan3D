import type { Point, Wall } from '$lib/models/types';
import { formatLength } from '$lib/stores/settings';
import { SNAP } from './canvasInteraction';
import { isNudgeKey, nudgeDelta, nudgedOpeningPosition, type NudgeKey, type NudgeUnits } from './nudge';
import { projectOntoWall } from './wallProjection';

/**
 * The keyboard cursor of the 2D plan: a crosshair the arrow keys move while a drawing or placing
 * tool is active, so that Enter can do what a click at that point would do.
 *
 * The canvas decides when a key belongs to the cursor and runs its own click code at the cursor's
 * position; this file decides how far a key moves it, how it travels along walls for the door and
 * window tools, how the view follows it and how its position is put into words.
 */
export type CursorModifier = 'none' | 'large' | 'fine';
export interface CursorSnapping { enabled: boolean; snapToGrid: boolean; gridSize: number }
export interface CursorStep {
  /** Plan cm per key press. */
  step: number;
  /** A fine step: the cursor goes exactly there, and what is placed there is not snapped. */
  exact: boolean;
}

/** The arrow key and step size a key press asks for; Ctrl and Cmd combinations belong to the browser and screen reader. */
export function cursorKeyOf(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): { key: NudgeKey; modifier: CursorModifier } | null {
  if (event.ctrlKey || event.metaKey || !isNudgeKey(event.key)) return null;
  return { key: event.key, modifier: event.altKey ? 'fine' : event.shiftKey ? 'large' : 'none' };
}

/**
 * How far one key press moves the cursor. Plain arrows take the step the pointer would snap to:
 * the grid size, or 10 cm with the grid step off or snapping off. Shift takes 1 m, rounded to
 * whole grid steps so the cursor stays on the grid. Alt takes 1 cm (half an inch in feet and
 * inches) and is exact.
 */
export function cursorStep(snapping: CursorSnapping, modifier: CursorModifier, units: NudgeUnits): CursorStep {
  if (modifier === 'fine') return { step: units === 'imperial' ? 1.27 : 1, exact: true };
  const grid = snapping.enabled && snapping.snapToGrid && snapping.gridSize > 0 ? snapping.gridSize : SNAP;
  if (modifier === 'large') return { step: Math.max(1, Math.round(100 / grid)) * grid, exact: false };
  return { step: grid, exact: false };
}

/** The next multiple of `step` from `value` in the direction of `sign`; a value already on one moves a whole step. */
function nextMultiple(value: number, step: number, sign: number): number {
  const slack = 1e-6, at = value / step;
  const next = (sign > 0 ? Math.floor(at + slack) + 1 : Math.ceil(at - slack) - 1) * step;
  return next === 0 ? 0 : next;
}

/**
 * Where the cursor goes from `from`. A plain or large step lands on the next multiple of the step, so a
 * cursor that stood between grid lines is on the grid after one press; an exact step adds the distance.
 */
export function stepCursor(from: Point, key: NudgeKey, step: CursorStep): Point {
  const delta = nudgeDelta(key, step.step);
  if (step.exact) return { x: from.x + delta.x, y: from.y + delta.y };
  return delta.x !== 0 ? { x: nextMultiple(from.x, step.step, delta.x), y: from.y } : { x: from.x, y: nextMultiple(from.y, step.step, delta.y) };
}

export interface PlanView { camX: number; camY: number; zoom: number; width: number; height: number }
export interface ViewInsets { left: number; top: number; right: number; bottom: number }

/** Where `point` is on screen, in canvas pixels. */
export function screenPoint(point: Point, view: PlanView): Point {
  return { x: (point.x - view.camX) * view.zoom + view.width / 2, y: (point.y - view.camY) * view.zoom + view.height / 2 };
}

/** True when `point` is on screen and at least `insets` from the edges. */
export function isInView(point: Point, view: PlanView, insets: ViewInsets): boolean {
  const { x, y } = screenPoint(point, view);
  return x >= insets.left && x <= view.width - insets.right && y >= insets.top && y <= view.height - insets.bottom;
}

/** The camera that shows `point` at least `insets` from the edges, moved no further than needed. */
export function keepInView(point: Point, view: PlanView, insets: ViewInsets): { camX: number; camY: number } {
  const { x, y } = screenPoint(point, view);
  const along = (at: number, low: number, high: number) => high < low ? at - (low + high) / 2 : at < low ? at - low : at > high ? at - high : 0;
  return {
    camX: view.camX + along(x, insets.left, view.width - insets.right) / view.zoom,
    camY: view.camY + along(y, insets.top, view.height - insets.bottom) / view.zoom,
  };
}

/** A place on a wall: the wall and how far along it, 0 at its start and 1 at its end. */
export interface WallSpot { wallId: string; position: number }

/** Doors and windows keep this far from a wall's ends, as a fraction of its length (hitTesting.positionOnWall). */
const WALL_END = 0.1;

/** The point at `position` along a wall; a curved wall is a quadratic through its control point. */
export function wallPoint(wall: Pick<Wall, 'start' | 'end' | 'curvePoint'>, position: number): Point {
  const { start, end, curvePoint: c } = wall, t = position, u = 1 - t;
  if (!c) return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
  return { x: u * u * start.x + 2 * u * t * c.x + t * t * end.x, y: u * u * start.y + 2 * u * t * c.y + t * t * end.y };
}

/** Length of a wall from its start to `position` along it; a curve is measured in short chords. */
export function lengthAlongWall(wall: Pick<Wall, 'start' | 'end' | 'curvePoint'>, position = 1): number {
  if (!wall.curvePoint) return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) * position;
  let length = 0, previous = wall.start;
  for (let i = 1; i <= 32; i++) {
    const point = wallPoint(wall, position * i / 32);
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  return length;
}

function spotNear(wall: Wall, point: Point): { position: number; distance: number } | null {
  return projectOntoWall(point, wall, WALL_END, 1 - WALL_END);
}

/** The place a door or window could go that is closest to `point`, or null on a floor without walls. */
export function nearestWallSpot(walls: readonly Wall[], point: Point): WallSpot | null {
  let best: WallSpot | null = null, bestDistance = Infinity;
  for (const wall of walls) {
    const spot = spotNear(wall, point);
    if (spot && spot.distance < bestDistance) { best = { wallId: wall.id, position: spot.position }; bestDistance = spot.distance; }
  }
  return best;
}

/**
 * Move a door or window cursor with an arrow key. An arrow along the wall slides the cursor by
 * `step`, as an arrow key slides a selected door (nudge.ts). An arrow across the wall, or one that
 * would pass the last place a door can go, moves it to another wall in that direction: the nearest
 * one within 45° of the arrow (where the arrow's line crosses it, or else its closest place),
 * failing that the one least far to the side. With no wall that way the cursor stays.
 */
export function stepAlongWalls(walls: readonly Wall[], spot: WallSpot, key: NudgeKey, step: number): { spot: WallSpot; moved: 'along' | 'wall' | 'none' } {
  const wall = walls.find(candidate => candidate.id === spot.wallId);
  if (!wall) return { spot, moved: 'none' };
  const direction = nudgeDelta(key, 1);
  const slid = nudgedOpeningPosition(wall, spot.position, nudgeDelta(key, step));
  if (slid !== spot.position) return { spot: { wallId: wall.id, position: slid }, moved: 'along' };

  const from = wallPoint(wall, spot.position);
  let best: WallSpot | null = null, bestScore = Infinity;
  for (const other of walls) {
    if (other.id === wall.id) continue;
    // Where the arrow's line meets the wall, or else the wall's nearest place.
    const position = rayHit(other, from, direction) ?? spotNear(other, from)?.position;
    if (position === undefined) continue;
    const to = wallPoint(other, position);
    const ahead = (to.x - from.x) * direction.x + (to.y - from.y) * direction.y;
    if (ahead <= 1) continue;
    const aside = Math.abs((to.x - from.x) * direction.y - (to.y - from.y) * direction.x);
    // Anything within 45° of the arrow beats anything further to the side.
    const score = aside <= ahead ? Math.hypot(ahead, aside) : 1e9 + ahead + 4 * aside;
    if (score < bestScore) { best = { wallId: other.id, position }; bestScore = score; }
  }
  return best ? { spot: best, moved: 'wall' } : { spot, moved: 'none' };
}

/** Where a line from `from` along `direction` (a unit vector on one axis) crosses a straight wall between the places a door may go. */
function rayHit(wall: Wall, from: Point, direction: Point): number | undefined {
  if (wall.curvePoint) return undefined;
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y;
  const across = direction.x !== 0 ? dy : dx;
  if (Math.abs(across) < 1e-9) return undefined;
  const position = direction.x !== 0 ? (from.y - wall.start.y) / dy : (from.x - wall.start.x) / dx;
  return position >= WALL_END && position <= 1 - WALL_END ? position : undefined;
}

/** A plan position as it is read out: "x 3.25 m, y 1.5 m", in the project's units. Plan y grows down the screen, as on the rulers. */
export function positionText(point: Point, units: NudgeUnits): string {
  return `x ${formatLength(point.x, units)}, y ${formatLength(point.y, units)}`;
}

/** The direction a wall of a typed length takes when the cursor has not left its start: the last arrow pressed. */
export function headingPoint(start: Point, key: NudgeKey): Point {
  const delta = nudgeDelta(key, 100);
  return { x: start.x + delta.x, y: start.y + delta.y };
}
