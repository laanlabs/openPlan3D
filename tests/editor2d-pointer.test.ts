import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, loadProject, placingRotation } from '$lib/stores/project';
import { rulerLabel } from '$lib/utils/editor2d/drawRulers';
import { keyCursorPoint, keyCursorTool, keyCursorView } from '$lib/utils/editor2d/keyCursor';
import { isRepeatWallPress, onWheel, placeMeasurementPoint, sameSelectionPress } from '$lib/utils/editor2d/pointer';
import { pointerWorld } from '$lib/utils/editor2d/pointerMove';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

const canvas = { getBoundingClientRect: () => ({ left: 10, top: 20 }) } as unknown as HTMLCanvasElement;
const mouse = (init: Partial<MouseEvent & WheelEvent>) => ({ clientX: 0, clientY: 0, detail: 1, preventDefault() {}, ...init }) as MouseEvent & WheelEvent;
const floor = () => get(currentProject)!.floors[0];

beforeEach(() => { loadProject(roomProject()); placingRotation.set(0); });

it('reads the pointer in plan coordinates, or the keyboard cursor while a key press runs the pointer code', () => {
  const ed = fakeEditor({ canvas, keyPoint: null });
  expect(pointerWorld(ed, mouse({ clientX: 510, clientY: 370 }))).toEqual({ x: 100, y: 50 });
  ed.keyPoint = { x: 7, y: 9 };
  expect(pointerWorld(ed, mouse({ clientX: 510, clientY: 370 }))).toEqual({ x: 7, y: 9 });
});

it('takes the second press of a double-click or double-tap as the end of a wall chain, not a new point', () => {
  const ed = fakeEditor({ lastWallPress: null });
  expect(isRepeatWallPress(ed, mouse({ clientX: 100, clientY: 100, detail: 1 }))).toBe(false);
  expect(isRepeatWallPress(ed, mouse({ clientX: 100, clientY: 100, detail: 2 }))).toBe(true);
  // A press made from a touch carries no click count: the double-tap window decides.
  const tapped = fakeEditor({ lastWallPress: null });
  expect(isRepeatWallPress(tapped, mouse({ clientX: 100, clientY: 100, detail: 0 }))).toBe(false);
  expect(isRepeatWallPress(tapped, mouse({ clientX: 110, clientY: 100, detail: 0 }))).toBe(true);
  expect(isRepeatWallPress(tapped, mouse({ clientX: 300, clientY: 100, detail: 0 }))).toBe(false);
});

it('knows a press at the place of the last selection press, on the same floor, with the Select tool', () => {
  const ed = fakeEditor({ currentTool: 'select', currentFloor: floor(), selectionPress: { floorId: floor().id, x: 100, y: 100, world: { x: 0, y: 0 } } });
  expect(sameSelectionPress(ed, mouse({ clientX: 105, clientY: 104 }))).toBe(true);
  expect(sameSelectionPress(ed, mouse({ clientX: 120, clientY: 100 }))).toBe(false);
  ed.currentTool = 'wall';
  expect(sameSelectionPress(ed, mouse({ clientX: 105, clientY: 104 }))).toBe(false);
});

it('measures from the first point to the second and keeps the measurement on the floor', () => {
  const ed = fakeEditor({ measureStart: null, measureEnd: null });
  placeMeasurementPoint(ed, { x: 0, y: 0 });
  expect(ed.measureStart).toEqual({ x: 0, y: 0 });
  expect(floor().measurements ?? []).toEqual([]);
  placeMeasurementPoint(ed, { x: 300, y: 400 });
  expect(ed.measureStart).toBeNull();
  expect(floor().measurements!.map(({ x1, y1, x2, y2 }) => [x1, y1, x2, y2])).toEqual([[0, 0, 300, 400]]);
  // A second point on the first one measures nothing.
  placeMeasurementPoint(ed, { x: 5, y: 5 });
  placeMeasurementPoint(ed, { x: 5, y: 5 });
  expect(floor().measurements).toHaveLength(1);
});

it('zooms about the pointer with the wheel, pans with a sideways gesture, and turns furniture about to be placed', () => {
  const ed = fakeEditor({ canvas, minimumZoom: 0.1, currentPlacingId: null });
  const under = () => ed.screenToWorld(600, 400);
  const before = under();
  onWheel(ed, mouse({ clientX: 610, clientY: 420, deltaY: -100, deltaX: 0, ctrlKey: false }));
  expect(ed.zoom).toBeCloseTo(1.1);
  expect(under().x).toBeCloseTo(before.x);
  expect(under().y).toBeCloseTo(before.y);
  onWheel(ed, mouse({ clientX: 610, clientY: 420, deltaY: 100, deltaX: 0, ctrlKey: true })); // a trackpad pinch
  expect(ed.zoom).toBeCloseTo(1.1 * 0.95);
  const cam = { x: ed.camX, y: ed.camY };
  onWheel(ed, mouse({ clientX: 610, clientY: 420, deltaY: 22, deltaX: 11, ctrlKey: false }));
  expect(ed.camX).toBeCloseTo(cam.x + 11 / ed.zoom);
  expect(ed.camY).toBeCloseTo(cam.y + 22 / ed.zoom);

  const zoom = ed.zoom;
  ed.currentPlacingId = 'sofa';
  onWheel(ed, mouse({ clientX: 610, clientY: 420, deltaY: 100, deltaX: 0, ctrlKey: false }));
  expect(get(placingRotation)).toBe(15);
  expect(ed.zoom).toBe(zoom);
});

it('gives the keyboard cursor to the drawing and placing tools only, snapped as a click there would be', () => {
  const tool = { elevationOpen: false, isCalibrating: false, pickingElevation: false, joinMode: null, currentPlacingId: null, currentEntourageDefId: null, isPlacingStair: false, isPlacingColumn: false };
  const ed = fakeEditor({ ...tool, currentFloor: floor(), currentTool: 'wall', keyCursorAt: { x: 396, y: 4 }, keyCursorSpot: null, annotating: false, measuring: false });
  expect(keyCursorTool(ed)).toBe(true);
  expect(keyCursorPoint(ed)).toEqual({ point: { x: 400, y: 0 }, on: 'corner' });
  ed.keyCursorAt = { x: 190, y: 138 };
  expect(keyCursorPoint(ed)).toEqual({ point: { x: 200, y: 150 }, on: undefined });
  ed.currentTool = 'select';
  expect(keyCursorTool(ed)).toBe(false);
  ed.isPlacingColumn = true;
  expect(keyCursorTool(ed)).toBe(true);
  ed.panMode = true;
  expect(keyCursorTool(ed)).toBe(false);
  // The measure tool takes the place as it is.
  ed.currentTool = 'measure';
  ed.measuring = true;
  expect(keyCursorPoint(ed)).toEqual({ point: { x: 190, y: 138 } });
});

it('keeps the keyboard cursor clear of the rulers while they are shown', () => {
  const ed = fakeEditor({ showRulers: true, visibleCanvasHeight: () => 500 });
  expect(keyCursorView(ed)).toEqual({ view: { camX: 0, camY: 0, zoom: 1, width: 800, height: 500 }, insets: { left: 56, top: 56, right: 32, bottom: 32 } });
  ed.showRulers = false;
  expect(keyCursorView(ed).insets).toEqual({ left: 32, top: 32, right: 32, bottom: 32 });
});

it('labels the rulers in metres or centimetres, feet or inches, by the tick spacing', () => {
  expect([rulerLabel(250, 100, false), rulerLabel(300, 100, false), rulerLabel(250, 50, false)]).toEqual(['2.5m', '3m', '250']);
  expect([rulerLabel(30.48 * 5, 30.48, true), rulerLabel(2.54 * 6, 2.54 * 6, true)]).toEqual(["5'", '6"']);
});
