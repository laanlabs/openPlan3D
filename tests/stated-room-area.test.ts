import { expect, it } from 'vitest';
import { resolveRoomGeometry, resolveRooms } from '$lib/utils/roomDetection';
import { statedRoomAreas, statedRooms } from '$lib/utils/statedRoomArea';
import type { Point, Wall } from '$lib/models/types';

// Issue #166: with Measure walls set to Edge to edge, four walls stated as 2 m
// gave a room of 4.62 m², the area between the wall centre lines, not 4 m².

function box(x: number, y: number, width: number, depth: number, thickness: number, prefix: string): Wall[] {
  const corners: Point[] = [{ x, y }, { x: x + width, y }, { x: x + width, y: y + depth }, { x, y: y + depth }];
  return corners.map((start, i) => ({ id: `${prefix}${i}`, start, end: corners[(i + 1) % 4], thickness, height: 250, color: '#eeeeee' }));
}

it('states the floor between wall faces when walls are measured edge to edge', () => {
  // 15 cm walls around a 2 m x 2 m clear floor: centre lines are 2.15 m apart.
  const floor = { walls: box(0, 0, 215, 215, 15, 'w'), rooms: [] };
  expect(statedRooms(floor, 'centerline').map(room => room.area)).toEqual([4.62]);
  expect(statedRooms(floor, 'edge').map(room => room.area)).toEqual([4]);
  expect(statedRooms(floor, undefined).map(room => room.area)).toEqual([4.62]);
});

it('keeps everything but the area, and leaves the centre-line rooms untouched', () => {
  const walls = box(0, 0, 400, 300, 20, 'w');
  const detected = resolveRooms({ walls, rooms: [] })[0];
  const floor = { walls, rooms: [{ ...detected, id: 'kitchen', name: 'Kitchen', floorTexture: 'tile' }] };
  const faces = resolveRoomGeometry(floor);
  const [stated] = statedRoomAreas(faces, walls, 'edge');
  expect(stated).toEqual({ ...faces[0].room, area: 10.64 });
  expect(faces[0].room.area).toBe(12);
  expect(statedRoomAreas(faces, walls, 'centerline')[0]).toBe(faces[0].room);
});

it('takes a room inside the room off the outer one, with its walls', () => {
  // A 1 m x 1 m shaft (10 cm walls) standing clear inside a 4 m x 3 m room.
  const floor = { walls: [...box(0, 0, 400, 300, 20, 'outer'), ...box(150, 100, 100, 100, 10, 'shaft')], rooms: [] };
  const areas = statedRooms(floor, 'edge').map(room => room.area).sort((a, b) => a - b);
  // Shaft: 0.9 x 0.9. Outer: 3.8 x 2.8 less the shaft's 1.1 x 1.1 outer footprint.
  expect(areas).toEqual([0.81, 9.43]);
});

it('leaves a floor opening at zero', () => {
  const walls = box(0, 0, 400, 300, 20, 'w');
  const detected = resolveRooms({ walls, rooms: [] })[0];
  const floor = { walls, rooms: [{ ...detected, floorOpening: true }] };
  expect(statedRooms(floor, 'edge').map(room => room.area)).toEqual([0]);
});
