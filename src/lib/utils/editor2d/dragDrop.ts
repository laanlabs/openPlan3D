// Dropping an item from the Objects panel onto the plan: the ghost while it is dragged over the
// canvas and what the drop adds. Moved out of FloorPlanCanvas.svelte unchanged, except that two
// names nothing read are gone (a local in onDragOver, the event parameter of onDragLeave).
import type { Editor2D } from './context';
import type { Door, Window as Win } from '$lib/models/types';
import { addFurniture, selectedElementId, selectedTool, placingFurnitureId, addDoor, addWindow } from '$lib/stores/project';
import { openingDropTarget } from '$lib/utils/openingDrop';
import { roomPresets, placePreset } from '$lib/utils/roomPresets';
import { roomTemplates, placeRoomTemplate } from '$lib/utils/roomTemplates';

export function onDragOver(ed: Editor2D, e: DragEvent) {
  if (e.dataTransfer?.types.includes('application/o3d-type')) {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    const rect = ed.canvas.getBoundingClientRect();
    const wp = ed.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const itemType = e.dataTransfer?.types.includes('application/o3d-type') ? 'item' : '';
    // Default preview size (furniture ~60x60cm, room ~400x300cm)
    ed.dragPreview = { x: wp.x, y: wp.y, type: itemType, width: 60, depth: 60 };
  }
}

export function onDragLeave(ed: Editor2D) {
  ed.dragPreview = null;
}

export function onDrop(ed: Editor2D, e: DragEvent) {
  e.preventDefault();
  ed.dragPreview = null;
  if (ed.viewOnly) return;
  const itemType = e.dataTransfer?.getData('application/o3d-type');
  const itemId = e.dataTransfer?.getData('application/o3d-id');
  if (!itemType || !itemId) return;

  const rect = ed.canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const wp = ed.screenToWorld(sx, sy);
  const pos = { x: ed.snap(wp.x), y: ed.snap(wp.y) };

  if (itemType === 'furniture') {
    const id = addFurniture(itemId, pos);
    selectedElementId.set(id);
    selectedTool.set('select');
    placingFurnitureId.set(null);
  } else if (itemType === 'door' || itemType === 'window') {
    const target = openingDropTarget(wp, ed.currentFloor?.walls ?? []);
    if (target) {
      const id = itemType === 'door'
        ? addDoor(target.wallId, target.position, itemId as Door['type'])
        : addWindow(target.wallId, target.position, itemId as Win['type']);
      selectedElementId.set(id);
      selectedTool.set('select');
    }
  } else if (itemType === 'room') {
    const preset = roomPresets.find(p => p.id === itemId);
    if (preset) {
      placePreset(preset, pos);
      selectedTool.set('select');
    }
  } else if (itemType === 'room-template') {
    const template = roomTemplates.find(template => template.name === itemId);
    const preset = template && roomPresets.find(preset => preset.id === template.presetId);
    if (template && preset) {
      placeRoomTemplate(preset, pos, template);
      selectedTool.set('select');
    }
  }
}
