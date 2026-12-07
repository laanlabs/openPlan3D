import type { Door, Floor, FurnitureItem, ItemDetails, Point, Wall, Window } from '$lib/models/types';
import { centreOnWall, openingPositionsOnWall, pointerDistanceOnWall, positionAtDistance, wallUnderOpening } from './pastePlacement';
import { wallPathProfile } from './wallProfiles';

/** Where a copy kept on the same wall lands: a tenth of the wall further along
 * per step, with its centre held half its width from either end so the whole
 * opening stays on the wall; an opening wider than its wall is centred on it.
 * Widths are measured along the viewer's faceted path: a curved wall clamps by
 * its arc, not its chord. */
export function shiftedOpeningPosition(wall: Wall, opening: { position: number; width: number }, step = 1): number {
  const position = Math.max(0, Math.min(1, opening.position + .1 * step));
  const path = wallPathProfile(wall), center = path.distanceAt(position);
  if (!(path.length > 0) || !Number.isFinite(center)) return position;
  const target = centreOnWall(path.length, opening.width, center);
  return target === center ? position : positionAtDistance(path, target);
}

export interface PasteOptions {
  /** Multiples of the paste offset: 30 cm, or a tenth of the wall for an opening kept on a wall. 0 pastes in place. */
  step?: number;
  /** False when `floor` is not the floor copied from. Wall ids mean nothing there: an opening pasted
   * without its wall goes to the wall under its place, and saved rooms come with their walls. */
  sameFloor?: boolean;
  /** A wall of `floor` the user selected: openings pasted without their wall land on it. */
  wallId?: string | null;
  /** The pointer in plan coordinates; within reach of that wall, the openings are centred under it. */
  pointer?: Point | null;
  /** Custom models the project still defines; furniture using any other is left out. */
  modelIds?: ReadonlySet<string>;
  /** Attachments the project still holds; photo references to any other are dropped. */
  assetNames?: ReadonlySet<string>;
}

export interface PasteResult {
  /** New ids of the pasted elements, rooms and groups excluded. */
  ids: string[];
  /** Doors and windows left out because no wall could take them. */
  unplacedOpenings: number;
  /** Furniture left out because its custom model is gone from the project. */
  missingModels: number;
}

/** Copy selected plan objects and openings carried by copied walls. Mutates floor only. */
export function duplicatePlanSelection(floor: Floor, selected: ReadonlySet<string>, uid: () => string): string[] {
  return pastePlanSelection(floor, floor, selected, uid);
}

/** Paste saved geometry into the floor it was copied from without consulting live source objects. */
export function pastePlanSelection(source: Floor, floor: Floor, selected: ReadonlySet<string>, uid: () => string, step = 1): string[] {
  return pasteClipboardSelection(source, floor, selected, uid, { step }).ids;
}

/** Wall and position for each door or window pasted without its wall; one that no wall can take has no entry. */
function looseOpeningPlaces(source: Floor, floor: Floor, selected: ReadonlySet<string>, options: PasteOptions) {
  const { step = 1, sameFloor = true, wallId, pointer } = options;
  const places = new Map<string, { wallId: string; position: number }>();
  const carried = new Set(source.walls.filter(wall => selected.has(wall.id)).map(wall => wall.id));
  const loose = [...source.doors, ...source.windows].filter(item => selected.has(item.id) && !carried.has(item.wallId));
  if (!loose.length) return places;
  const sourceWall = (id: string) => source.walls.find(wall => wall.id === id);
  const target = wallId ? floor.walls.find(wall => wall.id === wallId) : undefined;
  if (target) {
    const at = pointerDistanceOnWall(target, pointer);
    // Away from the pointer, an opening pasted onto its own wall would cover the original: it steps along below.
    const moving = loose.filter(item => at !== null || !(sameFloor && item.wallId === target.id));
    for (const [id, position] of openingPositionsOnWall(target, moving, sourceWall, at)) places.set(id, { wallId: target.id, position });
  }
  for (const item of loose) {
    if (places.has(item.id)) continue;
    const own = sameFloor ? floor.walls.find(wall => wall.id === item.wallId) : undefined;
    if (own) { places.set(item.id, { wallId: own.id, position: shiftedOpeningPosition(own, item, step) }); continue; }
    const from = sourceWall(item.wallId), under = from ? wallUnderOpening(from, item.position, floor.walls) : null;
    if (under) places.set(item.id, { wallId: under.wall.id, position: shiftedOpeningPosition(under.wall, { position: under.position, width: item.width }, step) });
  }
  return places;
}

/**
 * Paste saved geometry into a destination floor without consulting live source objects. Mutates floor only.
 *
 * Everything is offset by 30 cm × step. A door or window comes with its wall when the wall is
 * pasted too; otherwise it goes to the selected wall (see openingPositionsOnWall), else stays on
 * its own wall a tenth of the wall further along per step, else (another floor, or its wall is
 * gone) goes to the wall under its place, and is counted in `unplacedOpenings` when there is none.
 */
export function pasteClipboardSelection(source: Floor, floor: Floor, selected: ReadonlySet<string>, uid: () => string, options: PasteOptions = {}): PasteResult {
  const { step = 1, sameFloor = true, modelIds, assetNames } = options;
  const mapping = new Map<string, string>();
  let unplacedOpenings = 0, missingModels = 0;
  const offset = (p: Point): Point => ({ x: p.x + 30 * step, y: p.y + 30 * step });
  const knownPhotos = <T extends object>(item: T): T => {
    const details = (item as { details?: ItemDetails }).details;
    if (assetNames && details?.photos) details.photos = details.photos.filter(name => assetNames.has(name));
    return item;
  };
  for (const wall of [...source.walls]) {
    if (!selected.has(wall.id)) continue;
    const copy = structuredClone(wall);
    copy.id = uid(); mapping.set(wall.id, copy.id);
    delete copy.locked; // A copy is a new wall still to be placed.
    copy.start = offset(copy.start); copy.end = offset(copy.end);
    if (copy.curvePoint) copy.curvePoint = offset(copy.curvePoint);
    floor.walls.push(copy);
  }
  const places = looseOpeningPlaces(source, floor, selected, options);
  for (const key of ['doors', 'windows'] as const) {
    const items = floor[key];
    for (const item of [...source[key]] as (Door | Window)[]) {
      if (!selected.has(item.id) && !mapping.has(item.wallId)) continue;
      const place = mapping.has(item.wallId) ? { wallId: mapping.get(item.wallId)!, position: item.position } : places.get(item.id);
      if (!place) { unplacedOpenings++; continue; }
      const copy = structuredClone(item);
      copy.id = uid(); mapping.set(item.id, copy.id);
      copy.wallId = place.wallId; copy.position = place.position;
      // The collection determines the opening type; preserve all original fields.
      (items as typeof copy[]).push(copy);
    }
  }
  for (const key of ['furniture', 'stairs', 'columns', 'entourage'] as const) {
    for (const item of [...source[key] ?? []]) {
      if (!selected.has(item.id)) continue;
      const model = key === 'furniture' ? (item as FurnitureItem).customModelId : undefined;
      if (model !== undefined && modelIds && !modelIds.has(model)) { missingModels++; continue; }
      const copy = knownPhotos(structuredClone(item));
      copy.id = uid(); mapping.set(item.id, copy.id);
      copy.position = offset(copy.position);
      const items = floor[key] ?? (floor[key] = []);
      (items as typeof copy[]).push(copy);
    }
  }
  for (const key of ['textAnnotations','measurements','annotations'] as const) {
    for (const item of [...source[key] ?? []]) {
      if (!selected.has(item.id)) continue;
      const copy = structuredClone(item);
      copy.id = uid(); mapping.set(item.id,copy.id);
      if ('x' in copy) { copy.x += 30*step; copy.y += 30*step; }
      else { copy.x1 += 30*step; copy.y1 += 30*step; copy.x2 += 30*step; copy.y2 += 30*step; }
      const items = floor[key] ?? (floor[key] = []);
      (items as typeof copy[]).push(copy);
    }
  }
  const ids = [...mapping.values()];
  // As when a selection is moved to another floor, a saved room (name, floor finish) follows walls that all go.
  if (!sameFloor) for (const room of [...source.rooms ?? []]) {
    if (!room.walls.length || !room.walls.every(id => mapping.has(id))) continue;
    (floor.rooms ??= []).push({ ...knownPhotos(structuredClone(room)), id: uid(), walls: room.walls.map(id => mapping.get(id)!) });
  }
  for (const group of [...source.groups ?? []]) {
    if (group.elementIds.length < 2 || !group.elementIds.every(id => mapping.has(id))) continue;
    (floor.groups ??= []).push({ ...structuredClone(group), id: uid(), elementIds: group.elementIds.map(id => mapping.get(id)!) });
  }
  return { ids, unplacedOpenings, missingModels };
}
