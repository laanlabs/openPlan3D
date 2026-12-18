import { expect, it } from 'vitest';
import { auxiliaryAt, findRoomAt, findRoomLabelAt, findWallAt, hitTestAnnotation, hitTestMeasurement } from '$lib/utils/editor2d/hitTest';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

const floor = () => {
  const plan = roomProject().floors[0];
  plan.measurements = [{ id: 'm1', x1: 50, y1: 150, x2: 350, y2: 150 }];
  plan.annotations = [{ id: 'd1', x1: 50, y1: 150, x2: 350, y2: 150, offset: 0 }];
  return plan;
};

it('tests against the floor and the zoom the editor has at that moment', () => {
  const ed = fakeEditor();
  expect(findWallAt(ed, { x: 200, y: 0 })).toBeNull(); // no floor yet
  ed.currentFloor = floor();
  expect(findWallAt(ed, { x: 200, y: 0 })?.id).toBe('a-0');
  // The reach is 15 screen pixels from the wall's face (7.5 cm from its centre line): 20 cm from
  // the centre line is a hit at zoom 1 and a miss at zoom 2.
  expect(findWallAt(ed, { x: 200, y: 20 })?.id).toBe('a-0');
  ed.zoom = 2;
  expect(findWallAt(ed, { x: 200, y: 20 })).toBeNull();
});

it('does not find a measurement or dimension whose layer is hidden', () => {
  const ed = fakeEditor({ currentFloor: floor() });
  expect(hitTestMeasurement(ed, { x: 200, y: 150 }, ed.currentFloor!)).toBe('m1');
  expect(hitTestAnnotation(ed, { x: 200, y: 150 }, ed.currentFloor!)).toBe('d1');
  ed.layerVis = { ...ed.layerVis, measurements: false, annotations: false };
  expect(hitTestMeasurement(ed, { x: 200, y: 150 }, ed.currentFloor!)).toBeNull();
  expect(hitTestAnnotation(ed, { x: 200, y: 150 }, ed.currentFloor!)).toBeNull();
});

it('picks a measurement before a dimension lying on it, as a click does', () => {
  const ed = fakeEditor({ currentFloor: floor(), ctx: { measureText: () => ({ width: 0 }), save() {}, restore() {} } as unknown as CanvasRenderingContext2D });
  expect(auxiliaryAt(ed, { x: 200, y: 150 })).toEqual({ kind: 'measurement', id: 'm1' });
  ed.layerVis = { ...ed.layerVis, measurements: false };
  expect(auxiliaryAt(ed, { x: 200, y: 150 })).toEqual({ kind: 'annotation', id: 'd1' });
  expect(auxiliaryAt(ed, { x: 200, y: 40 })).toBeNull();
});

it('finds the room under a point, and its label only while room labels are shown', () => {
  const plan = floor();
  const geometry = resolveRoomGeometry(plan, []);
  const ed = fakeEditor({ currentFloor: plan, detectedRooms: geometry.map(item => item.room), roomPolygons: new Map(geometry.map(({ room, polygon }) => [room.id, polygon])) });
  expect(ed.detectedRooms).toHaveLength(1);
  expect(findRoomAt(ed, { x: 200, y: 150 })?.id).toBe(ed.detectedRooms[0].id);
  expect(findRoomAt(ed, { x: 900, y: 150 })).toBeNull();
  expect(findRoomLabelAt(ed, { x: 200, y: 150 })?.id).toBe(ed.detectedRooms[0].id);
  ed.showRoomLabels = false;
  expect(findRoomLabelAt(ed, { x: 200, y: 150 })).toBeNull();
});
