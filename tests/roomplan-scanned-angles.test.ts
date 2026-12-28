import { expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { detectRooms } from '$lib/utils/roomDetection';
import { importRoomPlan, roomPlanImportOptions, DEFAULT_ROOMPLAN_OPTIONS } from '$lib/utils/roomplanImport';
import { joinWallEnds, MAX_OBLIQUE_TURN } from '$lib/utils/roomplanStraighten';
import { scannedCapture, scannedRoom, scannedWall } from './fixtures/scannedRoom';

// A raw RoomPlan capture keeps the angles it was scanned at (the angle part of issue #203). Every
// capture here is synthetic, built by tests/fixtures/scannedRoom.ts.

const heading = (wall: Wall) => Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x) * 180 / Math.PI;
const length = (wall: Wall) => Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Interior angle where each wall meets the next one round a closed room. */
const cornerAngles = (walls: Wall[]) => walls.map((wall, i) => {
  const turn = heading(walls[(i + 1) % walls.length]) - heading(wall);
  return 180 - (((turn % 360) + 360) % 360);
});
const offAxis = (wall: Wall) => { const h = ((heading(wall) % 90) + 90) % 90; return Math.min(h, 90 - h); };
const coordinates = (walls: Wall[]) => walls.map(w => [w.start.x, w.start.y, w.end.x, w.end.y]);

// Five walls, first one heading 20°, each stopping short of or overshooting its corners by a few
// centimetres as a scan does.
const CORNERS = [100, 120, 135, 92.5, 92.5];
const pentagon = () => scannedRoom(20, CORNERS, [400, 300, 250], [4, -3, 5, 2, -4]);
const LEGACY = { straighten: true, orthogonal: false, mergeDistance: 15 };
/** The defaults without the turn onto the axes: the scan stays where it was captured. */
const KEEP = { ...DEFAULT_ROOMPLAN_OPTIONS, orthogonal: false };
const IN_PLACE = { ...KEEP, turnToAxes: false };
const SQUARED = { straighten: true, orthogonal: true, mergeDistance: 15 };
// What "Enforce orthogonal" made of the pentagon before the default changed: every wall on an axis,
// corners no longer meeting.
const SQUARED_PENTAGON = [[-84, 60, 308, 60], [334, 62, 334, 365], [353, 440, 165, 440], [159, 502, -116, 502], [-103, 490, -103, 51]];

it('a raw capture with a wall at an angle keeps its angles by default; an all-square one is squared as before', () => {
  expect(DEFAULT_ROOMPLAN_OPTIONS).toEqual({ straighten: true, orthogonal: true, angleTolerance: 2.5, mergeDistance: 15, cornerJoin: 'intersection', turnToAxes: true });
  expect(roomPlanImportOptions(scannedCapture(pentagon().walls))).toEqual(KEEP);
  expect(roomPlanImportOptions(scannedCapture(scannedRoom(0, [90, 90, 90, 90], [400, 300]).walls))).toEqual(DEFAULT_ROOMPLAN_OPTIONS);
  // However the phone was held, and with the few degrees a scan is off by.
  expect(roomPlanImportOptions(scannedCapture(scannedRoom(42.74, [90, 90, 90, 90], [400, 300]).walls)).orthogonal).toBe(true);
  expect(roomPlanImportOptions(scannedCapture(scannedRoom(42.74, [93, 88, 91, 88], [400, 300]).walls)).orthogonal).toBe(true);
  expect(roomPlanImportOptions(scannedCapture(scannedRoom(42.74, [90, 90, 135, 135, 90], [500, 300, 350]).walls)).orthogonal).toBe(false);
  // A wall under 25 cm does not decide it.
  const stub = scannedWall('stub', [0, 0], [14, 14]);
  expect(roomPlanImportOptions(scannedCapture([...scannedRoom(0, [90, 90, 90, 90], [400, 300]).walls, stub])).orthogonal).toBe(true);
});

it('keeps the scanned corner angles of a five-wall room and closes its corners', () => {
  const room = pentagon();
  const walls = importRoomPlan(scannedCapture(room.walls), IN_PLACE).walls;
  expect(walls.map(w => w.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
  cornerAngles(walls).forEach((angle, i) => expect(Math.abs(angle - CORNERS[i])).toBeLessThan(0.2));
  walls.forEach((wall, i) => {
    expect(gap(wall.end, walls[(i + 1) % 5].start)).toBeLessThan(1e-6);
    // Each corner is where the two scanned wall lines cross, so the walls get their full length back.
    expect(gap(wall.start, { x: room.corners[i][0], y: room.corners[i][1] })).toBeLessThan(1e-6);
    expect(length(wall)).toBeCloseTo(room.lengths[i], 6);
  });
  expect(detectRooms(walls)).toHaveLength(1);
});

it('snaps a wall 2° off an axis and keeps the angle of a wall 4° off', () => {
  const tilted = (id: string, y: number, degrees: number) =>
    scannedWall(id, [0, y], [300 * Math.cos(degrees * Math.PI / 180), y + 300 * Math.sin(degrees * Math.PI / 180)]);
  const capture = () => scannedCapture([tilted('two', 0, 2), tilted('four', 500, 4), tilted('steep', 1000, 92), tilted('back', 1500, 176)]);
  const walls = importRoomPlan(capture(), IN_PLACE).walls;
  expect(walls.map(heading)).toEqual([0, expect.closeTo(4, 9), 90, expect.closeTo(176, 9)]);
  for (const wall of walls) expect(length(wall)).toBeCloseTo(300, 0);
  // By default the scan is first turned onto the middle of the three walls that are nearly square to each other
  // (2°, 4° and 92°, a turn of 2.67°): those snap, and the wall at 176° is then 6.67° off and keeps that.
  const turned = importRoomPlan(capture(), KEEP).walls;
  expect(turned.map(heading)).toEqual([0, 0, 90, expect.closeTo(173.3333, 3)]);
  // A scan whose main walls are already within the snap tolerance of the axes is not turned at all.
  const near = () => scannedCapture([tilted('a', 0, 1.5), tilted('b', 500, 91.5), tilted('c', 1000, 30)]);
  expect(importRoomPlan(near()).walls.map(heading)).toEqual(importRoomPlan(near(), IN_PLACE).walls.map(heading));
});

// A square-cornered room with one corner cut off at 45°, scanned with the phone 42.74° off the room's walls.
const CUT_CORNER = [90, 90, 135, 135, 90];
const cutCornerRoom = (scanHeading: number) => scannedRoom(scanHeading, CUT_CORNER, [500, 300, 350], [3, -2, 4, 2, -3]);

it('turns a scan taken off the room\'s axes so its square walls lie on them, and keeps the cut corner', () => {
  const walls = importRoomPlan(scannedCapture(cutCornerRoom(42.74).walls)).walls;
  expect(walls).toHaveLength(5);
  expect(walls.map(offAxis).map(a => +a.toFixed(6)).sort((a, b) => a - b)).toEqual([0, 0, 0, 0, 45]);
  cornerAngles(walls).forEach((angle, i) => expect(Math.abs(angle - CUT_CORNER[i])).toBeLessThan(0.2));
  walls.forEach((wall, i) => expect(gap(wall.end, walls[(i + 1) % 5].start)).toBeLessThan(1e-6));
  expect(detectRooms(walls)).toHaveLength(1);
  // The same room scanned square to its walls gives the same wall lengths: the turn is rigid.
  const square = importRoomPlan(scannedCapture(cutCornerRoom(0).walls)).walls;
  walls.forEach((wall, i) => expect(Math.abs(length(wall) - length(square[i]))).toBeLessThan(1.5));
});

it('a rectangle scanned 42.74° off imports square when its angles are kept, too', () => {
  const walls = importRoomPlan(scannedCapture(scannedRoom(42.74, [90, 90, 90, 90], [400, 300]).walls), KEEP).walls;
  for (const wall of walls) expect(offAxis(wall)).toBeCloseTo(0, 9);
  expect(detectRooms(walls)).toMatchObject([{ area: 12 }]);
  const inPlace = importRoomPlan(scannedCapture(scannedRoom(42.74, [90, 90, 90, 90], [400, 300]).walls), IN_PLACE).walls;
  expect(offAxis(inPlace[0])).toBeCloseTo(42.74, 1);
});

it('furniture turns with the scan', () => {
  const room = scannedRoom(30, [90, 90, 90, 90], [400, 300]);
  const chair = { identifier: 'chair', category: { chair: {} }, parentIdentifier: null, story: 0, dimensions: [0.5, 0.9, 0.5],
    transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0.45, 1, 1] };
  const kept = importRoomPlan(scannedCapture(room.walls, { objects: [chair] }), IN_PLACE);
  const turned = importRoomPlan(scannedCapture(room.walls, { objects: [chair] }), KEEP);
  expect(kept.furniture).toHaveLength(1);
  expect(((turned.furniture[0].rotation - kept.furniture[0].rotation) % 360 + 360) % 360).toBeCloseTo(330, 6);
  // Its distance from the room's first corner is unchanged.
  const fromCorner = (floor: typeof kept) => gap(floor.furniture[0].position, floor.walls[0].start);
  expect(fromCorner(turned)).toBeCloseTo(fromCorner(kept), 0);
});

it('joins a short diagonal wall to its neighbours without turning it', () => {
  // A 50 cm chamfer across the corner of a room, its wall ends a few centimetres short of their corners. Averaging
  // the two ends of a corner would turn the chamfer by several degrees.
  const scan = scannedCapture([
    scannedWall('north', [6, 0], [357, 0]), scannedWall('chamfer', [369.243, 4.243], [395.757, 30.757]),
    scannedWall('east', [400, 36], [400, 294]), scannedWall('south', [394, 300], [6, 300]), scannedWall('west', [0, 294], [0, 6]),
  ]);
  const walls = importRoomPlan(scan).walls;
  expect(heading(walls[1])).toBeCloseTo(45, 6);
  expect(walls.map(offAxis)).toEqual([0, expect.closeTo(45, 6), 0, 0, 0]);
  walls.forEach((wall, i) => expect(gap(wall.end, walls[(i + 1) % 5].start)).toBeLessThan(1e-6));
  expect(gap(walls[1].start, { x: 365, y: 0 })).toBeLessThan(1e-2);
  expect(gap(walls[1].end, { x: 400, y: 35 })).toBeLessThan(1e-2);
  // The same capture with the options older files send still gets the averaged corners.
  const before = importRoomPlan(scan, LEGACY).walls;
  expect(Math.abs(heading(before[1]) - 45)).toBeGreaterThan(MAX_OBLIQUE_TURN);
});

it('leaves a corner open when closing it would turn an oblique wall by more than 1°', () => {
  // Two 80 cm walls heading 30°, end to end, the second one shifted sideways; their lines never cross.
  const pair = (shift: number): Wall[] => {
    const [c, s] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    const wall = (id: string, x: number, y: number) => ({ id, start: { x, y }, end: { x: x + 80 * c, y: y + 80 * s },
      thickness: 15, height: 250, color: '#444444' }) as Wall;
    return [wall('a', 0, 0), wall('b', 83 * c - shift * s, 83 * s + shift * c)];
  };
  const far = pair(6);
  joinWallEnds(far, 15);
  expect(far.map(heading)).toEqual([expect.closeTo(30, 9), expect.closeTo(30, 9)]);
  expect(gap(far[0].end, far[1].start)).toBeCloseTo(Math.hypot(3, 6), 6);

  const near = pair(1);
  joinWallEnds(near, 15);
  expect(gap(near[0].end, near[1].start)).toBe(0);
  for (const wall of near) expect(Math.abs(heading(wall) - 30)).toBeLessThan(MAX_OBLIQUE_TURN);
});

it('still squares the room when Enforce orthogonal is chosen', () => {
  const scan = scannedCapture(pentagon().walls);
  // The dialog sends the capture's defaults with the checkbox value on top.
  for (const options of [{ ...DEFAULT_ROOMPLAN_OPTIONS, orthogonal: true }, SQUARED]) {
    const walls = importRoomPlan(scan, options).walls;
    expect(walls.map(offAxis)).toEqual([0, 0, 0, 0, 0]);
    expect(coordinates(walls)).toEqual(SQUARED_PENTAGON);
  }
});

it('a file that carries its own import options gets exactly those', () => {
  const squared = scannedCapture(pentagon().walls, { openplanImportOptions: { straighten: true, orthogonal: true } });
  expect(roomPlanImportOptions(squared)).toEqual(SQUARED);
  expect(coordinates(importRoomPlan(squared).walls)).toEqual(SQUARED_PENTAGON);

  // Straighten without orthogonal keeps its 5° tolerance and averaged corners.
  const straightened = scannedCapture(pentagon().walls, { openplanImportOptions: { straighten: true, orthogonal: false } });
  expect(roomPlanImportOptions(straightened)).toEqual(LEGACY);
  expect(coordinates(importRoomPlan(straightened).walls))
    .toEqual([[3, -1, 374, 135], [374, 135, 321, 435], [321, 435, 90, 516], [90, 516, -165, 401], [-165, 401, 3, -1]]);
  const fourOff = scannedCapture([scannedWall('four', [0, 0], [300 * Math.cos(Math.PI / 45), 300 * Math.sin(Math.PI / 45)])],
    { openplanImportOptions: { straighten: true, orthogonal: false } });
  expect(heading(importRoomPlan(fourOff).walls[0])).toBe(0);

  const untouched = scannedCapture(pentagon().walls, { openplanImportOptions: { straighten: false, orthogonal: false } });
  expect(roomPlanImportOptions(untouched)).toEqual({ straighten: false, orthogonal: false, mergeDistance: 0 });
  const prepared = scannedCapture(pentagon().walls, { openplanPrepared: true });
  expect(roomPlanImportOptions(prepared)).toEqual({ straighten: false, orthogonal: false, mergeDistance: 0 });
  // Neither closes the scan's open corners: wall 0 still starts 4 cm along its own line.
  for (const file of [untouched, prepared]) {
    const first = importRoomPlan(file).walls[0];
    expect(gap(first.start, { x: 4 * Math.cos(Math.PI / 9), y: 4 * Math.sin(Math.PI / 9) })).toBeLessThan(1e-9);
  }
});

it('an axis-aligned rectangle imports as before, with whole-centimetre corners', () => {
  const exact = scannedRoom(0, [90, 90, 90, 90], [400, 300]);
  const open = scannedRoom(0, [90, 90, 90, 90], [400, 300], [4, -3, 5, 2]);
  const expected = [[0, 0, 400, 0], [400, 0, 400, 300], [400, 300, 0, 300], [0, 300, 0, 0]];
  for (const room of [exact, open]) {
    for (const options of [undefined, SQUARED]) {
      const walls = importRoomPlan(scannedCapture(room.walls), options).walls;
      expect(coordinates(walls).map(c => c.map(v => v + 0))).toEqual(expected);
      expect(detectRooms(walls)).toMatchObject([{ area: 12 }]);
    }
  }
});
