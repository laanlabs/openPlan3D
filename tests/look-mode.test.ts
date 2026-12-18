import { mockStorage } from './fixtures/indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import * as store from '$lib/stores/project';
import { alignElements } from '$lib/utils/alignment';
import { handleGlobalShortcut } from '$lib/utils/shortcuts';
import { planNotice, dismissPlanNotice } from '$lib/stores/planNotice';
import { announcement, flushAnnouncements } from '$lib/stores/announce';
import { beforeLook, lookHint, refusedInLook, setEditorMode, startEditorMode, viewOnly } from '$lib/stores/viewOnly';
import { EDITOR_MODE_KEY, initialEditorMode, isLookTap, lookBlocksKey } from '$lib/utils/lookMode';
import { clearVersionHistory, deleteAllSnapshots, getSnapshots, restoreSnapshot, saveSnapshot } from '$lib/stores/versionHistory';
import { startEmbedSession } from '$lib/embed/session';
import { drawFurnitureItem, drawWall } from '$lib/utils/canvasRenderer';
import { projectSettings } from '$lib/stores/settings';
import type { CanvasState } from '$lib/utils/canvasInteraction';

// Issue #174: Look / Edit. In Look the plan can be moved around and read, and nothing on it changes.

const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
  ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe('the mode a project opens in', () => {
  it('is Look on a phone or tablet and Edit everywhere else', () => {
    expect(initialEditorMode({ coarsePointer: true, canHover: false })).toEqual({ mode: 'look', byDefault: true });
    expect(initialEditorMode({ coarsePointer: false, canHover: true })).toEqual({ mode: 'edit', byDefault: true });
    // A tablet with a mouse or trackpad, a touch-screen laptop, a stylus that hovers: Edit, as before.
    expect(initialEditorMode({ coarsePointer: true, canHover: true }).mode).toBe('edit');
    expect(initialEditorMode({ coarsePointer: false, canHover: false }).mode).toBe('edit');
  });

  it('is the last choice made in this browser, whatever the device', () => {
    expect(initialEditorMode({ stored: 'edit', coarsePointer: true, canHover: false })).toEqual({ mode: 'edit', byDefault: false });
    expect(initialEditorMode({ stored: 'look', coarsePointer: false, canHover: true })).toEqual({ mode: 'look', byDefault: false });
  });

  it('ignores anything else found in storage', () => {
    for (const stored of ['', 'true', 'LOOK', null, undefined]) {
      expect(initialEditorMode({ stored, coarsePointer: true, canHover: false })).toEqual({ mode: 'look', byDefault: true });
      expect(initialEditorMode({ stored, coarsePointer: false, canHover: true })).toEqual({ mode: 'edit', byDefault: true });
    }
  });
});

describe('keys in Look', () => {
  it('ignores the keys that change the plan or arm a tool', () => {
    for (const k of ['Delete', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'W', 'd', 't', 'm', 'n', 'r', 'ContextMenu']) {
      expect(lookBlocksKey(key(k)), k).toBe(true);
    }
    expect(lookBlocksKey(key('ArrowLeft', { shiftKey: true }))).toBe(true);
    for (const k of ['z', 'Z', 'y', 'v', 'V', 'l', 'g', 'G']) {
      expect(lookBlocksKey(key(k, { ctrlKey: true })), `Ctrl+${k}`).toBe(true);
      expect(lookBlocksKey(key(k, { metaKey: true })), `Cmd+${k}`).toBe(true);
    }
    expect(lookBlocksKey(key('F10', { shiftKey: true }))).toBe(true);
  });

  it('keeps the keys that only change the view', () => {
    for (const k of ['Escape', 'Tab', 'f', 'g', 'l', 'h', 'v', 's', '+', '-', ' ', '?', '/', 'F6', 'F10', 'Enter']) {
      expect(lookBlocksKey(key(k)), k).toBe(false);
    }
    for (const k of ['s', 'c', 'a', 'd', 'p', 'k']) expect(lookBlocksKey(key(k, { ctrlKey: true })), `Ctrl+${k}`).toBe(false);
  });

  it('tells a tap from a drag', () => {
    expect(isLookTap({ x: 100, y: 100 }, { x: 103, y: 104 })).toBe(true);
    expect(isLookTap({ x: 100, y: 100 }, { x: 100, y: 120 })).toBe(false);
  });
});

/** A plan with two floors: a wall with a door and a window, a second wall, furniture, a stair, a column, a guide and a note. */
function openPlan() {
  viewOnly.set(false);
  store.loadProject(store.createDefaultProject('Look test'));
  const wall = store.addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
  const other = store.addWall({ x: 400, y: 0 }, { x: 400, y: 300 });
  const door = store.addDoor(wall, 0.3);
  const win = store.addWindow(wall, 0.7);
  const sofa = store.addFurniture('sofa', { x: 100, y: 150 });
  const chair = store.addFurniture('chair', { x: 300, y: 200 });
  const stair = store.addStair({ x: 200, y: 400 });
  const column = store.addColumn({ x: 50, y: 250 });
  const guide = store.addGuide('horizontal', 120);
  const note = store.addTextAnnotation(10, 10, 'Hall');
  const measurement = store.addMeasurement(0, 0, 100, 0);
  const dimension = store.addAnnotation(0, 0, 400, 0);
  store.addFloor('Upstairs');
  const project = get(store.currentProject)!;
  const [ground, upstairs] = project.floors.map(floor => floor.id);
  store.setActiveFloor(ground);
  return { wall, other, door, win, sofa, chair, stair, column, guide, note, measurement, dimension, ground, upstairs };
}

const plan = () => JSON.stringify(get(store.currentProject));
const history = () => get(store.undoHistoryStore).entries.length;

describe('the project store in Look', () => {
  let ids: ReturnType<typeof openPlan>;
  beforeEach(() => { ids = openPlan(); dismissPlanNotice(); });
  afterEach(() => { viewOnly.set(false); dismissPlanNotice(); });

  it('refuses every edit, also the ones that write the project themselves, and records no Undo step', () => {
    const edits: [string, () => unknown][] = [
      ['add a wall', () => store.addWall({ x: 0, y: 300 }, { x: 400, y: 300 })],
      ['delete a wall', () => store.removeWall(ids.wall)],
      ['delete an element', () => store.removeElement(ids.sofa)],
      ['add a door', () => store.addDoor(ids.other, 0.5)],
      ['add a window', () => store.addWindow(ids.other, 0.5)],
      ['add furniture', () => store.addFurniture('bed', { x: 0, y: 0 })],
      ['drag furniture', () => store.moveFurniture(ids.sofa, { x: 900, y: 900 })],
      ['a drag frame', () => store.transformFurnitureDuringDrag(ids.sofa, { rotation: 45 })],
      ['a whole drag', () => { store.beginUndoGroup(); store.moveFurniture(ids.sofa, { x: 5, y: 5 }); store.endUndoGroup('Moved'); }],
      ['nudge', () => store.nudgeSelection(new Set([ids.sofa]), { x: 10, y: 0 })],
      ['rotate', () => store.rotateSelection(new Set([ids.sofa]))],
      ['rotate furniture', () => store.rotateFurniture(ids.sofa, 90)],
      ['scale furniture', () => store.scaleFurniture(ids.sofa, { x: 2, y: 2 })],
      ['change furniture', () => store.updateFurniture(ids.sofa, { color: '#ff0000' })],
      ['lock furniture', () => store.toggleFurnitureLock(ids.sofa)],
      ['add a stair', () => store.addStair({ x: 0, y: 0 })],
      ['move a stair', () => store.moveStair(ids.stair, { x: 1, y: 1 })],
      ['turn a stair by its handle', () => store.transformStairDuringDrag(ids.stair, { rotation: 45, width: 120 })],
      ['change a stair', () => store.updateStair(ids.stair, { width: 150 })],
      ['add a column', () => store.addColumn({ x: 0, y: 0 })],
      ['move a column', () => store.moveColumn(ids.column, { x: 1, y: 1 })],
      ['a tracing image', () => store.setBackgroundImage({ dataUrl: 'data:image/png;base64,AA==', position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false })],
      ['move a wall end', () => store.moveWallEndpoint(ids.wall, 'end', { x: 500, y: 50 })],
      ['a wall drag frame', () => store.moveWallGeometryDuringDrag(ids.wall, { start: { x: 5, y: 5 }, end: { x: 405, y: 5 } })],
      ['move a wall sideways', () => store.moveWallParallel(ids.wall, 0, 40)],
      ['wall length', () => store.resizeWallLength(ids.wall, 250)],
      ['wall properties', () => store.updateWall(ids.wall, { thickness: 30 })],
      ['reverse a wall', () => store.reverseWall(ids.wall)],
      ['split a wall', () => store.splitWall(ids.other, 0.5)],
      ['duplicate a wall', () => store.duplicateWall(ids.wall)],
      ['door properties', () => store.updateDoor(ids.door, { width: 120 })],
      ['window properties', () => store.updateWindow(ids.win, { width: 150 })],
      ['duplicate', () => store.duplicateSelection(new Set([ids.sofa]))],
      ['duplicate furniture', () => store.duplicateFurniture(ids.sofa)],
      ['paste', () => store.pasteSelection(get(store.activeFloor)!, new Set([ids.sofa]))],
      ['group', () => store.createGroup([ids.sofa, ids.chair])],
      ['lock', () => store.toggleSelectionLock(new Set([ids.wall]))],
      ['lock the outer walls', () => store.setOuterWallsLocked(true)],
      ['a guide', () => store.addGuide('vertical', 80)],
      ['move a guide', () => store.moveGuide(ids.guide, 300)],
      ['remove a guide', () => store.removeGuide(ids.guide)],
      ['a measurement', () => store.addMeasurement(0, 0, 50, 50)],
      ['remove a measurement', () => store.removeMeasurement(ids.measurement)],
      ['a dimension', () => store.addAnnotation(0, 0, 50, 50)],
      ['change a dimension', () => store.updateAnnotation(ids.dimension, { label: 'x' })],
      ['a note', () => store.addTextAnnotation(5, 5, 'Note')],
      ['change a note', () => store.updateTextAnnotation(ids.note, { text: 'Kitchen' })],
      ['move a note', () => store.moveTextAnnotation(ids.note, { x: 90, y: 90 })],
      ['align', () => alignElements(new Set([ids.sofa, ids.chair]), 'align-left')],
      ['move to another floor', () => store.moveSelectionToFloor(new Set([ids.sofa]), ids.upstairs)],
      ['add a floor', () => store.addFloor('Attic')],
      ['rename a floor', () => store.renameFloor(ids.ground, 'Cellar')],
      ['remove a floor', () => store.removeFloor(ids.upstairs)],
      ['floor height', () => store.updateFloorElevation(ids.ground, 50)],
      ['the wall height of a floor', () => store.setFloorWallHeight(ids.ground, 300)],
      ['rename the project', () => store.updateProjectName('Other')],
      ['describe the project', () => store.updateProjectDescription('Text')],
      ['north', () => store.setNorthAngle(30)],
      ['Undo', () => store.undo()],
      ['Redo', () => store.redo()],
      ['an earlier step', () => store.jumpToUndoStep(0)],
    ];
    setEditorMode('look');
    const before = plan(), steps = history();
    for (const [name, edit] of edits) {
      dismissPlanNotice();
      edit();
      expect(plan(), name).toBe(before);
      expect(history(), name).toBe(steps);
      expect(get(planNotice), name).toMatchObject({ message: 'lookEdit.blocked', tone: 'blocked', edit: true });
    }
    // Back in Edit the same plan is there, and the first edit is one Undo step.
    setEditorMode('edit');
    expect(get(planNotice)).toBeNull();
    expect(plan()).toBe(before);
    store.moveColumn(ids.column, { x: 1, y: 1 });
    store.updateWall(ids.wall, { thickness: 30 });
    expect(history()).toBe(steps + 1);
    store.undo();
    expect(JSON.parse(plan()).floors[0].walls[0].thickness).toBe(15);
  });

  it('lets an external edit (the agent bridge) fail with a reason', () => {
    setEditorMode('look');
    const before = plan();
    const next = JSON.parse(before);
    next.name = 'Changed outside';
    expect(() => store.applyExternalProject(next)).toThrow(/Look/);
    expect(plan()).toBe(before);
  });

  it('still shows another floor, opens another project and keeps the selection', () => {
    setEditorMode('look');
    store.setActiveFloor(ids.upstairs);
    expect(get(store.currentProject)!.activeFloorId).toBe(ids.upstairs);
    expect(get(planNotice)).toBeNull();
    store.setActiveFloor(ids.ground);
    store.selectedElementId.set(ids.wall);
    expect(get(store.selectedElementId)).toBe(ids.wall);
    // The floor shown is what Look goes back to after a refused edit.
    store.setActiveFloor(ids.upstairs);
    store.updateProjectName('Other');
    expect(get(store.currentProject)).toMatchObject({ name: 'Look test', activeFloorId: ids.upstairs });
    const other = store.createDefaultProject('Second plan');
    store.loadProject(other);
    expect(get(store.currentProject)!.name).toBe('Second plan');
    store.addWall({ x: 0, y: 0 }, { x: 100, y: 0 });
    expect(get(store.activeFloor)!.walls).toHaveLength(0);
    // The same project opened again (a version restored) is taken too.
    store.loadProject({ ...other, name: 'Restored' });
    expect(get(store.currentProject)!.name).toBe('Restored');
  });

  it('puts down the tool in hand and lets none be picked up, except choosing a wall to look at', () => {
    store.selectedTool.set('wall');
    store.placingFurnitureId.set('sofa');
    store.placingStair.set(true);
    store.calibrationMode.set(true);
    setEditorMode('look');
    expect(get(store.selectedTool)).toBe('select');
    expect(get(store.placingFurnitureId)).toBeNull();
    expect(get(store.placingStair)).toBe(false);
    expect(get(store.calibrationMode)).toBe(false);

    store.selectedTool.set('wall');
    store.chooseTool('door');
    store.activateMeasurementTool('measure');
    store.placingFurnitureId.set('sofa');
    store.placingEntourageId.set('car-sedan');
    store.placingColumn.set(true);
    store.placingStair.update(() => true);
    store.doorJoinMode.set({ firstDoorId: ids.door });
    expect(get(store.selectedTool)).toBe('select');
    expect(get(store.placingFurnitureId)).toBeNull();
    expect(get(store.placingEntourageId)).toBeNull();
    expect(get(store.placingColumn)).toBe(false);
    expect(get(store.placingStair)).toBe(false);
    expect(get(store.doorJoinMode)).toBeNull();
    expect(get(planNotice)?.message).toBe('lookEdit.blocked');

    dismissPlanNotice();
    store.elevationPickMode.set(true);
    expect(get(store.elevationPickMode)).toBe(true);
    expect(get(planNotice)).toBeNull();
    store.elevationPickMode.set(false);
  });

  it('ignores the editing keys and keeps the viewing ones', () => {
    const press = (k: string, mods = {}) => handleGlobalShortcut({ ...key(k, mods), target: null, preventDefault() {} } as unknown as KeyboardEvent);
    store.selectedElementId.set(ids.sofa);
    setEditorMode('look');
    const before = plan();
    for (const k of ['Delete', 'Backspace', 'w', 'd', 't', 'm', 'n', 'r']) expect(press(k), k).toBe(false);
    expect(press('z', { ctrlKey: true })).toBe(false);
    expect(plan()).toBe(before);
    expect(get(store.selectedTool)).toBe('select');
    expect(get(store.selectedElementId)).toBe(ids.sofa);
    expect(get(planNotice)).toBeNull();
    expect(press('Tab')).toBe(true);
    expect(get(store.viewMode)).toBe('3d');
    store.viewMode.set('2d');
    setEditorMode('edit');
    expect(press('Delete')).toBe(true);
    expect(get(store.activeFloor)!.furniture.map(item => item.id)).not.toContain(ids.sofa);
  });

  it('undoes a change made to the project object without writing it', () => {
    setEditorMode('look');
    const before = plan();
    get(store.currentProject)!.floors[0].walls[0].thickness = 99;
    setEditorMode('edit');
    expect(plan()).toBe(before);
  });
});

describe('the switch', () => {
  const memory = new Map<string, string>();
  const device = (coarse: boolean, hover: boolean) => {
    (globalThis as any).matchMedia = (query: string) => ({ matches: query === '(pointer: coarse)' ? coarse : query === '(hover: hover)' ? hover : false });
  };
  beforeEach(() => {
    memory.clear();
    (globalThis as any).localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); } };
    viewOnly.set(false);
    lookHint.set(false);
  });
  afterEach(() => {
    delete (globalThis as any).localStorage;
    delete (globalThis as any).matchMedia;
    viewOnly.set(false);
    lookHint.set(false);
  });

  it('opens a phone in Look with the hint, and a desktop in Edit without it, storing nothing', () => {
    device(true, false);
    startEditorMode();
    expect(get(viewOnly)).toBe(true);
    expect(get(lookHint)).toBe(true);
    device(false, true);
    startEditorMode();
    expect(get(viewOnly)).toBe(false);
    expect(get(lookHint)).toBe(false);
    expect(memory.size).toBe(0);
  });

  it('remembers the choice, so a tablet that always edits is not asked again', () => {
    device(true, false);
    startEditorMode();
    setEditorMode('edit');
    expect(memory.get(EDITOR_MODE_KEY)).toBe('edit');
    expect(get(lookHint)).toBe(false);
    viewOnly.set(true);
    startEditorMode();
    expect(get(viewOnly)).toBe(false);
    expect(get(lookHint)).toBe(false);
    // "Keep looking" is a choice too.
    setEditorMode('look');
    startEditorMode();
    expect(get(viewOnly)).toBe(true);
    expect(get(lookHint)).toBe(false);
  });

  it('works without storage or matchMedia', () => {
    delete (globalThis as any).matchMedia;
    (globalThis as any).localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    startEditorMode();
    expect(get(viewOnly)).toBe(false);
    setEditorMode('look');
    expect(get(viewOnly)).toBe(true);
  });

  it('announces a change of mode, once', () => {
    setEditorMode('look');
    flushAnnouncements();
    expect(get(announcement).text).toBe('Look: the plan cannot be changed');
    const turn = get(announcement).turn;
    setEditorMode('look');
    flushAnnouncements();
    expect(get(announcement).turn).toBe(turn);
    setEditorMode('edit');
    flushAnnouncements();
    expect(get(announcement).text).toBe('Edit: the plan can be changed');
  });

  it('lets a gesture finish before the plan locks, and says why an edit did nothing', () => {
    const order: string[] = [];
    const stop = beforeLook(() => order.push(get(viewOnly) ? 'locked' : 'open'));
    setEditorMode('look');
    setEditorMode('look');
    expect(order).toEqual(['open']);
    stop();
    expect(refusedInLook()).toBe(true);
    expect(get(planNotice)?.message).toBe('lookEdit.blocked');
    setEditorMode('edit');
    expect(refusedInLook()).toBe(false);
    setEditorMode('look');
    expect(order).toEqual(['open']);
  });
});

describe('a refused edit leaves the plan exactly as it is', () => {
  let ids: ReturnType<typeof openPlan>;
  beforeEach(() => { ids = openPlan(); });
  afterEach(() => { viewOnly.set(false); dismissPlanNotice(); });

  it('writes nothing to the store, so nothing is marked unsaved or saved again', () => {
    setEditorMode('look');
    const held = get(store.currentProject);
    let writes = -1; // the subscription's own first call
    const stop = store.currentProject.subscribe(() => { writes++; });
    store.addFloor('Attic');
    store.renameFloor(ids.ground, 'Cellar');
    store.removeFloor(ids.upstairs);
    store.updateProjectName('Other');
    store.updateProjectDescription('Text');
    store.updateFloorElevation(ids.ground, 50);
    store.updateFloorSlabThickness(ids.ground, 30);
    store.setNorthAngle(30);
    store.setNorthArrowShown(true);
    store.moveNorthArrow({ x: 10, y: 10 });
    store.clearNorth();
    store.moveFurniture(ids.sofa, { x: 900, y: 900 });
    store.transformFurnitureDuringDrag(ids.sofa, { rotation: 45 });
    store.moveStair(ids.stair, { x: 1, y: 1 });
    store.transformStairDuringDrag(ids.stair, { rotation: 45 });
    store.moveColumn(ids.column, { x: 1, y: 1 });
    store.moveWallEndpoint(ids.wall, 'end', { x: 500, y: 50 });
    store.moveWallGeometryDuringDrag(ids.wall, { start: { x: 5, y: 5 }, end: { x: 405, y: 5 } });
    store.moveWallParallel(ids.wall, 0, 40);
    store.splitWall(ids.other, 0.5);
    store.moveTextAnnotation(ids.note, { x: 90, y: 90 });
    store.setBackgroundImage({ dataUrl: 'data:image/png;base64,AA==', position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false });
    store.addCustomEntourage('Tree', 'data:image/png;base64,AA==', 1);
    store.updateWall(ids.wall, { thickness: 30 });
    store.removeElement(ids.sofa);
    alignElements(new Set([ids.sofa, ids.chair]), 'align-left');
    store.moveSelectionToFloor(new Set([ids.sofa]), ids.upstairs);
    // A write that reaches the store with nothing changed in place is dropped without a new value either.
    store.currentProject.set({ ...held! });
    stop();
    expect(writes).toBe(0);
    expect(get(store.currentProject)).toBe(held);
  });
});

describe('Version History in Look', () => {
  beforeEach(() => { mockStorage(); openPlan(); });
  afterEach(() => { viewOnly.set(false); dismissPlanNotice(); });

  it('lists versions but neither restores nor deletes them; the embed host still can clear them', async () => {
    const project = get(store.currentProject)!;
    await saveSnapshot(project, 'Earlier');
    store.updateProjectName('Later name');
    const before = plan();
    setEditorMode('look');
    expect(await restoreSnapshot(project.id, 0)).toBe(false);
    expect(plan()).toBe(before);
    expect(get(planNotice)?.message).toBe('lookEdit.blocked');
    expect(await clearVersionHistory(project.id)).toBe(false);
    // Nothing was added either: a refused restore keeps no "Before restore" version.
    expect((await getSnapshots(project.id)).map(item => item.description)).toEqual(['Earlier']);
    // A host `load` in embed mode replaces the plan and its history whatever the mode.
    await deleteAllSnapshots(project.id);
    expect(await getSnapshots(project.id)).toEqual([]);

    setEditorMode('edit');
    await saveSnapshot(get(store.currentProject)!, 'Again');
    expect(await restoreSnapshot(project.id, 0)).toBe(true);
    expect(await clearVersionHistory(project.id)).toBe(true);
    expect(await getSnapshots(project.id)).toEqual([]);
  });
});

describe('the switch in an embedded editor', () => {
  const memory = new Map<string, string>();
  beforeEach(() => {
    memory.clear();
    (globalThis as any).localStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); } };
    expect(startEmbedSession('?embed=1', true, ['https://host.example'])).toBe(true);
  });
  afterEach(() => {
    startEmbedSession('', false, []);
    delete (globalThis as any).localStorage;
    delete (globalThis as any).matchMedia;
    viewOnly.set(false);
    lookHint.set(false);
  });

  it('never writes the choice to the browser and ignores a stored one', () => {
    const device = (coarse: boolean) => { (globalThis as any).matchMedia = (query: string) => ({ matches: query === '(pointer: coarse)' ? coarse : !coarse }); };
    // The normal editor on the same origin stored "edit"; the frame on a phone still starts in Look.
    memory.set(EDITOR_MODE_KEY, 'edit');
    device(true);
    startEditorMode();
    expect(get(viewOnly)).toBe(true);
    expect(get(lookHint)).toBe(true);
    setEditorMode('look');
    setEditorMode('edit');
    expect(get(viewOnly)).toBe(false);
    expect(memory.get(EDITOR_MODE_KEY)).toBe('edit');
    // And a stored "look" does not put a desktop frame into Look.
    memory.set(EDITOR_MODE_KEY, 'look');
    device(false);
    startEditorMode();
    expect(get(viewOnly)).toBe(false);
    setEditorMode('look');
    memory.delete(EDITOR_MODE_KEY);
    setEditorMode('edit');
    expect(memory.size).toBe(0);
  });
});

describe('selection handles', () => {
  /** How many circles and squares a drawing makes: handles are the only ones on a selected straight wall or a sofa. */
  function shapes(draw: (cs: CanvasState) => void, handles?: boolean) {
    let count = 0;
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_, key) => key === 'measureText' ? () => ({ width: 10 }) : key === 'createPattern' ? () => null
        : key === 'arc' || key === 'strokeRect' ? () => { count++; } : () => {},
      set: () => true,
    }) as unknown as CanvasRenderingContext2D;
    draw({ ctx, width: 800, height: 600, zoom: 1, camX: 0, camY: 0, ...(handles === undefined ? {} : { handles }) });
    return count;
  }
  const settings = get(projectSettings);
  const wall = { id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 280, color: '#444444' };
  const sofa = { id: 's', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } };

  it('are drawn on a selected element in Edit and left out in Look', () => {
    const wallShapes = (handles?: boolean) => shapes(cs => drawWall(cs, wall as never, true, true, settings, [wall as never]), handles);
    expect(wallShapes()).toBeGreaterThan(wallShapes(false));
    expect(wallShapes(true)).toBe(wallShapes());
    expect(wallShapes(false)).toBe(shapes(cs => drawWall(cs, wall as never, false, true, settings, [wall as never])));
    const sofaShapes = (handles?: boolean) => shapes(cs => drawFurnitureItem(cs, sofa as never, true), handles);
    // Eight squares and the turn handle go; the dashed outline of the selection stays.
    expect(sofaShapes() - sofaShapes(false)).toBeGreaterThanOrEqual(9);
    expect(sofaShapes(false)).toBeGreaterThan(shapes(cs => drawFurnitureItem(cs, sofa as never, false)));
  });
});
