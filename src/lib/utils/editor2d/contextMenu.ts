// The plan's context menu: what a right-click or the Menu key opens it on, and what each of its
// actions does. Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';
import type { Point } from '$lib/models/types';
import { dimensionAnchor, lineToolbarAnchor } from '$lib/utils/dimensionEditing';
import { wallPointAt } from './wallPoints';
import { roomLabelPosition } from '$lib/utils/roomDetection';
import { auxiliaryAt, findFurnitureAt, findDoorAt, findWindowAt, findWallAt, findRoomLabelAt, findRoomAt } from './hitTest';
import { selectedElementId, selectedRoomId, duplicateFurniture, rotateFurniture, scaleFurniture, reorderFurniture, updateWall, updateRoom, detectedRoomsStore, selectedElementIds, removeRoom, selectedTool, toggleSelectionLock, toggleFurnitureLock, setOuterWallsLocked, createGroup, ungroupElements, doorJoinMode, removeElement } from '$lib/stores/project';
import { tick } from 'svelte';
import { get } from 'svelte/store';
import { pastePlanClipboard, pasteClipboardProperties } from '$lib/stores/planClipboard';
import { placeMeasurementPoint } from './pointer';
import { selectAuxiliary, pasteTarget, selectAllPlanElements, clearAuxiliarySelection } from './selection';

export function openKeyboardContextMenu(ed: Editor2D) {
  const floor = ed.currentFloor;
  if (!floor) return;
  ed.ctxMenuTargetType = 'canvas';
  ed.ctxMenuTargetId = null;
  ed.ctxMenuFurniture = null;
  ed.ctxMenuWall = null;
  ed.ctxMenuRoom = null;
  ed.ctxMenuPoint = null;
  let anchor: Point | null = null;
  // Use the selected element, not whatever happens to be under the pointer.
  if (ed.currentSelectedIds.size <= 1) {
    const id = ed.currentSelectedId ?? [...ed.currentSelectedIds][0];
    const furniture = floor.furniture.find(item => item.id === id);
    const wall = floor.walls.find(item => item.id === id);
    const door = floor.doors.find(item => item.id === id);
    const win = floor.windows.find(item => item.id === id);
    const room = ed.detectedRooms.find(item => item.id === ed.currentSelectedRoomId);
    const dimension = ed.selectedDimension();
    const note = floor.textAnnotations?.find(item => item.id === ed.selectedTextAnnotationId);
    if (dimension) {
      ed.ctxMenuTargetType = dimension.kind === 'annotation' ? 'dimension' : 'measurement'; ed.ctxMenuTargetId = dimension.item.id;
      anchor = dimension.kind === 'annotation' ? dimensionAnchor(dimension.item) : lineToolbarAnchor(dimension.item);
    } else if (note) {
      ed.ctxMenuTargetType = 'note'; ed.ctxMenuTargetId = note.id; anchor = { x: note.x, y: note.y };
    } else if (furniture) {
      ed.ctxMenuTargetType = 'furniture'; ed.ctxMenuTargetId = furniture.id;
      ed.ctxMenuFurniture = furniture; anchor = furniture.position;
    } else if (wall) {
      ed.ctxMenuTargetType = 'wall'; ed.ctxMenuTargetId = wall.id;
      ed.ctxMenuWall = wall; anchor = wallPointAt(wall, .5);
    } else if (door || win) {
      const opening = (door ?? win)!;
      ed.ctxMenuTargetType = door ? 'door' : 'window'; ed.ctxMenuTargetId = opening.id;
      const owner = floor.walls.find(item => item.id === opening.wallId);
      if (owner) anchor = wallPointAt(owner, opening.position);
    } else if (room) {
      ed.ctxMenuTargetType = 'room'; ed.ctxMenuTargetId = room.id; ed.ctxMenuRoom = room;
      anchor = roomLabelPosition(room, ed.roomPolygons.get(room.id) ?? [], ed.roomHolePolygons.get(room.id));
    }
  }
  const rect = ed.canvas.getBoundingClientRect();
  const point = anchor ? ed.worldToScreen(anchor.x, anchor.y) : { x: rect.width / 2, y: rect.height / 2 };
  ed.ctxMenuX = rect.left + Math.max(8, Math.min(rect.width - 8, point.x));
  ed.ctxMenuY = rect.top + Math.max(8, Math.min(rect.height - 8, point.y));
  ed.ctxMenuVisible = true;
}

export function onContextMenu(ed: Editor2D, e: MouseEvent) {
  e.preventDefault();
  if (ed.viewOnly) return;

  // Keep right-click measurement available alongside clicks and taps.
  if (ed.measuring) {
    const rect = ed.canvas.getBoundingClientRect();
    placeMeasurementPoint(ed, ed.screenToWorld(e.clientX - rect.left, e.clientY - rect.top));
    return;
  }

  // Show context menu
  const rect = ed.canvas.getBoundingClientRect();
  const wp = ed.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  ed.ctxMenuPoint = wp;

  // Measurements, notes and dimensions lie over rooms and walls; like a click, a right-click
  // picks them first. Otherwise it would open the room's menu, whose only Delete is Delete Room.
  const aux = auxiliaryAt(ed, wp);
  if (aux && !(ed.currentSelectedIds.size >= 2 && ed.currentSelectedIds.has(aux.id))) {
    selectAuxiliary(ed, aux.kind, aux.id);
    ed.ctxMenuTargetType = aux.kind === 'text' ? 'note' : aux.kind === 'annotation' ? 'dimension' : 'measurement';
    ed.ctxMenuTargetId = aux.id;
    ed.ctxMenuFurniture = null;
    ed.ctxMenuWall = null;
    ed.ctxMenuRoom = null;
    ed.ctxMenuX = e.clientX;
    ed.ctxMenuY = e.clientY;
    ed.ctxMenuVisible = true;
    return;
  }

  // Hit-test in priority order: furniture > door > window > wall > room > canvas
  const fi = findFurnitureAt(ed, wp);
  if (fi) {
    selectedElementId.set(fi.id);
    ed.ctxMenuTargetType = 'furniture';
    ed.ctxMenuTargetId = fi.id;
    ed.ctxMenuFurniture = fi;
    ed.ctxMenuWall = null;
    ed.ctxMenuRoom = null;
  } else {
    const door = findDoorAt(ed, wp);
    if (door) {
      selectedElementId.set(door.id);
      ed.ctxMenuTargetType = 'door';
      ed.ctxMenuTargetId = door.id;
      ed.ctxMenuFurniture = null;
      ed.ctxMenuWall = null;
      ed.ctxMenuRoom = null;
    } else {
      const win = findWindowAt(ed, wp);
      if (win) {
        selectedElementId.set(win.id);
        ed.ctxMenuTargetType = 'window';
        ed.ctxMenuTargetId = win.id;
        ed.ctxMenuFurniture = null;
        ed.ctxMenuWall = null;
        ed.ctxMenuRoom = null;
      } else {
        const wall = findWallAt(ed, wp);
        if (wall) {
          selectedElementId.set(wall.id);
          ed.ctxMenuTargetType = 'wall';
          ed.ctxMenuTargetId = wall.id;
          ed.ctxMenuWall = wall;
          ed.ctxMenuFurniture = null;
          ed.ctxMenuRoom = null;
        } else {
          const room = findRoomLabelAt(ed, wp) ?? findRoomAt(ed, wp);
          if (room) {
            selectedRoomId.set(room.id);
            ed.ctxMenuTargetType = 'room';
            ed.ctxMenuTargetId = room.id;
            ed.ctxMenuRoom = room;
            ed.ctxMenuWall = null;
            ed.ctxMenuFurniture = null;
          } else {
            ed.ctxMenuTargetType = 'canvas';
            ed.ctxMenuTargetId = null;
            ed.ctxMenuWall = null;
            ed.ctxMenuFurniture = null;
            ed.ctxMenuRoom = null;
          }
        }
      }
    }
  }

  ed.ctxMenuX = e.clientX;
  ed.ctxMenuY = e.clientY;
  ed.ctxMenuVisible = true;
}

export function handleContextMenuAction(ed: Editor2D, action: string, _data?: any) {
  if (!ed.currentFloor) return;
  const id = ed.ctxMenuTargetId;

  switch (action) {
    // Furniture actions
    case 'duplicate-furniture':
      if (id) { const newId = duplicateFurniture(id); if (newId) selectedElementId.set(newId); }
      break;
    case 'rotate-furniture-90':
      if (id) rotateFurniture(id, 90);
      break;
    case 'flip-horizontal':
      if (id) {
        const fi = ed.currentFloor.furniture.find(f => f.id === id);
        if (fi) scaleFurniture(id, { x: -(fi.scale?.x ?? 1), y: fi.scale?.y ?? 1 });
      }
      break;
    case 'bring-to-front':
      if (id) reorderFurniture(id, 'front');
      break;
    case 'send-to-back':
      if (id) reorderFurniture(id, 'back');
      break;

    // Wall actions
    case 'split-wall':
      if (id) { const newId = ed.trySplitWall(id, 0.5); if (newId) selectedElementId.set(null); }
      break;
    case 'toggle-curve':
      if (id && ed.ctxMenuWall) {
        if (ed.ctxMenuWall.curvePoint) {
          updateWall(id, { curvePoint: undefined } as any);
        } else {
          const mx = (ed.ctxMenuWall.start.x + ed.ctxMenuWall.end.x) / 2;
          const my = (ed.ctxMenuWall.start.y + ed.ctxMenuWall.end.y) / 2;
          const dx = ed.ctxMenuWall.end.x - ed.ctxMenuWall.start.x;
          const dy = ed.ctxMenuWall.end.y - ed.ctxMenuWall.start.y;
          const len = Math.hypot(dx, dy) || 1;
          updateWall(id, { curvePoint: { x: mx + (-dy / len) * 50, y: my + (dx / len) * 50 } });
        }
      }
      break;

    // Room actions
    case 'reset-room-label':
      if (ed.ctxMenuRoom) {
        updateRoom(ed.ctxMenuRoom.id, { labelOffset: undefined });
        detectedRoomsStore.update(rooms => rooms.map(room => room.id === ed.ctxMenuRoom!.id ? { ...room, labelOffset: undefined } : room));
      }
      break;
    case 'rename-room':
      if (ed.ctxMenuRoom) {
        // Trigger inline rename via existing mechanism
        const poly = (ed.roomPolygons.get(ed.ctxMenuRoom.id) ?? []);
        const centroid = roomLabelPosition(ed.ctxMenuRoom, poly, ed.roomHolePolygons.get(ed.ctxMenuRoom.id));
        const sp = ed.worldToScreen(centroid.x, centroid.y);
        ed.editingRoomId = ed.ctxMenuRoom.id;
        ed.editingRoomName = ed.ctxMenuRoom.name;
        ed.editingRoomPos = { x: sp.x, y: sp.y };
      }
      break;
    case 'change-floor-texture':
      if (ed.ctxMenuRoom) {
        const roomId = ed.ctxMenuRoom.id;
        selectedElementId.set(null);
        selectedElementIds.set(new Set());
        selectedRoomId.set(roomId);
        void tick().then(() => {
          if (!ed.canvas.isConnected || get(selectedRoomId) !== roomId) return;
          const materials = document.querySelector('[data-plan-properties]:not(.hidden) [data-room-floor-materials]');
          const choice = materials?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
            ?? materials?.querySelector<HTMLButtonElement>('button');
          choice?.focus();
        });
      }
      break;
    case 'delete-room':
      if (ed.ctxMenuRoom) {
        removeRoom(ed.ctxMenuRoom.id);
        selectedRoomId.set(null);
      }
      break;

    // Canvas actions
    case 'paste':
      pastePlanClipboard(pasteTarget(ed, undefined, ed.ctxMenuPoint));
      break;
    case 'paste-on-wall':
      if (id) pastePlanClipboard(pasteTarget(ed, id, ed.ctxMenuPoint));
      break;
    case 'paste-properties':
      pasteClipboardProperties(_data ?? []);
      break;
    case 'select-all':
      selectAllPlanElements(ed);
      break;
    case 'add-wall':
      selectedTool.set('wall');
      break;
    case 'zoom-to-fit':
      ed.zoomToFit();
      break;

    // Lock/Unlock
    case 'toggle-lock':
      // Right-clicking one of several selected items locks them all, like Ctrl+L.
      if (id && ed.ctxMenuTargetType === 'wall') toggleSelectionLock(ed.currentSelectedIds.has(id) ? ed.currentSelectedIds : new Set([id]));
      else if (id) toggleFurnitureLock(id);
      break;
    case 'lock-outer-walls': setOuterWallsLocked(true); break;
    case 'unlock-outer-walls': setOuterWallsLocked(false); break;

    // Group/Ungroup
    case 'group':
      if (ed.currentFloor && ed.currentSelectedIds.size >= 2) {
        createGroup([...ed.currentSelectedIds]);
      }
      break;
    case 'ungroup':
      if (ed.currentFloor) {
        const idsToUngroup = ed.currentSelectedIds.size > 0 ? [...ed.currentSelectedIds] : (id ? [id] : []);
        if (idsToUngroup.length > 0) ungroupElements(idsToUngroup);
      }
      break;

    // Door actions
    case 'join-door':
      if (id) doorJoinMode.set({ firstDoorId: id });
      break;

    // Shared actions
    case 'delete':
      if (id) { removeElement(id); selectedElementId.set(null); clearAuxiliarySelection(ed); }
      break;
    case 'edit-dimension-label':
      if (id) ed.editDimensionLabel(id);
      break;
    case 'properties':
      if (id) {
        selectedElementId.set(id);
        void tick().then(() => {
          if (!ed.canvas.isConnected || get(selectedElementId) !== id) return;
          const panel = document.querySelector('[data-plan-properties]:not(.hidden)');
          panel?.querySelector<HTMLElement>(
            'input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)'
          )?.focus();
        });
      }
      break;
  }
}
