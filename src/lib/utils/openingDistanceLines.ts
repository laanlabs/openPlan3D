import { pointInPolygon } from './hitTesting';
import type { Point, Wall } from '$lib/models/types';

/**
 * Where the two distance lines of a selected door or window are drawn in Edge to edge mode
 * (issue #184). The numbers are clear distances between wall faces (openingClearDistance.ts), so on
 * a wall with a room on one side only the lines lie on the face that looks into that room, the
 * surface a tape measure is laid along. A wall between two rooms, and a wall with no room beside
 * it, keep the lines on the centre line. A mark across the wall shows where each distance ends.
 */

/** Which face of a wall: +1 is to the right of its direction on screen (x, y) → (−y, x), −1 the other, 0 the centre line. */
export type WallFace = -1 | 0 | 1;

/** How far beyond the wall's face (cm) a room is looked for. */
const PROBE = 5;

export interface OpeningDistanceLine {
  /** The dashed line, from the opening's edge to where the distance ends. */
  from: Point;
  to: Point;
  /** The centre of the label. */
  label: Point;
  /** The end mark, across the whole wall thickness where the distance ends. */
  mark: [Point, Point];
  distance: number;
}

function frame(wall: Wall): { length: number; ux: number; uy: number; nx: number; ny: number } | null {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
  if (!(length > 0) || !Number.isFinite(length)) return null;
  return { length, ux: dx / length, uy: dy / length, nx: -dy / length, ny: dx / length };
}

/**
 * The face of a straight wall that looks into a room, at `position` (0…1 along the wall, an
 * opening's centre), when exactly one side has a room there. 0 when both sides have one, when
 * neither has, and for a curved wall. `rooms` are the room outlines of the floor.
 */
export function wallRoomFace(wall: Wall, position: number, rooms: Iterable<Point[]>): WallFace {
  const f = frame(wall);
  if (!f || wall.curvePoint || !Number.isFinite(position)) return 0;
  const along = f.length * position, reach = wall.thickness / 2 + PROBE;
  const beside = (side: 1 | -1): Point => ({ x: wall.start.x + f.ux * along + f.nx * reach * side, y: wall.start.y + f.uy * along + f.ny * reach * side });
  const right = beside(1), left = beside(-1);
  let onRight = false, onLeft = false;
  for (const outline of rooms) {
    if (outline.length < 3) continue;
    onRight ||= pointInPolygon(right, outline);
    onLeft ||= pointInPolygon(left, outline);
  }
  return onRight === onLeft ? 0 : onRight ? 1 : -1;
}

/**
 * The two lines, A then B, in plan centimetres. `spans` are the along-wall spans from
 * openingDistances; `halfThickness` is half the wall's thickness as drawn; `labelGap` is how far
 * inside the room, from the face, a label's centre sits. On the centre line (`face` 0) a label sits
 * on the middle of its line, as in Centerline mode.
 */
export function openingDistanceLines(
  wall: Wall,
  spans: { fromA: number; fromB: number; spanA: { from: number; to: number }; spanB: { from: number; to: number } },
  face: WallFace, halfThickness: number, labelGap: number,
): OpeningDistanceLine[] {
  const f = frame(wall);
  if (!f) return [];
  const at = (along: number, across: number): Point => ({ x: wall.start.x + f.ux * along + f.nx * across, y: wall.start.y + f.uy * along + f.ny * across });
  const line = (span: { from: number; to: number }, distance: number): OpeningDistanceLine => ({
    from: at(span.from, face * halfThickness), to: at(span.to, face * halfThickness),
    label: at((span.from + span.to) / 2, face * (halfThickness + labelGap)),
    mark: [at(span.to, -halfThickness), at(span.to, halfThickness)],
    distance,
  });
  return [line(spans.spanA, spans.fromA), line(spans.spanB, spans.fromB)];
}
