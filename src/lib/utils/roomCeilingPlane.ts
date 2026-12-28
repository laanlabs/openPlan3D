// The sloped ceiling of a room whose wall tops lie in one plane (issue #207). A room with level walls of
// one height keeps `roomCeilingHeight`; this is asked only when that says no.
import type { Wall } from '$lib/models/types';
import { wallPathSpans } from './wallProfiles';

/** The ceiling's height in centimetres over plan point (x, y): `a * x + b * y + c`. */
export interface CeilingPlane { a: number; b: number; c: number }

/** How far, in centimetres, a wall top may sit off the plane. Heights are typed in whole centimetres, so
 *  the corners of a room that is not a rectangle rarely fit a plane exactly. */
export const CEILING_PLANE_TOLERANCE = 1;

export const ceilingHeightAt = (plane: CeilingPlane, x: number, y: number) => plane.a * x + plane.b * y + plane.c;

/** The plane through the tops of a room's boundary walls, measured on their centre lines, or undefined
 *  when they do not share one: a ridge, heights that disagree where two walls meet, a curved wall that
 *  rises along its length. Nothing is guessed then, and the room stays open as before. */
export function roomCeilingPlane(wallIds: string[], walls: Wall[]): CeilingPlane | undefined {
  const boundary = wallIds.map(id => walls.find(w => w.id === id));
  if (boundary.length < 2 || boundary.some(w => !w)) return undefined;
  // The same facets as the 3D wall mesh, so a curved wall is judged by the tops that are drawn.
  const tops = boundary.flatMap(wall => wallPathSpans(wall!).flatMap(span => [
    { x: span.start.x, y: span.start.y, h: span.startHeight }, { x: span.end.x, y: span.end.y, h: span.endHeight }]));
  if (tops.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.h) || p.h <= 0)) return undefined;

  // Least squares about the mean point, which keeps the sums small for plans far from the origin.
  const n = tops.length;
  const mx = tops.reduce((s, p) => s + p.x, 0) / n, my = tops.reduce((s, p) => s + p.y, 0) / n, mh = tops.reduce((s, p) => s + p.h, 0) / n;
  let sxx = 0, sxy = 0, syy = 0, sxh = 0, syh = 0;
  for (const p of tops) {
    const dx = p.x - mx, dy = p.y - my, dh = p.h - mh;
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy; sxh += dx * dh; syh += dy * dh;
  }
  const det = sxx * syy - sxy * sxy;
  // Walls on one line span no area, and no plane follows from them.
  if (!(det > 1e-9 * Math.max(sxx, syy) ** 2)) return undefined;
  const a = (sxh * syy - syh * sxy) / det, b = (syh * sxx - sxh * sxy) / det;
  const plane = { a, b, c: mh - a * mx - b * my };
  return tops.every(p => Math.abs(ceilingHeightAt(plane, p.x, p.y) - p.h) <= CEILING_PLANE_TOLERANCE) ? plane : undefined;
}
