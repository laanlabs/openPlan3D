import { get } from 'svelte/store';
import { locale, sentenceGap, translate, type Locale, type TranslationKey } from '$lib/i18n';
import { entourageLabels } from '$lib/i18n/entourageLabels';
import { furnitureCaption, furnitureName } from '$lib/i18n/furnitureNames';
import type { Floor, FurnitureItem, EntourageItem, Project, Room, Wall } from '$lib/models/types';
import { announce, setAnnouncementGap } from '$lib/stores/announce';
import { currentProject, detectedRoomsStore, placingColumn, placingEntourageId, placingFurnitureId, placingStair, selectedElementId, selectedElementIds, selectedRoomId, selectedTool, type Tool } from '$lib/stores/project';
import { formatLength, projectSettings, type ProjectSettings } from '$lib/stores/settings';
import { roomPolygonsStore } from '$lib/stores/roomGeometry';
import { placeOf, placeText, roomLocator, type PlaceWords, type RoomLocator } from './elementPlaces';
import { wallStatedLength } from './wallClearSpan';
import { buildingOfFloor, floorNameWithBuilding } from './buildings';

/**
 * What the editor tells screen readers when the plan changes (stores/announce.ts carries the words).
 *
 * Nothing here is called by the code that edits the plan. The watcher at the bottom compares the
 * active floor before and after each change of the project store, so an element added or deleted
 * is announced whichever way it happened: pointer, keyboard, context menu, paste or the 3D view.
 * Moves, resizes and autosaves change no element ids and stay silent.
 */
export type ElementKind = 'wall' | 'door' | 'window' | 'furniture' | 'stairs' | 'column' | 'note' | 'dimension' | 'measurement' | 'guide' | 'symbol';
export interface IndexedElement { kind: ElementKind; item: { id: string } }
export type FloorIndex = Map<string, IndexedElement>;

export interface AnnounceContext {
  language: Locale;
  units: ProjectSettings['units'];
  wallMeasureMode: ProjectSettings['wallMeasureMode'];
  project?: Project | null;
  /** Which room a point is in. With it a selected element is also named by where it is, as in the Element List. */
  locate?: RoomLocator;
}

const nouns: Record<ElementKind | 'room' | 'object', TranslationKey> = {
  wall: 'announce.wall', door: 'announce.door', window: 'announce.window', furniture: 'announce.object',
  stairs: 'announce.stairs', column: 'announce.column', note: 'announce.note', dimension: 'announce.dimension',
  measurement: 'announce.measurement', guide: 'announce.guide', symbol: 'announce.symbol', room: 'announce.room', object: 'announce.object',
};

/** Every element of a floor by id. The elements themselves are kept so one that has since been deleted can still be named. */
export function indexFloor(floor: Floor | null | undefined): FloorIndex {
  const index: FloorIndex = new Map();
  if (!floor) return index;
  const lists: [ElementKind, readonly { id: string }[] | undefined][] = [
    ['wall', floor.walls], ['door', floor.doors], ['window', floor.windows], ['furniture', floor.furniture],
    ['stairs', floor.stairs], ['column', floor.columns], ['note', floor.textAnnotations], ['dimension', floor.annotations],
    ['measurement', floor.measurements], ['guide', floor.guides], ['symbol', floor.entourage],
  ];
  for (const [kind, items] of lists) for (const item of items ?? []) index.set(item.id, { kind, item });
  return index;
}

/** The name a person would use for one element: "Wall", "Sofa", "Person". */
export function elementName(element: IndexedElement, context: AnnounceContext): string {
  const { language } = context;
  if (element.kind === 'furniture') return furnitureCaption(element.item as FurnitureItem, context.project, language);
  if (element.kind === 'symbol') {
    const defId = (element.item as EntourageItem).defId;
    const custom = context.project?.customEntourage?.find(def => def.id === defId)?.name;
    return custom ?? translate(language, entourageLabels[defId] ?? nouns.symbol);
  }
  return translate(language, nouns[element.kind]);
}

/** The Element List's words for a place, in `language`. */
export function placeWords(language: Locale): PlaceWords {
  return {
    where: (item, place) => translate(language, 'layers.where', { item, place }),
    between: (a, b) => translate(language, 'layers.between', { a, b }),
    outside: translate(language, 'layers.outside'),
    numbered: (item, number) => translate(language, 'layers.numbered', { item, number }),
  };
}

const wallLength = (wall: Wall, floor: Floor, context: AnnounceContext) =>
  formatLength(wallStatedLength(wall, floor.walls, context.wallMeasureMode), context.units);

/**
 * What to say after the floor went from `before` to `after`, or null when no element came or went.
 * One element is named ("Wall added, 3.2 m", "Door added to wall", "Sofa deleted"); several are counted.
 * A change that adds and removes at once (a split wall) is described by what it added.
 */
export function changeMessage(before: FloorIndex, after: FloorIndex, floor: Floor, context: AnnounceContext): string | null {
  const added = [...after.values()].filter(element => !before.has(element.item.id));
  const removed = [...before.values()].filter(element => !after.has(element.item.id));
  const { language } = context;
  if (added.length === 1) {
    const [element] = added;
    if (element.kind === 'wall') return translate(language, 'announce.wallAdded', { length: wallLength(element.item as Wall, floor, context) });
    if (element.kind === 'door' || element.kind === 'window') return translate(language, 'announce.openingAdded', { item: elementName(element, context) });
    return translate(language, 'announce.added', { item: elementName(element, context) });
  }
  if (added.length > 1) return translate(language, 'announce.addedMany', { count: added.length });
  // A wall takes its doors and windows with it: the wall is what was deleted.
  const walls = removed.filter(element => element.kind === 'wall');
  const named = removed.length === 1 ? removed[0] : walls.length === 1 && removed.every(element => element.kind === 'wall' || element.kind === 'door' || element.kind === 'window') ? walls[0] : null;
  if (named) return translate(language, 'announce.deleted', { item: elementName(named, context) });
  if (removed.length > 1) return translate(language, 'announce.deletedMany', { count: removed.length });
  return null;
}

export interface SelectionState { id: string | null; ids: ReadonlySet<string>; roomId: string | null }

/** Stable text for "is this the same selection as before". */
export function selectionKey(selection: SelectionState): string {
  if (selection.ids.size > 1) return [...selection.ids].sort().join(' ');
  const id = selection.id ?? [...selection.ids][0];
  return id ?? (selection.roomId ? `room:${selection.roomId}` : '');
}

/** "Wall 3.2 m selected", "Door, Kitchen – Hall selected", "Sofa selected", "3 elements selected", "Nothing selected". */
export function selectionMessage(selection: SelectionState, index: FloorIndex, floor: Floor | null, rooms: readonly Room[], context: AnnounceContext): string {
  const { language } = context;
  if (selection.ids.size > 1) return translate(language, 'announce.selectedMany', { count: selection.ids.size });
  const id = selection.id ?? [...selection.ids][0];
  if (id) {
    const element = index.get(id);
    let item = element ? elementName(element, context) : translate(language, nouns.object);
    if (element?.kind === 'wall' && floor) item += ' ' + wallLength(element.item as Wall, floor, context);
    if (element && floor && context.locate) {
      const words = placeWords(language), place = placeText(placeOf(id, floor, context.locate), words, element.kind === 'door');
      if (place) item = words.where(item, place);
    }
    return translate(language, 'announce.selected', { item });
  }
  if (selection.roomId) {
    const room = rooms.find(candidate => candidate.id === selection.roomId);
    return translate(language, 'announce.selected', { item: room?.name?.trim() || translate(language, nouns.room) });
  }
  return translate(language, 'announce.selectionCleared');
}

export interface ToolState { tool: Tool; furnitureId: string | null; entourageId: string | null; stair: boolean; column: boolean }

const toolNames: Record<Tool, TranslationKey> = {
  select: 'buildTools.select', wall: 'buildTools.wall', door: 'announce.door', window: 'announce.window',
  furniture: 'layers.furniture', text: 'buildTools.text', measure: 'buildTools.measure', annotate: 'buildTools.dimension',
};

/** Stable text for "is this the same tool as before": the tool and what it is about to place. */
export function toolKey(state: ToolState): string {
  if (state.tool === 'furniture') return `furniture:${state.furnitureId ?? ''}`;
  if (state.tool !== 'select') return state.tool;
  return state.entourageId ? `symbol:${state.entourageId}` : state.stair ? 'stairs' : state.column ? 'column' : 'select';
}

/** True while a click on the plan would draw or place something rather than select. */
export function isPlacingTool(state: ToolState): boolean {
  return state.tool === 'furniture' ? !!state.furnitureId : toolKey(state) !== 'select';
}

/** "Tool: Draw Wall", or "Placing: Sofa" while an object waits to be put down. */
export function toolMessage(state: ToolState, context: AnnounceContext): string {
  const { language } = context;
  const placing = (item: string) => translate(language, 'announce.placing', { item });
  if (state.tool === 'furniture' && state.furnitureId) return placing(furnitureName(state.furnitureId, language));
  if (state.tool === 'select') {
    if (state.entourageId) return placing(elementName({ kind: 'symbol', item: { id: '', defId: state.entourageId } as EntourageItem }, context));
    if (state.stair) return placing(translate(language, nouns.stairs));
    if (state.column) return placing(translate(language, nouns.column));
  }
  return translate(language, 'announce.tool', { tool: translate(language, toolNames[state.tool]) });
}

/** Start announcing changes of the open project; returns the function that stops it. */
export function startPlanAnnouncements(): () => void {
  const context = (): AnnounceContext => {
    const settings = get(projectSettings);
    return { language: get(locale), units: settings.units, wallMeasureMode: settings.wallMeasureMode, project: get(currentProject) };
  };
  const activeFloorOf = (project: Project | null) => project?.floors.find(floor => floor.id === project.activeFloorId) ?? null;

  let projectId: string | undefined, floorId: string | undefined, buildingKey: string | undefined, index: FloorIndex = new Map();
  let started = false;
  const stops = [
    locale.subscribe(language => setAnnouncementGap(sentenceGap(language))),
    currentProject.subscribe(project => {
      const floor = activeFloorOf(project), next = indexFloor(floor);
      if (started && project && floor && project.id === projectId) {
        // Another building (utils/buildings.ts) is named with its floor: "Floor: Garage · Ground Floor".
        if (floor.id !== floorId) announce(translate(get(locale), 'announce.floor', { name: buildingKey === buildingOfFloor(project, floor.id)?.key ? floor.name
          : floorNameWithBuilding(project, floor, (key, params) => translate(get(locale), key, params)) }));
        else announce(changeMessage(index, next, floor, context()) ?? '');
      }
      projectId = project?.id; floorId = floor?.id; index = next; buildingKey = buildingOfFloor(project, floor?.id)?.key;
    }),
  ];

  let lastTool = '';
  const sayTool = () => {
    const state: ToolState = { tool: get(selectedTool), furnitureId: get(placingFurnitureId), entourageId: get(placingEntourageId), stair: get(placingStair), column: get(placingColumn) };
    const key = toolKey(state);
    if (key === lastTool) return;
    lastTool = key;
    if (started) announce(toolMessage(state, context()), 'tool');
  };
  for (const store of [selectedTool, placingFurnitureId, placingEntourageId, placingStair, placingColumn]) stops.push(store.subscribe(sayTool));

  let lastSelection = '';
  const saySelection = () => {
    const selection: SelectionState = { id: get(selectedElementId), ids: get(selectedElementIds), roomId: get(selectedRoomId) };
    const key = selectionKey(selection);
    if (key === lastSelection) return;
    lastSelection = key;
    if (!started) return;
    // Rooms as the plan canvas last traced them; in 3D there are none and elements keep their plain names.
    const floor = activeFloorOf(get(currentProject)), rooms = get(detectedRoomsStore), polygons = get(roomPolygonsStore);
    announce(selectionMessage(selection, index, floor, rooms, { ...context(), locate: polygons.size ? roomLocator(rooms, polygons) : undefined }), 'selection');
  };
  for (const store of [selectedElementId, selectedElementIds, selectedRoomId]) stops.push(store.subscribe(saySelection));

  // Subscribing reported how things stand; only what changes from here on is news.
  started = true;
  return () => { for (const stop of stops) stop(); };
}
