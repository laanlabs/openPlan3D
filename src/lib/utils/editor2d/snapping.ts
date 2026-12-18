// Where a point placed with the pointer or the keyboard cursor lands: the magnet to wall ends and
// wall lines, the 45° rays, furniture against walls, and the typed length of a wall being drawn.
// Moved out of FloorPlanCanvas.svelte unchanged; the grid rounding itself (snap) stays there.
import type { Editor2D } from './context';
import type { Point, FurnitureItem } from '$lib/models/types';
import { decimalPoint } from '$lib/utils/decimalComma';
import type { FurnitureDef } from '$lib/utils/furnitureCatalog';
import { snapFurnitureToWalls } from '$lib/utils/furnitureGeometry';
import { drawnWallEnd } from '$lib/utils/wallClearSpan';
import { connectedWallEndpoints } from '$lib/utils/wallEditing';
import { followingEndpoints } from '$lib/utils/wallLock';

// Closing a chain back to its first point must not lay a wall along an existing one: after a
// single segment A→B, or a straight run A→M→C, the closing wall would lie on top of the chain and
// hide behind its doorways and windows in 3D (issue #129). Only straight walls are compared.
export function closingWallOverlaps(ed: Editor2D, a: Point, b: Point): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  if (length < 1) return true;
  const ux = dx / length, uy = dy / length;
  return !!ed.currentFloor?.walls.some(w => {
    if (w.curvePoint) return false;
    const off = (p: Point) => Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux);
    if (off(w.start) > 1 || off(w.end) > 1) return false;
    const t0 = (w.start.x - a.x) * ux + (w.start.y - a.y) * uy;
    const t1 = (w.end.x - a.x) * ux + (w.end.y - a.y) * uy;
    return Math.min(length, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > 1;
  });
}

export const MAGNETIC_SNAP = 15;

/**
 * Snap furniture position so its edge is flush against the nearest wall.
 * Returns adjusted position and rotation, or null if no wall is close enough.
 */
export function snapFurnitureToWall(ed: Editor2D, pos: Point, furniture: FurnitureItem | FurnitureDef): { position: Point; rotation: number; wallId: string; side: 'normal' | 'anti'; wallAngle: number } | null {
  if (!ed.currentFloor || !ed.currentSnapToWalls) return null;

  return snapFurnitureToWalls(pos, furniture, ed.currentFloor.walls, ed.snap);
}

/** Find all other wall endpoints that share the same point (within tolerance) */
export function findConnectedEndpoints(ed: Editor2D, pt: Point, excludeWallId: string): { wallId: string; endpoint: 'start' | 'end' }[] {
  // A locked wall's end stays put: the dragged wall lets go of that corner.
  return ed.currentFloor ? followingEndpoints(ed.currentFloor.walls, connectedWallEndpoints(ed.currentFloor.walls, pt, excludeWallId)) : [];
}

export function magneticSnap(ed: Editor2D, p: Point, excludeWallIds?: Set<string>): Point & { snappedToEndpoint?: boolean; snappedToWall?: boolean; snappedWallId?: string } {
  // The top-bar Snap to Grid switch turns the magnet off along with grid and angle snapping.
  if (!ed.currentFloor || !ed.currentSnapEnabled || (ed.keyCursorOn && ed.keyCursorExact)) return { x: ed.snap(p.x), y: ed.snap(p.y) };
  let best: Point & { snappedToEndpoint?: boolean; snappedToWall?: boolean; snappedWallId?: string } = { x: ed.snap(p.x), y: ed.snap(p.y) };
  let bestDist = MAGNETIC_SNAP / ed.zoom;
  // First pass: snap to endpoints (highest priority)
  for (const w of ed.currentFloor.walls) {
    if (excludeWallIds && excludeWallIds.has(w.id)) continue;
    for (const ep of [w.start, w.end]) {
      const d = Math.hypot(p.x - ep.x, p.y - ep.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: ep.x, y: ep.y, snappedToEndpoint: true };
      }
    }
  }
  // Second pass: snap to nearest point on wall segments (lower priority, only if no endpoint snap)
  if (!best.snappedToEndpoint) {
    const wallSnapThreshold = (MAGNETIC_SNAP + 10) / ed.zoom;
    let bestWallDist = wallSnapThreshold;
    for (const w of ed.currentFloor.walls) {
      if (excludeWallIds && excludeWallIds.has(w.id)) continue;
      const wx = w.end.x - w.start.x;
      const wy = w.end.y - w.start.y;
      const wLen = Math.hypot(wx, wy);
      if (wLen < 1) continue;
      // Project p onto the wall segment
      const t = ((p.x - w.start.x) * wx + (p.y - w.start.y) * wy) / (wLen * wLen);
      if (t < 0.02 || t > 0.98) continue; // skip near endpoints (already handled)
      const projX = w.start.x + wx * t;
      const projY = w.start.y + wy * t;
      const d = Math.hypot(p.x - projX, p.y - projY);
      if (d < bestWallDist) {
        bestWallDist = d;
        best = { x: projX, y: projY, snappedToWall: true, snappedWallId: w.id };
      }
    }
  }
  return best;
}

export function angleSnap(ed: Editor2D, start: Point, end: Point): Point {
  if (!ed.currentSnapEnabled || (ed.keyCursorOn && ed.keyCursorExact)) return end;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < 5) return end;
  const angle = Math.atan2(dy, dx);
  const snapAngles = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -Math.PI, -3 * Math.PI / 4, -Math.PI / 2, -Math.PI / 4];
  const ANGLE_THRESHOLD = Math.PI / 18;
  for (const sa of snapAngles) {
    if (Math.abs(angle - sa) < ANGLE_THRESHOLD) {
      return { x: start.x + len * Math.cos(sa), y: start.y + len * Math.sin(sa) };
    }
  }
  return end;
}

// ── Exact-length wall entry (issue #6) ────────────────────────────
/** Shared endpoint snapping for wall drawing: magnetic + Shift/angle snap. */
export function snapWallEndPoint(ed: Editor2D, raw: Point): Point {
  let endPt = magneticSnap(ed, raw);
  if (!ed.wallStart) return endPt;
  // Shift is the keyboard cursor's large step, not a strict angle.
  if (ed.shiftDown && !ed.keyCursorOn) {
    // Force strict angle snap when Shift is held (0°, 45°, 90°, 135°, 180°)
    const sdx = endPt.x - ed.wallStart.x;
    const sdy = endPt.y - ed.wallStart.y;
    const slen = Math.hypot(sdx, sdy);
    if (slen > 5) {
      const rawAngle = Math.atan2(sdy, sdx);
      const snapAngles = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -Math.PI, -3 * Math.PI / 4, -Math.PI / 2, -Math.PI / 4];
      let bestAngle = 0, bestDiff = Infinity;
      for (const sa of snapAngles) { const diff = Math.abs(rawAngle - sa); if (diff < bestDiff) { bestDiff = diff; bestAngle = sa; } }
      endPt = { x: ed.wallStart.x + slen * Math.cos(bestAngle), y: ed.wallStart.y + slen * Math.sin(bestAngle) };
    }
  } else {
    endPt = angleSnap(ed, ed.wallStart, endPt);
  }
  return endPt;
}

export function typedWallLengthCm(ed: Editor2D): number | null {
  const v = parseFloat(decimalPoint(ed.typedWallLength) ?? '');
  if (!isFinite(v) || v <= 0) return null;
  return ed.dimSettings.units === 'imperial' ? v * 2.54 : v;
}

/** Override the wall end point to the exact typed length along the current direction. */
export function applyTypedWallLength(ed: Editor2D, endPt: Point): Point {
  const lenCm = typedWallLengthCm(ed);
  if (!ed.wallStart || lenCm === null) return endPt;
  return drawnWallEnd(ed.wallStart, endPt, lenCm, ed.currentFloor?.walls ?? [], ed.dimSettings.wallMeasureMode);
}
