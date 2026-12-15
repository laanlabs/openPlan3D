import { expect, it } from 'vitest';
import type { Point, Wall } from '$lib/models/types';
import { detectRooms, getRoomPolygon } from '$lib/utils/roomDetection';
import { detectOuterWalls } from '$lib/utils/outerWalls';

/** A grid of square rooms, each wall one cell long: 20 by 6 gives 120 rooms and 266 walls. */
function grid(cols: number, rows: number, size = 400): Wall[] {
  const walls: Wall[] = [];
  const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => walls.push({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#94a3b8' } as Wall);
  for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) wall(`h-${r}-${c}`, c * size, r * size, (c + 1) * size, r * size);
  for (let c = 0; c <= cols; c++) for (let r = 0; r < rows; r++) wall(`v-${c}-${r}`, c * size, r * size, c * size, (r + 1) * size);
  return walls;
}
const area = (p: Point[]) => Math.abs(p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) / 2;

it('gives every room of a large floor its outline without rebuilding the wall graph for each room (#188)', () => {
  // The editor's walls are reactive proxies, where every read costs far more than on a plain
  // object. Count the coordinate reads instead of timing them.
  let reads = 0;
  const counted = <T extends object>(target: T): T => new Proxy(target, { get(object, key, receiver) { if (key === 'x') reads++; return Reflect.get(object, key, receiver); } });
  const plain = grid(20, 6), rooms = detectRooms(plain);
  const walls = plain.map(wall => ({ ...wall, start: counted(wall.start), end: counted(wall.end) }));
  expect(rooms).toHaveLength(120);
  const polygons = rooms.map(room => getRoomPolygon(room, walls));
  for (const polygon of polygons) expect(area(polygon)).toBeCloseTo(400 * 400);
  // One graph per room read coordinates about 50 million times; one graph for all, under a million.
  expect(reads).toBeLessThan(2_000_000);
  expect(detectOuterWalls(walls).size).toBe(2 * 20 + 2 * 6);
});

it('never reuses an outline after a wall is moved in place, renamed, curved or removed', () => {
  const walls = grid(2, 1), [left] = detectRooms(walls).filter(room => room.walls.includes('v-0-0'));
  expect(area(getRoomPolygon(left, walls))).toBeCloseTo(160000);
  // Move the left wall and the two corners that meet it, in place.
  for (const wall of walls) for (const point of [wall.start, wall.end]) if (point.x === 0) point.x = -400;
  expect(area(getRoomPolygon(left, walls))).toBeCloseTo(320000);
  // A returned outline belongs to the caller.
  const first = getRoomPolygon(left, walls); first[0].x = 99999; first.pop();
  expect(area(getRoomPolygon(left, walls))).toBeCloseTo(320000);
  // Curving a wall changes the outline of the room it bounds.
  const leftWall = walls.find(wall => wall.id === 'v-0-0')!;
  leftWall.curvePoint = { x: -600, y: 200 };
  expect(area(getRoomPolygon(left, walls))).toBeGreaterThan(330000);
  delete leftWall.curvePoint;
  expect(area(getRoomPolygon(left, walls))).toBeCloseTo(320000);
  // Without its left wall the room no longer closes.
  const open = walls.filter(wall => wall !== leftWall);
  expect(getRoomPolygon(left, open).length).toBeLessThan(4);
  expect(area(getRoomPolygon(left, walls))).toBeCloseTo(320000);
  // Same paths under another id are another set of walls.
  leftWall.id = 'renamed';
  expect(area(getRoomPolygon({ ...left, walls: left.walls.map(id => id === 'v-0-0' ? 'renamed' : id) }, walls))).toBeCloseTo(320000);
});
