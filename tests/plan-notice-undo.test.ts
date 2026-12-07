import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { addFloor, beginUndoGroup, currentProject, endUndoGroup, loadProject, moveFurniture } from '$lib/stores/project';
import { planNotice, showPlanNotice } from '$lib/stores/planNotice';
import type { Floor } from '$lib/models/types';
import { roomProject } from './fixtures/project';

// A notice's Undo button undoes the latest history step, so the offer has to go
// as soon as another step is recorded, including one made by a drag gesture.
beforeEach(() => {
  vi.useFakeTimers();
  const project = roomProject();
  project.floors[0].furniture = [{ id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }] as Floor['furniture'];
  project.floors[0].walls[0].locked = true;
  loadProject(project);
});
afterEach(() => { showPlanNotice(null); vi.useRealTimers(); });

it('withdraws an Undo offer when a drag records the next step', () => {
  showPlanNotice({ message: 'wallLock.roomMoved', tone: 'done', distanceCm: 50, undo: true });
  beginUndoGroup();
  moveFurniture('sofa', { x: 150, y: 100 });
  endUndoGroup('Moved plan geometry');
  expect(get(planNotice)).toBeNull();
});

it('keeps the offer when a gesture changed nothing', () => {
  showPlanNotice({ message: 'wallLock.roomMoved', tone: 'done', distanceCm: 50, undo: true });
  beginUndoGroup();
  endUndoGroup('Moved plan geometry');
  expect(get(planNotice)?.undo).toBe(true);
});

it('a floor added from locked walls starts unlocked', () => {
  addFloor('Upper', 'copy');
  const floors = get(currentProject)!.floors;
  expect(floors).toHaveLength(2);
  expect(floors.flatMap(floor => floor.walls).filter(wall => wall.locked)).toHaveLength(1);
});
