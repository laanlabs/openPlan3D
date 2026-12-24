import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { createProjectFromRoomPlan, importRoomPlan, importRoomPlanFloors, roomPlanImportOptions, validateRoomPlan } from '$lib/utils/roomplanImport';
import { mergeRoomPlanFloors } from '$lib/utils/roomplanMerge';
import { readProject } from '$lib/utils/projectValidation';
import { projectPackageBytes, readProjectPackage } from '$lib/services/projectPackage';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import soft from './fixtures/soft-angles/soft-corners-100-120-135.json';
import tilted from './fixtures/soft-angles/tilted-wall-8deg.json';
import shape from './fixtures/soft-angles/polygonal-floor-l-shape.json';
import truth from './fixtures/soft-angles/truth.json';

function checkCorners(walls: Wall[]) {
  expect(walls).toHaveLength(5);
  walls.forEach(({ start, end }, i) => {
    const prev = walls[(i + walls.length - 1) % walls.length];
    expect(prev.end).toEqual(start);
    const a = Math.atan2(prev.start.y - start.y, prev.start.x - start.x);
    const b = Math.atan2(end.y - start.y, end.x - start.x);
    const angle = Math.acos(Math.cos(a - b)) * 180 / Math.PI;
    expect(Math.abs(angle - truth['soft-corners-100-120-135'].interiorAngles[i])).toBeLessThan(0.5);
  });
}

it('joins the five measured corners without squaring them', () => {
  expect(roomPlanImportOptions(soft)).toEqual({ straighten: true, orthogonal: false, angleTolerance: 2.5, mergeDistance: 15 });
  checkCorners(importRoomPlan(soft).walls);
});

function singleWall(degrees: number) {
  const wall = structuredClone(soft.walls[0]);
  wall.transform[0] = Math.cos(degrees * Math.PI / 180);
  wall.transform[2] = Math.sin(degrees * Math.PI / 180);
  return { walls: [wall] };
}

it('snaps 2 degrees, leaves 3 degrees alone and respects file options', () => {
  const two = singleWall(2);
  const snapped = importRoomPlan(two).walls[0];
  expect(snapped.start.y).toEqual(snapped.end.y);
  expect(importRoomPlan(singleWall(3)).walls[0].end.y).toBeGreaterThan(10);
  const openplanImportOptions = { straighten: true, orthogonal: false, angleTolerance: 1, mergeDistance: 0 };
  expect(importRoomPlan({ ...two, openplanImportOptions }).walls[0].end.y).toBeGreaterThan(7);
});

it('keeps prepared geometry untouched and still allows explicit squaring', () => {
  const prepared = { ...singleWall(2), openplanPrepared: true };
  expect(roomPlanImportOptions(prepared)).toEqual({ straighten: false, orthogonal: false, mergeDistance: 0 });
  expect(importRoomPlan(prepared).walls[0].end.y).toBeCloseTo(210 * Math.sin(Math.PI / 90));
  const { walls } = importRoomPlan({ ...soft, openplanImportOptions: { straighten: false, orthogonal: true } });
  expect(walls.length).toBeGreaterThan(0);
  for (const { start, end } of walls) expect(start.x === end.x || start.y === end.y).toBe(true);
});

it('records only the leaning wall without moving its footprint', () => {
  const walls = importRoomPlan(tilted).walls;
  const leaning = walls.filter(w => w.scanTilt);
  expect(leaning.map(w => w.id)).toEqual([truth['tilted-wall-8deg'].tiltedWallId]);
  expect(leaning[0].scanTilt?.tiltDeg).toBeCloseTo(8);
  expect(leaning[0].scanTilt?.rollDeg).toBeCloseTo(8);
  expect(leaning[0].scanTilt?.pitchDeg).toBeCloseTo(0);
  expect(leaning[0].start.x).toBeCloseTo(400);
  expect(leaning[0].end.x).toBeCloseTo(400);
});

it('keeps the L footprint and the local top profile in start-to-end order', () => {
  const floor = createProjectFromRoomPlan(shape, 'L').floors[0];
  const source = truth['polygonal-floor-l-shape'];
  expect(floor.scanFloorPolygons).toEqual([{ identifier: shape.floors[0].identifier,
    points: source.corners.map(([x,y]) => ({ x: x * 100, y: y * 100 })) }]);
  const wall = floor.walls.find(w => w.id === source.slopedTopWallId)!;
  expect(wall.start.x).toBeLessThan(wall.end.x);
  expect(wall.startHeight).toBeCloseTo(244);
  expect(wall.endHeight).toBeCloseTo(320);
  expect(wall.scanOutline).toEqual([{ x: -250, y: -122 }, { x: 250, y: -122 }, { x: 250, y: 198 }, { x: -250, y: 122 }]);
});

it('places each floor polygon only on its own storey', () => {
  const floors = importRoomPlanFloors({ ...shape, floors: [{ ...shape.floors[0], story: 1 }] });
  expect(floors[0].scanFloorPolygons).toBeUndefined();
  expect(floors[1].scanFloorPolygons).toHaveLength(1);
});

it('adds scans beside existing walls and preserves scan data through JSON and packages', () => {
  const base = createProjectFromRoomPlan(tilted, 'Scans');
  const { project } = mergeRoomPlanFloors(base, [importRoomPlan(soft), importRoomPlan(shape)]);
  const floor = project.floors[0];
  checkCorners(floor.walls.slice(4, 9));
  expect(floor.scanFloorPolygons?.at(-1)?.points[0]).toEqual(floor.walls[9].start);
  expect(floor.walls[9].start.x).toBeGreaterThan(400);
  const saved = readProject(JSON.parse(JSON.stringify(project)));
  const returned = readProjectPackage(projectPackageBytes(saved)).project.floors[0];
  expect(returned.scanFloorPolygons).toEqual(floor.scanFloorPolygons);
  expect(returned.walls[1].scanTilt).toEqual(floor.walls[1].scanTilt);
  expect(returned.walls[9].scanOutline).toEqual(floor.walls[9].scanOutline);
  validateRoomPlan(projectToPreparedRoomPlan(saved));
});

it('extends a short diagonal to the snapped line instead of bending it across a gap', () => {
  const horizontal = singleWall(0).walls[0];
  const diagonal = singleWall(45).walls[0];
  diagonal.identifier = 'diagonal';
  diagonal.dimensions[0] = Math.SQRT2;
  diagonal.transform[12] = 4.8;
  diagonal.transform[14] = 0.6;
  const [a, b] = importRoomPlan({ walls: [horizontal, diagonal] }).walls;
  expect(a.end).toEqual(b.start);
  expect(b.start.x).toBeCloseTo(420);
  expect(b.start.y).toBeCloseTo(0);
  expect(b.end.y - b.start.y).toBeCloseTo(b.end.x - b.start.x);
});

it('preserves the heading of the rotated rectangular sample', () => {
  const sample = JSON.parse(readFileSync('static/test-roomplan.json', 'utf8'));
  const floor = importRoomPlan(sample);
  expect(floor.walls).toHaveLength(4);
  for (const wall of floor.walls) {
    const { transform } = sample.walls.find((source: { identifier: string }) => source.identifier === wall.id);
    const heading = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x);
    expect(heading).toBeCloseTo(Math.atan2(transform[2], transform[0]), 5);
  }
});

it('retains a gable peak and associates heights with local X even when the wall runs west', () => {
  const wall = structuredClone(shape.walls[0]);
  wall.transform[0] = wall.transform[10] = -1;
  wall.polygonCorners.splice(3, 0, [0, 2.5, 0]);
  wall.polygonCorners.reverse();
  const [result] = importRoomPlan({ walls: [wall] }).walls;
  expect(result.start.x).toBeGreaterThan(result.end.x);
  expect(result.startHeight).toBeCloseTo(244);
  expect(result.endHeight).toBeCloseTo(320);
  expect(result.scanOutline).toContainEqual({ x: 0, y: 250 });
});
