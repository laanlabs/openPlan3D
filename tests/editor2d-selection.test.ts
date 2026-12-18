import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { loadProject, selectedElementId, selectedElementIds, selectedRoomId } from '$lib/stores/project';
import { clearAuxiliarySelection, pasteTarget, selectAllPlanElements, selectAuxiliary, startMultiSelectionDrag, toggleSelectionTarget } from '$lib/utils/editor2d/selection';
import { fakeEditor, type FakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

/** The floor of the test plan, with a note and a measurement on it. */
function floorWithNotes() {
  const project = roomProject();
  project.floors[0].textAnnotations = [{ id: 'note', x: 100, y: 100, text: 'Hall', fontSize: 16, color: '#1e293b', rotation: 0 }];
  project.floors[0].measurements = [{ id: 'measure', x1: 0, y1: 50, x2: 400, y2: 50 }];
  loadProject(project);
  return project.floors[0];
}

/** Like the component, which mirrors the selection stores in its own variables: the context reads them when asked. */
function followStores(ed: FakeEditor) {
  Object.defineProperties(ed, {
    currentSelectedId: { get: () => get(selectedElementId) },
    currentSelectedIds: { get: () => get(selectedElementIds) },
    currentSelectedRoomId: { get: () => get(selectedRoomId) },
  });
  return ed;
}

beforeEach(() => { selectedElementId.set(null); selectedElementIds.set(new Set()); selectedRoomId.set(null); });

it('adds to and takes from the selection with Shift, keeping one of the rest as the main element', () => {
  const ed = followStores(fakeEditor({ currentFloor: floorWithNotes() }));
  selectedElementId.set('a-0');
  toggleSelectionTarget(ed, 'a-1');
  expect([...get(selectedElementIds)]).toEqual(['a-0', 'a-1']);
  expect(get(selectedElementId)).toBe('a-1');
  // A measurement selected on its own joins the selection it is extended from.
  selectedElementIds.set(new Set());
  selectedElementId.set(null);
  ed.selectedMeasurementId = 'measure';
  toggleSelectionTarget(ed, 'a-2');
  expect([...get(selectedElementIds)]).toEqual(['measure', 'a-2']);
  expect(ed.selectedMeasurementId).toBeNull();
  toggleSelectionTarget(ed, 'a-2');
  expect(get(selectedElementIds).size).toBe(0); // one left: it is the single selection again
  expect(get(selectedElementId)).toBe('measure');
});

it('selects a measurement, dimension, note or guide on its own', () => {
  const ed = followStores(fakeEditor({ currentFloor: floorWithNotes(), selectedGuideId: 'guide' }));
  selectedElementIds.set(new Set(['a-0', 'a-1']));
  selectedRoomId.set('room');
  selectAuxiliary(ed, 'measurement', 'measure');
  expect([ed.selectedGuideId, ed.selectedMeasurementId, get(selectedElementId), get(selectedRoomId), get(selectedElementIds).size]).toEqual([null, 'measure', null, null, 0]);
  // A note is also the selected element, so that Properties shows it.
  selectAuxiliary(ed, 'text', 'note');
  expect([ed.selectedMeasurementId, ed.selectedTextAnnotationId, get(selectedElementId)]).toEqual([null, 'note', 'note']);
  clearAuxiliarySelection(ed);
  expect([ed.selectedGuideId, ed.selectedMeasurementId, ed.selectedAnnotationId, ed.selectedTextAnnotationId]).toEqual([null, null, null, null]);
});

it('selects everything on the floor except what a hidden layer holds', () => {
  const ed = followStores(fakeEditor({ currentFloor: floorWithNotes() }));
  selectAllPlanElements(ed);
  expect([...get(selectedElementIds)].sort()).toEqual(['a-0', 'a-1', 'a-2', 'a-3', 'measure', 'note']);
  ed.layerVis = { ...ed.layerVis, textAnnotations: false, measurements: false };
  selectAllPlanElements(ed);
  expect([...get(selectedElementIds)].sort()).toEqual(['a-0', 'a-1', 'a-2', 'a-3']);
});

it('starts dragging a multi-selection from inside its box, and only says why when a locked wall is in it', () => {
  const floor = floorWithNotes();
  const ed = fakeEditor({ currentFloor: floor, currentSelectedIds: new Set(['a-0', 'a-1']) });
  expect(startMultiSelectionDrag(ed, { x: 900, y: 900 })).toBe(false); // outside the box
  expect(ed.draggingMultiSelect).toBeNull();
  expect(startMultiSelectionDrag(ed, { x: 200, y: 100 })).toBe(true);
  expect(ed.draggingMultiSelect!.startMousePos).toEqual({ x: 200, y: 100 });
  expect([...ed.draggingMultiSelect!.origPositions.keys()]).toEqual(['a-0', 'a-1']);
  expect(ed.draggingMultiSelect!.origPositions.get('a-1')).toEqual({ start: { x: 400, y: 0 }, end: { x: 400, y: 300 }, curvePoint: undefined });

  floor.walls[0].locked = true;
  ed.draggingMultiSelect = null;
  expect(startMultiSelectionDrag(ed, { x: 200, y: 100 })).toBe(true);
  expect(ed.draggingMultiSelect).toBeNull();
  expect(ed.lockedPress).toBe('wallLock.blockedSelection');
});

it('pastes at the pointer only while it is over the plan', () => {
  const over = { parentElement: { matches: () => true } } as unknown as HTMLCanvasElement;
  const away = { parentElement: { matches: () => false } } as unknown as HTMLCanvasElement;
  const ed = fakeEditor({ currentFloor: floorWithNotes(), canvas: over, mousePos: { x: 120, y: 80 }, currentSelectedId: 'a-0' });
  expect(pasteTarget(ed)).toEqual({ wallId: 'a-0', pointer: { x: 120, y: 80 } });
  ed.canvas = away;
  expect(pasteTarget(ed)).toEqual({ wallId: 'a-0', pointer: null });
  expect(pasteTarget(ed, 'a-2', { x: 1, y: 2 })).toEqual({ wallId: 'a-2', pointer: { x: 1, y: 2 } });
});
