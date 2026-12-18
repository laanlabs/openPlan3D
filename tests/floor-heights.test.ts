import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { addFloor, addWall, currentProject, loadProject, redo, setActiveFloor, setFloorWallHeight, undo, undoHistoryStore, updateWall } from '$lib/stores/project';
import { setEditorMode, viewOnly } from '$lib/stores/viewOnly';
import { DEFAULT_WALL_HEIGHT, floorWallHeights, levelWalls, newWallHeight } from '$lib/utils/floorHeights';
import { placePreset, roomPresets } from '$lib/utils/roomPresets';
import { getWallEndHeight, getWallStartHeight, type Wall } from '$lib/models/types';
import { rectangleWalls, roomProject } from './fixtures/project';

// Settings → Project → Heights (#174, point 3): one field sets the height of every wall of a floor, and a
// new wall is as high as the walls of its floor.

const wall = (id: string, over: Partial<Wall> = {}): Wall => ({ id, start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, thickness: 15, height: 280, color: '#444444', ...over });
const floors = () => get(currentProject)!.floors;
const heights = (walls: Wall[]) => walls.map(w => [w.height, getWallStartHeight(w), getWallEndHeight(w)]);
const steps = () => get(undoHistoryStore).entries.length;

describe('the wall heights of a floor', () => {
  it('names the height all walls share, or the range when they differ', () => {
    expect(floorWallHeights([])).toBeNull();
    expect(floorWallHeights(rectangleWalls())).toEqual({ min: 250, max: 250, level: 250 });
    // A legacy wall has `height` only; a sloped one differs between its own ends.
    expect(floorWallHeights([wall('a', { height: 240 }), wall('b', { height: 280, startHeight: 280, endHeight: 280 })])).toEqual({ min: 240, max: 280, level: null });
    expect(floorWallHeights([wall('slope', { height: 300, startHeight: 200, endHeight: 300 })])).toEqual({ min: 200, max: 300, level: null });
    // Rounding noise from a unit conversion is not a difference.
    expect(floorWallHeights([wall('a', { height: 243.84 }), wall('b', { height: 243.84000001 })])?.level).toBeCloseTo(243.84);
  });

  it('gives a new wall the height most level walls of the floor have, and 280 cm without one', () => {
    expect(DEFAULT_WALL_HEIGHT).toBe(280);
    expect(newWallHeight([])).toBe(280);
    expect(newWallHeight(rectangleWalls())).toBe(250);
    expect(newWallHeight([wall('a', { height: 240 }), wall('b', { height: 260 }), wall('c', { height: 260 })])).toBe(260);
    expect(newWallHeight([wall('a', { height: 240 }), wall('b', { height: 240 }), wall('c', { height: 260 })])).toBe(240);
    // Equally common: the height used last.
    expect(newWallHeight([wall('a', { height: 240 }), wall('b', { height: 260 })])).toBe(260);
    expect(newWallHeight([wall('a', { height: 260 }), wall('b', { height: 240 })])).toBe(240);
    // A sloped wall has no one height and a flattened wall is none to copy.
    expect(newWallHeight([wall('slope', { height: 300, startHeight: 200, endHeight: 300 })])).toBe(280);
    expect(newWallHeight([wall('slope', { height: 300, startHeight: 200, endHeight: 300 }), wall('a', { height: 230 })])).toBe(230);
    expect(newWallHeight([wall('flat', { height: 0, startHeight: 0, endHeight: 0 })])).toBe(280);
  });

  it('levels every wall, sloped ones too, and reports whether anything changed', () => {
    const walls = [wall('legacy', { height: 240 }), wall('slope', { height: 300, startHeight: 200, endHeight: 300 }), wall('same', { height: 260, startHeight: 260, endHeight: 260 })];
    expect(levelWalls(walls, 260)).toBe(true);
    expect(heights(walls)).toEqual([[260, 260, 260], [260, 260, 260], [260, 260, 260]]);
    expect(levelWalls(walls, 260)).toBe(false);
    // A wall saved with `height` alone already has that height at both ends and is not rewritten.
    const legacy = [wall('legacy', { height: 240 })];
    expect(levelWalls(legacy, 240)).toBe(false);
    expect(legacy[0]).not.toHaveProperty('startHeight');
    for (const value of [NaN, Infinity, -1, '250' as unknown as number]) expect(levelWalls(walls, value)).toBe(false);
    expect(heights(walls)).toEqual([[260, 260, 260], [260, 260, 260], [260, 260, 260]]);
  });
});

describe('the store', () => {
  beforeEach(() => loadProject(roomProject()));
  afterEach(() => viewOnly.set(false));

  it('sets the height of every wall of a floor in one Undo step and makes sloped walls level', () => {
    const ground = floors()[0];
    updateWall(ground.walls[0].id, { startHeight: 180, endHeight: 320 });
    const before = structuredClone(floors()[0].walls), history = steps();
    setFloorWallHeight(ground.id, 265.5);
    expect(heights(floors()[0].walls)).toEqual(Array(4).fill([265.5, 265.5, 265.5]));
    expect(steps()).toBe(history + 1);
    expect(get(undoHistoryStore).entries.at(-1)!.description).toBe('Changed wall heights');
    // Nothing else about the walls changed.
    expect(floors()[0].walls.map(({ height: _h, startHeight: _s, endHeight: _e, ...rest }) => rest)).toEqual(before.map(({ height: _h, startHeight: _s, endHeight: _e, ...rest }) => rest));
    undo();
    expect(floors()[0].walls).toEqual(before);
    redo();
    expect(floorWallHeights(floors()[0].walls)).toEqual({ min: 265.5, max: 265.5, level: 265.5 });
  });

  it('changes the floor it is asked for, also when that is not the one on screen', () => {
    addFloor(undefined, 'copy');
    const [ground, upper] = floors();
    expect(get(currentProject)!.activeFloorId).toBe(upper.id);
    const history = steps();
    setFloorWallHeight(ground.id, 300);
    expect(floorWallHeights(floors()[0].walls)?.level).toBe(300);
    expect(floorWallHeights(floors()[1].walls)?.level).toBe(250);
    expect(get(currentProject)!.activeFloorId).toBe(upper.id);
    expect(steps()).toBe(history + 1);
    undo();
    expect(floorWallHeights(floors()[0].walls)?.level).toBe(250);
  });

  it('records nothing for the height the walls already have, an invalid height, a floor without walls or a missing floor', () => {
    const ground = floors()[0].id;
    addFloor(undefined, 'empty');
    const empty = floors()[1].id, history = steps(), before = JSON.stringify(floors());
    setFloorWallHeight(ground, 250);
    for (const value of [NaN, Infinity, -5, '300' as unknown as number]) setFloorWallHeight(ground, value);
    setFloorWallHeight(empty, 300);
    setFloorWallHeight('missing', 300);
    expect(steps()).toBe(history);
    expect(JSON.stringify(floors())).toBe(before);
  });

  it('is refused in Look', () => {
    const ground = floors()[0].id, before = JSON.stringify(floors()), history = steps();
    setEditorMode('look');
    setFloorWallHeight(ground, 300);
    expect(JSON.stringify(floors())).toBe(before);
    expect(steps()).toBe(history);
  });

  it('draws a new wall as high as the walls of its floor', () => {
    const ground = floors()[0];
    const added = (id: string) => get(currentProject)!.floors.flatMap(floor => floor.walls).find(w => w.id === id)!;
    // The fixture's walls are 250 cm.
    expect(heights([added(addWall({ x: 0, y: 150 }, { x: 400, y: 150 }))])).toEqual([[250, 250, 250]]);
    setFloorWallHeight(ground.id, 265);
    expect(heights([added(addWall({ x: 200, y: 0 }, { x: 200, y: 300 }))])).toEqual([[265, 265, 265]]);
    // One wall changed by hand does not change what most walls have.
    updateWall(ground.walls[0].id, { height: 120 });
    expect(added(addWall({ x: 100, y: 0 }, { x: 100, y: 300 })).height).toBe(265);
    // An empty floor starts at 280 cm, and a room preset placed on it keeps that for all its walls.
    addFloor(undefined, 'empty');
    expect(added(addWall({ x: 0, y: 0 }, { x: 400, y: 0 })).height).toBe(280);
    setActiveFloor(ground.id);
    const count = floors()[0].walls.length;
    placePreset(roomPresets[0], { x: 2000, y: 2000 });
    expect(floors()[0].walls.slice(count).map(w => w.height)).toEqual(Array(floors()[0].walls.length - count).fill(265));
    expect(floors()[0].walls.length).toBeGreaterThan(count);
  });
});
