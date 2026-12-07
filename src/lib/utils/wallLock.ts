/**
 * Locked walls and the guards against moving a whole room by accident.
 *
 * A locked wall keeps its geometry in plan: position, length, curve and thickness. Its looks
 * (colours, materials), its heights, its notes and the doors and windows in it stay editable.
 * The store refuses every geometry edit of a locked wall; the helpers here say what is locked,
 * what may follow a drag, and when a press inside a room has become a drag.
 */
import type { Point, Wall } from '$lib/models/types';
import { paletteOf, type CanvasPalette } from './canvasPalette';
import { detectOuterWalls } from './outerWalls';

/** Fields of a wall that a lock freezes. */
export const LOCKED_WALL_FIELDS = ['start', 'end', 'curvePoint', 'thickness'] as const;

export function isWallLocked(wall: Pick<Wall, 'locked'> | null | undefined): boolean {
  return wall?.locked === true;
}

/** The walls a move, nudge or rotation may change. */
export function movableWalls<T extends Pick<Wall, 'locked'>>(walls: readonly T[]): T[] {
  return walls.filter(wall => !isWallLocked(wall));
}

export function lockedWallIds(walls: readonly Wall[], ids?: Iterable<string>): Set<string> {
  const wanted = ids ? new Set(ids) : null;
  return new Set(walls.filter(wall => isWallLocked(wall) && (!wanted || wanted.has(wall.id))).map(wall => wall.id));
}

/** Joined corners that follow a dragged wall: a locked wall's end stays where it is. */
export function followingEndpoints<T extends { wallId: string }>(walls: readonly Wall[], connections: readonly T[]): T[] {
  const locked = lockedWallIds(walls);
  return connections.filter(connection => !locked.has(connection.wallId));
}

/** Whether a room may be dragged as a whole: not when one of its walls is locked. */
export function roomMovable(walls: readonly Wall[], roomWallIds: readonly string[]): boolean {
  return lockedWallIds(walls, roomWallIds).size === 0;
}

/** Ctrl+L on walls: lock them all unless every one is locked already. Null without walls. */
export function nextWallLock(walls: readonly Wall[], ids: ReadonlySet<string>): boolean | null {
  const selected = walls.filter(wall => ids.has(wall.id));
  return selected.length ? selected.some(wall => !isWallLocked(wall)) : null;
}

/** The floor's outer walls and whether every one of them is locked. */
export function outerWallLock(walls: Wall[]): { ids: Set<string>; allLocked: boolean } {
  const ids = walls.length ? detectOuterWalls(walls) : new Set<string>();
  return { ids, allLocked: ids.size > 0 && walls.every(wall => !ids.has(wall.id) || isWallLocked(wall)) };
}

/** A copy of `updates` without the fields a lock freezes, and whether any were dropped. */
export function unlockedWallUpdates(wall: Wall, updates: Partial<Wall>): { updates: Partial<Wall>; refused: boolean } {
  if (!isWallLocked(wall)) return { updates, refused: false };
  const allowed: Record<string, unknown> = { ...updates };
  let refused = false;
  for (const key of LOCKED_WALL_FIELDS) {
    if (!(key in allowed)) continue;
    const value = allowed[key], current = wall[key];
    const same = typeof value === 'object' && value && typeof current === 'object' && current
      ? (value as Point).x === current.x && (value as Point).y === current.y : Object.is(value, current);
    if (!same) refused = true;
    delete allowed[key];
  }
  return { updates: allowed as Partial<Wall>, refused };
}

/**
 * How far, in CSS pixels, a press inside a room must travel before the room starts to move.
 * Less than that is a click that selects the room; a finger wobbles more than a mouse.
 */
export const ROOM_DRAG_THRESHOLD = { mouse: 8, touch: 16 } as const;

export function roomDragStarted(press: Point, pointer: Point, touch: boolean): boolean {
  return Math.hypot(pointer.x - press.x, pointer.y - press.y) >= (touch ? ROOM_DRAG_THRESHOLD.touch : ROOM_DRAG_THRESHOLD.mouse);
}

/** Distance a rigid move carried its walls, in cm; 0 when nothing moved. */
export function movedDistance(before: ReadonlyMap<string, { start?: Point }>, walls: readonly Wall[]): number {
  for (const wall of walls) {
    const origin = before.get(wall.id)?.start;
    if (!origin) continue;
    const distance = Math.hypot(wall.start.x - origin.x, wall.start.y - origin.y);
    if (distance > 1e-6) return distance;
  }
  return 0;
}

type Surface = { ctx: CanvasRenderingContext2D; zoom: number; camX: number; camY: number; width: number; height: number; palette?: CanvasPalette };

/**
 * A small padlock at the middle of every locked wall. Drawn by the on-screen editor only:
 * exports, the print sheet and the PDF never call this, so the mark is never saved or printed.
 */
export function drawWallLockMarks(cs: Surface, walls: readonly Wall[]): void {
  const { ctx } = cs, palette = paletteOf(cs);
  for (const wall of walls) {
    if (!isWallLocked(wall)) continue;
    const c = wall.curvePoint;
    const mid = c ? { x: wall.start.x / 4 + c.x / 2 + wall.end.x / 4, y: wall.start.y / 4 + c.y / 2 + wall.end.y / 4 }
      : { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
    const x = (mid.x - cs.camX) * cs.zoom + cs.width / 2, y = (mid.y - cs.camY) * cs.zoom + cs.height / 2;
    if (x < -12 || y < -12 || x > cs.width + 12 || y > cs.height + 12) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = palette.lockBadge; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = palette.lockInk; ctx.stroke();
    // Shackle, then body.
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-2.4, -0.5); ctx.lineTo(-2.4, -2); ctx.arc(0, -2, 2.4, Math.PI, 0); ctx.lineTo(2.4, -0.5); ctx.stroke();
    ctx.fillStyle = palette.lockInk;
    ctx.fillRect(-3.6, -0.5, 7.2, 5);
    ctx.restore();
  }
}
