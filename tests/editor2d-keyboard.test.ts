import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { addFurniture, currentProject, loadProject, selectedElementId, selectedElementIds, selectedRoomId } from '$lib/stores/project';
import type { Editor2D } from '$lib/utils/editor2d/context';
import { nudgeWithKey, onKeyDown, onKeyUp } from '$lib/utils/editor2d/keyboard';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

// The plan has the focus: key events come from the canvas.
const canvas = { tagName: 'CANVAS', focused: 0, focus() { canvas.focused++; }, closest: () => null } as unknown as HTMLCanvasElement & { focused: number };
const floor = () => get(currentProject)!.floors[0];
function key(name: string, init: Partial<KeyboardEvent> = {}) {
  const event = {
    key: name, code: name === ' ' ? 'Space' : name, target: canvas, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
    defaultPrevented: false, preventDefault() { event.defaultPrevented = true; }, ...init,
  };
  return event as typeof event & KeyboardEvent;
}

/** The editor as it stands with a tool chosen and nothing in progress. */
const editor = (state: Partial<Editor2D> = {}) => fakeEditor({
  canvas, currentFloor: floor(), currentTool: 'select', elevationOpen: false, isCalibrating: false, pickingElevation: false, joinMode: null,
  currentPlacingId: null, currentEntourageDefId: null, isPlacingStair: false, isPlacingColumn: false,
  ctxMenuVisible: false, canvasGestureActive: false, editingTextAnnotationId: null, editingDimensionId: null, editingRoomId: null,
  wallSequenceFirst: null, measureStart: null, measureEnd: null, annotationStart: null, spaceDown: false, northSelected: false, nudgeBurst: 0,
  northPlacement: () => null,
  ...state,
});

beforeEach(() => { loadProject(roomProject()); selectedElementId.set(null); selectedElementIds.set(new Set()); selectedRoomId.set(null); });

it('takes typed digits as the length of the wall being drawn and places it on Enter, going on from its end', () => {
  const ed = editor({ currentTool: 'wall', wallStart: { x: 0, y: 500 }, wallSequenceFirst: { x: 0, y: 500 }, mousePos: { x: 80, y: 500 } });
  for (const digit of ['2', '5', '0', '9']) expect(onKeyDown(ed, key(digit))).toBeUndefined();
  expect(ed.typedWallLength).toBe('2509');
  const back = key('Backspace');
  onKeyDown(ed, back);
  expect([ed.typedWallLength, back.defaultPrevented]).toEqual(['250', true]);
  onKeyDown(ed, key('Enter'));
  const added = floor().walls.at(-1)!;
  expect([added.start, added.end]).toEqual([{ x: 0, y: 500 }, { x: 250, y: 500 }]);
  expect([ed.wallStart, ed.typedWallLength]).toEqual([{ x: 250, y: 500 }, '']);
  // With another tool the digits are not a length.
  const select = editor();
  onKeyDown(select, key('2'));
  expect(select.typedWallLength).toBe('');
});

it('holds Space for panning and Shift for its modifiers, and lets go of both', () => {
  const ed = editor();
  const space = key(' ', { shiftKey: true });
  onKeyDown(ed, space);
  expect([ed.spaceDown, ed.shiftDown, space.defaultPrevented]).toEqual([true, true, true]);
  onKeyUp(ed, key(' '));
  expect([ed.spaceDown, ed.shiftDown]).toEqual([false, false]);
});

it('brings the focus to the plan with F6, and leaves keys typed in a field alone', () => {
  const ed = editor({ currentTool: 'wall', wallStart: { x: 0, y: 0 } });
  const before = canvas.focused;
  onKeyDown(ed, key('F6', { target: { tagName: 'INPUT' } as unknown as EventTarget }));
  expect(canvas.focused).toBe(before + 1);
  onKeyDown(ed, key('7', { target: { tagName: 'INPUT' } as unknown as EventTarget }));
  expect(ed.typedWallLength).toBe('');
});

it('deletes the measurement selected on its own, and selects or deselects everything', () => {
  const project = roomProject();
  project.floors[0].measurements = [{ id: 'measure', x1: 0, y1: 50, x2: 400, y2: 50 }];
  loadProject(project);
  const ed = editor({ selectedMeasurementId: 'measure' });
  const del = key('Delete');
  onKeyDown(ed, del);
  expect([floor().measurements, ed.selectedMeasurementId, del.defaultPrevented]).toEqual([[], null, true]);

  onKeyDown(ed, key('a', { ctrlKey: true }));
  expect(get(selectedElementIds).size).toBe(4);
  onKeyDown(ed, key('d', { metaKey: true }));
  expect([get(selectedElementIds).size, get(selectedElementId)]).toEqual([0, null]);
});

it('nudges the selection by one step per arrow key, and not while something is being drawn', () => {
  const sofa = addFurniture('sofa', { x: 100, y: 100 });
  const ed = editor({ currentFloor: floor(), currentSelectedId: sofa });
  const right = key('ArrowRight');
  expect(nudgeWithKey(ed, 'ArrowRight', right)).toBe(true);
  expect(right.defaultPrevented).toBe(true);
  expect(floor().furniture[0].position).toEqual({ x: 101, y: 100 });
  expect(nudgeWithKey(ed, 'ArrowUp', key('ArrowUp', { shiftKey: true }))).toBe(true);
  expect(floor().furniture[0].position).toEqual({ x: 101, y: 90 });
  expect(ed.nudgeBurst).toBe(2);
  // A held key repeats within the same Undo step.
  nudgeWithKey(ed, 'ArrowUp', key('ArrowUp', { repeat: true }));
  expect(ed.nudgeBurst).toBe(2);

  ed.wallStart = { x: 0, y: 0 };
  expect(nudgeWithKey(ed, 'ArrowRight', key('ArrowRight'))).toBe(false);
  ed.wallStart = null;
  ed.currentSelectedId = null;
  expect(nudgeWithKey(ed, 'ArrowRight', key('ArrowRight'))).toBe(false); // nothing selected
});
