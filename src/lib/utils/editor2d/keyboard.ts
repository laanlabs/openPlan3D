// The plan's keys. onKeyDown is the window's key handler: it leaves fields and open dialogs alone,
// gives the keyboard cursor its turn, then handles typed wall lengths, nudging, Delete, Escape and
// the plan shortcuts before the global ones. Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';
import { northArrowSelected } from '$lib/stores/northArrow';
import { speak, dismissClipboardNotice, copyPlanSelection, pastePlanClipboard, pasteClipboardProperties } from '$lib/stores/planClipboard';
import { noticeWallLocked } from '$lib/stores/planNotice';
import { nudgeSelection, addWall, removeGuide, selectedElementId, removeMeasurement, setNorthArrowShown, removeTextAnnotation, removeAnnotation, calibrationMode, calibrationPoints, doorJoinMode, selectedRoomId, elevationPickMode, placingFurnitureId, placingEntourageId, placingStair, placingColumn, placingRotation, selectedElementIds, toggleSelectionLock, createGroup, ungroupElements, rotateSelection } from '$lib/stores/project';
import { projectSettings } from '$lib/stores/settings';
import { lookBlocksKey } from '$lib/utils/lookMode';
import { hasOpenModal } from '$lib/utils/modalDialog';
import { nudgeDelta, nudgeStep, nudgeStepLabel, nudgeKeyOf, type NudgeKey } from '$lib/utils/nudge';
import { isEditingField, handleGlobalShortcut, isControlKey } from '$lib/utils/shortcuts';
import { openKeyboardContextMenu } from './contextMenu';
import { NUDGE_KEEPS_OUT, keyCursorKey, keyCursorFollow } from './keyCursor';
import { finishCanvasGesture } from './pointerMove';
import { clearAuxiliarySelection, selectAllPlanElements, pasteTarget } from './selection';
import { typedWallLengthCm, applyTypedWallLength, snapWallEndPoint, closingWallOverlaps } from './snapping';

export const nudgeMessages = { ArrowLeft: 'nudge.left', ArrowRight: 'nudge.right', ArrowUp: 'nudge.up', ArrowDown: 'nudge.down' } as const;

/**
 * An arrow key moves the selection by an exact step (src/lib/utils/nudge.ts), like the other plan shortcuts
 * wherever focus is except where arrows already do something. False leaves the key to whatever else wants it.
 */
export function nudgeWithKey(ed: Editor2D, key: NudgeKey, e: KeyboardEvent): boolean {
  const target = e.target as Element | null;
  if (e.defaultPrevented || !ed.currentFloor || ed.elevationOpen || ed.canvasGestureActive || ed.ctxMenuVisible || ed.wallStart || ed.measureStart || ed.annotationStart) return false;
  if (target?.closest?.(NUDGE_KEEPS_OUT)) return false;
  const ids = ed.fitSelectionIds();
  if (ed.selectedGuideId) ids.add(ed.selectedGuideId);
  // A selected room moves as its walls do when it is dragged.
  for (const wallId of ed.detectedRooms.find(room => room.id === ed.currentSelectedRoomId)?.walls ?? []) ids.add(wallId);
  if (!ids.size) return false;
  e.preventDefault();
  // The repeats of a held key join the Undo step of the press that started them.
  if (!e.repeat) ed.nudgeBurst++;
  const units = ed.dimSettings.units;
  const outcome = nudgeSelection(ids, nudgeDelta(key, nudgeStep(units, e.shiftKey)), `nudge:${ed.nudgeBurst}`);
  if (outcome.wallLocked) noticeWallLocked(ed.currentSelectedRoomId ? 'wallLock.blockedRoom' : ids.size > 1 ? 'wallLock.blockedSelection' : 'wallLock.blocked');
  if (!e.repeat) speak(outcome.moved ? nudgeMessages[key] : 'nudge.none', { distance: nudgeStepLabel(units, e.shiftKey) });
  ed.markDirty();
  return true;
}

export function onKeyDown(ed: Editor2D, e: KeyboardEvent) {
  if (hasOpenModal()) return;
  // F6 brings focus to the plan from anywhere, text fields and the object list included.
  if (e.key === 'F6' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !ed.elevationOpen) {
    e.preventDefault();
    ed.canvas.focus({ preventScroll: true });
    return;
  }
  if (!ed.viewOnly && e.target === ed.canvas && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
    e.preventDefault();
    openKeyboardContextMenu(ed);
    return;
  }
  // This listener is on window, so field keystrokes reach it too. Keep every
  // canvas action (including Space, select/copy/paste and annotation deletion)
  // out of focused inputs; only the explicit Save shortcut is global there.
  if (isEditingField(e.target)) {
    handleGlobalShortcut(e);
    return;
  }
  if (isControlKey(e)) return;
  // Look: the editing keys do nothing, and the browser gets none of them either (Backspace is "Back" in some).
  if (ed.viewOnly && lookBlocksKey(e)) { if (!e.key.startsWith('Arrow')) e.preventDefault(); return; }
  if (keyCursorKey(ed, e)) return;
  ed.shiftDown = e.shiftKey;
  if (e.code === 'Space') { ed.spaceDown = true; e.preventDefault(); return; }

  // Exact-length entry while drawing a wall (issue #6):
  // type a number, then Enter places the wall at exactly that length.
  if (ed.currentTool === 'wall' && ed.wallStart && !ed.editingTextAnnotationId && !e.metaKey && !e.ctrlKey) {
    if (/^[0-9.,]$/.test(e.key)) {
      ed.typedWallLength += e.key;
      ed.markDirty();
      e.preventDefault();
      return;
    }
    if (e.key === 'Backspace' && ed.typedWallLength) {
      ed.typedWallLength = ed.typedWallLength.slice(0, -1);
      ed.markDirty();
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && typedWallLengthCm(ed) !== null) {
      const endPt = applyTypedWallLength(ed, snapWallEndPoint(ed, ed.mousePos));
      if (Math.hypot(endPt.x - ed.wallStart.x, endPt.y - ed.wallStart.y) > 1) {
        addWall(ed.wallStart, endPt);
        ed.wallStart = endPt;
        keyCursorFollow(ed, endPt);
      }
      ed.typedWallLength = '';
      ed.markDirty();
      e.preventDefault();
      return;
    }
  }

  const nudgeKey = nudgeKeyOf(e);
  if (nudgeKey && nudgeWithKey(ed, nudgeKey, e)) return;

  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.currentSelectedIds.size >= 2) clearAuxiliarySelection(ed);

  // Delete selected guide line
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.currentSelectedIds.size < 2 && ed.selectedGuideId) {
    removeGuide(ed.selectedGuideId);
    ed.selectedGuideId = null;
    selectedElementId.set(null);
    e.preventDefault();
    return;
  }

  // Delete selected measurement
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.currentSelectedIds.size < 2 && ed.selectedMeasurementId) {
    removeMeasurement(ed.selectedMeasurementId);
    ed.selectedMeasurementId = null;
    selectedElementId.set(null);
    e.preventDefault();
    return;
  }

  // Delete on the selected north arrow hides it; the direction stays in Settings.
  // The arrow can be gone while still marked selected (Undo, Remove north direction): then there is nothing to hide.
  if (ed.northSelected && !ed.northPlacement()) northArrowSelected.set(false);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && ed.northSelected && !ed.currentSelectedId && ed.currentSelectedIds.size === 0) {
    setNorthArrowShown(false);
    northArrowSelected.set(false);
    e.preventDefault();
    return;
  }

  // Delete selected text annotation
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.currentSelectedIds.size < 2 && ed.selectedTextAnnotationId && !ed.editingTextAnnotationId) {
    removeTextAnnotation(ed.selectedTextAnnotationId);
    ed.selectedTextAnnotationId = null;
    selectedElementId.set(null);
    e.preventDefault();
    return;
  }

  // Delete selected annotation
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.currentSelectedIds.size < 2 && ed.selectedAnnotationId) {
    removeAnnotation(ed.selectedAnnotationId);
    ed.selectedAnnotationId = null;
    selectedElementId.set(null);
    e.preventDefault();
    return;
  }

  // Canvas-specific Escape handling (before global shortcut eats it)
  if (e.code === 'Escape') {
    ed.splitBlocked = false;
    dismissClipboardNotice();
    calibrationMode.set(false);
    calibrationPoints.set([]);
    doorJoinMode.set(null);
    finishCanvasGesture(ed);
    clearAuxiliarySelection(ed);
    northArrowSelected.set(false);
    selectedRoomId.set(null);
    elevationPickMode.set(false);
    ed.wallStart = null; ed.wallSequenceFirst = null; ed.typedWallLength = '';
    placingFurnitureId.set(null);
    placingEntourageId.set(null);
    placingStair.set(false);
    placingColumn.set(false);
    placingRotation.set(0);
    ed.editingTextAnnotationId = null;
    ed.textAnnotationMode = false;
    ed.measureStart = null;
    ed.measureEnd = null;
    ed.annotationStart = null;
    ed.marqueeStart = null;
    ed.marqueeEnd = null;
  }

  // Select All (Ctrl+A / Cmd+A)
  if ((e.ctrlKey || e.metaKey) && e.key === 'a' && !e.shiftKey) {
    e.preventDefault();
    selectAllPlanElements(ed);
    return;
  }

  // Deselect All (Ctrl+D / Cmd+D)
  if ((e.ctrlKey || e.metaKey) && e.key === 'd' && !e.shiftKey) {
    e.preventDefault();
    clearAuxiliarySelection(ed);
    selectedRoomId.set(null);
    selectedElementIds.set(new Set());
    selectedElementId.set(null);
    return;
  }

  // Toggle Lock (Ctrl+L / Cmd+L)
  if ((e.ctrlKey || e.metaKey) && e.key === 'l' && !e.shiftKey) {
    e.preventDefault();
    if (ed.currentFloor) {
      const idsToLock = ed.currentSelectedIds.size > 0 ? ed.currentSelectedIds : (ed.currentSelectedId ? new Set([ed.currentSelectedId]) : new Set<string>());
      toggleSelectionLock(idsToLock);
    }
    return;
  }

  // Group (Ctrl+G / Cmd+G)
  if ((e.ctrlKey || e.metaKey) && e.key === 'g' && !e.shiftKey) {
    e.preventDefault();
    if (ed.currentFloor && ed.currentSelectedIds.size >= 2) {
      createGroup([...ed.currentSelectedIds]);
    }
    return;
  }

  // Ungroup (Ctrl+Shift+G / Cmd+Shift+G)
  if ((e.ctrlKey || e.metaKey) && e.key === 'G' && e.shiftKey) {
    e.preventDefault();
    if (ed.currentFloor) {
      const idsToUngroup = ed.currentSelectedIds.size > 0 ? [...ed.currentSelectedIds] : (ed.currentSelectedId ? [ed.currentSelectedId] : []);
      if (idsToUngroup.length > 0) ungroupElements(idsToUngroup);
    }
    return;
  }

  // Copy (Ctrl+C / Cmd+C)
  if ((e.ctrlKey || e.metaKey) && e.key === 'c' && !e.shiftKey) {
    if (ed.currentFloor && copyPlanSelection(ed.fitSelectionIds())) {
      e.preventDefault();
      return;
    }
  }

  // Paste (Ctrl+V / Cmd+V)
  if ((e.ctrlKey || e.metaKey) && e.key === 'v' && !e.shiftKey) {
    if (ed.currentFloor && pastePlanClipboard(pasteTarget(ed))) {
      e.preventDefault();
      return;
    }
  }

  // Paste Properties (Ctrl+Shift+V / Cmd+Shift+V): the copied item's properties onto the selection
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
    if (ed.currentFloor && pasteClipboardProperties(ed.fitSelectionIds())) {
      e.preventDefault();
      return;
    }
  }

  // Commit and release the active pointer gesture before replaying history.
  // Otherwise a later mouseup can write its pending label offset over Undo,
  // or close a geometry group against a history state restored mid-drag.
  if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'y')) {
    finishCanvasGesture(ed);
  }

  // Global shortcuts
  const handled = handleGlobalShortcut(e, {
    rotateFurniture: () => {
      if (ed.currentPlacingId) {
        placingRotation.update(r => (r + 15) % 360);
      } else if (ed.currentFloor) {
        rotateSelection(ed.fitSelectionIds());
      }
    }
  });
  if (handled) return;

  if (e.key === 's' || e.key === 'S') {
    projectSettings.update(s => ({ ...s, snapToGrid: !s.snapToGrid }));
  }
  if (e.key === 'g' || e.key === 'G') {
    ed.showGrid = !ed.showGrid;
  }
  if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    ed.zoomToFit(e.shiftKey);
  }
  // 'C' to close wall loop back to first point (but not Ctrl+C)
  if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && ed.wallStart && ed.wallSequenceFirst) {
    if (Math.hypot(ed.wallStart.x - ed.wallSequenceFirst.x, ed.wallStart.y - ed.wallSequenceFirst.y) > 5) {
      if (!closingWallOverlaps(ed, ed.wallStart, ed.wallSequenceFirst)) addWall(ed.wallStart, ed.wallSequenceFirst);
      ed.wallStart = null;
      ed.wallSequenceFirst = null;
    }
  }
}

export function onKeyUp(ed: Editor2D, e: KeyboardEvent) {
  ed.shiftDown = e.shiftKey;
  if (e.code === 'Space') ed.spaceDown = false;
}
