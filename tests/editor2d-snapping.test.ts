import { expect, it } from 'vitest';
import { applyTypedWallLength, closingWallOverlaps, findConnectedEndpoints, magneticSnap, snapWallEndPoint, typedWallLengthCm } from '$lib/utils/editor2d/snapping';
import { wallPointAt, wallTangentAt } from '$lib/utils/editor2d/wallPoints';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

const floor = () => roomProject().floors[0]; // a 400 x 300 room, corners at (0,0) (400,0) (400,300) (0,300)

it('pulls a point to a wall end within 15 screen pixels, then to a wall line, else to the grid', () => {
  const ed = fakeEditor({ currentFloor: floor() });
  expect(magneticSnap(ed, { x: 409, y: 8 })).toEqual({ x: 400, y: 0, snappedToEndpoint: true });
  expect(magneticSnap(ed, { x: 190, y: 20 })).toEqual({ x: 190, y: 0, snappedToWall: true, snappedWallId: 'a-0' });
  expect(magneticSnap(ed, { x: 190, y: 138 })).toEqual({ x: 200, y: 150 }); // the 25 cm grid
  // Zoomed in, the same 15 pixels are fewer centimetres.
  ed.zoom = 4;
  expect(magneticSnap(ed, { x: 409, y: 8 })).toEqual({ x: 400, y: 0 });
});

it('leaves the magnet off with Snap to Grid off, and after a fine step of the keyboard cursor', () => {
  const ed = fakeEditor({ currentFloor: floor(), currentSnapEnabled: false });
  expect(magneticSnap(ed, { x: 409, y: 8 })).toEqual({ x: 409, y: 8 });
  ed.currentSnapEnabled = true;
  ed.keyCursorOn = true;
  ed.keyCursorExact = true;
  expect(magneticSnap(ed, { x: 409, y: 8 })).toEqual({ x: 409, y: 8 });
});

it('holds a wall being drawn to the 45° rays: near one always, on the nearest one with Shift', () => {
  const ed = fakeEditor({ currentFloor: { ...floor(), walls: [] }, wallStart: { x: 0, y: 0 }, currentGridSize: 1 });
  const near = snapWallEndPoint(ed, { x: 200, y: 10 }); // 3° off the axis
  expect(near.x).toBeCloseTo(Math.hypot(200, 10));
  expect(near.y).toBeCloseTo(0);
  expect(snapWallEndPoint(ed, { x: 200, y: 60 })).toEqual({ x: 200, y: 60 }); // 17° off: left alone
  ed.shiftDown = true;
  const forced = snapWallEndPoint(ed, { x: 200, y: 60 });
  expect(forced.y).toBeCloseTo(0);
  // With the keyboard cursor showing, Shift is its large step, not a strict angle.
  ed.keyCursorOn = true;
  expect(snapWallEndPoint(ed, { x: 200, y: 60 })).toEqual({ x: 200, y: 60 });
});

it('reads the typed wall length in the plan units and lays the wall along the pointer direction', () => {
  const ed = fakeEditor({ currentFloor: { ...floor(), walls: [] }, wallStart: { x: 100, y: 100 } });
  expect(typedWallLengthCm(ed)).toBeNull();
  ed.typedWallLength = '2,5';
  expect(typedWallLengthCm(ed)).toBe(2.5);
  ed.typedWallLength = '250';
  expect(applyTypedWallLength(ed, { x: 100, y: 130 })).toEqual({ x: 100, y: 350 });
  ed.dimSettings = { ...ed.dimSettings, units: 'imperial' };
  expect(typedWallLengthCm(ed)).toBeCloseTo(635); // inches
  ed.typedWallLength = '0';
  expect(typedWallLengthCm(ed)).toBeNull();
  expect(applyTypedWallLength(ed, { x: 100, y: 130 })).toEqual({ x: 100, y: 130 });
});

it('refuses a closing wall that would lie on an existing one', () => {
  const ed = fakeEditor({ currentFloor: floor() });
  expect(closingWallOverlaps(ed, { x: 400, y: 0 }, { x: 0, y: 0 })).toBe(true); // back along the top wall
  expect(closingWallOverlaps(ed, { x: 400, y: 0 }, { x: 0, y: 300 })).toBe(false); // a diagonal
  expect(closingWallOverlaps(ed, { x: 5, y: 5 }, { x: 5, y: 5 })).toBe(true); // no length
});

it('finds the wall ends that share a corner, except those of locked walls', () => {
  const plan = floor();
  const ed = fakeEditor({ currentFloor: plan });
  expect(findConnectedEndpoints(ed, { x: 0, y: 0 }, 'a-0')).toEqual([{ wallId: 'a-3', endpoint: 'end' }]);
  plan.walls[3].locked = true;
  expect(findConnectedEndpoints(ed, { x: 0, y: 0 }, 'a-0')).toEqual([]);
});

it('gives points and tangents along straight and curved walls', () => {
  const [top] = floor().walls;
  expect(wallPointAt(top, 0.25)).toEqual({ x: 100, y: 0 });
  expect(wallTangentAt(top, 0.25)).toEqual({ x: 1, y: 0 });
  const curved = { ...top, curvePoint: { x: 200, y: -100 } };
  expect(wallPointAt(curved, 0.5)).toEqual({ x: 200, y: -50 });
  expect(wallTangentAt(curved, 0.5)).toEqual({ x: 1, y: 0 });
});
