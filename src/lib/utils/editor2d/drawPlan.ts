// One frame of the 2D editor: draw() paints the plan in its fixed order (grid, rooms, underlays,
// walls, openings, objects, previews, measurements and notes, rulers, minimap). The small functions
// before it hand each kind of element to the shared renderer (src/lib/utils/canvasRenderer.ts) with
// the editor's view and settings. Moved out of FloorPlanCanvas.svelte unchanged.
import type { Editor2D } from './context';
import { get } from 'svelte/store';
import type { Wall, Door, Window as Win, FurnitureItem, Floor, Annotation, Stair, Column } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { locale } from '$lib/i18n';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import { drawFitMarkers } from '$lib/utils/backgroundImageFit';
import { drawDoorDistanceDimensions as _drawDoorDistanceDimensions, drawWindowDistanceDimensions as _drawWindowDistanceDimensions, drawWall as _drawWall, drawDoorOnWall as _drawDoorOnWall, drawWindowOnWall as _drawWindowOnWall, drawFurnitureItem, drawPersistedMeasurements as _drawPersistedMeasurements, drawAnnotation as _drawAnnotation, drawAnnotations as _drawAnnotations, drawTextAnnotations as _drawTextAnnotations, drawWallJoints as _drawWallJoints, drawSnapPoints as _drawSnapPoints, drawRooms as _drawRooms, drawGuides as _drawGuides, drawStair as _drawStair, drawColumn as _drawColumn, drawFloorBelowGhost as _drawFloorBelowGhost, drawEntourageItems as _drawEntourageItems, drawEntourageGhost as _drawEntourageGhost, drawMinimap as _drawMinimap } from '$lib/utils/canvasRenderer';
import { getEntourageDef } from '$lib/utils/entourageCatalog';
import { byElevation } from '$lib/utils/furnitureStacking';
import { drawNorthArrow } from '$lib/utils/northArrow';
import { drawPlotBoundary } from '$lib/utils/plotBoundaryPlan';
import { openingDistances } from '$lib/utils/openingClearDistance';
import { wallRoomFace } from '$lib/utils/openingDistanceLines';
import { drawStairHandles } from '$lib/utils/stairHandles';
import { drawStairVoids, drawArrivingStairs } from '$lib/utils/stairOpeningDraw';
import { drawSnapFaces } from '$lib/utils/stairSnap';
import { drawWallLockMarks } from '$lib/utils/wallLock';
import { drawAlignmentGuides, drawFurniturePreview, drawPlacementPreview, drawWallInProgress, drawMeasurement, drawAnnotationPreview } from './drawPreviews';
import { RULER_SIZE, drawGrid, drawRulers } from './drawRulers';
import { drawOpeningBox, drawObjectDistances, drawMultiSelectBox, drawLaserAnchorIndicator, drawSolarShadows2d, drawRenovationOverlays, drawWalkDrawPreview } from './drawSelection';
import { phaseViewMode } from '$lib/stores/renovationPhase';
import { effectivePhase, isVisibleInPhaseView } from '$lib/utils/renovationPhase';
import { drawKeyCursor } from './keyCursor';
import { magneticSnap } from './snapping';

// In Edge to edge mode the two distances are clear distances, as in Properties (openingClearDistance.ts).
export const openingSpans = (ed: Editor2D, wall: Wall, opening: Door | Win) => ({ ...openingDistances(wall, opening, ed.currentFloor?.walls ?? [], ed.dimSettings.wallMeasureMode), face: wallRoomFace(wall, opening.position, ed.roomPolygons.values()) });

export function drawDoorDistanceDimensions(ed: Editor2D, wall: Wall, door: Door) {
  _drawDoorDistanceDimensions(ed.getCS(), wall, door, ed.dimSettings, openingSpans(ed, wall, door));
}

export function drawWindowDistanceDimensions(ed: Editor2D, wall: Wall, window: Win) {
  _drawWindowDistanceDimensions(ed.getCS(), wall, window, ed.dimSettings, openingSpans(ed, wall, window));
}

export function drawWall(ed: Editor2D, w: Wall, selected: boolean) {
  _drawWall(ed.getCS(), w, selected, ed.showDimensions, ed.dimSettings, ed.currentFloor?.walls);
}

export function drawDoorOnWall(ed: Editor2D, wall: Wall, door: Door) {
  _drawDoorOnWall(ed.getCS(), wall, door);
}

export function drawWindowOnWall(ed: Editor2D, wall: Wall, win: Win) {
  _drawWindowOnWall(ed.getCS(), wall, win);
}

export function drawFurniture(ed: Editor2D, item: FurnitureItem, selected: boolean) {
  drawFurnitureItem(ed.getCS(), item, selected, furnitureCaption(item, get(currentProject), get(locale)));
}

export function drawPersistedMeasurements(ed: Editor2D, floor: Floor) {
  _drawPersistedMeasurements(ed.getCS(), floor, ed.selectedMeasurementId, ed.dimSettings);
}

export function drawAnnotation(ed: Editor2D, a: Annotation, selected: boolean) {
  _drawAnnotation(ed.getCS(), a, selected, ed.dimSettings);
}

export function drawAnnotations(ed: Editor2D, floor: Floor) {
  _drawAnnotations(ed.getCS(), floor, ed.selectedAnnotationId, ed.dimSettings);
}

export function drawTextAnnotations(ed: Editor2D, floor: Floor) {
  _drawTextAnnotations(ed.getCS(), floor, ed.selectedTextAnnotationId, ed.currentSelectedId);
}

export function drawWallJoints(ed: Editor2D, floor: Floor, selId: string | null) {
  _drawWallJoints(ed.getCS(), floor, selId);
}

export function drawSnapPoints(ed: Editor2D) {
  if (!ed.currentFloor) return;
  _drawSnapPoints(ed.getCS(), ed.currentFloor, ed.showGrid);
}

export function drawRooms(ed: Editor2D) {
  if (!ed.currentFloor) return;
  _drawRooms(ed.getCS(), ed.currentFloor, ed.shownRooms(), ed.currentSelectedRoomId, ed.showRoomLabels, ed.showDimensions, ed.dimSettings, ed.roomPolygons);
}

export function drawGuides(ed: Editor2D) {
  if (!ed.currentFloor) return;
  _drawGuides(ed.getCS(), ed.currentFloor, ed.selectedGuideId, RULER_SIZE);
}

export function drawStair(ed: Editor2D, stair: Stair, selected: boolean) {
  _drawStair(ed.getCS(), stair, selected);
  if (selected && stair.id === ed.currentSelectedId) drawStairHandles(ed.getCS(), stair, ed.stairGrip?.handle === 'rotate' && ed.geometryGestureStarted);
}

export function drawColumn(ed: Editor2D, col: Column, selected: boolean) {
  _drawColumn(ed.getCS(), col, selected);
}

export function drawBackgroundImage(ed: Editor2D) {
  if (!ed.bgImage || !ed.currentFloor?.backgroundImage) return;
  const bg = ed.currentFloor.backgroundImage;
  const s = ed.worldToScreen(bg.position.x, bg.position.y);
  ed.ctx.save();
  ed.ctx.globalAlpha = bg.opacity;
  ed.ctx.translate(s.x, s.y);
  ed.ctx.rotate(bg.rotation * Math.PI / 180);
  const sw = ed.bgImage.width * bg.scale * ed.zoom;
  const sh = ed.bgImage.height * bg.scale * ed.zoom;
  ed.ctx.drawImage(ed.bgImage, -sw / 2, -sh / 2, sw, sh);
  ed.ctx.restore();
}

export function draw(ed: Editor2D) {
  if (ed.canvas) ed.updateZoomControlsPosition();
  if (!ed.ctx) return;
  ed.ctx.clearRect(0, 0, ed.width, ed.height);
  ed.ctx.fillStyle = ed.palette.background;
  ed.ctx.fillRect(0, 0, ed.width, ed.height);
  drawGrid(ed);
  if (ed.layerVis.guides) drawGuides(ed);
  drawBackgroundImage(ed);

  const floor = ed.currentFloor;
  if (!floor) return;
  ed.updateDetectedRooms();
  const selId = ed.currentSelectedId;
  const multiIds = ed.currentSelectedIds;
  function isSelected(id: string) { return id === selId || multiIds.has(id); }

  drawRooms(ed);
  // Above the room fills, below this floor's own walls. Room floor textures
  // are opaque, so an underlay drawn before them vanishes the moment the
  // storey encloses a room — which is immediately, now that a new floor
  // starts from the envelope below.
  const otherFloorStairs = ed.showStairs ? ed.stairsOfOtherFloors() : null;
  if (ed.layerVis.floorBelow && ed.floorBelow) {
    // A stair that shows in its void is drawn there, not a second time with the underlay.
    const inVoids = new Set(otherFloorStairs?.voids.map(opening => opening.stair.id));
    const below = inVoids.size ? { ...ed.floorBelow, stairs: ed.floorBelow.stairs?.filter(stair => !inVoids.has(stair.id)) } : ed.floorBelow;
    _drawFloorBelowGhost(ed.getCS(), below, ed.getFloorBelowOuterIds(ed.floorBelow));
  }
  for (const other of ed.otherBuildings.floors) _drawFloorBelowGhost(ed.getCS(), other, ed.otherBuildings.wallIds);
  drawPlotBoundary(ed.getCS(), ed.otherBuildings.boundary);
  if (otherFloorStairs) drawStairVoids(ed.getCS(), otherFloorStairs);
  drawSnapPoints(ed);

  const pView = get(phaseViewMode);
  drawSolarShadows2d(ed, floor);
  if (ed.layerVis.walls) {
    for (const w of floor.walls) if (isVisibleInPhaseView(effectivePhase(w), pView)) drawWall(ed, w, isSelected(w.id));
    drawRenovationOverlays(ed, floor);
    drawWallJoints(ed, floor, selId);
    drawWallLockMarks(ed.getCS(), floor.walls);
  }

  if (ed.showDoors) {
    for (const d of floor.doors) {
      if (!isVisibleInPhaseView(effectivePhase(d), pView)) continue;
      const wall = floor.walls.find((w) => w.id === d.wallId);
      if (wall) {
        drawDoorOnWall(ed, wall, d);
        if (isSelected(d.id)) drawOpeningBox(ed, wall, d, effectivePhase(d) === 'demolish' ? '#dc2626' : '#3b82f6');
        // The door picked first for a scan join stays marked until the second click or Esc.
        if (ed.joinMode?.firstDoorId === d.id) drawOpeningBox(ed, wall, d, '#d97706');
        if (ed.showDimensions && isSelected(d.id)) drawDoorDistanceDimensions(ed, wall, d);
      }
    }
  }
  if (ed.showWindows) {
    for (const win of floor.windows) {
      if (!isVisibleInPhaseView(effectivePhase(win), pView)) continue;
      const wall = floor.walls.find((w) => w.id === win.wallId);
      if (wall) {
        drawWindowOnWall(ed, wall, win);
        if (isSelected(win.id)) drawOpeningBox(ed, wall, win, effectivePhase(win) === 'demolish' ? '#dc2626' : '#3b82f6');
        if (ed.showDimensions && isSelected(win.id)) drawWindowDistanceDimensions(ed, wall, win);
      }
    }
  }

  // Entourage (2D presentation symbols) — under furniture
  if (ed.layerVis.entourage) {
    _drawEntourageItems(ed.getCS(), floor, ed.currentSelectedId, ed.customEntourageDefs, ed.markDirty);
  }

  // Furniture
  if (ed.showFurniture) {
    for (const fi of byElevation(floor.furniture)) {
      const selected = isSelected(fi.id);
      if (selected && ed.draggingFurnitureId === fi.id) drawAlignmentGuides(ed, fi);
      drawFurniture(ed, fi, selected);
    }
  }

  drawObjectDistances(ed, floor);

  // Wall snap indicator — highlight the target wall
  if (ed.wallSnapInfo && ed.currentFloor) {
    const snapWall = ed.currentFloor.walls.find(w => w.id === ed.wallSnapInfo!.wallId);
    if (snapWall) {
      const s = ed.worldToScreen(snapWall.start.x, snapWall.start.y);
      const e = ed.worldToScreen(snapWall.end.x, snapWall.end.y);
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 2;
      ed.ctx.setLineDash([6, 3]);
      ed.ctx.beginPath();
      ed.ctx.moveTo(s.x, s.y);
      ed.ctx.lineTo(e.x, e.y);
      ed.ctx.stroke();
      ed.ctx.setLineDash([]);
    }
  }

  drawSnapFaces(ed.getCS(), ed.stairSnapFaces);

  // Stairs
  if (otherFloorStairs) drawArrivingStairs(ed.getCS(), otherFloorStairs);
  if (ed.showStairs && floor.stairs) {
    for (const stair of floor.stairs) {
      drawStair(ed, stair, isSelected(stair.id));
    }
  }

  // Columns
  if (ed.layerVis.columns && floor.columns) {
    for (const col of floor.columns) {
      drawColumn(ed, col, isSelected(col.id));
    }
  }

  // Column placement preview
  if (ed.isPlacingColumn) {
    ed.ctx.save();
    ed.ctx.globalAlpha = 0.5;
    const preview: Column = { id: 'preview', position: ed.mousePos, rotation: 0, shape: ed.placingColShape, diameter: 30, height: 280, color: '#cccccc' };
    drawColumn(ed, preview, false);
    ed.ctx.restore();
  }

  // Stair placement preview
  if (ed.isPlacingStair) {
    ed.ctx.save();
    ed.ctx.globalAlpha = 0.5;
    const preview: Stair = { id: 'preview', position: ed.mousePos, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight' };
    drawStair(ed, preview, false);
    ed.ctx.restore();
  }

  // Entourage placement ghost
  if (ed.currentEntourageDefId) {
    const ghostW = getEntourageDef(ed.currentEntourageDefId)?.width ?? 100;
    _drawEntourageGhost(ed.getCS(), ed.currentEntourageDefId, ed.customEntourageDefs, ed.mousePos, ghostW);
  }

  // Fit to plan: points picked so far, and where the next plan point would snap
  if (ed.isCalibrating) {
    const next = ed.calPoints.length >= 2 ? magneticSnap(ed, ed.mousePos) : null;
    drawFitMarkers(ed.ctx, ed.calPoints.map(p => ed.worldToScreen(p.x, p.y)), ed.palette.background, next && ed.worldToScreen(next.x, next.y));
  }

  // Furniture placement preview
  if (ed.currentPlacingId && ed.currentTool === 'furniture') drawFurniturePreview(ed);

  // Door/window placement preview
  if (ed.placementPreview) drawPlacementPreview(ed);

  drawWallInProgress(ed);

  // Marquee selection rectangle
  if (ed.marqueeStart && ed.marqueeEnd) {
    const s = ed.worldToScreen(ed.marqueeStart.x, ed.marqueeStart.y);
    const e = ed.worldToScreen(ed.marqueeEnd.x, ed.marqueeEnd.y);
    const rx = Math.min(s.x, e.x), ry = Math.min(s.y, e.y);
    const rw = Math.abs(e.x - s.x), rh = Math.abs(e.y - s.y);
    if (rw > 2 || rh > 2) {
      ed.ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
      ed.ctx.fillRect(rx, ry, rw, rh);
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 1;
      ed.ctx.setLineDash([4, 3]);
      ed.ctx.strokeRect(rx, ry, rw, rh);
      ed.ctx.setLineDash([]);
    }
  }

  drawMultiSelectBox(ed);
  drawLaserAnchorIndicator(ed, floor);
  drawWalkDrawPreview(ed);

  // Persisted measurements
  if (ed.layerVis.measurements && floor) drawPersistedMeasurements(ed, floor);
  // Active measurement
  if (ed.measureStart && ed.measuring) drawMeasurement(ed);
  // Annotations
  if (ed.layerVis.annotations && floor) drawAnnotations(ed, floor);
  // Annotation preview
  if (ed.annotating && ed.annotationStart) drawAnnotationPreview(ed);
  // Text annotations
  if (ed.layerVis.textAnnotations && floor) drawTextAnnotations(ed, floor);
  if (floor === ed.currentFloor) drawNorthArrow(ed.getCS(), ed.northPlacement(), { selected: ed.northSelected, showAngle: ed.northDrag?.kind === 'rotate' && ed.northDrag.started });

  // Rotation angle tooltip while dragging rotation handle
  if (ed.draggingHandle === 'rotate' && ed.currentSelectedId && ed.currentFloor) {
    const fi = ed.currentFloor.furniture.find(f => f.id === ed.currentSelectedId);
    if (fi) {
      const sp = ed.worldToScreen(fi.position.x, fi.position.y);
      const rotAngle = Math.round(fi.rotation);
      const label = `${rotAngle}°`;
      const fontSize = 13;
      ed.ctx.font = `bold ${fontSize}px sans-serif`;
      ed.ctx.textAlign = 'center';
      ed.ctx.textBaseline = 'middle';
      const tw = ed.ctx.measureText(label).width;
      const pw = tw + 14;
      const ph = fontSize + 10;
      const tx = sp.x;
      const ty = sp.y - 50;
      ed.ctx.fillStyle = '#1e293b';
      ed.ctx.beginPath();
      ed.ctx.roundRect(tx - pw / 2, ty - ph / 2, pw, ph, 4);
      ed.ctx.fill();
      ed.ctx.fillStyle = '#ffffff';
      ed.ctx.fillText(label, tx, ty);
    }
  }

  // Drag preview ghost
  if (ed.dragPreview) {
    const dp = ed.dragPreview;
    const s = ed.worldToScreen(dp.x - dp.width / 2, dp.y - dp.depth / 2);
    const e2 = ed.worldToScreen(dp.x + dp.width / 2, dp.y + dp.depth / 2);
    ed.ctx.save();
    ed.ctx.globalAlpha = 0.3;
    ed.ctx.fillStyle = '#3b82f6';
    ed.ctx.fillRect(s.x, s.y, e2.x - s.x, e2.y - s.y);
    ed.ctx.strokeStyle = '#3b82f6';
    ed.ctx.lineWidth = 1.5;
    ed.ctx.setLineDash([4, 4]);
    ed.ctx.strokeRect(s.x, s.y, e2.x - s.x, e2.y - s.y);
    ed.ctx.setLineDash([]);
    ed.ctx.restore();
  }

  // Rulers (drawn last, on top of everything)
  drawKeyCursor(ed);
  drawRulers(ed);

  // Mini-map
  drawMinimap(ed);

}

export function drawMinimap(ed: Editor2D) {
  if (!ed.showMinimap || !ed.minimapCanvas || !ed.currentFloor) return;
  _drawMinimap(ed.getCS(), ed.minimapCanvas, ed.currentFloor, ed.getWorldBBox, ed.layerVis);
}
