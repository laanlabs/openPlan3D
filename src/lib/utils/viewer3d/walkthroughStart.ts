// Where a walkthrough starts on a floor. Moved out of ThreeViewer.svelte unchanged.
import type { Floor } from '$lib/models/types';
import { detectRooms, getRoomPolygon, roomCentroid } from '$lib/utils/roomDetection';

/** The eye position a walkthrough starts from, in scene coordinates above the floor (x, height, z):
 *  the middle of the largest room, else the middle of the walls' bounds, else the origin. */
export function walkthroughStart(currentFloor: Pick<Floor, 'walls'>, eyeHeight: number): { x: number; y: number; z: number } {
  const rooms = detectRooms(currentFloor.walls);
  let startPos = { x: 0, y: eyeHeight, z: 0 };

  if (rooms.length > 0) {
    // Find largest room and position camera at its center
    let largestRoom = rooms[0];
    let largestArea = 0;

    for (const room of rooms) {
      if (room.area > largestArea) {
        largestArea = room.area;
        largestRoom = room;
      }
    }

    const poly = getRoomPolygon(largestRoom, currentFloor.walls);
    if (poly.length > 0) {
      const centroid = roomCentroid(poly);
      startPos = { x: centroid.x, y: eyeHeight, z: centroid.y };
    }
  } else if (currentFloor.walls.length > 0) {
    // No rooms, use center of floor plan
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const w of currentFloor.walls) {
      for (const p of [w.start, w.end]) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.y); maxZ = Math.max(maxZ, p.y);
      }
    }
    startPos = { x: (minX + maxX) / 2, y: eyeHeight, z: (minZ + maxZ) / 2 };
  }
  return startPos;
}
