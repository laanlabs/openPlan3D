// A drag in the 3D view writes through the same store functions as a drag on the plan:
// one Undo step, the stacking rules of a 2D move, and no height written by a move.
import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import type { FurnitureItem } from '$lib/models/types';
import { beginUndoGroup, currentProject, endUndoGroup, loadProject, redo, undo, undoHistoryStore } from '$lib/stores/project';
import { furnitureElevation } from '$lib/utils/furnitureElevation';
import { gizmoHandles, gizmoStart, movableElement, previewFurniture, writeGizmoDrag, type GizmoHandle, type GizmoResult } from '$lib/utils/viewerEditing';
import { roomProject } from './fixtures/project';

const item = (id: string, catalogId: string, x: number, y: number, updates: Partial<FurnitureItem> = {}): FurnitureItem => ({
  id, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...updates,
});
const floor = () => get(currentProject)!.floors[0];
const furniture = (id: string) => floor().furniture.find(entry => entry.id === id)!;
const steps = () => get(undoHistoryStore).entries.map(entry => entry.description);
/** What the overlay does when a drag is released. */
function drag(kind: 'furniture' | 'stair' | 'column', id: string, handle: GizmoHandle, change: Partial<GizmoResult>) {
  const target = movableElement(floor(), { kind, id })!;
  beginUndoGroup();
  endUndoGroup(writeGizmoDrag(floor(), target, handle, { ...gizmoStart(target), ...change }));
}

beforeEach(() => {
  const project = roomProject();
  project.floors[0].furniture = [
    item('table', 'dining_table', 100, 100), // 75 high
    item('lamp', 'table_lamp', 300, 200),
    item('picture', 'wall_art', 200, 10),
    item('safe', 'sofa', 300, 100, { locked: true }),
  ];
  project.floors[0].stairs = [{ id: 'stair', position: { x: 50, y: 250 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight' }];
  project.floors[0].columns = [{ id: 'column', position: { x: 350, y: 250 }, rotation: 0, shape: 'square', diameter: 30, height: 250, color: '#cccccc' }];
  loadProject(project);
});

it('offers each kind the handles that mean something for it', () => {
  const handles = (kind: 'furniture' | 'stair' | 'column' | 'wall', id: string) => gizmoHandles(movableElement(floor(), { kind, id }));
  expect(handles('furniture', 'lamp')).toEqual(['move', 'rotate', 'raise']);
  expect(handles('stair', 'stair')).toEqual(['move', 'rotate']);
  expect(handles('column', 'column')).toEqual(['move']);
  expect(handles('furniture', 'safe')).toEqual([]); // locked, as on the plan
  expect(handles('wall', 'a-0')).toEqual([]);
  expect(movableElement(floor(), null)).toBeNull();
});

it('starts a drag from the effective height: a picture with no saved height is at its default', () => {
  const start = gizmoStart(movableElement(floor(), { kind: 'furniture', id: 'picture' })!);
  expect(furniture('picture').elevation).toBeUndefined();
  expect(start).toEqual({ position: { x: 200, y: 10 }, rotation: 0, elevation: 120 });
});

it('moving a wall-mounted item writes no height, so it stays at its default', () => {
  drag('furniture', 'picture', 'move', { position: { x: 275, y: 10 } });
  expect(furniture('picture')).toEqual(item('picture', 'wall_art', 275, 10));
  expect('elevation' in furniture('picture')).toBe(false);
  expect(furnitureElevation(furniture('picture'))).toBe(120);
  expect(steps()).toEqual(['Moved furniture']);
  undo();
  expect(furniture('picture').position).toEqual({ x: 200, y: 10 });
});

it('a move follows the stacking rules of a plan move, in one Undo step', () => {
  drag('furniture', 'lamp', 'move', { position: { x: 100, y: 100 } });
  expect(furniture('lamp').elevation).toBe(75); // lifted onto the table by the group's settle pass
  expect(steps()).toEqual(['Moved furniture']);
  drag('furniture', 'lamp', 'move', { position: { x: 300, y: 200 } });
  expect(furniture('lamp').elevation).toBeUndefined(); // and back down
  undo(); undo();
  expect(furniture('lamp')).toEqual(item('lamp', 'table_lamp', 300, 200));
  redo();
  expect(furniture('lamp').elevation).toBe(75);
});

it('previews what release would store, before anything is written', () => {
  const lamp = furniture('lamp');
  const held = { ...gizmoStart({ kind: 'furniture', item: lamp }), position: { x: 100, y: 100 } };
  const shown = previewFurniture(floor(), lamp, 'move', held);
  expect(shown.find(entry => entry.id === 'lamp')).toMatchObject({ position: { x: 100, y: 100 }, elevation: 75 });
  expect(furniture('lamp')).toEqual(item('lamp', 'table_lamp', 300, 200));
  expect(steps()).toEqual([]);
  // Turning only: the position stays, whatever the result carries.
  expect(previewFurniture(floor(), lamp, 'rotate', { ...held, rotation: 45 }).find(entry => entry.id === 'lamp'))
    .toMatchObject({ position: { x: 300, y: 200 }, rotation: 45 });
});

it('raising writes the height as Properties would, and what stands on the item follows', () => {
  drag('furniture', 'lamp', 'move', { position: { x: 100, y: 100 } });
  drag('furniture', 'table', 'raise', { elevation: 20 });
  expect(furniture('table').elevation).toBe(20);
  expect(furniture('lamp').elevation).toBe(95);
  expect(steps()).toEqual(['Moved furniture', 'Changed furniture height']);
  // The preview of that raise showed the lamp riding up with the table.
  undo();
  const shown = previewFurniture(floor(), furniture('table'), 'raise', { ...gizmoStart({ kind: 'furniture', item: furniture('table') }), elevation: 20 });
  expect(shown.find(entry => entry.id === 'lamp')!.elevation).toBe(95);
});

it('a picture raised and brought back to its default is stored without a height again', () => {
  drag('furniture', 'picture', 'raise', { elevation: 150 });
  expect(furniture('picture').elevation).toBe(150);
  drag('furniture', 'picture', 'raise', { elevation: 120 });
  expect(furniture('picture').elevation).toBeUndefined();
  // A raise that ends where it began is no Undo step.
  drag('furniture', 'picture', 'raise', { elevation: 120 });
  expect(steps()).toEqual(['Changed furniture height', 'Changed furniture height']);
});

it('turns furniture and stairs, and moves stairs and columns, each as one step', () => {
  drag('furniture', 'table', 'rotate', { rotation: 90 });
  drag('stair', 'stair', 'rotate', { rotation: 180 });
  drag('stair', 'stair', 'move', { position: { x: 75, y: 225 } });
  drag('column', 'column', 'move', { position: { x: 325, y: 225 } });
  expect(furniture('table').rotation).toBe(90);
  expect(floor().stairs![0]).toMatchObject({ rotation: 180, position: { x: 75, y: 225 } });
  expect(floor().columns![0].position).toEqual({ x: 325, y: 225 });
  expect(steps()).toEqual(['Rotated furniture', 'Rotated selection', 'Moved plan geometry', 'Moved plan geometry']);
  // Stairs and columns get no height field from the gizmo.
  expect('elevation' in floor().stairs![0]).toBe(false);
  expect('elevation' in floor().columns![0]).toBe(false);
});
