// The pointer moving over the plan and being released: every drag in progress follows it here
// (onMouseMove) and is finished here (onMouseUp). Moved out of FloorPlanCanvas.svelte unchanged;
// what is being dragged is the component's state, reached through the context.
import type { DimensionLine, Editor2D } from './context';
import type { Point } from '$lib/models/types';
import { northArrowSelected } from '$lib/stores/northArrow';
import { noticeWallLocked, showPlanNotice } from '$lib/stores/planNotice';
import { updateMeasurement, updateAnnotation, selectedElementIds, selectedElementId, selectedRoomId, setNorthAngle, moveNorthArrow, beginUndoGroup, detectedRoomsStore, moveGuide, moveWallEndpoint, updateDoor, updateWindow, moveWallGeometryDuringDrag, moveTextAnnotation, moveFurniture, moveStair, moveColumn, moveEntourage, updateWall, transformFurnitureDuringDrag, moveBackgroundImage, transformStairDuringDrag, resizeEntourage, endUndoGroup, updateRoom } from '$lib/stores/project';
import { angleSnapWithin, resizeFurnitureFromHandle } from '$lib/utils/canvasInteraction';
import { entourageAspect } from '$lib/utils/canvasRenderer';
import { moveLineEnd, dimensionOffsetAt, translateLine } from '$lib/utils/dimensionEditing';
import { findEntourageAt, positionOnWall } from '$lib/utils/hitTesting';
import { isLookTap } from '$lib/utils/lookMode';
import { marqueeSelectionIds } from '$lib/utils/marqueeSelection';
import { northAngleToward } from '$lib/utils/northArrow';
import { translatedOpeningPosition } from '$lib/utils/openingTranslation';
import { stairGripDrag } from '$lib/utils/stairHandles';
import { stairDragTarget } from '$lib/utils/stairSnap';
import { roomDragStarted, movedDistance } from '$lib/utils/wallLock';
import { translatedWallGeometry } from '$lib/utils/wallTranslation';
import { findColumnAt, findStairAt, findFurnitureAt, findDoorAt, findWindowAt, findWallAt, findRoomLabelAt, findRoomAt } from './hitTest';
import { clearAuxiliarySelection } from './selection';
import { magneticSnap, MAGNETIC_SNAP, snapFurnitureToWall } from './snapping';

export function finishCanvasGesture(ed: Editor2D) {
  if (ed.canvasGestureActive) onMouseUp(ed, new MouseEvent('mouseup'));
}

export function lookSelectAt(ed: Editor2D, e: MouseEvent) {
  if (!ed.currentFloor) return;
  const wp = pointerWorld(ed, e);
  const hit = findColumnAt(ed, wp) || findStairAt(ed, wp) || findFurnitureAt(ed, wp) ||
    findEntourageAt(wp, ed.currentFloor.entourage, d => entourageAspect(d, ed.customEntourageDefs)) ||
    findDoorAt(ed, wp) || findWindowAt(ed, wp) || findWallAt(ed, wp);
  const room = hit ? null : findRoomLabelAt(ed, wp) ?? findRoomAt(ed, wp);
  clearAuxiliarySelection(ed);
  northArrowSelected.set(false);
  selectedElementIds.set(new Set());
  selectedElementId.set(hit?.id ?? null);
  selectedRoomId.set(room?.id ?? null);
}

export function onMouseMove(ed: Editor2D, e: MouseEvent) {
  // Recover if a release outside the window was never delivered to this page.
  if (ed.canvasGestureActive && e.buttons === 0) finishCanvasGesture(ed);
  ed.markDirty();
  // The pointer and the keyboard cursor take turns: a pointer that really moved hides the cursor.
  if (!ed.keyPoint) {
    if (e.clientX !== ed.lastPointer.x || e.clientY !== ed.lastPointer.y) ed.keyCursorOn = false;
    ed.lastPointer = { x: e.clientX, y: e.clientY };
  }
  ed.mousePos = pointerWorld(ed, e);

  if (ed.northDrag) {
    // A press that barely moves is a selection, not a move.
    if (!ed.northDrag.started && Math.hypot(e.clientX - ed.canvasPressPosition.x, e.clientY - ed.canvasPressPosition.y) < 3) return;
    ed.northDrag.started = true;
    const placed = ed.northPlacement();
    if (ed.northDrag.kind === 'rotate') {
      const angle = placed ? northAngleToward(placed, ed.mousePos, e.shiftKey || ed.shiftDown) : null;
      if (angle !== null) setNorthAngle(angle);
    } else {
      // By how far the pointer has travelled on screen: selecting the arrow opens Properties, which shifts the plan under the pointer.
      moveNorthArrow({ x: ed.snap(ed.northDrag.origin.x + (e.clientX - ed.canvasPressPosition.x) / ed.zoom), y: ed.snap(ed.northDrag.origin.y + (e.clientY - ed.canvasPressPosition.y) / ed.zoom) });
    }
    return;
  }

  if (ed.lockedPress && Math.hypot(e.clientX - ed.canvasPressPosition.x, e.clientY - ed.canvasPressPosition.y) >= 3) {
    noticeWallLocked(ed.lockedPress);
    ed.lockedPress = null;
  }

  if ((ed.draggingFurnitureId || ed.draggingHandle) && !ed.furnitureGestureStarted) {
    // Treat small pointer movement during a click as selection, not a snapped move.
    if (Math.hypot(e.clientX - ed.canvasPressPosition.x, e.clientY - ed.canvasPressPosition.y) < 3) return;
    beginUndoGroup();
    ed.furnitureGestureStarted = true;
  }

  if ((ed.draggingWallEndpoint || ed.draggingWallParallel || ed.draggingCurveHandle || ed.draggingRoomId
    || ed.draggingStairId || ed.stairGrip || ed.draggingColumnId || ed.draggingTextAnnotationId || ed.draggingDimension || ed.draggingMultiSelect
    || ed.draggingDoorId || ed.draggingWindowId || ed.draggingGuideId || ed.draggingEntourageId || ed.resizingEntourageId || ed.draggingBackground) && !ed.geometryGestureStarted) {
    // A press inside a room selects it; the room moves only once the pointer has clearly travelled.
    // The tracing image likewise: a press meant for a selection rectangle must not shift it.
    if (ed.draggingRoomId || ed.draggingBackground ? !roomDragStarted(ed.canvasPressPosition, { x: e.clientX, y: e.clientY }, ed.singleTouchActive)
      : Math.hypot(e.clientX - ed.canvasPressPosition.x, e.clientY - ed.canvasPressPosition.y) < 3) return;
    beginUndoGroup();
    ed.geometryGestureStarted = true;
  }

  // Drag room label using screen deltas so sidebar layout changes cannot
  // masquerade as pointer movement. A click must not create a drag history item.
  if (ed.draggingRoomLabelId) {
    const dx = e.clientX - ed.roomLabelDragStart.x, dy = e.clientY - ed.roomLabelDragStart.y;
    if (!ed.roomLabelDragOffset && Math.hypot(dx, dy) < 3) return;
    if (!ed.roomLabelDragOffset) beginUndoGroup();
    const newOffset = { x: ed.roomLabelOrigOffset.x + dx / ed.roomLabelDragZoom, y: ed.roomLabelOrigOffset.y + dy / ed.roomLabelDragZoom };
    ed.roomLabelDragOffset = newOffset;
    detectedRoomsStore.update(rooms => rooms.map(r => r.id === ed.draggingRoomLabelId ? { ...r, labelOffset: newOffset } : r));
    return;
  }

  // Drag guide line
  if (ed.draggingGuideId && ed.currentFloor?.guides) {
    const g = ed.currentFloor.guides.find(g => g.id === ed.draggingGuideId);
    if (g) {
      const newPos = g.orientation === 'horizontal' ? ed.mousePos.y : ed.mousePos.x;
      moveGuide(ed.draggingGuideId, ed.snap(newPos));
    }
    return;
  }
  if (ed.isPanning) {
    ed.camX -= (e.clientX - ed.panStartX) / ed.zoom;
    ed.camY -= (e.clientY - ed.panStartY) / ed.zoom;
    ed.panStartX = e.clientX;
    ed.panStartY = e.clientY;
  }
  if (ed.draggingWallEndpoint) {
    // Exclude the dragged wall and all connected walls from magnetic snap targets
    const excludeIds = new Set<string>([ed.draggingWallEndpoint.wallId, ...ed.draggingConnectedEndpoints.map(c => c.wallId)]);
    // Alt: free move without magnet, grid or angle snapping
    let pt: Point & { snappedToEndpoint?: boolean; snappedToWall?: boolean } = e.altKey
      ? { x: ed.mousePos.x, y: ed.mousePos.y }
      : magneticSnap(ed, ed.mousePos, excludeIds);
    // Angle snap to the opposite endpoint of the primary wall being dragged. Shift forces the
    // nearest 45° ray; otherwise the ray only attracts within the magnet's screen-pixel reach,
    // so the correction cannot grow with wall length (issue #104), and a magnet join is kept.
    if (!e.altKey && ed.currentFloor) {
      const wall = ed.currentFloor.walls.find(w => w.id === ed.draggingWallEndpoint!.wallId);
      if (wall) {
        const other = ed.draggingWallEndpoint.endpoint === 'start' ? wall.end : wall.start;
        if (e.shiftKey) pt = angleSnapWithin(other, pt, Infinity);
        else if (ed.currentSnapEnabled && !pt.snappedToEndpoint && !pt.snappedToWall) pt = angleSnapWithin(other, pt, MAGNETIC_SNAP / ed.zoom);
      }
    }
    moveWallEndpoint(ed.draggingWallEndpoint.wallId, ed.draggingWallEndpoint.endpoint, pt);
    // Move all connected endpoints together
    for (const conn of ed.draggingConnectedEndpoints) {
      moveWallEndpoint(conn.wallId, conn.endpoint, pt);
    }
  }
  if (ed.draggingWallParallel && ed.currentFloor) {
    const wall = ed.currentFloor.walls.find(w => w.id === ed.draggingWallParallel!.wallId);
    if (wall) {
      // Free movement in all directions
      {
        const mdx = ed.mousePos.x - ed.draggingWallParallel.startMousePos.x;
        const mdy = ed.mousePos.y - ed.draggingWallParallel.startMousePos.y;
        // Snap the delta like a point: to the snap step, or not at all with Snap to Grid off
        const dx = ed.snap(mdx);
        const dy = ed.snap(mdy);
        // Set wall positions from original + offset
        const newStart = {
          x: ed.draggingWallParallel.origStart.x + dx,
          y: ed.draggingWallParallel.origStart.y + dy,
        };
        const newEnd = {
          x: ed.draggingWallParallel.origEnd.x + dx,
          y: ed.draggingWallParallel.origEnd.y + dy,
        };
        moveWallEndpoint(ed.draggingWallParallel.wallId, 'start', newStart);
        moveWallEndpoint(ed.draggingWallParallel.wallId, 'end', newEnd);
        // Move connected walls' shared endpoints so adjacent walls stretch to stay connected
        for (const conn of ed.draggingWallParallel.connectedStart) {
          moveWallEndpoint(conn.wallId, conn.endpoint, newStart);
        }
        for (const conn of ed.draggingWallParallel.connectedEnd) {
          moveWallEndpoint(conn.wallId, conn.endpoint, newEnd);
        }
      }
    }
  }
  if (ed.draggingMultiSelect && ed.currentFloor) {
    const dx = ed.snap(ed.mousePos.x - ed.draggingMultiSelect.startMousePos.x);
    const dy = ed.snap(ed.mousePos.y - ed.draggingMultiSelect.startMousePos.y);
    for (const [id, orig] of ed.draggingMultiSelect.origPositions) {
      if (orig.opening) {
        const wall=ed.currentFloor.walls.find(item => item.id === orig.opening!.wallId);
        if (wall) {
          const position=translatedOpeningPosition(wall,orig.opening.position,{x:dx,y:dy});
          if (orig.opening.kind === 'door') updateDoor(id,{position});
          else updateWindow(id,{position});
        }
      } else if (orig.start && orig.end) {
        const endpoints = { x1: orig.start.x + dx, y1: orig.start.y + dy, x2: orig.end.x + dx, y2: orig.end.y + dy };
        if (ed.currentFloor.measurements?.some(item => item.id === id)) { updateMeasurement(id, endpoints); continue; }
        if (ed.currentFloor.annotations?.some(item => item.id === id)) { updateAnnotation(id, endpoints); continue; }
        moveWallGeometryDuringDrag(id, {
          start: { x: orig.start.x + dx, y: orig.start.y + dy },
          end: { x: orig.end.x + dx, y: orig.end.y + dy },
          curvePoint: orig.curvePoint ? { x: orig.curvePoint.x + dx, y: orig.curvePoint.y + dy } : undefined,
        });
      } else if (orig.position) {
        // Furniture, stair, column, or entourage
        const newPos = { x: orig.position.x + dx, y: orig.position.y + dy };
        if (ed.currentFloor.textAnnotations?.some(item => item.id === id)) { moveTextAnnotation(id, newPos); continue; }
        const fi = ed.currentFloor.furniture.find(f => f.id === id);
        if (fi) { moveFurniture(id, newPos); continue; }
        if (ed.currentFloor.stairs) { const st = ed.currentFloor.stairs.find(s => s.id === id); if (st) { moveStair(id, newPos); continue; } }
        if (ed.currentFloor.columns) { const col = ed.currentFloor.columns.find(c => c.id === id); if (col) { moveColumn(id, newPos); continue; } }
        if (ed.currentFloor.entourage?.some(item => item.id === id)) moveEntourage(id, newPos);
      }
    }
  }
  if (ed.draggingRoomId && ed.currentFloor && ed.roomDragStartPositions.size > 0) {
    const dx = ed.snap(ed.mousePos.x - ed.roomDragStartMouse.x);
    const dy = ed.snap(ed.mousePos.y - ed.roomDragStartMouse.y);
    // Rigid move of every boundary wall; a curved wall's control point travels with it.
    for (const [wid, orig] of ed.roomDragStartPositions) moveWallGeometryDuringDrag(wid, translatedWallGeometry(orig, dx, dy));
  }
  if (ed.draggingCurveHandle && ed.currentFloor) {
    const wall = ed.currentFloor.walls.find(w => w.id === ed.draggingCurveHandle);
    if (wall) {
      // Check if mouse is close enough to the straight line (if so, snap back to straight)
      const mx = (wall.start.x + wall.end.x) / 2;
      const my = (wall.start.y + wall.end.y) / 2;
      const distToMid = Math.hypot(ed.mousePos.x - mx, ed.mousePos.y - my);
      if (distToMid < 5) {
        // Snap back to straight wall
        updateWall(ed.draggingCurveHandle, { curvePoint: undefined });
      } else {
        updateWall(ed.draggingCurveHandle, { curvePoint: { x: ed.snap(ed.mousePos.x), y: ed.snap(ed.mousePos.y) } });
      }
    }
  }
  if (ed.draggingHandle && ed.currentSelectedId && ed.currentFloor) {
    const fi = ed.currentFloor.furniture.find(f => f.id === ed.currentSelectedId);
    if (fi) {
      if (ed.draggingHandle === 'rotate') {
        // Rotate based on angle from furniture center to mouse
        const dx = ed.mousePos.x - fi.position.x;
        const dy = ed.mousePos.y - fi.position.y;
        let angle = Math.atan2(dx, -dy) * 180 / Math.PI; // 0° = up
        // Hold Shift to snap to 15° increments; otherwise free rotation
        if (ed.shiftDown) {
          angle = Math.round(angle / 15) * 15;
        }
        transformFurnitureDuringDrag(ed.currentSelectedId, { rotation: ((angle % 360) + 360) % 360 });
      } else {
        const resized = resizeFurnitureFromHandle({
          position: ed.handleOrigPosition,
          rotation: ed.handleOrigRotation,
          width: ed.handleOrigBaseSize.width,
          depth: ed.handleOrigBaseSize.depth,
          scale: ed.handleOrigScale,
          handle: ed.draggingHandle,
          pointer: ed.mousePos,
          preserveAspectRatio: ed.shiftDown,
        });
        transformFurnitureDuringDrag(ed.currentSelectedId, {
          position: resized.position,
          scale: { ...resized.scale, z: fi.scale?.z ?? 1 },
        });
      }
    }
  }
  if (ed.draggingDimension) {
    const drag = ed.draggingDimension;
    if (drag.part !== 'line') {
      const moved = moveLineEnd(drag.line, drag.part, magneticSnap(ed, ed.mousePos));
      if (moved) setDimensionLine(drag.kind, drag.id, moved);
    } else if (drag.kind === 'annotation') {
      // Follow the pointer from where the line was grabbed, so a press on an extension line doesn't jump.
      const offset = drag.offset + dimensionOffsetAt(drag.line, ed.mousePos) - dimensionOffsetAt(drag.line, drag.from);
      updateAnnotation(drag.id, { offset: Math.round(offset) });
    } else {
      setDimensionLine(drag.kind, drag.id, translateLine(drag.line, { x: ed.snap(ed.mousePos.x - drag.from.x), y: ed.snap(ed.mousePos.y - drag.from.y) }));
    }
  }
  if (ed.draggingTextAnnotationId && ed.currentFloor?.textAnnotations) {
    const basePos = { x: ed.mousePos.x - ed.textAnnotationDragOffset.x, y: ed.mousePos.y - ed.textAnnotationDragOffset.y };
    moveTextAnnotation(ed.draggingTextAnnotationId, { x: ed.snap(basePos.x), y: ed.snap(basePos.y) });
    // Update inline editor position if open
    if (ed.editingTextAnnotationId === ed.draggingTextAnnotationId) {
      const sp = ed.worldToScreen(ed.snap(basePos.x), ed.snap(basePos.y));
      ed.editingTextAnnotationPos = { x: sp.x, y: sp.y };
    }
  }
  if (ed.draggingBackground) {
    moveBackgroundImage({
      x: ed.draggingBackground.origin.x + ed.mousePos.x - ed.draggingBackground.from.x,
      y: ed.draggingBackground.origin.y + ed.mousePos.y - ed.draggingBackground.from.y,
    });
  }
  if (ed.draggingColumnId && ed.currentFloor?.columns) {
    const basePos = { x: ed.mousePos.x - ed.columnDragOffset.x, y: ed.mousePos.y - ed.columnDragOffset.y };
    moveColumn(ed.draggingColumnId, { x: ed.snap(basePos.x), y: ed.snap(basePos.y) });
  }
  if (ed.stairGrip) transformStairDuringDrag(ed.stairGrip.original.id, stairGripDrag(ed.stairGrip, ed.mousePos, ed.shiftDown, ed.zoom));
  if (ed.draggingStairId && ed.currentFloor?.stairs) {
    const basePos = { x: ed.mousePos.x - ed.stairDragOffset.x, y: ed.mousePos.y - ed.stairDragOffset.y };
    // Flush to wall faces, columns and furniture (Settings > Snap to Walls); Alt moves it freely.
    // Only what is shown is an obstacle: a hidden layer's walls, columns or furniture do not catch the stair.
    const shownFloor = { stairs: ed.currentFloor.stairs, walls: ed.layerVis.walls ? ed.currentFloor.walls : [], columns: ed.layerVis.columns ? ed.currentFloor.columns : [], furniture: ed.showFurniture ? ed.currentFloor.furniture : [] };
    const target = stairDragTarget(shownFloor, ed.draggingStairId, basePos, ed.snap, ed.currentSnapToWalls, e.altKey);
    ed.stairSnapFaces = target.faces;
    moveStair(ed.draggingStairId, target.position);
  }
  if (ed.draggingEntourageId) {
    const basePos = { x: ed.mousePos.x - ed.dragOffset.x, y: ed.mousePos.y - ed.dragOffset.y };
    moveEntourage(ed.draggingEntourageId, { x: ed.snap(basePos.x), y: ed.snap(basePos.y) });
  }
  if (ed.resizingEntourageId) {
    const it = ed.currentFloor?.entourage?.find(en => en.id === ed.resizingEntourageId);
    if (it) {
      const entAspect = entourageAspect(it.defId, ed.customEntourageDefs) || 1;
      const ea = (-(it.rotation || 0) * Math.PI) / 180;
      const dx = ed.mousePos.x - it.position.x, dy = ed.mousePos.y - it.position.y;
      const lx = Math.abs(dx * Math.cos(ea) - dy * Math.sin(ea));
      const ly = Math.abs(dx * Math.sin(ea) + dy * Math.cos(ea));
      resizeEntourage(it.id, Math.max(10, Math.max(lx * 2, (ly * 2) / entAspect)));
    }
  }
  if (ed.draggingFurnitureId) {
    const basePos = { x: ed.mousePos.x - ed.dragOffset.x, y: ed.mousePos.y - ed.dragOffset.y };
    const fi = ed.currentFloor?.furniture.find(f => f.id === ed.draggingFurnitureId);
    if (fi) {
      const wallSnap = snapFurnitureToWall(ed, basePos, fi);
      if (wallSnap) {
        transformFurnitureDuringDrag(ed.draggingFurnitureId, { position: wallSnap.position, rotation: wallSnap.rotation });
        ed.dragWasWallSnapped = true;
        ed.wallSnapInfo = { wallId: wallSnap.wallId, side: wallSnap.side, wallAngle: wallSnap.wallAngle };
      } else {
        const snapped = { x: ed.snap(basePos.x), y: ed.snap(basePos.y) };
        // Snap to guide lines
        const GUIDE_SNAP = 10; // world units
        if (ed.currentFloor?.guides) {
          for (const g of ed.currentFloor.guides) {
            if (g.orientation === 'horizontal' && Math.abs(snapped.y - g.position) < GUIDE_SNAP) {
              snapped.y = g.position;
            }
            if (g.orientation === 'vertical' && Math.abs(snapped.x - g.position) < GUIDE_SNAP) {
              snapped.x = g.position;
            }
          }
        }
        transformFurnitureDuringDrag(ed.draggingFurnitureId, {
          position: snapped,
          ...(ed.dragWasWallSnapped ? { rotation: ed.dragStartRotation } : {}),
        });
        ed.dragWasWallSnapped = false;
        ed.wallSnapInfo = null;
      }
    }
  }
  if (ed.draggingDoorId && ed.currentFloor) {
    const door = ed.currentFloor.doors.find(d => d.id === ed.draggingDoorId);
    if (door) {
      const wall = ed.currentFloor.walls.find(w => w.id === door.wallId);
      if (wall) {
        const newPos = positionOnWall(ed.mousePos, wall);
        updateDoor(door.id, { position: newPos });
      }
    }
  }
  if (ed.draggingWindowId && ed.currentFloor) {
    const win = ed.currentFloor.windows.find(w => w.id === ed.draggingWindowId);
    if (win) {
      const wall = ed.currentFloor.walls.find(w => w.id === win.wallId);
      if (wall) {
        const newPos = positionOnWall(ed.mousePos, wall);
        updateWindow(win.id, { position: newPos });
      }
    }
  }
  // Door/window placement preview
  if ((ed.currentTool === 'door' || ed.currentTool === 'window') && ed.currentFloor) {
    const wall = findWallAt(ed, ed.mousePos);
    if (wall) {
      ed.placementPreview = { wallId: wall.id, position: positionOnWall(ed.mousePos, wall), type: ed.currentTool as 'door' | 'window' };
    } else {
      ed.placementPreview = null;
    }
  } else {
    ed.placementPreview = null;
  }

  // Marquee drag update
  if (ed.marqueeStart) {
    ed.marqueeEnd = { ...ed.mousePos };
  }

  if (ed.measuring && ed.measureStart) {
    ed.measureEnd = { ...ed.mousePos };
  }
}

export function onMouseUp(ed: Editor2D, e: MouseEvent) {
  ed.markDirty();
  ed.canvasGestureActive = false;
  ed.isPanning = false;
  if (ed.lookPress) {
    ed.lookPress = false;
    // A release made up to end a gesture (finishCanvasGesture) has no target and selects nothing.
    if (e.target && isLookTap(ed.canvasPressPosition, { x: e.clientX, y: e.clientY })) lookSelectAt(ed, e);
  }
  ed.draggingGuideId = null;
  if (ed.northDrag) {
    endUndoGroup(ed.northDrag.kind === 'rotate' ? 'Set north direction' : 'Moved north arrow');
    ed.northDrag = null;
    return;
  }

  // Finalize only actual label movement, never a selection click.
  if (ed.draggingRoomLabelId) {
    if (ed.roomLabelDragOffset) {
      updateRoom(ed.draggingRoomLabelId, { labelOffset: ed.roomLabelDragOffset });
      endUndoGroup('Move room label');
    }
    ed.draggingRoomLabelId = null;
    ed.roomLabelDragOffset = null;
  }

  // Finalize marquee selection
  if (ed.marqueeStart && ed.marqueeEnd && ed.currentFloor) {
    const minX = Math.min(ed.marqueeStart.x, ed.marqueeEnd.x);
    const maxX = Math.max(ed.marqueeStart.x, ed.marqueeEnd.x);
    const minY = Math.min(ed.marqueeStart.y, ed.marqueeEnd.y);
    const maxY = Math.max(ed.marqueeStart.y, ed.marqueeEnd.y);
    const marqueeW = maxX - minX;
    const marqueeH = maxY - minY;

    // Only treat as marquee if dragged at least a small distance
    if (marqueeW > 5 || marqueeH > 5) {
      const ids = new Set<string>(e.shiftKey ? ed.currentSelectedIds : []);
      for (const id of marqueeSelectionIds(ed.currentFloor, { minX, maxX, minY, maxY }, ed.layerVis)) ids.add(id);

      if (ids.size > 0) {
        clearAuxiliarySelection(ed);
        selectedRoomId.set(null);
        selectedElementIds.set(ids);
        // Set primary selection to first element
        const first = ids.values().next().value;
        if (first) selectedElementId.set(first);
      }
    }
    ed.marqueeStart = null;
    ed.marqueeEnd = null;
  }

  if (ed.furnitureGestureStarted) {
    endUndoGroup(ed.draggingHandle === 'rotate' ? 'Rotated furniture' : ed.draggingHandle ? 'Resized furniture' : 'Moved furniture');
    ed.furnitureGestureStarted = false;
  }
  ed.lockedPress = null;
  if (ed.geometryGestureStarted) {
    // A whole room or several walls moved at once: say how far, with a way back.
    const origins = ed.draggingRoomId ? ed.roomDragStartPositions : ed.draggingMultiSelect?.origPositions;
    const moved = origins && ed.currentFloor ? movedDistance(origins, ed.currentFloor.walls) : 0;
    endUndoGroup('Moved plan geometry');
    ed.geometryGestureStarted = false;
    if (moved > 0) showPlanNotice({ message: ed.draggingRoomId ? 'wallLock.roomMoved' : 'wallLock.wallsMoved', tone: 'done', distanceCm: moved, undo: true });
    // A press meant for a selection rectangle can land on an unlocked tracing image: say it moved, with a way back.
    else if (ed.draggingBackground && ed.currentFloor?.backgroundImage && (ed.currentFloor.backgroundImage.position.x !== ed.draggingBackground.origin.x || ed.currentFloor.backgroundImage.position.y !== ed.draggingBackground.origin.y)) showPlanNotice({ message: 'backgroundProperties.moved', tone: 'done', undo: true });
  }
  ed.draggingTextAnnotationId = null;
  ed.draggingDimension = null;
  ed.draggingRoomId = null;
  ed.roomDragStartPositions.clear();
  ed.draggingMultiSelect = null;
  ed.draggingWallParallel = null;
  ed.draggingCurveHandle = null;
  ed.draggingFurnitureId = null;
  ed.draggingEntourageId = null;
  ed.resizingEntourageId = null;
  ed.draggingStairId = null; ed.stairGrip = null; ed.stairSnapFaces = [];
  ed.draggingColumnId = null;
  ed.draggingBackground = null;
  ed.draggingDoorId = null;
  ed.draggingWindowId = null;
  ed.draggingHandle = null;
  ed.draggingWallEndpoint = null;
  ed.draggingConnectedEndpoints = [];
  ed.wallSnapInfo = null;
}

export function pointerWorld(ed: Editor2D, e: MouseEvent): Point {
  if (ed.keyPoint) return { ...ed.keyPoint };
  const rect = ed.canvas.getBoundingClientRect();
  return ed.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
}

export function setDimensionLine(kind: 'measurement' | 'annotation', id: string, line: DimensionLine) {
  if (kind === 'measurement') updateMeasurement(id, line); else updateAnnotation(id, line);
}
