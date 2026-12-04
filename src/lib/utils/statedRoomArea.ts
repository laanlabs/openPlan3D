import type { Floor, Point, Room, Wall } from '$lib/models/types';
import { resolveRoomGeometry } from './roomDetection';
import { roomHoles } from './roomNesting';
import { interiorRoomArea } from './interiorArea';

export type WallMeasureMode = 'centerline' | 'edge';

/** Rooms with the area the plan states. Room detection measures to the wall
 * centre lines; with walls measured edge to edge the stated area is the floor
 * between the wall faces instead, so it agrees with the wall lengths and room
 * dimensions shown in that mode (issue #166). A room whose interior cannot be
 * worked out keeps its centre-line area. Display only: saved and exchanged
 * projects keep the centre-line value.
 */
export function statedRoomAreas(faces: readonly { room: Room; polygon: Point[] }[], walls: Wall[], mode: WallMeasureMode | undefined): Room[] {
  if (mode !== 'edge') return faces.map(face => face.room);
  const holes = roomHoles(faces.map(face => face.polygon));
  return faces.map(({ room, polygon }, i) => {
    if (room.floorOpening || polygon.length < 3) return room;
    const interior = interiorRoomArea(polygon, holes[i], walls);
    return interior === null ? room : { ...room, area: Math.round(interior * 100) / 100 };
  });
}

/** resolveRooms() with stated areas. */
export function statedRooms(floor: Pick<Floor, 'walls' | 'rooms'>, mode: WallMeasureMode | undefined, previousRooms: Room[] = []): Room[] {
  return statedRoomAreas(resolveRoomGeometry(floor, previousRooms), floor.walls, mode);
}
