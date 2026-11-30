import type { Floor } from '$lib/models/types';
import { getCatalogItem } from './furnitureCatalog';
import type { StackedFloorsStyle } from './floorStack';

/** What a click in the 3D view can select. Text, dimensions and entourage are plan-only and have no 3D shape. */
export type PickKind = 'wall' | 'door' | 'window' | 'furniture' | 'stair' | 'column' | 'room';
export interface PickTag { kind: PickKind; id: string }

interface PickNode { userData: Record<string, unknown>; parent?: PickNode | null; visible?: boolean }
export interface PickHit { distance: number; object: PickNode }

/**
 * The element an object belongs to: the nearest `userData.pick` on it or an ancestor (the viewer tags
 * a furniture model, a stair group, each part of a door), or the wall a wall mesh names in
 * `userData.wallId`. Other floors of the stacked view and hidden objects belong to nothing.
 */
export function pickTag(object: PickNode): PickTag | null {
  if (object.userData.stackedFloor === true) return null;
  let tag: PickTag | null = null;
  for (let node: PickNode | null | undefined = object; node; node = node.parent) {
    if (node.visible === false) return null;
    if (tag) continue;
    const pick = node.userData.pick as PickTag | undefined;
    if (pick && typeof pick.id === 'string') tag = pick;
    else if (typeof node.userData.wallId === 'string') tag = { kind: 'wall', id: node.userData.wallId };
  }
  return tag;
}

/**
 * What a click or hover reaches, given raycast hits sorted by distance: the nearest selectable
 * element. Parts that belong to nothing (baseboards, ceilings, labels) are looked through, as wall
 * picking always did. A solid other floor in front hides everything behind it; a translucent one
 * hides nothing. While walls are see-through, an object standing behind one is picked before it.
 */
export function pickedElement<H extends PickHit>(hits: readonly H[],
  { style, wallsTransparent = false }: { style: StackedFloorsStyle; wallsTransparent?: boolean }): { tag: PickTag; hit: H } | null {
  let wall: { tag: PickTag; hit: H } | null = null;
  for (const hit of hits) {
    if (hit.object.userData.stackedFloor === true) {
      if (style === 'solid') break;
      continue;
    }
    const tag = pickTag(hit.object);
    if (!tag) continue;
    if (!wallsTransparent) return { tag, hit };
    if (tag.kind === 'wall') { wall ??= { tag, hit }; continue; }
    // A room's floor seen through a wall does not take the click from that wall.
    return wall && tag.kind === 'room' ? wall : { tag, hit };
  }
  return wall;
}

/** A room's identity in the 3D scene: its boundary walls. Detected rooms get a new id on every build. */
export function roomPickId(walls: readonly string[]): string {
  return [...walls].sort().join('|');
}

/** The kind of a selected element id on a floor, when the 3D view draws it. */
export function pickKindOf(floor: Floor, id: string): Exclude<PickKind, 'room'> | null {
  if (floor.walls.some(item => item.id === id)) return 'wall';
  if (floor.doors.some(item => item.id === id)) return 'door';
  if (floor.windows.some(item => item.id === id)) return 'window';
  const furniture = floor.furniture.find(item => item.id === id);
  if (furniture) return getCatalogItem(furniture.catalogId)?.symbol && !furniture.customModelId ? null : 'furniture';
  if (floor.stairs?.some(item => item.id === id)) return 'stair';
  if (floor.columns?.some(item => item.id === id)) return 'column';
  return null;
}
