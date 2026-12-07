import { get } from 'svelte/store';
import { beforeEach, expect, it } from 'vitest';
import type { Floor, Wall } from '$lib/models/types';
import { activeFloor, currentProject, detectedRoomsStore, duplicateSelection, duplicateWall, loadProject, moveWallEndpoint, moveWallGeometryDuringDrag, moveWallParallel, pasteProperties,
  removeElement, removeRoom, removeWall, resizeWallLength, reverseWall, rotateSelection, setOuterWallsLocked, setWallsLocked, splitWall, toggleSelectionLock, undo, undoHistoryStore, updateWall, addDoor } from '$lib/stores/project';
import { planNotice, showPlanNotice } from '$lib/stores/planNotice';
import { planAlignment } from '$lib/utils/alignment';
import { PROPERTY_RULES } from '$lib/utils/pasteProperties';
import { readProject } from '$lib/utils/projectValidation';
import { projectPackageBytes, readProjectPackage } from '$lib/services/projectPackage';
import { packageJSON, readPackageZip } from '$lib/utils/projectPackageZip';
import { connectedWallEndpoints } from '$lib/utils/wallEditing';
import { followingEndpoints, isWallLocked, lockedWallIds, movableWalls, movedDistance, nextWallLock, outerWallLock, roomDragStarted, roomMovable, unlockedWallUpdates, ROOM_DRAG_THRESHOLD } from '$lib/utils/wallLock';
import { wallEditingMessage } from '$lib/i18n/wallEditingMessages';
import { rectangleWalls, roomProject } from './fixtures/project';
import { mockStorage } from './fixtures/indexeddb';

const floor = () => get(activeFloor)!;
const wall = (id: string) => floor().walls.find(w => w.id === id)!;
const geometry = () => JSON.stringify(floor().walls.map(({ start, end, curvePoint, thickness }) => ({ start, end, curvePoint, thickness })));
const steps = () => get(undoHistoryStore).entries.length;

/** A 400 × 300 room (a-0 top, a-1 right, a-2 bottom, a-3 left) with a partition from the top wall's middle. */
beforeEach(() => {
  mockStorage();
  const project = roomProject();
  project.floors[0].walls.push({ id: 'p', start: { x: 200, y: 0 }, end: { x: 200, y: 300 }, thickness: 10, height: 250, color: '#eeeeee' });
  loadProject(project);
  showPlanNotice(null);
});

it('tells locked walls from movable ones', () => {
  const walls: Wall[] = rectangleWalls();
  walls[1].locked = true;
  expect(isWallLocked(walls[1])).toBe(true);
  expect(isWallLocked(walls[0])).toBe(false);
  expect(isWallLocked(undefined)).toBe(false);
  expect(movableWalls(walls).map(w => w.id)).toEqual(['a-0', 'a-2', 'a-3']);
  expect([...lockedWallIds(walls)]).toEqual(['a-1']);
  expect([...lockedWallIds(walls, ['a-0', 'a-2'])]).toEqual([]);
  expect(roomMovable(walls, ['a-0', 'a-3'])).toBe(true);
  expect(roomMovable(walls, ['a-0', 'a-1'])).toBe(false);
  // The corner a-0 shares with the locked a-1 does not follow a drag of a-0; the one shared with a-3 does.
  expect(followingEndpoints(walls, connectedWallEndpoints(walls, walls[0].end, 'a-0'))).toEqual([]);
  expect(followingEndpoints(walls, connectedWallEndpoints(walls, walls[0].start, 'a-0'))).toEqual([{ wallId: 'a-3', endpoint: 'end' }]);
  expect(nextWallLock(walls, new Set(['a-1']))).toBe(false);
  expect(nextWallLock(walls, new Set(['a-0', 'a-1']))).toBe(true);
  expect(nextWallLock(walls, new Set(['nothing']))).toBeNull();
});

it('keeps a locked wall’s plan geometry out of an update and lets the rest through', () => {
  const locked: Wall = { ...rectangleWalls()[0], locked: true };
  expect(unlockedWallUpdates(locked, { thickness: 30, color: '#ff0000', startHeight: 200 })).toEqual({ updates: { color: '#ff0000', startHeight: 200 }, refused: true });
  expect(unlockedWallUpdates(locked, { start: { ...locked.start } })).toEqual({ updates: {}, refused: false });
  expect(unlockedWallUpdates({ ...locked, locked: undefined }, { thickness: 30 })).toEqual({ updates: { thickness: 30 }, refused: false });
});

it('starts a room drag only past a clear threshold, larger for touch', () => {
  const press = { x: 100, y: 100 };
  expect(ROOM_DRAG_THRESHOLD).toEqual({ mouse: 8, touch: 16 });
  expect(roomDragStarted(press, { x: 105, y: 105 }, false)).toBe(false);
  expect(roomDragStarted(press, { x: 108, y: 100 }, false)).toBe(true);
  expect(roomDragStarted(press, { x: 110, y: 110 }, true)).toBe(false);
  expect(roomDragStarted(press, { x: 100, y: 84 }, true)).toBe(true);
});

it('measures how far a rigid move carried its walls', () => {
  const walls = rectangleWalls(), before = new Map(walls.map(w => [w.id, { start: { ...w.start } }]));
  expect(movedDistance(before, walls)).toBe(0);
  for (const w of walls) { w.start = { x: w.start.x + 300, y: w.start.y + 400 }; }
  expect(movedDistance(before, walls)).toBeCloseTo(500, 10);
  expect(movedDistance(new Map(), walls)).toBe(0);
});

it('locks and unlocks walls as one undo step each, storing nothing for an unlocked wall', () => {
  const before = steps();
  setWallsLocked(new Set(['a-0', 'a-1']), true);
  expect(steps()).toBe(before + 1);
  expect(floor().walls.map(w => w.locked)).toEqual([true, true, undefined, undefined, undefined]);
  setWallsLocked(new Set(['a-0']), false);
  expect('locked' in wall('a-0')).toBe(false);
  undo(); undo();
  expect(floor().walls.some(w => 'locked' in w)).toBe(false);
});

it('Ctrl+L locks a mixed selection of walls and furniture together and unlocks it when all are locked', () => {
  const project = get(currentProject)!;
  project.floors[0].furniture = [{ id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, locked: true }];
  loadProject(project);
  const ids = new Set(['a-0', 'p', 'sofa']);
  toggleSelectionLock(ids);
  expect([wall('a-0').locked, wall('p').locked, floor().furniture[0].locked]).toEqual([true, true, true]);
  toggleSelectionLock(ids);
  expect([wall('a-0').locked, wall('p').locked, floor().furniture[0].locked]).toEqual([undefined, undefined, false]);
});

it('locks all outer walls of the floor with one command and leaves partitions alone', () => {
  expect(outerWallLock(floor().walls).allLocked).toBe(false);
  const before = steps();
  expect(setOuterWallsLocked(true)).toBe(4);
  expect(steps()).toBe(before + 1);
  expect(floor().walls.filter(w => w.locked).map(w => w.id)).toEqual(['a-0', 'a-1', 'a-2', 'a-3']);
  expect(outerWallLock(floor().walls)).toMatchObject({ allLocked: true });
  setOuterWallsLocked(false);
  expect(floor().walls.some(w => w.locked)).toBe(false);
});

it('refuses every edit that would move, resize, reshape, split or delete a locked wall', () => {
  setWallsLocked(new Set(['a-0']), true);
  const before = geometry(), history = steps();
  moveWallEndpoint('a-0', 'end', { x: 900, y: 50 });
  moveWallGeometryDuringDrag('a-0', { start: { x: 5, y: 5 }, end: { x: 405, y: 5 } });
  moveWallParallel('a-0', 20, 20);
  expect(get(planNotice)).toBeNull(); // Drag frames stay quiet; the canvas says why once.
  updateWall('a-0', { curvePoint: { x: 200, y: -80 } });
  expect(get(planNotice)).toMatchObject({ message: 'wallLock.blocked', tone: 'blocked' });
  updateWall('a-0', { thickness: 40 });
  updateWall('a-0', { start: { x: 10, y: 10 } });
  expect(splitWall('a-0', 0.5)).toBeNull();
  removeWall('a-0'); removeElement('a-0');
  rotateSelection(new Set(['a-0', 'a-1', 'a-2', 'a-3', 'p']), 90);
  expect(geometry()).toBe(before);
  expect(floor().walls).toHaveLength(5);
  expect(steps()).toBe(history);
});

it('refuses the Length field on a locked wall and on a wall whose moving corner is joined to one', () => {
  setWallsLocked(new Set(['a-1']), true);
  const before = geometry();
  const own = resizeWallLength('a-1', 500, 'start');
  expect(own).toBe('This wall is locked. Unlock it to change its length.');
  expect(wallEditingMessage(own!, 'en')).toBe(own);
  // a-0 ends at the locked a-1's start: stretching that end would drag the locked corner.
  const joined = resizeWallLength('a-0', 500, 'start');
  expect(joined).toMatch(/^A locked wall is joined/);
  expect(geometry()).toBe(before);
  // With the far end fixed, the corner that moves is shared with the unlocked a-3 only.
  expect(resizeWallLength('a-0', 500, 'end')).toBeNull();
  expect(wall('a-0').start.x).toBe(-100);
  expect(wall('a-1').start).toEqual({ x: 400, y: 0 });
});

it('keeps appearance, heights, direction and openings editable on a locked wall', () => {
  setWallsLocked(new Set(['a-0']), true);
  updateWall('a-0', { color: '#123456', interiorTexture: 'brick', startHeight: 220 });
  expect(wall('a-0')).toMatchObject({ color: '#123456', interiorTexture: 'brick', startHeight: 220, locked: true });
  const door = addDoor('a-0', 0.4);
  expect(floor().doors.find(d => d.id === door)).toMatchObject({ wallId: 'a-0', position: 0.4 });
  removeElement(door);
  expect(floor().doors).toHaveLength(0);
  reverseWall('a-0');
  expect(wall('a-0')).toMatchObject({ start: { x: 400, y: 0 }, end: { x: 0, y: 0 }, locked: true });
});

it('does not delete a room that owns a locked wall', () => {
  setWallsLocked(new Set(['a-2']), true);
  detectedRoomsStore.set([{ id: 'room', name: 'Room', walls: ['a-0', 'a-1', 'a-2', 'a-3'], floorTexture: 'light-oak', area: 12 }]);
  removeRoom('room');
  expect(floor().walls).toHaveLength(5);
  expect(get(planNotice)?.message).toBe('wallLock.blockedRoom');
  setWallsLocked(new Set(['a-2']), false);
  removeRoom('room');
  expect(floor().walls.map(w => w.id)).toEqual(['p']);
});

it('copies of a locked wall start unlocked', () => {
  setWallsLocked(new Set(['a-0']), true);
  const [copyId] = duplicateSelection(new Set(['a-0']));
  expect(wall(copyId)).not.toHaveProperty('locked');
  expect(wall(duplicateWall('a-0')!)).not.toHaveProperty('locked');
  expect(wall('a-0').locked).toBe(true);
});

it('pastes looks and heights onto a locked wall, not its thickness or its lock', () => {
  expect(PROPERTY_RULES.wall.kept).toContain('locked');
  setWallsLocked(new Set(['a-0']), true);
  const source = structuredClone(floor()) as Floor;
  Object.assign(source.walls.find(w => w.id === 'p')!, { thickness: 33, color: '#abcdef' });
  pasteProperties(source, ['p'], new Set(['a-0', 'a-1']));
  expect(wall('a-0')).toMatchObject({ thickness: 15, color: '#abcdef', locked: true });
  expect(wall('a-1')).toMatchObject({ thickness: 33, color: '#abcdef' });
  expect(wall('a-1')).not.toHaveProperty('locked');
});

it('treats a locked wall as a fixed anchor when aligning', () => {
  const walls = floor().walls;
  walls.find(w => w.id === 'a-3')!.locked = true; // The left wall, x = 0.
  const updates = planAlignment(floor(), new Set(['a-3', 'p']), 'align-right');
  expect(updates.has('a-3')).toBe(false);
  expect(planAlignment(floor(), new Set(['a-3', 'p']), 'align-left').has('p')).toBe(true);
});

it('an Undo offer is withdrawn by the next edit, so it cannot undo something else', () => {
  showPlanNotice({ message: 'wallLock.roomMoved', tone: 'done', distanceCm: 300, undo: true });
  updateWall('a-0', { color: '#00ff00' });
  expect(get(planNotice)).toBeNull();
  showPlanNotice({ message: 'wallLock.blocked', tone: 'blocked' });
  updateWall('a-0', { color: '#0000ff' });
  expect(get(planNotice)?.message).toBe('wallLock.blocked');
});

it('validates the field and keeps it through JSON and the project package, in web.json only', () => {
  setWallsLocked(new Set(['a-0']), true);
  const saved = JSON.parse(JSON.stringify(get(currentProject)));
  expect(readProject(structuredClone(saved)).floors[0].walls[0].locked).toBe(true);
  expect(readProject(structuredClone(saved)).floors[0].walls[1]).not.toHaveProperty('locked');
  const bad = structuredClone(saved); bad.floors[0].walls[0].locked = 'yes';
  expect(() => readProject(bad)).toThrow(/locked/);

  const files = readPackageZip(projectPackageBytes(get(currentProject)!));
  expect(packageJSON(files['web.json']).floors[0].walls[0].locked).toBe(true);
  expect(JSON.stringify(packageJSON(files['plan.json']))).not.toContain('locked');
  const reopened = readProjectPackage(projectPackageBytes(get(currentProject)!)).project;
  expect(reopened.floors[0].walls.map(w => w.locked)).toEqual([true, undefined, undefined, undefined, undefined]);
});
