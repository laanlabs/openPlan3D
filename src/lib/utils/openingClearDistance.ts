import { wallEdgeInsets } from './canvasRenderer';
import { wallLength } from './wallEditing';
import { measuresClearSpan, type WallMeasureMode } from './wallClearSpan';
import type { Point, Wall } from '$lib/models/types';

/** Endpoints closer than this are one corner: the tolerance wallEdgeInsets uses. */
const JOIN = 5;
/** Walls closer to parallel than this (sine of the angle between them) do not narrow a span. */
const MIN_CROSS = 0.1;

export type OpeningSide = 'A' | 'B';
type Opening = { position: number; width: number };

/** A wall that meets or crosses `wall`: where its centre line meets `wall`'s, in cm from `wall.start`. */
export interface WallJunction { wallId: string; at: number; halfThickness: number }

export interface OpeningDistances {
  /** True when the distances are clear distances (Edge to edge, straight wall). */
  clear: boolean;
  /** The two stated distances, towards the wall's start (A) and end (B). */
  fromA: number;
  fromB: number;
  /** Where each distance is measured from and to, in cm along the wall from its start. */
  spanA: { from: number; to: number };
  spanB: { from: number; to: number };
  /** The largest distance that can be typed for either side. */
  max: number;
}

/**
 * Walls that meet or cross a straight wall anywhere along it: at its ends, in a T on either face,
 * or crossing it. The walls joined corner to corner at its two ends are left to wallEdgeInsets, so
 * that a wall's clear span and its openings' clear distances always use the same faces.
 */
export function wallJunctions(wall: Wall, walls: Wall[]): WallJunction[] {
  if (wall.curvePoint) return [];
  const length = wallLength(wall);
  if (!(length > 0)) return [];
  const ux = (wall.end.x - wall.start.x) / length, uy = (wall.end.y - wall.start.y) / length;
  const along = (p: Point) => (p.x - wall.start.x) * ux + (p.y - wall.start.y) * uy;
  const across = (p: Point) => (p.y - wall.start.y) * ux - (p.x - wall.start.x) * uy;
  const joins = (a: Point, b: Point) => Math.abs(a.x - b.x) < JOIN && Math.abs(a.y - b.y) < JOIN;
  const found: WallJunction[] = [];
  for (const other of walls) {
    if (other.id === wall.id) continue;
    const odx = other.end.x - other.start.x, ody = other.end.y - other.start.y, ol = Math.hypot(odx, ody);
    if (!(ol > 0) || Math.abs(ux * ody - uy * odx) / ol < MIN_CROSS) continue;
    const s1 = along(other.start), s2 = along(other.end), d1 = across(other.start), d2 = across(other.end);
    const half = other.thickness / 2;
    // It reaches this wall when it crosses the centre line or ends inside this wall's body. A curved
    // wall is taken by its ends only, as wallEdgeInsets takes it.
    const reach = wall.thickness / 2 + JOIN;
    const crosses = !other.curvePoint && d1 * d2 < 0;
    if (!crosses && Math.min(Math.abs(d1), Math.abs(d2)) > reach) continue;
    // Where its centre line (extended, when it stops at this wall's face) meets this wall's.
    const at = other.curvePoint ? (Math.abs(d1) <= Math.abs(d2) ? s1 : s2) : s1 + (s2 - s1) * d1 / (d1 - d2);
    if (at < -(half + JOIN) || at > length + half + JOIN) continue;
    const cornerAt = (end: Point) => joins(other.start, end) || joins(other.end, end);
    if ((cornerAt(wall.start) && at < length / 2) || (cornerAt(wall.end) && at >= length / 2)) continue;
    found.push({ wallId: other.id, at, halfThickness: half });
  }
  return found.sort((a, b) => a.at - b.at);
}

/**
 * The stretch of a straight wall an opening centred at `centre` (cm from the wall's start) sits in:
 * from the face of the nearest wall meeting it towards the start to the face of the nearest one
 * towards the end, on either face of the wall, or the wall's own end where nothing meets it.
 */
export function openingBay(wall: Wall, walls: Wall[], centre: number): { from: number; to: number } {
  const length = wallLength(wall), inset = wallEdgeInsets(wall, walls);
  let from = Math.min(inset.start, length), to = Math.max(length - inset.end, 0);
  for (const junction of wallJunctions(wall, walls)) {
    if (junction.at <= centre) from = Math.max(from, Math.min(junction.at + junction.halfThickness, length));
    else to = Math.min(to, Math.max(junction.at - junction.halfThickness, 0));
  }
  return { from, to };
}

/**
 * The two distances stated for a door or window (issue: door distances as a tape measure reads them).
 * Centerline, and any curved wall: from the opening's centre to the wall's end points, as before.
 * Edge to edge on a straight wall: from the opening's edge to the face of the nearest wall that
 * meets or crosses this wall on that side, or to the wall's end. Other openings are not obstacles.
 */
export function openingDistances(wall: Wall, opening: Opening, walls: Wall[], mode: WallMeasureMode): OpeningDistances {
  const length = wallLength(wall), centre = length * opening.position;
  if (!measuresClearSpan(wall, mode) || !(length > 0)) {
    return { clear: false, fromA: length * opening.position, fromB: length * (1 - opening.position),
      spanA: { from: centre, to: 0 }, spanB: { from: centre, to: length }, max: length };
  }
  const bay = openingBay(wall, walls, centre), half = opening.width / 2;
  const fromA = Math.max(0, centre - half - bay.from), fromB = Math.max(0, bay.to - centre - half);
  return { clear: true, fromA, fromB,
    spanA: { from: centre - half, to: centre - half - fromA }, spanB: { from: centre + half, to: centre + half + fromB },
    max: Math.max(0, bay.to - bay.from - opening.width) };
}

/**
 * The position (0…1 along the wall) that makes the stated distance on `side` equal `distance`.
 * In Edge to edge mode the opening stays between the two walls it is between now, so the distance is
 * held to what fits there. Null when the wall has no length.
 */
export function openingPositionForDistance(wall: Wall, opening: Opening, walls: Wall[], mode: WallMeasureMode, side: OpeningSide, distance: number): number | null {
  const length = wallLength(wall);
  if (!Number.isFinite(length) || length <= 0 || !Number.isFinite(distance)) return null;
  if (!measuresClearSpan(wall, mode)) return side === 'A' ? distance / length : 1 - distance / length;
  const bay = openingBay(wall, walls, length * opening.position), half = opening.width / 2;
  const fits = Math.max(0, Math.min(distance, bay.to - bay.from - opening.width));
  const centre = side === 'A' ? bay.from + fits + half : bay.to - fits - half;
  return Math.max(0, Math.min(1, centre / length));
}
