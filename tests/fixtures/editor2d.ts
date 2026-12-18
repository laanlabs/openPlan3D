import type { Editor2D } from '$lib/utils/editor2d/context';
import { snap } from '$lib/utils/canvasInteraction';

/** The context with nothing read-only, so a test can change what the component would. */
export type FakeEditor = { -readonly [Member in keyof Editor2D]: Editor2D[Member] };

/**
 * A plain object in place of FloorPlanCanvas.svelte. The editor2d modules only read and assign
 * properties of their context, so a test gives them the state its code path needs; anything not
 * listed here or in `state` is undefined. The view is 800 x 600 at zoom 1, centred on the origin,
 * and `snap` is the component's own rule.
 */
export function fakeEditor(state: Partial<Editor2D> = {}): FakeEditor {
  const ed = {
    width: 800, height: 600, zoom: 1, camX: 0, camY: 0,
    currentFloor: null, detectedRooms: [], roomPolygons: new Map(), roomHolePolygons: new Map(), customEntourageDefs: undefined,
    layerVis: { walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, guides: true, measurements: true, annotations: true, textAnnotations: true, entourage: true, floorBelow: true, roomLabels: true },
    showRoomLabels: true,
    dimSettings: { units: 'metric', wallMeasureMode: 'centerline' },
    currentSnapEnabled: true, currentSnapToGrid: true, currentSnapToWalls: true, currentGridSize: 25,
    currentSelectedId: null, currentSelectedIds: new Set<string>(), currentSelectedRoomId: null,
    selectedGuideId: null, selectedMeasurementId: null, selectedAnnotationId: null, selectedTextAnnotationId: null,
    wallStart: null, typedWallLength: '', shiftDown: false, mousePos: { x: 0, y: 0 },
    keyCursorOn: false, keyCursorExact: false,
    lockedPress: null, draggingMultiSelect: null, dragPreview: null,
    viewOnly: false, panMode: false,
    markDirty() {},
    snap(v: number) { return ed.keyCursorOn && ed.keyCursorExact ? v : snap(v, ed.currentSnapEnabled, ed.currentSnapToGrid, ed.currentGridSize); },
    screenToWorld(sx: number, sy: number) { return { x: (sx - ed.width / 2) / ed.zoom + ed.camX, y: (sy - ed.height / 2) / ed.zoom + ed.camY }; },
    worldToScreen(wx: number, wy: number) { return { x: (wx - ed.camX) * ed.zoom + ed.width / 2, y: (wy - ed.camY) * ed.zoom + ed.height / 2 }; },
    fitSelectionIds() {
      const ids = new Set(ed.currentSelectedIds);
      for (const id of [ed.currentSelectedId, ed.selectedMeasurementId, ed.selectedAnnotationId, ed.selectedTextAnnotationId, ed.currentSelectedRoomId]) if (id) ids.add(id);
      return ids;
    },
    ...state,
  } as unknown as FakeEditor;
  return ed;
}
