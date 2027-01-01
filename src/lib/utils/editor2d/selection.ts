// Changing what is selected on the plan: one more or one less with Shift, a group as a whole,
// everything, a measurement, dimension, note or guide on its own; the box around a multi-selection,
// the start of dragging it, and where a paste lands. Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';
import type { Point } from '$lib/models/types';
import { pasteWallTarget } from '$lib/stores/planClipboard';
import { selectedRoomId, selectedElementIds, selectedElementId, findGroupForElement } from '$lib/stores/project';
import { multiSelectionBounds } from '$lib/utils/multiSelectionBounds';
import { lockedWallIds } from '$lib/utils/wallLock';
import { selectedAuxiliaryLine } from '$lib/stores/laserMeter';

// Copy/paste (Ctrl+C / Ctrl+V) keeps its clipboard in stores/planClipboard.
/** Doors and windows pasted with one wall selected land on it, under `point` or else the pointer while it is over the plan (its floating toolbars included). */
export function pasteTarget(ed: Editor2D, wallId = pasteWallTarget(ed.fitSelectionIds()), point: Point | null = ed.canvas?.parentElement?.matches(':hover') ? ed.mousePos : null) {
  return { wallId, pointer: point };
}

export function startMultiSelectionDrag(ed: Editor2D, wp: Point): boolean {
  if (ed.currentSelectedIds.size >= 2 && ed.currentFloor) {
    const bbox = getMultiSelectBBox(ed);
    if (bbox && wp.x >= bbox.minX && wp.x <= bbox.maxX && wp.y >= bbox.minY && wp.y <= bbox.maxY) {
      const origPositions = new Map<string, { start?: Point; end?: Point; curvePoint?: Point; position?: Point; opening?: { wallId: string; position: number; kind: 'door' | 'window' } }>();
      // Moving the rest would tear the selection off its locked wall, so it stays together.
      if (lockedWallIds(ed.currentFloor.walls, ed.currentSelectedIds).size) { ed.lockedPress = 'wallLock.blockedSelection'; return true; }
      for (const id of ed.currentSelectedIds) {
        const w = ed.currentFloor.walls.find(w => w.id === id);
        if (w) { origPositions.set(id, { start: { ...w.start }, end: { ...w.end }, curvePoint: w.curvePoint ? { ...w.curvePoint } : undefined }); continue; }
        const door = ed.currentFloor.doors.find(item => item.id === id);
        const opening = door ?? ed.currentFloor.windows.find(item => item.id === id);
        if (opening) {
          if (!ed.currentSelectedIds.has(opening.wallId)) origPositions.set(id, { opening: {
            wallId:opening.wallId, position:opening.position, kind:door ? 'door' : 'window',
          } });
          continue;
        }
        const note = ed.currentFloor.textAnnotations?.find(item => item.id === id);
        if (note) { origPositions.set(id, { position: { x: note.x, y: note.y } }); continue; }
        const dimension = [...ed.currentFloor.measurements ?? [], ...ed.currentFloor.annotations ?? []].find(item => item.id === id);
        if (dimension) { origPositions.set(id, { start: { x: dimension.x1, y: dimension.y1 }, end: { x: dimension.x2, y: dimension.y2 } }); continue; }
        const fi = ed.currentFloor.furniture.find(f => f.id === id);
        if (fi) { if (!fi.locked) origPositions.set(id, { position: { ...fi.position } }); continue; }
        if (ed.currentFloor.stairs) { const st = ed.currentFloor.stairs.find(s => s.id === id); if (st) { origPositions.set(id, { position: { ...st.position } }); continue; } }
        if (ed.currentFloor.columns) { const col = ed.currentFloor.columns.find(c => c.id === id); if (col) { origPositions.set(id, { position: { ...col.position } }); continue; } }
      }
      for (const item of ed.currentFloor.entourage ?? []) {
        if (ed.currentSelectedIds.has(item.id) && !item.locked) origPositions.set(item.id, { position: { ...item.position } });
      }
      if (origPositions.size) ed.draggingMultiSelect = { startMousePos: { ...wp }, origPositions };
      return true;
    }
  }
  return false;
}

export function selectAllPlanElements(ed: Editor2D) {
  if (!ed.currentFloor) return;
  const ids = new Set<string>();
  for (const items of [ed.currentFloor.walls, ed.currentFloor.furniture, ed.currentFloor.doors,
    ed.currentFloor.windows, ed.currentFloor.stairs, ed.currentFloor.columns, ed.currentFloor.entourage,
    ed.layerVis.textAnnotations ? ed.currentFloor.textAnnotations : [],
    ed.layerVis.measurements ? ed.currentFloor.measurements : [], ed.layerVis.annotations ? ed.currentFloor.annotations : []]) {
    for (const item of items ?? []) ids.add(item.id);
  }
  clearAuxiliarySelection(ed);
  selectedRoomId.set(null);
  selectedElementIds.set(ids);
  selectedElementId.set(ids.values().next().value ?? null);
}

/**
 * Compute bounding box of all multi-selected elements.
 */
export function getMultiSelectBBox(ed: Editor2D): { minX: number; minY: number; maxX: number; maxY: number } | null {
  return ed.currentFloor ? multiSelectionBounds(ed.currentFloor, ed.currentSelectedIds, ed.customEntourageDefs, ed.zoom, ed.ctx, ed.dimSettings.units) : null;
}

export function clearAuxiliarySelection(ed: Editor2D) {
  ed.selectedGuideId = null;
  ed.selectedMeasurementId = null;
  ed.selectedAnnotationId = null;
  ed.selectedTextAnnotationId = null;
  selectedAuxiliaryLine.set(null);
}

export function selectAuxiliary(ed: Editor2D, kind: 'guide' | 'measurement' | 'annotation' | 'text', id: string) {
  clearAuxiliarySelection(ed);
  selectedElementIds.set(new Set());
  selectedRoomId.set(null);
  selectedElementId.set(kind === 'text' ? id : null);
  if (kind === 'guide') ed.selectedGuideId = id;
  if (kind === 'measurement') { ed.selectedMeasurementId = id; selectedAuxiliaryLine.set({ kind: 'measurement', id }); }
  if (kind === 'annotation') { ed.selectedAnnotationId = id; selectedAuxiliaryLine.set({ kind: 'annotation', id }); }
  if (kind === 'text') ed.selectedTextAnnotationId = id;
}

export function toggleSelectionTarget(ed: Editor2D, id: string) {
  const ids = new Set(ed.currentSelectedIds);
  for (const selected of [ed.currentSelectedId, ed.selectedMeasurementId, ed.selectedAnnotationId, ed.selectedTextAnnotationId]) {
    if (selected) ids.add(selected);
  }
  if (ids.has(id)) ids.delete(id); else ids.add(id);
  clearAuxiliarySelection(ed);
  selectedRoomId.set(null);
  selectedElementIds.set(ids.size > 1 ? ids : new Set());
  selectedElementId.set(ids.has(id) ? id : (ids.values().next().value ?? null));
}

export function selectAnnotationTarget(ed: Editor2D, kind: 'measurement' | 'annotation' | 'text', id: string, e: MouseEvent, wp: Point): boolean {
  if (e.shiftKey) {
    toggleSelectionTarget(ed, id);
    return true;
  }
  const group = ed.currentFloor && !e.ctrlKey && !e.metaKey ? findGroupForElement(ed.currentFloor, id) : undefined;
  if (group) {
    clearAuxiliarySelection(ed);
    selectedRoomId.set(null);
    selectedElementIds.set(new Set(group.elementIds));
    selectedElementId.set(id);
    startMultiSelectionDrag(ed, wp);
    return true;
  }
  selectAuxiliary(ed, kind, id);
  return false;
}
