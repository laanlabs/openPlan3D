import { get } from 'svelte/store';
import { beforeEach, expect, it } from 'vitest';
import { activeFloor, duplicateSelection, duplicateWall, loadProject, undo, updateWall } from '$lib/stores/project';
import { wallLength } from '$lib/utils/canvasRenderer';
import { roomProject } from './fixtures/project';
import { mockStorage } from './fixtures/indexeddb';

const floor = () => get(activeFloor)!;
const wall = (id: string) => floor().walls.find(w => w.id === id)!;

/** One wall from (0, 0) to (400, 0) whose curve point is at (200, 100): the case in issue #216. */
beforeEach(() => {
  mockStorage();
  const project = roomProject();
  project.floors[0].walls = [{ id: 'arc', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, curvePoint: { x: 200, y: 100 }, thickness: 15, height: 250, color: '#eeeeee' }];
  loadProject(project);
});

it('moves the curve point with the ends when a curved wall is duplicated', () => {
  const copy = wall(duplicateWall('arc')!);
  expect(copy).toMatchObject({ start: { x: 30, y: 30 }, end: { x: 430, y: 30 }, curvePoint: { x: 230, y: 130 } });
  expect(wallLength(copy)).toBeCloseTo(wallLength(wall('arc')), 6);
  expect(wall('arc')).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, curvePoint: { x: 200, y: 100 } });
});

it('gives the copy its own curve point, so bending the copy leaves the original alone', () => {
  const copyId = duplicateWall('arc')!;
  expect(wall(copyId).curvePoint).not.toBe(wall('arc').curvePoint);
  updateWall(copyId, { curvePoint: { x: 230, y: 200 } });
  expect(wall('arc').curvePoint).toEqual({ x: 200, y: 100 });
});

it('keeps a straight wall straight and is undone in one step', () => {
  updateWall('arc', { curvePoint: undefined });
  const copyId = duplicateWall('arc')!;
  expect(wall(copyId).curvePoint).toBeUndefined();
  undo();
  expect(floor().walls.map(w => w.id)).toEqual(['arc']);
});

it('gives the same wall shape as duplicating a selection', () => {
  const { start, end, curvePoint } = wall(duplicateWall('arc')!);
  const selection = wall(duplicateSelection(new Set(['arc']))[0]);
  expect({ start, end, curvePoint }).toEqual({ start: selection.start, end: selection.end, curvePoint: selection.curvePoint });
});
