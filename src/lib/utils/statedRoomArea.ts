import type { Floor, Point, Room, Wall } from '$lib/models/types';
import { resolveRoomGeometry } from './roomDetection';
import { roomHoles } from './roomNesting';
import { interiorRoomArea } from './interiorArea';
import { cutArea, overlapping } from './polygonCut';

export type WallMeasureMode = 'centerline' | 'edge';

/** Rooms with the area the plan states. Room detection measures to the wall
 * centre lines; with walls measured edge to edge the stated area is the floor
 * between the wall faces instead, so it agrees with the wall lengths and room
 * dimensions shown in that mode (issue #166). A room whose interior cannot be
 * worked out keeps its centre-line area. Display only: saved and exchanged
 * projects keep the centre-line value. `openings` are the holes stairs cut in
 * this floor (see stairOpenings); the part of a room under one is not counted.
 */
export function statedRoomAreas(faces: readonly { room: Room; polygon: Point[] }[], walls: Wall[], mode: WallMeasureMode | undefined,
  openings: Point[][] = []): Room[] {
  if (mode !== 'edge' && !openings.length) return faces.map(face => face.room);
  const holes = roomHoles(faces.map(face => face.polygon));
  return faces.map(({ room, polygon }, i) => {
    if (room.floorOpening || polygon.length < 3) return room;
    // A stair opening is not floor: its share comes off the area, measured on the same outline as the area
    // itself (between the wall faces edge to edge, to the centre lines otherwise).
    const near = overlapping(polygon, openings);
    const interior = mode === 'edge' ? interiorRoomArea(polygon, holes[i], walls, near) : null;
    if (interior !== null) return { ...room, area: Math.round(interior * 100) / 100 };
    const open = near.length ? cutArea(polygon, holes[i], near) / 10_000 : 0;
    return open <= 0 ? room : { ...room, area: Math.max(0, Math.round((room.area - open) * 100) / 100) };
  });
}

/** resolveRooms() with stated areas. */
export function statedRooms(floor: Pick<Floor, 'walls' | 'rooms'>, mode: WallMeasureMode | undefined, previousRooms: Room[] = [],
  openings: Point[][] = []): Room[] {
  return statedRoomAreas(resolveRoomGeometry(floor, previousRooms), floor.walls, mode, openings);
}
