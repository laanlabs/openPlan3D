import type { Floor, Point, Wall } from '$lib/models/types';

interface Surface {
  identifier: string;
  transform: number[];
  polygonCorners?: number[][];
  story?: number;
}

function polygon(corners: unknown): corners is number[][] {
  return Array.isArray(corners) && corners.length >= 3 && corners.every(p =>
    Array.isArray(p) && (p.length === 2 || p.length === 3) && p.every(Number.isFinite));
}

// Ignore incomplete optional scan surfaces. They never define editable rooms.
type FloorSurface = Surface & { polygonCorners: number[][] };
export function floorSurfaces(data: { floors?: Surface[] }): FloorSurface[] {
  return Array.isArray(data.floors) ? data.floors.filter((s): s is FloorSurface => s && typeof s.identifier === 'string' &&
    (s.story === undefined || Number.isSafeInteger(s.story)) && Array.isArray(s.transform) &&
    s.transform.length === 16 && s.transform.every(Number.isFinite) && polygon(s.polygonCorners)) : [];
}

export function floorPolygons(data: { floors?: Surface[] }): NonNullable<Floor['scanFloorPolygons']> {
  return floorSurfaces(data).map(({ identifier, transform: t, polygonCorners }) => ({
    identifier,
    points: polygonCorners.map(([x, y, z = 0]) => ({
      x: 100 * (t[0] * x + t[4] * y + t[8] * z + t[12]),
      y: 100 * (t[2] * x + t[6] * y + t[10] * z + t[14]),
    })),
  }));
}

function wallTilt(t: number[]): Wall['scanTilt'] {
  // Column 1 is local up in the original capture, independent of plan straightening.
  const length = Math.hypot(t[4], t[5], t[6]);
  if (!length) return;
  const x = t[4] / length, y = t[5] / length, z = t[6] / length;
  const degrees = 180 / Math.PI;
  const tiltDeg = Math.atan2(Math.hypot(x, z), y) * degrees;
  if (tiltDeg <= 0.5) return;
  // Signed inclinations of up projected onto world YZ (pitch toward +Z)
  // and XY (roll toward -X), not a sequence of Euler rotations.
  return { tiltDeg, pitchDeg: Math.atan2(z, y) * degrees, rollDeg: Math.atan2(-x, y) * degrees, up: [x, y, z] };
}

function heightAt(outline: Point[], x: number): number {
  let top = -Infinity, bottom = Infinity;
  for (const p of outline) {
    if (Math.abs(p.x - x) > 0.01) continue;
    top = Math.max(top, p.y);
    bottom = Math.min(bottom, p.y);
  }
  return top - bottom;
}

export function wallSurface(surface: Surface): Partial<Wall> {
  const scanTilt = wallTilt(surface.transform);
  const fields: Partial<Wall> = scanTilt ? { scanTilt } : {};
  if (!polygon(surface.polygonCorners)) return fields;
  const outline = surface.polygonCorners.map(([x, y]) => ({ x: x * 100, y: y * 100 }));
  fields.scanOutline = outline;
  // The importer subtracts local X for start and adds it for end, regardless of yaw or vertex order.
  let left = Infinity, right = -Infinity;
  for (const { x } of outline) {
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  const start = heightAt(outline, left), end = heightAt(outline, right);
  if (start > 0 && end > 0 && Math.abs(start - end) > 1e-6) {
    fields.startHeight = start;
    fields.endHeight = end;
  }
  return fields;
}
