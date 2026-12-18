// The rest of the pointer input on the plan: double-click, the wheel, presses that end outside the
// canvas or the window, and small steps the press handler shares (Fit to plan clicks, measuring
// points, telling a second press from a new one). Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';
import type { Point } from '$lib/models/types';
import { calibrationPoints, calibrationMode, updateBackgroundImage, addGuide, selectedElementId, selectedRoomId, addWall, placingRotation, addMeasurement } from '$lib/stores/project';
import { addFitPoint, FIT_POINT_COUNT, fitBackgroundToPoints } from '$lib/utils/backgroundImageFit';
import { positionOnWall } from '$lib/utils/hitTesting';
import { hitTestNorthArrow } from '$lib/utils/northArrow';
import { roomLabelPosition } from '$lib/utils/roomDetection';
import { RULER_SIZE } from './drawRulers';
import { hitTestTextAnnotation, hitTestAnnotation, findRoomLabelAt, findRoomAt, findWallAt } from './hitTest';
import { finishCanvasGesture, onMouseMove, onMouseUp } from './pointerMove';
import { selectAuxiliary } from './selection';
import { magneticSnap, closingWallOverlaps } from './snapping';

export function isRepeatWallPress(ed: Editor2D, e: MouseEvent): boolean {
  const now = performance.now();
  const previous = ed.lastWallPress;
  ed.lastWallPress = { time: now, x: e.clientX, y: e.clientY };
  if (e.detail >= 2) return true;
  return e.detail === 0 && !!previous && now - previous.time < 350
    && Math.hypot(e.clientX - previous.x, e.clientY - previous.y) < 30;
}

/** One click of Fit to plan: two points on the image, then the two plan points they belong on. */
export function onFitClick(ed: Editor2D, wp: Point) {
  const bg = ed.currentFloor?.backgroundImage;
  const points = bg ? addFitPoint(ed.calPoints, wp, magneticSnap(ed, wp), 4 / ed.zoom) : [];
  if (bg && points.length < FIT_POINT_COUNT) { calibrationPoints.set(points); return; }
  calibrationMode.set(false);
  calibrationPoints.set([]);
  const fitted = bg && fitBackgroundToPoints(bg, [points[0], points[1]], [points[2], points[3]]);
  if (fitted) updateBackgroundImage(fitted);
}

export function sameSelectionPress(ed: Editor2D, e: MouseEvent) {
  return ed.currentTool === 'select' && ed.selectionPress !== null && ed.selectionPress.floorId === ed.currentFloor?.id &&
    Math.hypot(e.clientX - ed.selectionPress.x, e.clientY - ed.selectionPress.y) <= 8;
}

/** Before Look turns on: finish the drag in progress and close what was being typed or drawn. */
export function endCanvasEditing(ed: Editor2D) {
  finishCanvasGesture(ed);
  ed.editingRoomId = null; ed.editingDimensionId = null; ed.editingTextAnnotationId = null;
  ed.wallStart = null; ed.wallSequenceFirst = null; ed.typedWallLength = '';
  ed.measureStart = null; ed.measureEnd = null; ed.annotationStart = null;
  ed.ctxMenuVisible = false;
  ed.markDirty();
}

export function onWindowBlur(ed: Editor2D) {
  finishCanvasGesture(ed);
  ed.spaceDown = false;
  ed.shiftDown = false;
}

// A press that starts on the canvas can end somewhere else: the selection toolbar appears
// over the element the moment it is selected, and a drag can also leave the canvas
// entirely. Finishing the gesture from the window keeps the release from being lost, which
// would otherwise leave the element following the pointer with no way to drop it.
export function onWindowMouseMove(ed: Editor2D, e: MouseEvent) {
  if (ed.canvasGestureActive && e.target !== ed.canvas) onMouseMove(ed, e);
}

export function onWindowMouseUp(ed: Editor2D, e: MouseEvent) {
  if (ed.canvasGestureActive && e.target !== ed.canvas) onMouseUp(ed, e);
}

export function onDblClick(ed: Editor2D, e: MouseEvent) {
  if (ed.viewOnly) return;
  const rect = ed.canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const R = RULER_SIZE;
  const selectionPoint = e.detail >= 2 && sameSelectionPress(ed, e) ? ed.selectionPress!.world : ed.screenToWorld(sx, sy);
  ed.selectionPress = null;
  // A double-click on the north arrow is not one on the room or note beneath it.
  if (ed.currentTool === 'select' && hitTestNorthArrow(selectionPoint, ed.northPlacement(), ed.zoom, ed.northSelected)) return;

  // Double-click on horizontal ruler → add horizontal guide
  if (sy < R && sx > R) {
    const wp = ed.screenToWorld(sx, sy);
    addGuide('horizontal', wp.y);
    return;
  }
  // Double-click on vertical ruler → add vertical guide
  if (sx < R && sy > R) {
    const wp = ed.screenToWorld(sx, sy);
    addGuide('vertical', wp.x);
    return;
  }

  // Double-click on a text annotation to edit it
  if (ed.currentTool === 'select' && ed.currentFloor) {
    const wp = selectionPoint;
    const textHitId = hitTestTextAnnotation(ed, wp, ed.currentFloor);
    if (textHitId) {
      const ta = ed.currentFloor.textAnnotations?.find(t => t.id === textHitId);
      if (ta) {
        const sp = ed.worldToScreen(ta.x, ta.y);
        ed.editingTextAnnotationId = textHitId;
        ed.editingTextAnnotationPos = { x: sp.x, y: sp.y };
        ed.editingTextAnnotationValue = ta.text;
        ed.selectedTextAnnotationId = textHitId;
        selectedElementId.set(textHitId);
        return;
      }
    }
  }

  // Double-click on a dimension to edit its label
  if (ed.currentTool === 'select' && ed.currentFloor) {
    const dimensionId = hitTestAnnotation(ed, selectionPoint, ed.currentFloor);
    if (dimensionId) {
      selectAuxiliary(ed, 'annotation', dimensionId);
      ed.editDimensionLabel(dimensionId);
      return;
    }
  }

  // Double-click on a room to edit its name inline
  if (ed.currentTool === 'select') {
    const wp = selectionPoint;
    const room = findRoomLabelAt(ed, wp) ?? findRoomAt(ed, wp);
    if (room) {
      const poly = (ed.roomPolygons.get(room.id) ?? []);
      const centroid = roomLabelPosition(room, poly, ed.roomHolePolygons.get(room.id));
      const sc = ed.worldToScreen(centroid.x, centroid.y);
      ed.editingRoomId = room.id;
      ed.editingRoomName = room.name;
      ed.editingRoomPos = { x: sc.x, y: sc.y };
      selectedRoomId.set(room.id);
      return;
    }
  }

  // Double-click on a wall in select mode to split it
  if (ed.currentTool === 'select') {
    const wp = selectionPoint;
    const wall = findWallAt(ed, wp);
    if (wall) {
      const t = positionOnWall(wp, wall);
      if (t > 0.05 && t < 0.95) {
        const newId = ed.trySplitWall(wall.id, t);
        if (newId) {
          selectedElementId.set(null);
          return;
        }
      }
    }
  }
  if (ed.currentTool === 'wall' && ed.wallStart && ed.wallSequenceFirst) {
    // Auto-close the wall loop back to the first point if we have at least 2 walls
    if (Math.hypot(ed.wallStart.x - ed.wallSequenceFirst.x, ed.wallStart.y - ed.wallSequenceFirst.y) > 5
      && !closingWallOverlaps(ed, ed.wallStart, ed.wallSequenceFirst)) {
      addWall(ed.wallStart, ed.wallSequenceFirst);
    }
    ed.wallStart = null;
    ed.wallSequenceFirst = null;
  }
}

export function onWheel(ed: Editor2D, e: WheelEvent) {
  ed.markDirty();
  e.preventDefault();
  if (ed.currentPlacingId && !e.ctrlKey) {
    // Rotate furniture preview
    const delta = e.deltaY > 0 ? 15 : -15;
    placingRotation.update(r => (r + delta) % 360);
    return;
  }

  const rect = ed.canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  if (e.ctrlKey) {
    // Pinch-to-zoom on trackpad (or Ctrl+scroll)
    const factor = e.deltaY > 0 ? 0.95 : 1.05;
    const newZoom = Math.max(ed.minimumZoom, Math.min(10, ed.zoom * factor));
    // Zoom towards cursor position
    const worldX = (sx - ed.width / 2) / ed.zoom + ed.camX;
    const worldY = (sy - ed.height / 2) / ed.zoom + ed.camY;
    ed.camX = worldX - (sx - ed.width / 2) / newZoom;
    ed.camY = worldY - (sy - ed.height / 2) / newZoom;
    ed.zoom = newZoom;
  } else if (Math.abs(e.deltaX) > 0) {
    // Two-finger trackpad pan (deltaX present means trackpad gesture)
    ed.camX += e.deltaX / ed.zoom;
    ed.camY += e.deltaY / ed.zoom;
  } else {
    // Regular scroll wheel: zoom towards cursor
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.max(ed.minimumZoom, Math.min(10, ed.zoom * factor));
    // Zoom towards cursor position
    const worldX = (sx - ed.width / 2) / ed.zoom + ed.camX;
    const worldY = (sy - ed.height / 2) / ed.zoom + ed.camY;
    ed.camX = worldX - (sx - ed.width / 2) / newZoom;
    ed.camY = worldY - (sy - ed.height / 2) / newZoom;
    ed.zoom = newZoom;
  }
}

export function placeMeasurementPoint(ed: Editor2D, point: Point) {
  if (!ed.measureStart) {
    ed.measureStart = point;
    ed.measureEnd = null;
  } else {
    if (Math.hypot(point.x - ed.measureStart.x, point.y - ed.measureStart.y) > 0) {
      addMeasurement(ed.measureStart.x, ed.measureStart.y, point.x, point.y);
    }
    ed.measureStart = null;
    ed.measureEnd = null;
  }
  ed.markDirty();
}
