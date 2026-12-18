// What is under a point of the plan: the 2D editor's hit tests over the active floor. Moved out of
// FloorPlanCanvas.svelte unchanged; the floor, the zoom and the layer switches come from the context.
import type { Editor2D, HandleType } from './context';
import type { Point, Floor, Wall, FurnitureItem, Column, Stair, Door, Window as Win, Room } from '$lib/models/types';
import { hitTestMeasurement as _hitTestMeasurement, hitTestAnnotation as _hitTestAnnotation, hitTestTextAnnotation as _hitTestTextAnnotation, findWallAt as _findWallAt, findHandleAt as _findHandleAt, findFurnitureAt as _findFurnitureAt, findColumnAt as _findColumnAt, findStairAt as _findStairAt, findDoorAt as _findDoorAt, findWindowAt as _findWindowAt, findRoomLabelAt as _findRoomLabelAt, findRoomAt as _findRoomAt } from '$lib/utils/hitTesting';

/** The measurement, text note or dimension under a point, in the order a click picks them. */
export function auxiliaryAt(ed: Editor2D, wp: Point): { kind: 'measurement' | 'text' | 'annotation'; id: string } | null {
  if (!ed.currentFloor) return null;
  const measurement = hitTestMeasurement(ed, wp, ed.currentFloor);
  if (measurement) return { kind: 'measurement', id: measurement };
  const note = hitTestTextAnnotation(ed, wp, ed.currentFloor);
  if (note) return { kind: 'text', id: note };
  const dimension = hitTestAnnotation(ed, wp, ed.currentFloor);
  return dimension ? { kind: 'annotation', id: dimension } : null;
}

export function hitTestMeasurement(ed: Editor2D, wp: Point, floor: Floor): string | null {
  return ed.layerVis.measurements ? _hitTestMeasurement(wp, floor, ed.zoom) : null;
}

export function hitTestAnnotation(ed: Editor2D, wp: Point, floor: Floor): string | null {
  return ed.layerVis.annotations ? _hitTestAnnotation(wp, floor, ed.zoom) : null;
}

export function hitTestTextAnnotation(ed: Editor2D, wp: Point, floor: Floor): string | null {
  return ed.layerVis.textAnnotations ? _hitTestTextAnnotation(wp, floor, ed.ctx, ed.zoom) : null;
}

export function findWallAt(ed: Editor2D, p: Point): Wall | null {
  if (!ed.currentFloor) return null;
  return _findWallAt(p, ed.currentFloor.walls, ed.zoom);
}

export function findHandleAt(ed: Editor2D, p: Point): HandleType | null {
  if (!ed.currentFloor) return null;
  return _findHandleAt(p, ed.currentSelectedId, ed.currentFloor.furniture, ed.zoom);
}

export function findFurnitureAt(ed: Editor2D, p: Point): FurnitureItem | null {
  if (!ed.currentFloor) return null;
  return _findFurnitureAt(p, ed.currentFloor.furniture);
}

export function findColumnAt(ed: Editor2D, p: Point): Column | null {
  if (!ed.currentFloor) return null;
  return _findColumnAt(p, ed.currentFloor.columns);
}

export function findStairAt(ed: Editor2D, p: Point): Stair | null {
  if (!ed.currentFloor) return null;
  return _findStairAt(p, ed.currentFloor.stairs);
}

export function findDoorAt(ed: Editor2D, p: Point): Door | null {
  if (!ed.currentFloor) return null;
  return _findDoorAt(p, ed.currentFloor.doors, ed.currentFloor.walls, ed.zoom);
}

export function findWindowAt(ed: Editor2D, p: Point): Win | null {
  if (!ed.currentFloor) return null;
  return _findWindowAt(p, ed.currentFloor.windows, ed.currentFloor.walls, ed.zoom);
}

export function findRoomLabelAt(ed: Editor2D, p: Point): Room | null {
  if (!ed.currentFloor || !ed.showRoomLabels) return null;
  return _findRoomLabelAt(p, ed.detectedRooms, ed.currentFloor.walls, ed.zoom, ed.roomPolygons);
}

export function findRoomAt(ed: Editor2D, p: Point): Room | null {
  if (!ed.currentFloor) return null;
  return _findRoomAt(p, ed.detectedRooms, ed.currentFloor.walls, ed.roomPolygons);
}
