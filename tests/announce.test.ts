import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Floor } from '$lib/models/types';
import { announce, announcement, composeAnnouncement, flushAnnouncements, quietly } from '$lib/stores/announce';
import { speak } from '$lib/stores/planClipboard';
import { addDoor, addFloor, addFurniture, addWall, currentProject, loadProject, placingFurnitureId, redo, removeElement, removeWall, selectedElementId, selectedElementIds, selectedTool, setActiveFloor, undo, moveFurniture, jumpToUndoStep } from '$lib/stores/project';
import { toggleStairPlacement } from '$lib/utils/placementArming';
import { changeMessage, indexFloor, isPlacingTool, selectionKey, selectionMessage, startPlanAnnouncements, toolKey, toolMessage, type AnnounceContext } from '$lib/utils/planAnnouncements';
import { roomProject } from './fixtures/project';

// Upstream issue #174, point 5: a screen reader heard nothing when the plan changed.

const context: AnnounceContext = { language: 'en', units: 'metric', wallMeasureMode: 'centerline' };
const said = () => get(announcement).text;
/** Everything announced during `action`, as the live region would read it out. */
function heard(action: () => void): string {
  flushAnnouncements();
  announcement.set({ text: '', turn: 0 });
  action();
  flushAnnouncements();
  return said();
}

describe('the announcer', () => {
  beforeEach(() => { vi.useFakeTimers(); flushAnnouncements(); announcement.set({ text: '', turn: 0 }); });
  afterEach(() => vi.useRealTimers());

  it('publishes at the end of the turn and empties the region later', async () => {
    announce('Wall added, 3.2 m');
    expect(said()).toBe('');
    await Promise.resolve();
    expect(said()).toBe('Wall added, 3.2 m');
    vi.advanceTimersByTime(8000);
    expect(said()).toBe('');
  });

  it('marks a repeated message as new, so it is read out again', () => {
    announce('Nothing moved'); flushAnnouncements();
    const first = get(announcement);
    announce('Nothing moved'); flushAnnouncements();
    const second = get(announcement);
    expect(second.text).toBe(first.text);
    expect(second.turn).toBe(first.turn + 1);
  });

  it('says one thing for everything a single action did', () => {
    expect(composeAnnouncement([{ text: 'Door added to wall', kind: 'change' }, { text: 'Nothing selected', kind: 'selection' }, { text: 'Tool: Select', kind: 'tool' }]))
      .toBe('Door added to wall. Tool: Select.');
    expect(composeAnnouncement([{ text: 'Sofa added', kind: 'change' }, { text: 'Sofa selected', kind: 'selection' }])).toBe('Sofa added');
    expect(composeAnnouncement([{ text: 'Sofa selected', kind: 'selection' }, { text: '2 elements selected', kind: 'selection' }])).toBe('2 elements selected');
    expect(composeAnnouncement([{ text: 'Tool: Select', kind: 'tool' }, { text: 'Placing: Stairs', kind: 'tool' }])).toBe('Placing: Stairs');
    expect(composeAnnouncement([{ text: 'A', kind: 'change' }, { text: 'A', kind: 'change' }])).toBe('A');
    expect(composeAnnouncement([{ text: '已添加门', kind: 'change' }, { text: '工具：选择', kind: 'tool' }], '')).toBe('已添加门。工具：选择。');
    expect(composeAnnouncement([])).toBe('');
  });

  it('drops empty text and what is said quietly', () => {
    announce('');
    quietly(() => announce('Wall deleted'));
    flushAnnouncements();
    expect(said()).toBe('');
  });

  it('carries the nudge messages the keyboard already spoke', () => {
    speak('nudge.right', { distance: '1 cm' });
    flushAnnouncements();
    expect(said()).toBe('Moved 1 cm right');
  });
});

describe('what a change of the floor is called', () => {
  const floor = (): Floor => {
    const plan = roomProject().floors[0];
    plan.doors = [{ id: 'door', wallId: 'a-0', position: 0.5, width: 90, height: 210, type: 'single', swingDirection: 'left' } as Floor['doors'][number]];
    plan.furniture = [{ id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }] as Floor['furniture'];
    plan.entourage = [{ id: 'person', defId: 'person', position: { x: 50, y: 50 }, width: 60, rotation: 0 }];
    plan.textAnnotations = [{ id: 'note', x: 10, y: 20, text: 'Note', fontSize: 16, color: '#000000' }] as Floor['textAnnotations'];
    return plan;
  };
  const without = (plan: Floor, ...ids: string[]) => { const index = indexFloor(plan); for (const id of ids) index.delete(id); return index; };

  it('names one added element, with a wall\'s length and an opening\'s wall', () => {
    const plan = floor(), all = indexFloor(plan);
    expect(changeMessage(without(plan, 'a-0'), all, plan, context)).toBe('Wall added, 4 m');
    expect(changeMessage(without(plan, 'a-1'), all, plan, { ...context, units: 'imperial' })).toBe('Wall added, 9\'10"');
    expect(changeMessage(without(plan, 'door'), all, plan, context)).toBe('Door added to wall');
    expect(changeMessage(without(plan, 'sofa'), all, plan, context)).toBe('Sofa added');
    expect(changeMessage(without(plan, 'person'), all, plan, context)).toBe('Person added');
    expect(changeMessage(without(plan, 'note'), all, plan, context)).toBe('Text label added');
  });

  it('states a wall\'s length as its dimension line does in Edge to edge mode', () => {
    const plan = floor();
    expect(changeMessage(without(plan, 'a-0'), indexFloor(plan), plan, { ...context, wallMeasureMode: 'edge' })).toBe('Wall added, 3.85 m');
  });

  it('counts several, names a deleted element, and a wall deleted with its door', () => {
    const plan = floor(), all = indexFloor(plan);
    expect(changeMessage(without(plan, 'a-0', 'a-1', 'sofa'), all, plan, context)).toBe('3 elements added');
    expect(changeMessage(all, without(plan, 'sofa'), plan, context)).toBe('Sofa deleted');
    expect(changeMessage(all, without(plan, 'a-0', 'door'), plan, context)).toBe('Wall deleted');
    expect(changeMessage(all, without(plan, 'sofa', 'note'), plan, context)).toBe('2 elements deleted');
  });

  it('says nothing when elements only moved or changed', () => {
    const plan = floor(), before = indexFloor(plan);
    plan.furniture[0].position = { x: 5, y: 5 };
    expect(changeMessage(before, indexFloor(plan), plan, context)).toBeNull();
  });
});

describe('selection and tool', () => {
  const plan = roomProject().floors[0];
  plan.furniture = [{ id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }] as Floor['furniture'];
  const index = indexFloor(plan);
  const rooms = [{ id: 'r', name: 'Kitchen', walls: [], floorTexture: 'none', area: 12 }];

  it('says what is selected, how many, or that nothing is', () => {
    expect(selectionMessage({ id: 'a-0', ids: new Set(), roomId: null }, index, plan, rooms, context)).toBe('Wall 4 m selected');
    expect(selectionMessage({ id: 'sofa', ids: new Set(), roomId: null }, index, plan, rooms, context)).toBe('Sofa selected');
    expect(selectionMessage({ id: 'sofa', ids: new Set(['sofa', 'a-0', 'a-1']), roomId: null }, index, plan, rooms, context)).toBe('3 elements selected');
    expect(selectionMessage({ id: null, ids: new Set(), roomId: 'r' }, index, plan, rooms, context)).toBe('Kitchen selected');
    expect(selectionMessage({ id: null, ids: new Set(), roomId: null }, index, plan, rooms, context)).toBe('Nothing selected');
  });

  it('tells one selection from another whatever order the ids arrive in', () => {
    expect(selectionKey({ id: 'a', ids: new Set(['b', 'a']), roomId: null })).toBe(selectionKey({ id: 'b', ids: new Set(['a', 'b']), roomId: null }));
    expect(selectionKey({ id: null, ids: new Set(), roomId: null })).toBe('');
    expect(selectionKey({ id: 'a', ids: new Set(), roomId: null })).toBe(selectionKey({ id: null, ids: new Set(['a']), roomId: null }));
  });

  it('names the tool, or what is waiting to be placed', () => {
    const idle = { tool: 'select' as const, furnitureId: null, entourageId: null, stair: false, column: false };
    expect(toolMessage({ ...idle, tool: 'wall' }, context)).toBe('Tool: Draw Wall');
    expect(toolMessage({ ...idle, tool: 'door' }, context)).toBe('Tool: Door');
    expect(toolMessage(idle, context)).toBe('Tool: Select');
    expect(toolMessage({ ...idle, tool: 'furniture', furnitureId: 'sofa' }, context)).toBe('Placing: Sofa');
    expect(toolMessage({ ...idle, stair: true }, context)).toBe('Placing: Stairs');
    expect(toolMessage({ ...idle, entourageId: 'person' }, context)).toBe('Placing: Person');
    expect(toolKey({ ...idle, column: true })).not.toBe(toolKey(idle));
  });

  it('knows when a click would place something', () => {
    const idle = { tool: 'select' as const, furnitureId: null, entourageId: null, stair: false, column: false };
    expect(isPlacingTool(idle)).toBe(false);
    expect(isPlacingTool({ ...idle, tool: 'furniture' })).toBe(false);
    for (const state of [{ ...idle, tool: 'wall' as const }, { ...idle, tool: 'window' as const }, { ...idle, tool: 'text' as const }, { ...idle, tool: 'measure' as const },
      { ...idle, tool: 'annotate' as const }, { ...idle, tool: 'furniture' as const, furnitureId: 'sofa' }, { ...idle, stair: true }, { ...idle, column: true }, { ...idle, entourageId: 'person' }]) {
      expect(isPlacingTool(state), toolKey(state)).toBe(true);
    }
  });
});

describe('announcing the open project', () => {
  let stop: () => void;
  beforeEach(() => {
    selectedTool.set('select'); placingFurnitureId.set(null); selectedElementId.set(null); selectedElementIds.set(new Set());
    loadProject(roomProject());
    stop = startPlanAnnouncements();
  });
  afterEach(() => stop());

  it('is silent about the project it starts with and about a newly opened one', () => {
    expect(heard(() => {})).toBe('');
    expect(heard(() => loadProject(roomProject()))).toBe('');
  });

  it('announces an added wall, door and piece of furniture, and a deletion', () => {
    let wall = '';
    expect(heard(() => { wall = addWall({ x: 0, y: 500 }, { x: 320, y: 500 }); })).toBe('Wall added, 3.2 m');
    expect(heard(() => { addDoor(wall, 0.5); selectedTool.set('select'); })).toBe('Door added to wall');
    let sofa = '';
    expect(heard(() => { sofa = addFurniture('sofa', { x: 100, y: 100 }); selectedElementId.set(sofa); })).toBe('Sofa added');
    expect(heard(() => { removeElement(sofa); selectedElementId.set(null); })).toBe('Sofa deleted');
    expect(heard(() => removeWall(wall))).toBe('Wall deleted');
  });

  it('says nothing while an element is moved', () => {
    const sofa = addFurniture('sofa', { x: 100, y: 100 });
    expect(heard(() => moveFurniture(sofa, { x: 150, y: 100 }))).toBe('');
  });

  it('announces Undo and Redo with the step\'s name instead of what came and went', () => {
    addWall({ x: 0, y: 500 }, { x: 320, y: 500 });
    expect(heard(() => undo())).toBe('Undone: Added wall');
    expect(heard(() => redo())).toBe('Redone: Added wall');
    addFurniture('sofa', { x: 100, y: 100 });
    expect(heard(() => jumpToUndoStep(0))).toBe('Undone: 2 steps');
    expect(heard(() => undo())).toBe('');
  });

  it('announces the tool with what the same action added, and alone when only it changed', () => {
    selectedTool.set('door');
    const wall = get(currentProject)!.floors[0].walls[0].id;
    expect(heard(() => { addDoor(wall, 0.3); selectedTool.set('select'); })).toBe('Door added to wall. Tool: Select.');
    expect(heard(() => selectedTool.set('wall'))).toBe('Tool: Draw Wall');
    expect(heard(() => selectedTool.set('wall'))).toBe('');
    expect(heard(() => { selectedTool.set('furniture'); placingFurnitureId.set('sofa'); })).toBe('Placing: Sofa');
    expect(heard(() => toggleStairPlacement())).toBe('Placing: Stairs');
  });

  it('announces a selection, several, and its end', () => {
    const [first, second] = get(currentProject)!.floors[0].walls.map(wall => wall.id);
    expect(heard(() => selectedElementId.set(first))).toBe('Wall 4 m selected');
    expect(heard(() => selectedElementIds.set(new Set([first, second])))).toBe('2 elements selected');
    expect(heard(() => { selectedElementIds.set(new Set()); selectedElementId.set(null); })).toBe('Nothing selected');
  });

  it('announces the floor switched to', () => {
    const ground = get(currentProject)!.activeFloorId;
    addFloor('Attic', 'empty');
    flushAnnouncements();
    expect(heard(() => setActiveFloor(ground))).toMatch(/^Floor: /);
  });
});
