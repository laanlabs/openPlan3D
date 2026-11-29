import type { FurnitureItem, Point, Wall } from '$lib/models/types';
import { snap } from './canvasInteraction';
import { MAX_FURNITURE_ELEVATION } from './furnitureElevation';
import { snapFurnitureToWalls } from './furnitureGeometry';

/**
 * Pointer maths for editing in the 3D view. World space is the viewer's: x and z are the plan's x
 * and y, y is up, all in cm. Nothing here knows three.js; a THREE.Ray fits RayLike as it is.
 */
export interface Vec3 { x: number; y: number; z: number }
export interface RayLike { origin: Vec3; direction: Vec3 }

/**
 * Plan point where the pointer ray meets the level plane at `height`. Null when the ray never
 * comes down to it, or only does so farther than `maxDistance` away: near the horizon a pixel
 * spans metres of floor, and a drag must not throw the item there.
 */
export function rayOnFloor(ray: RayLike, height: number, maxDistance = Infinity): Point | null {
  const fall = ray.direction.y;
  if (Math.abs(fall) < 1e-6) return null;
  const t = (height - ray.origin.y) / fall;
  if (!(t > 0) || t > maxDistance) return null;
  return { x: ray.origin.x + ray.direction.x * t, y: ray.origin.z + ray.direction.z * t };
}

/** Below this share of a ray running towards the upright plane, heights read from it are unusable. */
const MIN_FACING = 0.2;

/**
 * World height at which the pointer ray passes the upright line through `axis`, read on the
 * vertical plane through that line that faces the viewer. Null when the view looks almost straight
 * down the line (from about 78° above), where a ray barely crosses that plane; the caller then
 * measures the drag in screen pixels instead.
 */
export function rayHeightAt(ray: RayLike, axis: { x: number; z: number }): number | null {
  const nx = ray.origin.x - axis.x, nz = ray.origin.z - axis.z;
  const away = Math.hypot(nx, nz);
  if (away < 1e-6) return null;
  const facing = (ray.direction.x * nx + ray.direction.z * nz) / away;
  if (facing > -MIN_FACING) return null;
  return ray.origin.y + ray.direction.y * (-away / facing);
}

/** World length one screen pixel covers at `distance` from a perspective camera. */
export function unitsPerPixel(distance: number, fovDegrees: number, viewportHeight: number): number {
  return (2 * distance * Math.tan((fovDegrees * Math.PI) / 360)) / viewportHeight;
}

/**
 * Height above the floor after a vertical drag of `delta` cm from `start`: whole centimetres,
 * pulled onto a magnet (the catalog default, the top of the table underneath) within `reach`, and
 * kept inside the range furniture heights allow. `start` is the item's effective height, so an
 * item with no saved height starts from its catalog default, never from the floor.
 */
export function draggedElevation(start: number, delta: number, magnets: readonly number[] = [], reach = 0): number {
  let value = delta === 0 ? start : Math.round(start + delta);
  let nearest = reach;
  for (const magnet of magnets) {
    const gap = Math.abs(start + delta - magnet);
    if (gap <= nearest) { nearest = gap; value = magnet; }
  }
  return Math.min(MAX_FURNITURE_ELEVATION, Math.max(0, value));
}

/** Direction of `point` seen from `center` on the plan, in degrees, growing the way `rotation` does. */
export function planAngle(center: Point, point: Point): number {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
}

/**
 * Rotation after the turn handle swept from plan angle `from` to `to`: the item turns by the same
 * angle the pointer travelled around it, in whole degrees, or in 15° steps while `stepped` (Shift,
 * as on the plan). Always 0 ≤ result < 360.
 */
export function draggedRotation(start: number, from: number, to: number, stepped = false): number {
  const step = stepped ? 15 : 1;
  const turned = Math.round((start + to - from) / step) * step;
  return ((turned % 360) + 360) % 360;
}

/** The plan canvas's snapping choices: the top bar's Snap switch and the Settings grid and wall options. */
export interface PlanSnap { enabled: boolean; snapToGrid: boolean; gridSize: number; snapToWalls: boolean }

export function snapPlanPoint(point: Point, { enabled, snapToGrid, gridSize }: PlanSnap): Point {
  return { x: snap(point.x, enabled, snapToGrid, gridSize), y: snap(point.y, enabled, snapToGrid, gridSize) };
}

/**
 * Where a dragged furniture item lands, by the plan canvas's rules: flush against a straight wall
 * within reach, turned to face away from it; otherwise on the snap step, with the rotation it had
 * when the drag began (so leaving a wall undoes the turn the wall gave it).
 */
export function furnitureDragTarget(base: Point, item: FurnitureItem, walls: Wall[], rules: PlanSnap, startRotation: number):
  { position: Point; rotation: number; wallId: string | null } {
  const flush = rules.snapToWalls
    ? snapFurnitureToWalls(base, item, walls, value => snap(value, rules.enabled, rules.snapToGrid, rules.gridSize)) : null;
  return flush
    ? { position: flush.position, rotation: flush.rotation, wallId: flush.wallId }
    : { position: snapPlanPoint(base, rules), rotation: startRotation, wallId: null };
}

/**
 * The plan axis an arrow key moves along in the 3D view: the one closest to that direction on
 * screen. `right` and `ahead` are where screen-right and screen-up point on the plan.
 */
export function arrowPlanAxis(key: string, right: Point, ahead: Point): Point | null {
  const sign = key === 'ArrowRight' || key === 'ArrowUp' ? 1 : key === 'ArrowLeft' || key === 'ArrowDown' ? -1 : 0;
  if (!sign) return null;
  const along = key === 'ArrowRight' || key === 'ArrowLeft' ? right : ahead;
  const x = along.x * sign, y = along.y * sign;
  if (!x && !y) return null;
  return Math.abs(x) >= Math.abs(y) ? { x: Math.sign(x), y: 0 } : { x: 0, y: Math.sign(y) };
}
