// Which room each side of a wall faces: the lookup behind a room's wall colour (Room.wallColor) in 3D.
//
// A wall is a box along its centre line. Its "front" is the face on the side its normal (−dy, dx)
// points to, the one viewer3d/sceneWalls.ts gives the interior material; its "back" is the other
// face. Room outlines run along the centre lines, so the room a face looks into is the one found a
// little beyond that face. Along one wall the room can change where another wall joins it, so a
// wall is read stretch by stretch, between the room-outline corners that lie on it.
import type { Floor, Point, Room } from '$lib/models/types';
import type { WallSegment } from './wallProfiles';
import { resolveRoomGeometry } from './roomDetection';

/** How far beyond a wall face the room is looked up, in cm. */
const BEYOND_FACE = 1;
/** Room outlines follow the wall centre lines within room detection's 5 cm snap. */
const ON_WALL = 5;
/** Outline corners closer together than this along a wall are one junction, in cm. */
const MIN_STRETCH = 1;
/** Pieces are not cut thinner than this, in cm. */
const MIN_PIECE = 0.01;

/** A room with its outline, as resolveRoomGeometry returns them. */
export interface RoomOutline<R = Pick<Room, 'wallColor'>> { room: R; polygon: Point[] }
/** The rooms the two faces of a wall look into; null = no room on that side. */
export interface WallSides<R> { front: R | null; back: R | null }
/** A stretch of a straight wall run, in cm from its start, with the room wall colour each face takes there. */
export interface FaceStretch { from: number; to: number; front?: string; back?: string }

/** A room's wall colour when it is `#rgb` or `#rrggbb`; anything else in the field counts as none. */
export function roomWallColor(room: Pick<Room, 'wallColor'> | null | undefined): string | undefined {
  const color = room?.wallColor;
  return typeof color === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : undefined;
}

function contains(polygon: Point[], p: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Finds the room a point lies in. A room that stands inside another has the smaller outline, so the
 *  smallest outline around the point is its room. */
export function roomLocator<R>(outlines: RoomOutline<R>[]): (point: Point) => R | null {
  const rooms = outlines.filter(outline => outline.polygon.length >= 3).map(({ room, polygon }) => {
    let twiceArea = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    polygon.forEach((p, i) => {
      const q = polygon[(i + 1) % polygon.length];
      twiceArea += p.x * q.y - q.x * p.y;
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    return { room, polygon, area: Math.abs(twiceArea), minX, maxX, minY, maxY };
  }).sort((a, b) => a.area - b.area);
  return point => rooms.find(r => point.x >= r.minX && point.x <= r.maxX && point.y >= r.minY && point.y <= r.maxY
    && contains(r.polygon, point))?.room ?? null;
}

/** The rooms the two faces of a straight wall run look into. Each is looked up a little beyond its face,
 *  at the middle of the run, or of the stretch `from`–`to` of it (cm from `start`). */
export function wallSideRooms<R>(start: Point, end: Point, thickness: number, roomAt: (point: Point) => R | null,
  from = 0, to = Math.hypot(end.x - start.x, end.y - start.y)): WallSides<R> {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (!(length > 0)) return { front: null, back: null };
  const ux = (end.x - start.x) / length, uy = (end.y - start.y) / length;
  const middle = (from + to) / 2, reach = thickness / 2 + BEYOND_FACE;
  const beyond = (side: 1 | -1) => roomAt({ x: start.x + ux * middle - uy * reach * side, y: start.y + uy * middle + ux * reach * side });
  return { front: beyond(1), back: beyond(-1) };
}

/** A straight wall run as stretches that each face one room per side, with those rooms' wall colours.
 *  Neighbouring stretches with the same colours are one stretch, so a wall no colour reaches is a single
 *  stretch without colours. */
export function wallFaceStretches(start: Point, end: Point, thickness: number, outlines: RoomOutline[],
  roomAt = roomLocator(outlines)): FaceStretch[] {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (!(length > 0)) return [];
  const ux = (end.x - start.x) / length, uy = (end.y - start.y) / length;
  // The room beside a wall changes only where a room outline turns away from the wall: at an outline corner on it.
  const corners: number[] = [];
  for (const { polygon } of outlines) for (const p of polygon) {
    const along = (p.x - start.x) * ux + (p.y - start.y) * uy;
    if (along > MIN_STRETCH && along < length - MIN_STRETCH && Math.abs((p.y - start.y) * ux - (p.x - start.x) * uy) < ON_WALL) corners.push(along);
  }
  const cuts = [0];
  for (const corner of corners.sort((a, b) => a - b)) if (corner - cuts[cuts.length - 1] >= MIN_STRETCH) cuts.push(corner);
  cuts.push(length);
  const stretches: FaceStretch[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const sides = wallSideRooms(start, end, thickness, roomAt, cuts[i - 1], cuts[i]);
    const front = roomWallColor(sides.front), back = roomWallColor(sides.back), last = stretches[stretches.length - 1];
    if (last && last.front === front && last.back === back) last.to = cuts[i];
    else stretches.push({ from: cuts[i - 1], to: cuts[i], front, back });
  }
  return stretches;
}

/** For one floor: a function giving the stretches of any straight wall run on it. Null when no room of the
 *  floor has a wall colour; then no outline is traced and the walls are built as they always were. */
export function roomWallPainter(floor: Pick<Floor, 'walls' | 'rooms'>): ((start: Point, end: Point, thickness: number) => FaceStretch[]) | null {
  if (!floor.rooms?.some(room => roomWallColor(room))) return null;
  const outlines = resolveRoomGeometry(floor).filter(face => face.polygon.length >= 3);
  // A colour stored for a room whose walls no longer close paints nothing.
  if (!outlines.some(face => roomWallColor(face.room))) return null;
  const roomAt = roomLocator(outlines);
  return (start, end, thickness) => wallFaceStretches(start, end, thickness, outlines, roomAt);
}

/** The pieces of a straight wall run (already cut around its openings), cut again where one stretch ends and
 *  the next begins, each with the stretch it lies in. With fewer than two stretches every piece is returned
 *  as it came. */
export function piecesByStretch(segments: WallSegment[], stretches: FaceStretch[]): { segment: WallSegment; stretch: FaceStretch | undefined }[] {
  if (stretches.length < 2) return segments.map(segment => ({ segment, stretch: stretches[0] }));
  const bounds = stretches.slice(1).map(stretch => stretch.from);
  return segments.flatMap(segment => {
    const left = segment.offsetX - segment.width / 2, right = left + segment.width;
    const edges = [left, ...bounds.filter(x => x > left + MIN_PIECE && x < right - MIN_PIECE), right];
    const topAt = (x: number) => segment.topYLeft + (segment.topYRight - segment.topYLeft) * (x - left) / segment.width;
    return edges.slice(1).map((to, i) => {
      const from = edges[i], middle = (from + to) / 2;
      const stretch = stretches.find(candidate => middle < candidate.to) ?? stretches[stretches.length - 1];
      return { stretch, segment: edges.length === 2 ? segment
        : { ...segment, width: to - from, offsetX: middle, topYLeft: topAt(from), topYRight: topAt(to) } };
    });
  });
}
