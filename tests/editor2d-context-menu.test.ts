import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, doorJoinMode, loadProject, selectedElementId, selectedElementIds, selectedRoomId, selectedTool } from '$lib/stores/project';
import type { Editor2D } from '$lib/utils/editor2d/context';
import { handleContextMenuAction, onContextMenu, openKeyboardContextMenu } from '$lib/utils/editor2d/contextMenu';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';

// The canvas fills an 800 x 600 page; the view is centred on the plan's origin at zoom 1.
const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), isConnected: true } as unknown as HTMLCanvasElement;
const floor = () => get(currentProject)!.floors[0];
const rightClick = (clientX: number, clientY: number) => {
  const event = { clientX, clientY, prevented: false, preventDefault() { event.prevented = true; } };
  return event as typeof event & MouseEvent;
};

function editor(state: Partial<Editor2D> = {}) {
  const geometry = resolveRoomGeometry(floor(), []);
  const ed = fakeEditor({
    canvas, ctx: {} as CanvasRenderingContext2D, currentFloor: floor(), measuring: false,
    detectedRooms: geometry.map(item => item.room), roomPolygons: new Map(geometry.map(({ room, polygon }) => [room.id, polygon])),
    ctxMenuVisible: false, ctxMenuTargetType: null, ctxMenuTargetId: null, ctxMenuWall: null, ctxMenuFurniture: null, ctxMenuRoom: null, ctxMenuPoint: null,
    selectedDimension: () => null,
    ...state,
  });
  return ed;
}

beforeEach(() => { loadProject(roomProject()); selectedElementId.set(null); selectedElementIds.set(new Set()); selectedRoomId.set(null); selectedTool.set('select'); doorJoinMode.set(null); });

it('opens on what is under the pointer and selects it: a wall, the room, or the empty plan', () => {
  const ed = editor();
  const onWall = rightClick(600, 300); // plan point (200, 0), on the top wall
  onContextMenu(ed, onWall);
  expect(onWall.prevented).toBe(true);
  expect([ed.ctxMenuVisible, ed.ctxMenuTargetType, ed.ctxMenuTargetId, ed.ctxMenuWall?.id, ed.ctxMenuX, ed.ctxMenuY]).toEqual([true, 'wall', 'a-0', 'a-0', 600, 300]);
  expect(ed.ctxMenuPoint).toEqual({ x: 200, y: 0 });
  expect(get(selectedElementId)).toBe('a-0');

  onContextMenu(ed, rightClick(600, 450)); // plan point (200, 150), inside the room
  expect([ed.ctxMenuTargetType, ed.ctxMenuTargetId, ed.ctxMenuWall]).toEqual(['room', ed.detectedRooms[0].id, null]);
  expect(get(selectedRoomId)).toBe(ed.detectedRooms[0].id);

  onContextMenu(ed, rightClick(20, 20));
  expect([ed.ctxMenuTargetType, ed.ctxMenuTargetId, ed.ctxMenuRoom]).toEqual(['canvas', null, null]);
});

it('stays closed in Look, and with the Measure tool a right-click is a measuring point', () => {
  const look = editor({ viewOnly: true });
  const event = rightClick(600, 300);
  onContextMenu(look, event);
  expect([event.prevented, look.ctxMenuVisible, get(selectedElementId)]).toEqual([true, false, null]);

  const measuring = editor({ measuring: true, measureStart: null, measureEnd: null });
  onContextMenu(measuring, rightClick(600, 300));
  expect([measuring.ctxMenuVisible, measuring.measureStart]).toEqual([false, { x: 200, y: 0 }]);
});

it('opens from the keyboard on the selected element, at that element, or else in the middle of the plan', () => {
  const ed = editor({ currentSelectedId: 'a-1' }); // the right wall, from (400, 0) to (400, 300)
  openKeyboardContextMenu(ed);
  expect([ed.ctxMenuVisible, ed.ctxMenuTargetType, ed.ctxMenuTargetId, ed.ctxMenuX, ed.ctxMenuY, ed.ctxMenuPoint]).toEqual([true, 'wall', 'a-1', 792, 450, null]); // kept 8 px inside the canvas
  const none = editor();
  openKeyboardContextMenu(none);
  expect([none.ctxMenuTargetType, none.ctxMenuX, none.ctxMenuY]).toEqual(['canvas', 400, 300]);
});

it('curves and straightens a wall, deletes an element, and hands the other actions on', () => {
  const calls: string[] = [];
  const ed = editor({
    ctxMenuTargetType: 'wall', ctxMenuTargetId: 'a-0', selectedMeasurementId: 'gone',
    zoomToFit: () => { calls.push('fit'); }, trySplitWall: (id, t) => { calls.push(`split ${id} ${t}`); return 'new-wall'; }, editDimensionLabel: id => { calls.push(`label ${id}`); },
  });
  ed.ctxMenuWall = floor().walls[0];
  handleContextMenuAction(ed, 'toggle-curve');
  expect(floor().walls[0].curvePoint).toEqual({ x: 200, y: 50 }); // 50 cm off the middle of the wall
  ed.currentFloor = floor();
  ed.ctxMenuWall = floor().walls[0];
  handleContextMenuAction(ed, 'toggle-curve');
  expect(floor().walls[0].curvePoint).toBeUndefined();

  selectedElementId.set('a-0');
  handleContextMenuAction(ed, 'split-wall');
  handleContextMenuAction(ed, 'zoom-to-fit');
  handleContextMenuAction(ed, 'edit-dimension-label');
  expect(calls).toEqual(['split a-0 0.5', 'fit', 'label a-0']);
  expect(get(selectedElementId)).toBeNull(); // the split wall is two walls now

  handleContextMenuAction(ed, 'join-door');
  expect(get(doorJoinMode)).toEqual({ firstDoorId: 'a-0' });
  handleContextMenuAction(ed, 'add-wall');
  expect(get(selectedTool)).toBe('wall');

  selectedElementId.set('a-0');
  handleContextMenuAction(ed, 'delete');
  expect(floor().walls.map(wall => wall.id)).toEqual(['a-1', 'a-2', 'a-3']);
  expect([get(selectedElementId), ed.selectedMeasurementId]).toEqual([null, null]);
});

it('opens the inline name field on the room label, and selects everything', () => {
  const ed = editor();
  ed.ctxMenuRoom = ed.detectedRooms[0];
  handleContextMenuAction(ed, 'rename-room');
  expect([ed.editingRoomId, ed.editingRoomName]).toEqual([ed.detectedRooms[0].id, ed.detectedRooms[0].name]);
  expect(ed.editingRoomPos.x).toBeCloseTo(600); // the middle of the room, (200, 150) on the plan
  expect(ed.editingRoomPos.y).toBeCloseTo(450);
  handleContextMenuAction(ed, 'select-all');
  expect([...get(selectedElementIds)].sort()).toEqual(['a-0', 'a-1', 'a-2', 'a-3']);
});
