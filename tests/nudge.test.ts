import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Floor, Wall } from '$lib/models/types';
import { currentProject, detectedRoomsStore, loadProject, nudgeSelection, redo, undo, undoHistoryStore } from '$lib/stores/project';
import { nudgeDelta, nudgedOpeningPosition, nudgeFloor, nudgeKeyOf, nudgeStep, nudgeStepLabel } from '$lib/utils/nudge';
import { roomProject } from './fixtures/project';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#eeeeee' });

/** A 400 × 300 room (a-0 top, a-1 right, a-2 bottom, a-3 left) with one of everything that can be moved. */
function plan(): Floor {
  const floor = roomProject().floors[0];
  floor.doors = [{ id: 'door', wallId: 'a-0', position: 0.5, width: 90, height: 210, type: 'single', swingDirection: 'left' } as Floor['doors'][number]];
  floor.windows = [{ id: 'window', wallId: 'a-1', position: 0.5, width: 100, height: 120, sillHeight: 90, type: 'standard' } as Floor['windows'][number]];
  floor.furniture = [
    { id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
    { id: 'fixed', catalogId: 'sofa', position: { x: 300, y: 200 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, locked: true },
  ] as Floor['furniture'];
  floor.entourage = [{ id: 'person', defId: 'person', position: { x: 50, y: 50 }, width: 60, rotation: 0 },
    { id: 'tree', defId: 'person', position: { x: 60, y: 60 }, width: 60, rotation: 0, locked: true }];
  floor.stairs = [{ id: 'stair', position: { x: 200, y: 150 } } as NonNullable<Floor['stairs']>[number]];
  floor.columns = [{ id: 'column', position: { x: 20, y: 280 } } as NonNullable<Floor['columns']>[number]];
  floor.textAnnotations = [{ id: 'note', x: 10, y: 20, text: 'Note', fontSize: 16, color: '#000000' }] as Floor['textAnnotations'];
  floor.measurements = [{ id: 'measure', x1: 0, y1: 0, x2: 100, y2: 0 }] as Floor['measurements'];
  floor.annotations = [{ id: 'dimension', x1: 0, y1: 300, x2: 400, y2: 300, offset: 40 }] as Floor['annotations'];
  floor.guides = [{ id: 'across', orientation: 'horizontal', position: 120 }, { id: 'upright', orientation: 'vertical', position: 80 }];
  return floor;
}
const ids = (...list: string[]) => new Set(list);

describe('steps and keys', () => {
  it('moves 1 cm, 10 cm with Shift; half an inch and six inches in feet and inches', () => {
    expect([nudgeStep('metric', false), nudgeStep('metric', true)]).toEqual([1, 10]);
    expect([nudgeStep('imperial', false), nudgeStep('imperial', true)]).toEqual([1.27, 15.24]);
    expect([nudgeStepLabel('metric', false), nudgeStepLabel('metric', true), nudgeStepLabel('imperial', false), nudgeStepLabel('imperial', true)])
      .toEqual(['1 cm', '10 cm', '1/2"', '6"']);
  });
  it('maps the arrows to the screen: up is toward the top', () => {
    expect(nudgeDelta('ArrowLeft', 1)).toEqual({ x: -1, y: 0 });
    expect(nudgeDelta('ArrowRight', 10)).toEqual({ x: 10, y: 0 });
    expect(nudgeDelta('ArrowUp', 1)).toEqual({ x: 0, y: -1 });
    expect(nudgeDelta('ArrowDown', 1)).toEqual({ x: 0, y: 1 });
  });
  it('leaves arrows with Ctrl, Cmd or Alt, and other keys, alone', () => {
    const press = (key: string, held: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey', boolean>> = {}) =>
      nudgeKeyOf({ key, ctrlKey: false, metaKey: false, altKey: false, ...held });
    expect(press('ArrowLeft')).toBe('ArrowLeft');
    expect(press('ArrowUp', { ctrlKey: true })).toBeNull();
    expect(press('ArrowUp', { metaKey: true })).toBeNull();
    expect(press('ArrowUp', { altKey: true })).toBeNull();
    expect(press('a')).toBeNull();
    expect(press('Home')).toBeNull();
  });
});

describe('nudgeFloor', () => {
  it('moves every kind of free element by the exact step and nothing else', () => {
    const floor = plan(), before = structuredClone(floor);
    const outcome = nudgeFloor(floor, ids('sofa', 'person', 'stair', 'column', 'note', 'measure', 'dimension'), { x: 1, y: 0 });
    expect(outcome).toEqual({ moved: 7, locked: 0, blocked: false });
    expect(floor.furniture[0].position).toEqual({ x: 101, y: 100 });
    expect(floor.entourage![0].position).toEqual({ x: 51, y: 50 });
    expect(floor.stairs![0].position).toEqual({ x: 201, y: 150 });
    expect(floor.columns![0].position).toEqual({ x: 21, y: 280 });
    expect(floor.textAnnotations![0]).toMatchObject({ x: 11, y: 20 });
    expect(floor.measurements![0]).toMatchObject({ x1: 1, y1: 0, x2: 101, y2: 0 });
    expect(floor.annotations![0]).toMatchObject({ x1: 1, y1: 300, x2: 401, y2: 300, offset: 40 });
    expect(floor.walls).toEqual(before.walls);
    expect(floor.furniture[1]).toEqual(before.furniture[1]);
    expect(floor.guides).toEqual(before.guides);
  });

  it('leaves locked furniture and symbols where they are and moves the rest of a mixed selection', () => {
    const floor = plan();
    expect(nudgeFloor(floor, ids('fixed', 'tree'), { x: 0, y: 10 })).toEqual({ moved: 0, locked: 2, blocked: false });
    expect(nudgeFloor(floor, ids('fixed', 'tree', 'sofa'), { x: 0, y: 10 })).toEqual({ moved: 1, locked: 2, blocked: false });
    expect(floor.furniture.map(item => item.position)).toEqual([{ x: 100, y: 110 }, { x: 300, y: 200 }]);
    expect(floor.entourage![1].position).toEqual({ x: 60, y: 60 });
  });

  it('moves a guide only across its own direction', () => {
    const floor = plan();
    expect(nudgeFloor(floor, ids('across'), { x: 1, y: 0 }).moved).toBe(0);
    expect(nudgeFloor(floor, ids('across'), { x: 0, y: -1 }).moved).toBe(1);
    expect(nudgeFloor(floor, ids('upright'), { x: 10, y: 0 }).moved).toBe(1);
    expect(floor.guides!.map(guide => guide.position)).toEqual([119, 90]);
  });

  it('moves a wall with the corners joined to it, as a wall drag does', () => {
    const floor = plan();
    expect(nudgeFloor(floor, ids('a-0'), { x: 0, y: -10 })).toEqual({ moved: 1, locked: 0, blocked: false });
    const [top, right, bottom, left] = floor.walls;
    expect([top.start, top.end]).toEqual([{ x: 0, y: -10 }, { x: 400, y: -10 }]);
    expect(right.start).toEqual({ x: 400, y: -10 });   // stretched to stay joined
    expect(right.end).toEqual({ x: 400, y: 300 });
    expect(left.end).toEqual({ x: 0, y: -10 });
    expect(left.start).toEqual({ x: 0, y: 300 });
    expect([bottom.start, bottom.end]).toEqual([{ x: 400, y: 300 }, { x: 0, y: 300 }]);
    expect(floor.doors[0].position).toBe(0.5);
  });

  it('moves selected walls rigidly together, curves included, and their openings with them', () => {
    const floor = plan();
    floor.walls[1].curvePoint = { x: 450, y: 150 };
    const all = ids(...floor.walls.map(item => item.id), 'door', 'window');
    expect(nudgeFloor(floor, all, { x: 10, y: 0 }).moved).toBe(6);
    expect(floor.walls.map(item => item.start)).toEqual([{ x: 10, y: 0 }, { x: 410, y: 0 }, { x: 410, y: 300 }, { x: 10, y: 300 }]);
    expect(floor.walls[1].curvePoint).toEqual({ x: 460, y: 150 });
    expect(floor.doors[0].position).toBe(0.5);
    expect(floor.windows[0].position).toBe(0.5);
  });

  it('carries the curve of an unselected wall held at both ends by the selection', () => {
    const floor = plan();
    floor.walls[1].curvePoint = { x: 450, y: 150 };
    nudgeFloor(floor, ids('a-0', 'a-2'), { x: 1, y: 0 });
    expect(floor.walls[1]).toMatchObject({ start: { x: 401, y: 0 }, end: { x: 401, y: 300 }, curvePoint: { x: 451, y: 150 } });
  });

  it('refuses a step that would collapse a joined wall, and changes nothing', () => {
    const floor = plan();
    // A 10 cm stub off the top-right corner, joined to a wall that runs down from its far end.
    floor.walls.push(wall('stub', 400, 0, 410, 0), wall('far', 410, 0, 410, 200));
    const before = structuredClone(floor);
    // 10 cm left would put both ends of the stub on one point.
    expect(nudgeFloor(floor, ids('far', 'sofa'), { x: -10, y: 0 })).toEqual({ moved: 0, locked: 0, blocked: true });
    expect(floor).toEqual(before);
    expect(nudgeFloor(floor, ids('far', 'sofa'), { x: -1, y: 0 })).toEqual({ moved: 2, locked: 0, blocked: false });
    expect(floor.walls.find(item => item.id === 'stub')!.end).toEqual({ x: 409, y: 0 });
  });

  it('ignores ids that are not on the floor and a zero or broken step', () => {
    const floor = plan(), before = structuredClone(floor);
    expect(nudgeFloor(floor, ids('room-1', 'gone'), { x: 1, y: 0 }).moved).toBe(0);
    expect(nudgeFloor(floor, ids('sofa'), { x: 0, y: 0 }).moved).toBe(0);
    expect(nudgeFloor(floor, ids('sofa'), { x: NaN, y: 0 }).moved).toBe(0);
    expect(nudgeFloor(floor, ids(), { x: 1, y: 0 }).moved).toBe(0);
    expect(floor).toEqual(before);
  });
});

describe('doors and windows slide along their wall', () => {
  const horizontal = wall('h', 0, 0, 400, 0), vertical = wall('v', 400, 0, 400, 300);
  it('moves by the exact step for the keys along the wall and not at all for the other two', () => {
    expect(nudgedOpeningPosition(horizontal, 0.5, { x: 1, y: 0 })).toBeCloseTo(0.5025, 12);
    expect(nudgedOpeningPosition(horizontal, 0.5, { x: -10, y: 0 })).toBeCloseTo(0.475, 12);
    expect(nudgedOpeningPosition(horizontal, 0.5, { x: 0, y: 1 })).toBe(0.5);
    expect(nudgedOpeningPosition(horizontal, 0.5, { x: 0, y: -1 })).toBe(0.5);
    expect(nudgedOpeningPosition(vertical, 0.5, { x: 0, y: 3 })).toBeCloseTo(0.51, 12);
    expect(nudgedOpeningPosition(vertical, 0.5, { x: 0, y: -3 })).toBeCloseTo(0.49, 12);
    expect(nudgedOpeningPosition(vertical, 0.5, { x: 1, y: 0 })).toBe(0.5);
  });
  it('follows the key on screen whichever way the wall was drawn', () => {
    const reversed = wall('r', 400, 0, 0, 0);
    expect(nudgedOpeningPosition(reversed, 0.5, { x: 1, y: 0 })).toBeCloseTo(0.4975, 12);
    const upward = wall('u', 0, 300, 0, 0);
    expect(nudgedOpeningPosition(upward, 0.5, { x: 0, y: -3 })).toBeCloseTo(0.51, 12);
  });
  it('picks the nearer axis on a slanted wall, left and right at exactly 45°, and moves the full step along it', () => {
    const shallow = wall('s', 0, 0, 400, 300);   // 500 cm long, closer to horizontal
    expect(nudgedOpeningPosition(shallow, 0.5, { x: 10, y: 0 })).toBeCloseTo(0.52, 12);
    expect(nudgedOpeningPosition(shallow, 0.5, { x: 0, y: 10 })).toBe(0.5);
    const steep = wall('t', 0, 0, 300, 400);
    expect(nudgedOpeningPosition(steep, 0.5, { x: 10, y: 0 })).toBe(0.5);
    expect(nudgedOpeningPosition(steep, 0.5, { x: 0, y: -10 })).toBeCloseTo(0.48, 12);
    const diagonal = wall('d', 0, 0, 300, 300);
    expect(nudgedOpeningPosition(diagonal, 0.5, { x: -1, y: 0 })).toBeLessThan(0.5);
    expect(nudgedOpeningPosition(diagonal, 0.5, { x: 0, y: 1 })).toBe(0.5);
  });
  it('stops where a drag stops, 10% from each end, and never jumps an opening already beyond that', () => {
    expect(nudgedOpeningPosition(horizontal, 0.899, { x: 10, y: 0 })).toBe(0.9);
    expect(nudgedOpeningPosition(horizontal, 0.9, { x: 10, y: 0 })).toBe(0.9);
    expect(nudgedOpeningPosition(horizontal, 0.1, { x: -1, y: 0 })).toBe(0.1);
    expect(nudgedOpeningPosition(horizontal, 0.95, { x: 1, y: 0 })).toBe(0.95);
    expect(nudgedOpeningPosition(horizontal, 0.95, { x: -1, y: 0 })).toBeCloseTo(0.9475, 12);
  });
  it('slides along a curved wall and stays on it', () => {
    const curved = { ...horizontal, curvePoint: { x: 200, y: 200 } };
    const next = nudgedOpeningPosition(curved, 0.5, { x: 10, y: 0 });
    expect(next).toBeGreaterThan(0.5);
    expect(next).toBeLessThan(0.55);
    expect(nudgedOpeningPosition(curved, 0.5, { x: 0, y: 10 })).toBe(0.5);
    expect(nudgedOpeningPosition(curved, 0.9, { x: 10, y: 0 })).toBe(0.9);
  });
  it('slides a selected opening on a wall that stays, inside a mixed selection', () => {
    const floor = plan();
    expect(nudgeFloor(floor, ids('door', 'window', 'sofa'), { x: 10, y: 0 })).toEqual({ moved: 2, locked: 0, blocked: false });
    expect(floor.doors[0].position).toBeCloseTo(0.525, 12);   // top wall runs left to right
    expect(floor.windows[0].position).toBe(0.5);              // right wall is vertical
    expect(floor.furniture[0].position).toEqual({ x: 110, y: 100 });
  });
});

describe('nudgeSelection in the project store', () => {
  const floor = () => get(currentProject)!.floors[0];
  const history = () => get(undoHistoryStore).entries.map(entry => entry.description);
  beforeEach(() => {
    const project = roomProject();
    project.floors[0] = { ...project.floors[0], ...plan(), id: project.floors[0].id };
    loadProject(project);
    detectedRoomsStore.set([]);
  });
  afterEach(() => vi.useRealTimers());

  it('records one Undo step per press and restores the place exactly', () => {
    const steps = history().length;
    expect(nudgeSelection(ids('sofa'), { x: 1, y: 0 }, 'nudge:1').moved).toBe(1);
    expect(nudgeSelection(ids('sofa'), { x: 1, y: 0 }, 'nudge:2').moved).toBe(1);
    expect(floor().furniture[0].position).toEqual({ x: 102, y: 100 });
    expect(history().slice(steps)).toEqual(['Moved plan geometry', 'Moved plan geometry']);
    undo();
    expect(floor().furniture[0].position).toEqual({ x: 101, y: 100 });
    undo();
    expect(floor().furniture[0].position).toEqual({ x: 100, y: 100 });
    redo();
    expect(floor().furniture[0].position).toEqual({ x: 101, y: 100 });
  });

  it('joins the repeats of one held key into a single Undo step', () => {
    vi.useFakeTimers();
    const steps = history().length;
    for (let i = 0; i < 5; i++) { nudgeSelection(ids('sofa'), { x: 10, y: 0 }, 'nudge:7'); vi.advanceTimersByTime(40); }
    expect(floor().furniture[0].position).toEqual({ x: 150, y: 100 });
    expect(history().length).toBe(steps + 1);
    // The next press is a step of its own even when it follows at once.
    nudgeSelection(ids('sofa'), { x: 10, y: 0 }, 'nudge:8');
    expect(history().length).toBe(steps + 2);
    undo(); undo();
    expect(floor().furniture[0].position).toEqual({ x: 100, y: 100 });
  });

  it('adds no Undo step and keeps Redo when nothing can move', () => {
    nudgeSelection(ids('sofa'), { x: 1, y: 0 }, 'nudge:1');
    undo();
    const steps = history().length, before = JSON.stringify(get(currentProject));
    expect(nudgeSelection(ids('fixed'), { x: 1, y: 0 }, 'nudge:2')).toEqual({ moved: 0, locked: 1, blocked: false });
    expect(nudgeSelection(ids('door'), { x: 0, y: 1 }, 'nudge:3').moved).toBe(0);
    expect(JSON.stringify(get(currentProject))).toBe(before);
    expect(history().length).toBe(steps);
    redo();
    expect(floor().furniture[0].position).toEqual({ x: 101, y: 100 });
  });
});

describe('locked walls', () => {
  it('moves nothing when the selection holds a locked wall, and says so', () => {
    const floor = plan();
    floor.walls[0].locked = true;
    const before = structuredClone(floor);
    expect(nudgeFloor(floor, ids('a-0', 'sofa'), { x: 0, y: 1 })).toMatchObject({ moved: 0, blocked: true, wallLocked: true });
    expect(floor).toEqual(before);
  });
  it('lets go of a corner joined to a locked wall, which stays where it is', () => {
    const floor = plan();
    floor.walls[1].locked = true; // right wall, joined to the top wall's end
    const right = structuredClone(floor.walls[1]);
    expect(nudgeFloor(floor, ids('a-0'), { x: 0, y: -10 })).toMatchObject({ moved: 1, blocked: false });
    expect(floor.walls[1]).toEqual(right);
    expect([floor.walls[0].start.y, floor.walls[0].end.y]).toEqual([-10, -10]);
    // The unlocked neighbour still follows its corner.
    expect([floor.walls[3].start, floor.walls[3].end]).toContainEqual({ x: 0, y: -10 });
  });
});
