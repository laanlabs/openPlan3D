import type { Column, Floor, FurnitureItem, Point, Stair } from '$lib/models/types';
import { moveColumn, moveStair, transformFurnitureDuringDrag, updateFurniture, updateStair } from '$lib/stores/project';
import { furnitureElevation } from './furnitureElevation';
import { settleStacks, typedFurnitureElevation } from './furnitureStacking';
import type { PickTag } from './viewerPicking';

/** What the 3D gizmo can move, with the project's own record of it. */
export type Movable =
  | { kind: 'furniture'; item: FurnitureItem }
  | { kind: 'stair'; item: Stair }
  | { kind: 'column'; item: Column };
export type GizmoHandle = 'move' | 'rotate' | 'raise';

/** Where a drag has taken an element. `elevation` is the effective height above the floor (furniture only). */
export interface GizmoResult { position: Point; rotation: number; elevation: number }

/** The selected element when the gizmo may move it. Locked furniture stays put, as on the plan. */
export function movableElement(floor: Floor, tag: PickTag | null): Movable | null {
  if (!tag) return null;
  if (tag.kind === 'furniture') {
    const item = floor.furniture.find(entry => entry.id === tag.id);
    return item && !item.locked ? { kind: 'furniture', item } : null;
  }
  if (tag.kind === 'stair') { const item = floor.stairs?.find(entry => entry.id === tag.id); return item ? { kind: 'stair', item } : null; }
  if (tag.kind === 'column') { const item = floor.columns?.find(entry => entry.id === tag.id); return item ? { kind: 'column', item } : null; }
  return null;
}

/** Only furniture has a height above the floor to change, and the 3D view draws columns unrotated. */
export function gizmoHandles(target: Movable | null): GizmoHandle[] {
  return !target ? [] : target.kind === 'furniture' ? ['move', 'rotate', 'raise'] : target.kind === 'stair' ? ['move', 'rotate'] : ['move'];
}

/** Where the element is before any drag: its effective height, never 0 for a missing one. */
export function gizmoStart(target: Movable): GizmoResult {
  return {
    position: { ...target.item.position },
    rotation: target.kind === 'column' ? 0 : target.item.rotation,
    elevation: target.kind === 'furniture' ? furnitureElevation(target.item) : 0,
  };
}

/** The furniture item as a drag on `handle` would leave it. Only the raise handle touches its height. */
function draggedFurniture(item: FurnitureItem, handle: GizmoHandle, result: GizmoResult, furniture: readonly FurnitureItem[]): FurnitureItem {
  if (handle === 'raise') return { ...item, elevation: typedFurnitureElevation(item, result.elevation, furniture) };
  return { ...item, rotation: result.rotation, ...(handle === 'move' ? { position: result.position } : {}) };
}

/**
 * The floor's furniture as it would stand if the drag ended now, stacking included: the same
 * settleStacks pass the store runs when the gesture's undo group closes. The 3D view shows this
 * while the item is held, so a lamp lifts onto a table, and a lamp on a moved table drops, before release.
 */
export function previewFurniture(floor: Floor, item: FurnitureItem, handle: GizmoHandle, result: GizmoResult): FurnitureItem[] {
  const held = draggedFurniture(item, handle, result, floor.furniture);
  const after = floor.furniture.map(entry => entry.id === held.id ? held : entry);
  const lifted = settleStacks(floor.furniture, after);
  return after.map(entry => lifted.has(entry.id) ? { ...entry, elevation: lifted.get(entry.id) } : entry);
}

/**
 * Write a finished drag with the store functions the plan canvas and Properties use, and return the
 * Undo description. Call it inside the gesture's undo group: closing the group then settles stacks
 * and records one step. A move never writes a height, so an item with none keeps its catalog default.
 */
export function writeGizmoDrag(floor: Floor, target: Movable, handle: GizmoHandle, result: GizmoResult): string {
  const id = target.item.id;
  if (target.kind === 'furniture') {
    if (handle === 'raise') {
      if (result.elevation !== furnitureElevation(target.item)) {
        updateFurniture(id, { elevation: typedFurnitureElevation(target.item, result.elevation, floor.furniture) });
      }
      return 'Changed furniture height';
    }
    transformFurnitureDuringDrag(id, handle === 'move' ? { position: result.position, rotation: result.rotation } : { rotation: result.rotation });
    return handle === 'move' ? 'Moved furniture' : 'Rotated furniture';
  }
  if (handle === 'rotate') {
    if (target.kind === 'stair') updateStair(id, { rotation: result.rotation });
    return 'Rotated selection';
  }
  if (target.kind === 'stair') moveStair(id, result.position); else moveColumn(id, result.position);
  return 'Moved plan geometry';
}
