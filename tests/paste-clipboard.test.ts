import { get } from 'svelte/store';
import { beforeEach, expect, it } from 'vitest';
import type { Floor, Project, Wall } from '$lib/models/types';
import { createDefaultFloor, createDefaultProject, currentProject, loadProject, removeElement, selectedElementId, selectedElementIds, setActiveFloor, undo, undoHistoryStore } from '$lib/stores/project';
import { clipboardHasLooseOpenings, clipboardNotice, clipboardPropertiesApply, canPastePropertiesToSelection, copyPlanSelection, dismissClipboardNotice, pasteClipboardProperties, pastePlanClipboard,
  pastePropertiesToSelection, pasteWallTarget, planClipboard } from '$lib/stores/planClipboard';
import { pasteClipboardSelection } from '$lib/utils/duplicateSelection';
import { readProject } from '$lib/utils/projectValidation';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#444444', ...extra });
const ring = (prefix: string, w = 500, h = 400) => [wall(`${prefix}0`, 0, 0, w, 0), wall(`${prefix}1`, w, 0, w, h), wall(`${prefix}2`, w, h, 0, h), wall(`${prefix}3`, 0, h, 0, 0)];
const door = (id: string, wallId: string, position: number, width = 90) => ({ id, wallId, position, width, height: 210, type: 'single' as const, swingDirection: 'left' as const, flipSide: false });
const pane = (id: string, wallId: string, position: number, width = 120) => ({ id, wallId, position, width, height: 120, sillHeight: 90, type: 'standard' as const });
const counter = (prefix = 'new') => { let n = 0; return () => `${prefix}-${++n}`; };

/** A furnished ground floor and an upper floor with the same outer walls. */
function ground(): Floor {
  return { ...createDefaultFloor(0), id: 'ground', walls: ring('g'),
    rooms: [{ id: 'room', name: 'Studio', walls: ['g0', 'g1', 'g2', 'g3'], floorTexture: 'oak', area: 20 }],
    doors: [door('door', 'g0', .5)], windows: [pane('win', 'g2', .25), pane('win2', 'g2', .75, 80)],
    furniture: [{ id: 'sofa', catalogId: 'sofa', position: { x: 300, y: 200 }, rotation: 10, scale: { x: 1, y: 1, z: 1 } }],
    stairs: [{ id: 'stair', position: { x: 100, y: 200 }, rotation: 0, width: 80, depth: 140, riserCount: 14, direction: 'up', stairType: 'l-shaped' }],
    columns: [{ id: 'col', position: { x: 450, y: 100 }, rotation: 30, shape: 'square', diameter: 50, height: 300, color: '#cc22cc' }],
    entourage: [{ id: 'person', defId: 'person', position: { x: 200, y: 300 }, width: 100, rotation: 35 }],
    textAnnotations: [{ id: 'note', x: 100, y: 50, text: 'Note', fontSize: 16, color: '#123456', rotation: 0 }],
    measurements: [{ id: 'measure', x1: 100, y1: 100, x2: 300, y2: 100 }],
    annotations: [{ id: 'dim', x1: 100, y1: 300, x2: 300, y2: 300, offset: 40, label: 'Span' }],
    groups: [{ id: 'group', elementIds: ['sofa', 'person'] }] };
}
const upper = (walls: Wall[] = ring('u')): Floor => ({ ...createDefaultFloor(1), id: 'upper', walls });
const everything = (floor: Floor) => new Set([floor.walls, floor.doors, floor.windows, floor.furniture, floor.stairs, floor.columns, floor.entourage ?? [],
  floor.textAnnotations, floor.measurements, floor.annotations].flat().map(item => item.id));

function open(floors = [ground(), upper()]): Project {
  const project = { ...createDefaultProject('Two floors'), floors, activeFloorId: floors[0].id };
  loadProject(project);
  return get(currentProject)!;
}
const floorOf = (id: string) => get(currentProject)!.floors.find(floor => floor.id === id)!;

beforeEach(() => { planClipboard.set(null); dismissClipboardNotice(); });

it('pastes onto another floor in place: walls with their openings and saved room, objects, notes, measurements and groups', () => {
  const source = ground(), target = upper([]);
  const { ids, unplacedOpenings, missingModels } = pasteClipboardSelection(source, target, everything(source), counter(), { step: 0, sameFloor: false });
  expect([unplacedOpenings, missingModels]).toEqual([0, 0]);
  expect(ids).toHaveLength(14);
  expect(target.walls.map(w => [w.start, w.end])).toEqual(source.walls.map(w => [w.start, w.end]));
  expect(target.doors.map(d => [d.wallId, d.position])).toEqual([[target.walls[0].id, .5]]);
  expect(target.windows.map(w => [w.wallId, w.position])).toEqual([[target.walls[2].id, .25], [target.walls[2].id, .75]]);
  for (const key of ['furniture', 'stairs', 'columns', 'entourage', 'textAnnotations', 'measurements', 'annotations'] as const) {
    expect(target[key]!.map(item => ({ ...item, id: '' })), key).toEqual(source[key]!.map(item => ({ ...item, id: '' })));
    expect(target[key]![0].id).not.toBe(source[key]![0].id);
  }
  expect(target.groups).toEqual([{ id: expect.any(String), elementIds: [target.furniture[0].id, target.entourage![0].id] }]);
  expect(target.rooms).toEqual([{ id: expect.any(String), name: 'Studio', walls: target.walls.map(w => w.id), floorTexture: 'oak', area: 20 }]);
  expect(target.rooms[0].id).not.toBe('room');

  // A second paste onto that floor steps away by the usual 30 cm.
  const again = pasteClipboardSelection(source, target, new Set(['sofa', 'note', 'measure']), counter('second'), { step: 1, sameFloor: false });
  expect(again.ids).toHaveLength(3);
  expect(target.furniture[1].position).toEqual({ x: 330, y: 230 });
  expect(target.textAnnotations[1]).toMatchObject({ x: 130, y: 80 });
  expect(target.measurements[1]).toMatchObject({ x1: 130, y1: 130, x2: 330, y2: 130 });
});

it('keeps a same-floor paste as it was: 30 cm per step, no room copy, openings a tenth further along their wall', () => {
  const floor = ground(), source = structuredClone(floor);
  pasteClipboardSelection(source, floor, everything(source), counter(), { step: 2 });
  expect(floor.walls[4].start).toEqual({ x: 60, y: 60 });
  expect(floor.furniture[1].position).toEqual({ x: 360, y: 260 });
  expect(floor.rooms).toHaveLength(1);
  const alone = ground();
  expect(pasteClipboardSelection(structuredClone(alone), alone, new Set(['door']), counter()).ids).toEqual(['new-1']);
  expect(alone.doors[1]).toMatchObject({ wallId: 'g0', position: .6 });
});

it('puts a door or window copied without its wall on the wall under it upstairs, and reports those with no wall there', () => {
  const source = ground();
  // Upstairs the front wall is drawn the other way round and 10 cm off; nothing is above the back wall.
  const target = upper([wall('front', 520, 10, -20, 10), wall('side', 500, 0, 500, 400)]);
  const first = pasteClipboardSelection(source, target, new Set(['door', 'win', 'sofa']), counter(), { step: 0, sameFloor: false });
  expect(first).toEqual({ ids: ['new-1', 'new-2'], unplacedOpenings: 1, missingModels: 0 });
  // The door's centre, x = 250, is 270 cm along the 540 cm wall from its start at x = 520.
  expect(target.doors).toEqual([{ ...door('new-1', 'front', .5) }]);
  expect(target.windows).toEqual([]);
  expect(target.furniture[0].position).toEqual({ x: 300, y: 200 });
  // Pasted again, it steps a tenth of that wall along, like a copy kept on its own wall.
  pasteClipboardSelection(source, target, new Set(['door']), counter('second'), { step: 1, sameFloor: false });
  expect(target.doors[1]).toMatchObject({ wallId: 'front', position: .6 });
  // A wall id that happens to exist on the other floor is not trusted.
  const twin = upper([wall('g0', 0, 900, 500, 900)]);
  expect(pasteClipboardSelection(source, twin, new Set(['door']), counter(), { step: 0, sameFloor: false })).toEqual({ ids: [], unplacedOpenings: 1, missingModels: 0 });
  // On its own floor a door whose wall was deleted is reported too, unless a wall was drawn there again.
  const gone = ground(); gone.walls = gone.walls.filter(w => w.id !== 'g0'); gone.doors = [];
  expect(pasteClipboardSelection(source, gone, new Set(['door']), counter())).toEqual({ ids: [], unplacedOpenings: 1, missingModels: 0 });
  gone.walls.push(wall('redrawn', 0, 0, 500, 0));
  expect(pasteClipboardSelection(source, gone, new Set(['door']), counter()).ids).toHaveLength(1);
  expect(gone.doors[0]).toMatchObject({ wallId: 'redrawn', position: .6 });
});

it('puts copied openings on the selected wall: under the pointer, else at the same relative position, keeping their spacing', () => {
  const source = ground();
  const place = (options: object, ids = ['win', 'win2'], floor = ground()) => {
    const result = pasteClipboardSelection(source, floor, new Set(ids), counter(), options);
    return { result, pasted: [...floor.doors.slice(1), ...floor.windows.slice(2)], floor };
  };
  // g2 runs from x = 500 to 0 (500 cm): the windows are at 125 and 375 cm, 250 cm apart. g1 is 400 cm long.
  let { result, pasted } = place({ wallId: 'g1' });
  expect(result).toEqual({ ids: ['new-1', 'new-2'], unplacedOpenings: 0, missingModels: 0 });
  expect(pasted.map(w => w.wallId)).toEqual(['g1', 'g1']);
  expect((pasted[1].position - pasted[0].position) * 400).toBeCloseTo(250, 9);
  // The run 65…415 cm has its middle at 240 of 500 cm, which is 192 of 400 cm: centres 77 and 327.
  expect(pasted[0].position * 400).toBeCloseTo(77, 9);
  // Pointer 20 cm beside g1 and 300 cm down it: the run is centred there, then moved back onto the wall.
  ({ pasted } = place({ wallId: 'g1', pointer: { x: 520, y: 300 } }));
  expect((pasted[1].position - pasted[0].position) * 400).toBeCloseTo(250, 9);
  expect(pasted[1].position * 400 + 40).toBeCloseTo(400, 9);
  // A pointer out of reach of the wall is ignored.
  ({ pasted } = place({ wallId: 'g1', pointer: { x: 700, y: 300 } }));
  expect(pasted[0].position * 400).toBeCloseTo(77, 9);
  // One door at the pointer; a door and a window copied from different walls each keep their own relative position.
  ({ pasted } = place({ wallId: 'g3', pointer: { x: 0, y: 100 } }, ['door']));
  expect(pasted).toEqual([{ ...door('new-1', 'g3', .75) }]);
  ({ pasted } = place({ wallId: 'g1' }, ['door', 'win']));
  expect(pasted.map(o => [o.wallId, o.position])).toEqual([['g1', .5], ['g1', .25]]);
  // Selecting the opening's own wall: under the pointer it lands there; without, it steps along as before.
  ({ pasted } = place({ wallId: 'g0', pointer: { x: 100, y: 5 } }, ['door']));
  expect(pasted[0]).toMatchObject({ wallId: 'g0', position: .2 });
  ({ pasted } = place({ wallId: 'g0', step: 2 }, ['door']));
  expect(pasted[0]).toMatchObject({ wallId: 'g0', position: .7 });
  // A selected wall on another floor takes openings that have no wall under them.
  const target = upper([wall('far', 0, 900, 1000, 900)]);
  expect(pasteClipboardSelection(source, target, new Set(['door', 'win']), counter(), { step: 0, sameFloor: false, wallId: 'far' }).unplacedOpenings).toBe(0);
  expect(target.doors[0]).toMatchObject({ wallId: 'far', position: .5 });
  expect(target.windows[0]).toMatchObject({ wallId: 'far', position: .25 });
  // An unknown wall id falls back to the usual rules.
  ({ pasted } = place({ wallId: 'nowhere' }, ['door']));
  expect(pasted[0]).toMatchObject({ wallId: 'g0', position: .6 });
  // A wall pasted with its openings takes them along, whatever is selected.
  const carried = place({ wallId: 'g1' }, ['g0', 'door']);
  expect(carried.pasted[0].wallId).toBe(carried.floor.walls[4].id);
});

it('leaves out furniture whose custom model is gone and photo references the project no longer holds', () => {
  const source = ground();
  source.furniture = [
    { id: 'kept', catalogId: 'custom-model', customModelId: 'm1', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, details: { photos: ['a.jpg', 'gone.jpg'], note: 'n' } },
    { id: 'lost', catalogId: 'custom-model', customModelId: 'm2', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  source.groups = [{ id: 'group', elementIds: ['kept', 'lost'] }];
  source.rooms[0].details = { photos: ['gone.jpg', 'b.png'] };
  const target = upper([]);
  const result = pasteClipboardSelection(source, target, new Set(['kept', 'lost', 'g0', 'g1', 'g2', 'g3']), counter(),
    { step: 0, sameFloor: false, modelIds: new Set(['m1']), assetNames: new Set(['a.jpg', 'b.png']) });
  expect(result.missingModels).toBe(1);
  expect(target.furniture).toEqual([{ ...source.furniture[0], id: expect.any(String), details: { photos: ['a.jpg'], note: 'n' } }]);
  expect(target.rooms[0].details).toEqual({ photos: ['b.png'] });
  expect(target.groups).toEqual([]);
  expect(source.furniture[0].details!.photos).toEqual(['a.jpg', 'gone.jpg']);
  // Without the project's lists (plain duplication) nothing is checked.
  expect(pasteClipboardSelection(source, upper([]), new Set(['lost']), counter()).ids).toHaveLength(1);
});

it('the clipboard pastes in place on another floor first, then steps; the floor copied from steps from the start', () => {
  open();
  expect(copyPlanSelection(['sofa', 'note', 'room', 'missing'])).toBe(true);
  expect(get(planClipboard)!.ids).toEqual(['sofa', 'note']);
  setActiveFloor('upper');
  expect(pastePlanClipboard()).toBe(true);
  expect(floorOf('upper').furniture.map(f => f.position)).toEqual([{ x: 300, y: 200 }]);
  expect(get(selectedElementIds)).toEqual(new Set([floorOf('upper').furniture[0].id, floorOf('upper').textAnnotations[0].id]));
  expect(get(selectedElementId)).toBe(floorOf('upper').furniture[0].id);
  pastePlanClipboard();
  expect(floorOf('upper').furniture.map(f => f.position)).toEqual([{ x: 300, y: 200 }, { x: 330, y: 230 }]);
  // One Undo per paste.
  expect(get(undoHistoryStore).entries.map(entry => entry.description)).toEqual(['Pasted selection', 'Pasted selection']);
  undo();
  expect(floorOf('upper').furniture).toHaveLength(1);
  setActiveFloor('ground');
  pastePlanClipboard(); pastePlanClipboard();
  expect(floorOf('ground').furniture.map(f => f.position)).toEqual([{ x: 300, y: 200 }, { x: 330, y: 230 }, { x: 360, y: 260 }]);
  expect(readProject(get(currentProject)!).floors).toHaveLength(2);
  expect(get(clipboardNotice)).toBeNull();
});

it('the clipboard puts openings on the selected wall, says when some had no wall, and never keeps a tracing image', () => {
  const floors = [ground(), upper([wall('front', 0, 0, 500, 0), wall('extra', 0, 700, 800, 700)])];
  floors[0].backgroundImage = { dataUrl: 'data:image/png;base64,AAAA', position: { x: 0, y: 0 }, scale: 1, opacity: 1, rotation: 0, locked: false };
  open(floors);
  expect(pasteWallTarget(new Set(['g1']))).toBe('g1');
  expect(pasteWallTarget(new Set(['g1', 'g2']))).toBeNull();
  expect(pasteWallTarget(new Set(['door']))).toBeNull();
  copyPlanSelection(['door', 'win']);
  expect(get(planClipboard)!.floor.backgroundImage).toBeUndefined();
  expect(clipboardHasLooseOpenings(get(planClipboard))).toBe(true);
  setActiveFloor('upper');
  // The door has a wall above it; the window's wall does not exist upstairs.
  pastePlanClipboard();
  expect(floorOf('upper').doors).toMatchObject([{ wallId: 'front', position: .5 }]);
  expect(floorOf('upper').windows).toEqual([]);
  expect(get(clipboardNotice)).toEqual({ tone: 'problem', message: 'clipboard.noWallOne', values: { count: 1 } });
  // With a wall selected both go there, under the pointer, and the notice clears.
  pastePlanClipboard({ wallId: pasteWallTarget(new Set(['extra'])), pointer: { x: 400, y: 690 } });
  expect(floorOf('upper').doors[1]).toMatchObject({ wallId: 'extra', position: .5 });
  expect(floorOf('upper').windows).toMatchObject([{ wallId: 'extra', position: .5 }]);
  expect(get(clipboardNotice)).toBeNull();
  // Nothing placed at all: no history entry, selection untouched, two openings reported.
  open([ground(), upper([])]);
  copyPlanSelection(['door', 'win']);
  setActiveFloor('upper');
  expect(pastePlanClipboard()).toBe(true);
  expect(get(undoHistoryStore).entries).toEqual([]);
  expect(get(selectedElementIds).size).toBe(0);
  expect(get(clipboardNotice)).toEqual({ tone: 'problem', message: 'clipboard.noWallMany', values: { count: 2 } });
  // Switching floors clears the notice.
  setActiveFloor('ground');
  expect(get(clipboardNotice)).toBeNull();
  // A wall copied along makes the openings its own: nothing loose.
  copyPlanSelection(['door', 'g0']);
  expect(clipboardHasLooseOpenings(get(planClipboard))).toBe(false);
});

it('the clipboard pastes properties, reports each outcome, survives deleting the copied item and belongs to one project', () => {
  const project = open();
  expect(pasteClipboardProperties(['win2'])).toBe(false);
  expect(pastePlanClipboard()).toBe(false);
  copyPlanSelection(['win']);
  expect(clipboardPropertiesApply(get(planClipboard), floorOf('ground'), ['door'])).toBe(false);
  expect(clipboardPropertiesApply(get(planClipboard), floorOf('ground'), ['door', 'win2'])).toBe(true);
  removeElement('win');
  selectedElementIds.set(new Set()); selectedElementId.set('win2');
  expect(get(canPastePropertiesToSelection)).toBe(true);
  expect(pastePropertiesToSelection()).toBe(true);
  expect(floorOf('ground').windows).toEqual([{ ...pane('win2', 'g2', .75, 120) }]);
  expect(get(clipboardNotice)).toEqual({ tone: 'done', message: 'clipboard.propertiesOne', values: { count: 1 } });
  expect(get(undoHistoryStore).entries.at(-1)!.description).toBe('Pasted properties');
  undo();
  expect(floorOf('ground').windows[0].width).toBe(80);

  pasteClipboardProperties(['win2', 'door', 'sofa']);
  expect(get(clipboardNotice)).toEqual({ tone: 'done', message: 'clipboard.propertiesSome', values: { count: 1, total: 3 } });
  pasteClipboardProperties(['door']);
  expect(get(clipboardNotice)).toEqual({ tone: 'problem', message: 'clipboard.propertiesOtherKind' });
  pasteClipboardProperties([]);
  expect(get(clipboardNotice)).toEqual({ tone: 'problem', message: 'clipboard.propertiesNoTarget' });
  selectedElementId.set('door');
  expect(get(canPastePropertiesToSelection)).toBe(false);
  copyPlanSelection(['measure']);
  expect(get(clipboardNotice)).toBeNull();
  pasteClipboardProperties(['measure']);
  expect(get(clipboardNotice)).toEqual({ tone: 'problem', message: 'clipboard.propertiesNone' });
  // The same properties reach a window on another floor.
  copyPlanSelection(['win2']);
  setActiveFloor('upper');
  expect(get(planClipboard)).not.toBeNull();
  // Opening another project empties the clipboard.
  loadProject({ ...createDefaultProject('Other'), id: `${project.id}-other` });
  expect(get(planClipboard)).toBeNull();
  expect(get(clipboardNotice)).toBeNull();
});
