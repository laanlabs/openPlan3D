// A press on the plan: what each tool does with it, and for the Select tool what it picks and which
// drag it starts. Moved out of FloorPlanCanvas.svelte unchanged, in one piece; the drag it starts is
// recorded in the component's state and carried on in pointerMove.ts.
import type { Editor2D } from './context';
import type { Point, Annotation } from '$lib/models/types';
import { northArrowSelected } from '$lib/stores/northArrow';
import { elevationPickMode, selectedElementId, selectedElementIds, selectedRoomId, elevationWallId, doorJoinMode, joinScanDoors, addTextAnnotation, addAnnotation, addColumn, placingColumn, addEntourageItem, placingEntourageId, addStair, placingStair, beginUndoGroup, addFurniture, rotateFurniture, endUndoGroup, addWall, findGroupForElement, addDoor, selectedTool, addWindow } from '$lib/stores/project';
import { backgroundContains } from '$lib/utils/backgroundImageFit';
import { entourageAspect } from '$lib/utils/canvasRenderer';
import { lineEndAt, type LineEnd } from '$lib/utils/dimensionEditing';
import { getEntourageDef } from '$lib/utils/entourageCatalog';
import { getCatalogItem, getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { findEntourageAt, positionOnWall } from '$lib/utils/hitTesting';
import { hitTestNorthArrow } from '$lib/utils/northArrow';
import { roomLabelPosition, roomCentroid } from '$lib/utils/roomDetection';
import { connectedWallGroup } from '$lib/utils/scanAlignment';
import { stairGripAt } from '$lib/utils/stairHandles';
import { isWallLocked, roomMovable } from '$lib/utils/wallLock';
import { wallGeometryOf } from '$lib/utils/wallTranslation';
import { hitTestMeasurement, hitTestTextAnnotation, hitTestAnnotation, findColumnAt, findStairAt, findFurnitureAt, findDoorAt, findWindowAt, findWallAt, findHandleAt, findRoomLabelAt, findRoomAt } from './hitTest';
import { sameSelectionPress, onFitClick, placeMeasurementPoint, isRepeatWallPress } from './pointer';
import { finishCanvasGesture, pointerWorld } from './pointerMove';
import { selectAnnotationTarget, toggleSelectionTarget, clearAuxiliarySelection, selectAuxiliary, startMultiSelectionDrag } from './selection';
import { magneticSnap, snapFurnitureToWall, snapWallEndPoint, applyTypedWallLength, closingWallOverlaps, findConnectedEndpoints } from './snapping';

export const DIMENSION_HANDLE = 8; // px

export function startDimensionDrag(ed: Editor2D, kind: 'measurement' | 'annotation', id: string, part: LineEnd | 'line', from: Point) {
  const item = (kind === 'measurement' ? ed.currentFloor?.measurements : ed.currentFloor?.annotations)?.find(item => item.id === id);
  if (!item) return;
  ed.draggingDimension = { kind, id, part, from, line: { x1: item.x1, y1: item.y1, x2: item.x2, y2: item.y2 }, offset: kind === 'annotation' ? (item as Annotation).offset ?? 40 : 0 };
}

export function onMouseDown(ed: Editor2D, e: MouseEvent) {
  ed.markDirty();
  if (e.button !== 0 && e.button !== 1) return;
  finishCanvasGesture(ed);
  // Native double-clicks belong to the original press even if selection opened
  // a sidebar and resized the canvas. Do not select a second object underneath
  // the now-shifted pixel before the dblclick handler runs.
  if (e.button === 0 && e.detail >= 2 && sameSelectionPress(ed, e)) return;
  ed.selectionPress = null;
  ed.canvasGestureActive = true;
  ed.canvasPressPosition = { x: e.clientX, y: e.clientY };
  // Choosing a wall for the elevation view is looking, not editing: that click goes on as usual.
  const looking = ed.viewOnly && !ed.pickingElevation;
  ed.lookPress = looking && e.button === 0;
  if (e.button === 0 && e.shiftKey && ed.currentTool === 'select' && ed.currentFloor && !ed.spaceDown && !ed.panMode && !looking) {
    const rect = ed.canvas.getBoundingClientRect();
    const wp = ed.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const measurement = hitTestMeasurement(ed, wp, ed.currentFloor);
    const note = measurement ? null : hitTestTextAnnotation(ed, wp, ed.currentFloor);
    const dimension = measurement || note ? null : hitTestAnnotation(ed, wp, ed.currentFloor);
    const id = measurement || note || dimension;
    if (id) {
      selectAnnotationTarget(ed, measurement ? 'measurement' : note ? 'text' : 'annotation', id, e, wp);
      return;
    }
    const object = findColumnAt(ed, wp) || findStairAt(ed, wp) || findFurnitureAt(ed, wp) ||
      findEntourageAt(wp, ed.currentFloor.entourage, d => entourageAspect(d, ed.customEntourageDefs)) ||
      findDoorAt(ed, wp) || findWindowAt(ed, wp) || findWallAt(ed, wp);
    if (object) {
      toggleSelectionTarget(ed, object.id);
      return;
    }
  }
  if (e.button === 1 || (e.button === 0 && (ed.spaceDown || ed.panMode || looking || (e.shiftKey && ed.currentTool === 'select')))) {
    ed.isPanning = true;
    ed.panStartX = e.clientX;
    ed.panStartY = e.clientY;
    return;
  }
  if (e.button !== 0) return;

  if (!ed.keyPoint) ed.keyCursorOn = false;
  const wp = pointerWorld(ed, e);
  const tool = ed.currentTool;
  // Fit to plan owns every click until it ends, whatever the tool or what lies underneath.
  if (ed.isCalibrating) {
    // The second press of a double-click is not another point.
    if (e.detail < 2) onFitClick(ed, wp);
    return;
  }
  if (tool === 'select' && ed.currentFloor && e.detail === 1) {
    ed.selectionPress = { floorId: ed.currentFloor.id, x: e.clientX, y: e.clientY, world: wp };
  }

  // Elevation pick mode: the next wall clicked opens its elevation view;
  // clicking empty canvas cancels. Consumes the click either way so the
  // normal selection flow is untouched.
  if (ed.pickingElevation) {
    elevationPickMode.set(false);
    const wall = findWallAt(ed, wp);
    if (wall) {
      selectedElementId.set(wall.id);
      selectedElementIds.set(new Set());
      selectedRoomId.set(null);
      elevationWallId.set(wall.id);
    }
    return;
  }

  // Scan door join: the next door clicked receives the wall group of the door
  // picked first; any other click keeps the mode and Esc ends it. The click is
  // consumed so the selection stays as it is. A first door the floor no longer
  // has (undone, deleted) ends the mode instead.
  if (ed.joinMode && !ed.currentFloor?.doors.some(d => d.id === ed.joinMode!.firstDoorId)) doorJoinMode.set(null);
  if (ed.joinMode) {
    const door = findDoorAt(ed, wp);
    if (door && door.id !== ed.joinMode.firstDoorId && !joinScanDoors(ed.joinMode.firstDoorId, door.id) && ed.currentFloor) {
      const first = ed.currentFloor.doors.find(d => d.id === ed.joinMode!.firstDoorId);
      ed.joinHint = first && connectedWallGroup(ed.currentFloor.walls, first.wallId).has(door.wallId) ? 'doorJoin.sameRoom' : 'doorJoin.hint';
      ed.markDirty();
    }
    return;
  }

  // Text annotation tool: click to place text
  if (ed.textAnnotationMode) {
    const snapped = { x: ed.snap(wp.x), y: ed.snap(wp.y) };
    // Check if clicking on an existing text annotation to edit it
    if (ed.currentFloor) {
      const hitId = hitTestTextAnnotation(ed, wp, ed.currentFloor);
      if (hitId) {
        // Edit existing text annotation
        const ta = ed.currentFloor.textAnnotations?.find(t => t.id === hitId);
        if (ta) {
          const sp = ed.worldToScreen(ta.x, ta.y);
          ed.editingTextAnnotationId = hitId;
          ed.editingTextAnnotationPos = { x: sp.x, y: sp.y };
          ed.editingTextAnnotationValue = ta.text;
          ed.selectedTextAnnotationId = hitId;
          selectedElementId.set(hitId);
          return;
        }
      }
    }
    // Place new text annotation — show inline input
    const sp = ed.worldToScreen(snapped.x, snapped.y);
    const id = addTextAnnotation(snapped.x, snapped.y, ed.t('annotationProperties.defaultText'), 16, '#1e293b', 0);
    ed.editingTextAnnotationId = id;
    ed.editingTextAnnotationPos = { x: sp.x, y: sp.y };
    ed.editingTextAnnotationValue = '';
    ed.selectedTextAnnotationId = id;
    selectedElementId.set(id);
    return;
  }

  if (ed.measuring) {
    placeMeasurementPoint(ed, wp);
    return;
  }

  // Annotation tool: click first point, then second point
  if (ed.annotating) {
    const snapped = magneticSnap(ed, wp);
    if (!ed.annotationStart) {
      ed.annotationStart = { x: snapped.x, y: snapped.y };
    } else {
      // Keep the canvas's default mousedown focus from immediately blurring
      // the inline label field that is about to open.
      e.preventDefault();
      const id = addAnnotation(ed.annotationStart.x, ed.annotationStart.y, snapped.x, snapped.y, 40);
      ed.annotationStart = null;
      ed.dimensionLabel = '';
      ed.editingDimensionId = id;
    }
    return;
  }

  // Column placement: a select-tool mode (before select-mode handlers to avoid interception)
  if (ed.isPlacingColumn && tool === 'select') {
    const pos = { x: ed.snap(wp.x), y: ed.snap(wp.y) };
    const id = addColumn(pos, ed.placingColShape);
    selectedElementId.set(id);
    placingColumn.set(false);
    return;
  }

  // Stair placement (before select-mode handlers to avoid interception)
  if (ed.currentEntourageDefId) {
    const entW = getEntourageDef(ed.currentEntourageDefId)?.width ?? 100;
    const entId = addEntourageItem(ed.currentEntourageDefId, { x: ed.snap(wp.x), y: ed.snap(wp.y) }, entW);
    if (!e.shiftKey) placingEntourageId.set(null); // hold Shift to keep stamping
    selectedElementId.set(entId);
    return;
  }

  if (ed.isPlacingStair && tool === 'select') {
    const pos = { x: ed.snap(wp.x), y: ed.snap(wp.y) };
    const id = addStair(pos);
    selectedElementId.set(id);
    placingStair.set(false);
    return;
  }

  // North arrow: press its handle to turn it, the symbol to select and move it.
  const northHit = tool === 'select' ? hitTestNorthArrow(wp, ed.northPlacement(), ed.zoom, ed.northSelected) : null;
  if (northHit) {
    const placed = ed.northPlacement()!;
    clearAuxiliarySelection(ed);
    selectedElementIds.set(new Set());
    selectedRoomId.set(null);
    selectedElementId.set(null);
    northArrowSelected.set(true);
    ed.northDrag = { kind: northHit, origin: { x: placed.x, y: placed.y }, started: false };
    beginUndoGroup();
    return;
  }
  northArrowSelected.set(false);

  // Guide line click detection (select / start drag)
  if (tool === 'select' && ed.currentFloor?.guides) {
    const GUIDE_HIT = 6 / ed.zoom; // 6px tolerance in world units
    for (const g of ed.currentFloor.guides) {
      if (g.orientation === 'horizontal' && Math.abs(wp.y - g.position) < GUIDE_HIT) {
        selectAuxiliary(ed, 'guide',g.id);
        ed.draggingGuideId = g.id;
        return;
      }
      if (g.orientation === 'vertical' && Math.abs(wp.x - g.position) < GUIDE_HIT) {
        selectAuxiliary(ed, 'guide',g.id);
        ed.draggingGuideId = g.id;
        return;
      }
    }
    // Click elsewhere deselects guide
    ed.selectedGuideId = null;
  }

  // An end handle of the selected measurement or dimension: drag it to measure somewhere else.
  if (tool === 'select' && ed.currentFloor && !e.shiftKey) {
    const selected = ed.selectedDimension();
    const end = selected ? lineEndAt(wp, selected.item, DIMENSION_HANDLE / ed.zoom) : null;
    if (selected && end) {
      startDimensionDrag(ed, selected.kind, selected.item.id, end, wp);
      return;
    }
  }

  // Measurement click detection (select + drag)
  if (tool === 'select' && ed.currentFloor) {
    const hitId = hitTestMeasurement(ed, wp, ed.currentFloor);
    if (hitId && (e.ctrlKey || e.metaKey || !(ed.currentSelectedIds.size >= 2 && ed.currentSelectedIds.has(hitId)))) {
      if (!selectAnnotationTarget(ed, 'measurement',hitId,e,wp)) startDimensionDrag(ed, 'measurement', hitId, 'line', wp);
      return;
    }
    ed.selectedMeasurementId = null;
  }

  // Text annotation click detection (select + drag)
  if (tool === 'select' && ed.currentFloor) {
    const textHitId = hitTestTextAnnotation(ed, wp, ed.currentFloor);
    if (textHitId && (e.ctrlKey || e.metaKey || !(ed.currentSelectedIds.size >= 2 && ed.currentSelectedIds.has(textHitId)))) {
      if (selectAnnotationTarget(ed, 'text',textHitId,e,wp)) return;
      const ta = ed.currentFloor.textAnnotations?.find(t => t.id === textHitId);
      if (ta) {
        ed.draggingTextAnnotationId = textHitId;
        ed.textAnnotationDragOffset = { x: wp.x - ta.x, y: wp.y - ta.y };
      }
      return;
    }
    ed.selectedTextAnnotationId = null;
  }

  // Annotation click detection (select)
  if (tool === 'select' && ed.currentFloor) {
    const hitId = hitTestAnnotation(ed, wp, ed.currentFloor);
    if (hitId && (e.ctrlKey || e.metaKey || !(ed.currentSelectedIds.size >= 2 && ed.currentSelectedIds.has(hitId)))) {
      if (!selectAnnotationTarget(ed, 'annotation',hitId,e,wp)) startDimensionDrag(ed, 'annotation', hitId, 'line', wp);
      return;
    }
    ed.selectedAnnotationId = null;
  }

  // Column and stair placement moved earlier (before select-mode handlers)

  if (tool === 'furniture' && ed.currentPlacingId) {
    const placingCat = getCatalogItem(ed.currentPlacingId);
    const wallSnap = placingCat ? snapFurnitureToWall(ed, wp, placingCat) : null;
    const pos = wallSnap ? wallSnap.position : { x: ed.snap(wp.x), y: ed.snap(wp.y) };
    const rot = wallSnap ? wallSnap.rotation : ed.currentPlacingRotation;
    beginUndoGroup();
    try {
      const id = addFurniture(ed.currentPlacingId, pos);
      if (rot !== 0) rotateFurniture(id, rot);
      selectedElementId.set(id);
    } finally {
      endUndoGroup('Placed furniture');
    }
    return;
  }

  if (tool === 'wall') {
    if (isRepeatWallPress(ed, e)) return;
    let endPt = snapWallEndPoint(ed, wp);
    if (ed.wallStart) endPt = applyTypedWallLength(ed, endPt);
    ed.typedWallLength = '';
    if (!ed.wallStart) {
      ed.wallStart = endPt;
      ed.wallSequenceFirst = endPt;
      // The person has chosen where to draw: a first wall on an empty floor must not
      // trigger the initial zoom-to-fit and move the view under the rest of the gesture.
      ed.initialFitDone = true;
    } else {
      // Auto-close: if clicking near the first point of the sequence, close the loop
      if (ed.wallSequenceFirst && Math.hypot(endPt.x - ed.wallSequenceFirst.x, endPt.y - ed.wallSequenceFirst.y) < 20 && Math.hypot(ed.wallStart.x - ed.wallSequenceFirst.x, ed.wallStart.y - ed.wallSequenceFirst.y) > 20) {
        if (!closingWallOverlaps(ed, ed.wallStart, ed.wallSequenceFirst)) addWall(ed.wallStart, ed.wallSequenceFirst);
        ed.wallStart = null;
        ed.wallSequenceFirst = null;
      } else if (Math.hypot(endPt.x - ed.wallStart.x, endPt.y - ed.wallStart.y) > 5) {
        addWall(ed.wallStart, endPt);
        ed.wallStart = endPt;
      }
    }
  } else if (tool === 'select') {
    if (!e.ctrlKey && !e.metaKey && startMultiSelectionDrag(ed, wp)) return;
    // Check wall endpoint handles first (drag-to-resize walls)
    if (!e.ctrlKey && !e.metaKey && ed.currentSelectedId && ed.currentFloor) {
      const selWall = ed.currentFloor.walls.find(w => w.id === ed.currentSelectedId);
      if (selWall) {
        const epThreshold = 15 / ed.zoom;
        const curveHandle = selWall.curvePoint ?? { x: (selWall.start.x + selWall.end.x) / 2, y: (selWall.start.y + selWall.end.y) / 2 };
        if (isWallLocked(selWall) && [selWall.start, selWall.end, curveHandle].some(handle => Math.hypot(wp.x - handle.x, wp.y - handle.y) < epThreshold)) {
          ed.lockedPress = 'wallLock.blocked';
          return;
        }
        if (Math.hypot(wp.x - selWall.start.x, wp.y - selWall.start.y) < epThreshold) {
          ed.draggingWallEndpoint = { wallId: selWall.id, endpoint: 'start' };
          ed.draggingConnectedEndpoints = findConnectedEndpoints(ed, selWall.start, selWall.id);
          return;
        }
        if (Math.hypot(wp.x - selWall.end.x, wp.y - selWall.end.y) < epThreshold) {
          ed.draggingWallEndpoint = { wallId: selWall.id, endpoint: 'end' };
          ed.draggingConnectedEndpoints = findConnectedEndpoints(ed, selWall.end, selWall.id);
          return;
        }
        // Check midpoint handle: Alt+drag = curve, normal drag = parallel move
        const curveHandlePt = selWall.curvePoint
          ? selWall.curvePoint
          : { x: (selWall.start.x + selWall.end.x) / 2, y: (selWall.start.y + selWall.end.y) / 2 };
        if (Math.hypot(wp.x - curveHandlePt.x, wp.y - curveHandlePt.y) < epThreshold) {
          if (e.altKey) {
            ed.draggingCurveHandle = selWall.id;
          } else if (!selWall.curvePoint) {
            // Parallel drag for straight walls
            ed.draggingWallParallel = {
              wallId: selWall.id,
              startMousePos: { ...wp },
              origStart: { ...selWall.start },
              origEnd: { ...selWall.end },
              connectedStart: findConnectedEndpoints(ed, selWall.start, selWall.id),
              connectedEnd: findConnectedEndpoints(ed, selWall.end, selWall.id),
            };
          } else {
            // For curved walls, midpoint handle still curves
            ed.draggingCurveHandle = selWall.id;
          }
          return;
        }
      }
    }

    // Selection handles come first: they belong to the already-selected element and are
    // drawn over everything, so they win over any element underneath them.
    const handle = findHandleAt(ed, wp);
    if (!e.ctrlKey && !e.metaKey && handle && ed.currentSelectedId && ed.currentFloor) {
      const fi = ed.currentFloor.furniture.find(f => f.id === ed.currentSelectedId);
      if (fi) {
        ed.draggingHandle = handle;
        ed.handleOrigPosition = { ...fi.position };
        ed.handleOrigScale = { x: fi.scale?.x ?? 1, y: fi.scale?.y ?? 1 };
        ed.handleOrigRotation = fi.rotation;
        const scaleX = Math.abs(ed.handleOrigScale.x) || 1;
        const scaleY = Math.abs(ed.handleOrigScale.y) || 1;
        const size = getFurnitureSize(fi);
        ed.handleOrigBaseSize = { width: size.width / scaleX, depth: size.depth / scaleY };
        return;
      }
    }
    ed.stairGrip = e.ctrlKey || e.metaKey ? null : stairGripAt(wp, ed.currentFloor?.stairs, ed.currentSelectedId, ed.zoom);
    if (ed.stairGrip) return;
    // Entourage resize handle (SE corner of the selected item)
    const selEnt = ed.currentFloor?.entourage?.find(en => en.id === ed.currentSelectedId);
    if (!e.ctrlKey && !e.metaKey && selEnt && !selEnt.locked) {
      const entAspect = entourageAspect(selEnt.defId, ed.customEntourageDefs) || 1;
      const ea = ((selEnt.rotation || 0) * Math.PI) / 180;
      const lx = selEnt.width / 2, ly = (selEnt.width * entAspect) / 2;
      const hx = selEnt.position.x + lx * Math.cos(ea) - ly * Math.sin(ea);
      const hy = selEnt.position.y + lx * Math.sin(ea) + ly * Math.cos(ea);
      if (Math.hypot(wp.x - hx, wp.y - hy) < 12 / ed.zoom) {
        ed.resizingEntourageId = selEnt.id;
        return;
      }
    }
    // Helper: select an element (shift = add to multi-select)
    function selectElement(id: string, isShift: boolean, isCtrl: boolean = e.ctrlKey || e.metaKey) {
      if (isShift) {
        toggleSelectionTarget(ed, id);
      } else {
        // Group selection: if element is in a group and not ctrl-clicking, select all group members
        const group = ed.currentFloor ? findGroupForElement(ed.currentFloor, id) : undefined;
        if (group && !isCtrl) {
          selectedElementId.set(id);
          selectedElementIds.set(new Set(group.elementIds));
          selectedRoomId.set(null);
          startMultiSelectionDrag(ed, wp);
          return true;
        } else {
          selectedElementId.set(id);
          selectedElementIds.set(new Set());
        }
      }
      selectedRoomId.set(null);
      return false;
    }

    // Check columns
    const col = findColumnAt(ed, wp);
    if (col) {
      if (selectElement(col.id, e.shiftKey)) return;
      if (!e.shiftKey) {
        ed.draggingColumnId = col.id;
        ed.columnDragOffset = { x: wp.x - col.position.x, y: wp.y - col.position.y };
      }
      return;
    }
    // Check stairs
    const stair = findStairAt(ed, wp);
    if (stair) {
      if (selectElement(stair.id, e.shiftKey)) return;
      if (!e.shiftKey) {
        ed.draggingStairId = stair.id;
        ed.stairDragOffset = { x: wp.x - stair.position.x, y: wp.y - stair.position.y };
      }
      return;
    }
    // Check furniture
    const fi = findFurnitureAt(ed, wp);
    if (fi) {
      if (selectElement(fi.id, e.shiftKey, e.ctrlKey || e.metaKey)) return;
      if (!e.shiftKey && !fi.locked) {
        ed.draggingFurnitureId = fi.id;
        ed.dragOffset = { x: wp.x - fi.position.x, y: wp.y - fi.position.y };
        ed.dragStartRotation = fi.rotation;
        ed.dragWasWallSnapped = false;
      }
      return;
    }
    // Check entourage (below furniture in priority)
    const ent = findEntourageAt(wp, ed.currentFloor?.entourage, (d) => entourageAspect(d, ed.customEntourageDefs));
    if (ent) {
      if (selectElement(ent.id, e.shiftKey)) return;
      if (!e.shiftKey && !ent.locked) {
        ed.draggingEntourageId = ent.id;
        ed.dragOffset = { x: wp.x - ent.position.x, y: wp.y - ent.position.y };
      }
      return;
    }
    // Doors and windows sit on walls, so they come after the objects standing in the room
    // and before the walls themselves.
    const door = findDoorAt(ed, wp);
    if (door) {
      if (selectElement(door.id, e.shiftKey)) return;
      if (!e.shiftKey) ed.draggingDoorId = door.id;
      return;
    }
    const win = findWindowAt(ed, wp);
    if (win) {
      if (selectElement(win.id, e.shiftKey)) return;
      if (!e.shiftKey) ed.draggingWindowId = win.id;
      return;
    }
    const wall = findWallAt(ed, wp);
    if (wall) {
      if (selectElement(wall.id, e.shiftKey)) return;
    } else {
      // Check if clicking on a room label (for dragging)
      const labelRoom = findRoomLabelAt(ed, wp);
      if (labelRoom) {
        ed.draggingRoomLabelId = labelRoom.id;
        ed.roomLabelDragStart = { x: e.clientX, y: e.clientY };
        ed.roomLabelDragZoom = ed.zoom;
        ed.roomLabelDragOffset = null;
        const polygon = ed.roomPolygons.get(labelRoom.id) ?? [];
        const anchor = roomLabelPosition(labelRoom, polygon, ed.roomHolePolygons.get(labelRoom.id));
        const center = roomCentroid(polygon);
        ed.roomLabelOrigOffset = { x: anchor.x-center.x, y: anchor.y-center.y };
        selectedRoomId.set(labelRoom.id);
        selectedElementId.set(null);
        selectedElementIds.set(new Set());
        return;
      }
      const room = findRoomLabelAt(ed, wp) ?? findRoomAt(ed, wp);
      if (room) {
        selectedRoomId.set(room.id);
        selectedElementId.set(null);
        selectedElementIds.set(new Set());
        // Start room drag; a room with a locked wall is only selected
        ed.roomDragStartPositions.clear();
        if (!roomMovable(ed.currentFloor!.walls, room.walls)) ed.lockedPress = 'wallLock.blockedRoom';
        else {
          ed.draggingRoomId = room.id;
          ed.roomDragStartMouse = { x: wp.x, y: wp.y };
          for (const wid of room.walls) {
            const w = ed.currentFloor!.walls.find(wall => wall.id === wid);
            if (w) ed.roomDragStartPositions.set(wid, wallGeometryOf(w));
          }
        }
      } else {
        const bg = ed.currentFloor?.backgroundImage;
        // Nothing else was hit: an unlocked background image under the pointer is dragged,
        // anywhere else (or when it is locked) the press starts a marquee selection.
        if (bg && !bg.locked && ed.bgImage && backgroundContains(bg, ed.bgImage, wp)) {
          ed.draggingBackground = { from: { ...wp }, origin: { ...bg.position } };
        } else {
          ed.marqueeStart = { ...wp };
          ed.marqueeEnd = { ...wp };
        }
        if (!e.shiftKey) {
          selectedElementId.set(null);
          selectedElementIds.set(new Set());
        }
        selectedRoomId.set(null);
      }
    }
  } else if (tool === 'door') {
    const wall = findWallAt(ed, wp);
    if (wall) {
      addDoor(wall.id, positionOnWall(wp, wall), ed.currentDoorType);
      selectedTool.set('select');
    }
  } else if (tool === 'window') {
    const wall = findWallAt(ed, wp);
    if (wall) {
      addWindow(wall.id, positionOnWall(wp, wall), ed.currentWindowType);
      selectedTool.set('select');
    }
  }
}
