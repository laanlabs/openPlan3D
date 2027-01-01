/** Professional architectural sheet renderer: ISO border grid, title block (cajetín), orthographic elevations, legends & multi-view PDF sets. */

import jsPDF from 'jspdf';
import { get } from 'svelte/store';
import { languageTag, translate, type Locale } from '$lib/i18n';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import { getWallEndHeight, getWallStartHeight, type Floor, type Project } from '$lib/models/types';
import { formatArea, projectSettings, type ProjectSettings } from '$lib/stores/settings';
import { computeAreasAndQuantities } from './agentHighLevelOps';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import {
  drawAnnotations,
  drawColumn,
  drawDoorOnWall,
  drawEntourageItems,
  drawFurnitureItem,
  drawPersistedMeasurements,
  drawRooms,
  drawStair,
  drawTextAnnotations,
  drawWindowOnWall,
} from './canvasRenderer';
import type { PlanExportVisibility } from './exportVisibility';
import { getCatalogItem } from './furnitureCatalog';
import { drawNorthArrow, northArrowPlacement } from './northArrow';
import { computeGraphicScaleBar } from './presentationStyles';
import {
  PRINT_PAGE_DIMENSIONS_MM,
  pixelsPerMmForPage,
  type PrintOptions,
  type PrintRect,
  type PrintViewMode,
  type calculatePrintLayout,
} from './printLayout';
import { computeFloorGridCells, computeUnifiedMultiFloorZoom, resolveSelectedFloors } from './multiFloorLayout';
import { openingOutlinesOn } from './projectStairOpenings';
import { computeRenovationSummary, effectivePhase } from './renovationPhase';
import { otherFloorStairLayers } from './stairOpeningDraw';
import { statedRooms } from './statedRoomArea';

type LayoutResult = ReturnType<typeof calculatePrintLayout>;
type ElevationSide = 'north' | 'south' | 'east' | 'west';

export const PROFESSIONAL_VIEW_ORDER: readonly PrintViewMode[] = [
  'floorplan',
  'dimensions',
  'mep',
  'renovation',
  'elevations',
  'multiview',
];

export function visibilityForPrintView(base: PlanExportVisibility, viewMode: PrintViewMode): PlanExportVisibility {
  if (viewMode === 'dimensions') {
    return {
      ...base,
      walls: true,
      doors: true,
      windows: true,
      furniture: false,
      entourage: false,
      roomLabels: true,
      roomDimensions: true,
      wallDimensions: true,
      annotations: true,
      measurements: true,
    };
  }
  if (viewMode === 'mep') {
    return {
      ...base,
      walls: true,
      doors: true,
      windows: true,
      furniture: true,
      entourage: false,
      roomLabels: true,
    };
  }
  if (viewMode === 'renovation') {
    return {
      ...base,
      walls: true,
      doors: true,
      windows: true,
      furniture: false,
      entourage: false,
      roomLabels: true,
      roomDimensions: true,
    };
  }
  return base;
}

function viewLabel(viewMode: PrintViewMode, language: Locale): string {
  const keyMap = {
    floorplan: 'print.viewFloorplan',
    dimensions: 'print.viewDimensions',
    mep: 'print.viewMep',
    renovation: 'print.viewRenovation',
    elevations: 'print.viewElevations',
    multiview: 'print.viewMultiview',
  } as const;
  return translate(language, keyMap[viewMode]);
}

function drawMiniCompass(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, northAngleDeg: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((northAngleDeg * Math.PI) / 180);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.25;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.lineTo(r * 0.26, 0);
  ctx.lineTo(0, -r * 0.2);
  ctx.lineTo(-r * 0.26, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold ${Math.max(1.8, r * 0.52)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', 0, -r - 0.5);
  ctx.restore();
}

/** Draw an orthographic elevation projected along one cardinal axis from wall, door, and window geometry. */
export function drawOrthographicElevation(
  ctx: CanvasRenderingContext2D,
  rect: PrintRect,
  floor: Floor,
  side: ElevationSide,
  title: string,
  units: 'metric' | 'imperial',
) {
  const walls = floor.walls.filter((w) => effectivePhase(w) !== 'demolish');
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 0.22;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

  // Header strip
  const headerH = Math.min(6, Math.max(4.5, rect.height * 0.14));
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(rect.x, rect.y, rect.width, headerH);
  ctx.strokeStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + headerH);
  ctx.lineTo(rect.x + rect.width, rect.y + headerH);
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold ${Math.max(2, headerH * 0.52)}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), rect.x + 2, rect.y + headerH / 2);

  if (!walls.length) {
    ctx.restore();
    return;
  }

  const axis = side === 'north' || side === 'south' ? 'x' : 'y';
  const flip = side === 'south' || side === 'west';
  const coords = walls.flatMap((w) => [w.start[axis], w.end[axis]]);
  const minC = Math.min(...coords);
  const maxC = Math.max(...coords);
  const spanC = Math.max(100, maxC - minC);
  const maxH = Math.max(260, ...walls.map((w) => Math.max(getWallStartHeight(w), getWallEndHeight(w))));

  const padX = Math.max(5, rect.width * 0.08);
  const padBottom = Math.max(5, rect.height * 0.12);
  const padTop = headerH + Math.max(3, rect.height * 0.08);
  const drawW = Math.max(10, rect.width - padX * 2);
  const drawH = Math.max(10, rect.height - padTop - padBottom);
  const s = Math.min(drawW / spanC, drawH / maxH);
  const originX = rect.x + (rect.width - spanC * s) / 2;
  const groundY = rect.y + rect.height - padBottom;

  const mapX = (val: number) => originX + (flip ? maxC - val : val - minC) * s;

  // Clip content inside elevation viewport
  ctx.beginPath();
  ctx.rect(rect.x + 0.5, rect.y + headerH + 0.2, rect.width - 1, rect.height - headerH - 0.5);
  ctx.clip();

  // Sort walls farthest-to-nearest along perpendicular axis
  const depthAxis = axis === 'x' ? 'y' : 'x';
  const sorted = [...walls].sort((a, b) => {
    const da = (a.start[depthAxis] + a.end[depthAxis]) / 2;
    const db = (b.start[depthAxis] + b.end[depthAxis]) / 2;
    return flip ? db - da : da - db;
  });

  // Ground line
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(rect.x + 2, groundY);
  ctx.lineTo(rect.x + rect.width - 2, groundY);
  ctx.stroke();

  // Draw wall silhouettes
  for (const wall of sorted) {
    const x1 = mapX(wall.start[axis]);
    const x2 = mapX(wall.end[axis]);
    const h1 = getWallStartHeight(wall);
    const h2 = getWallEndHeight(wall);
    if (Math.abs(x2 - x1) < 0.2) continue;

    ctx.fillStyle = effectivePhase(wall) === 'new' ? '#dbeafe' : '#e2e8f0';
    ctx.strokeStyle = effectivePhase(wall) === 'new' ? '#1d4ed8' : '#334155';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.moveTo(x1, groundY);
    ctx.lineTo(x1, groundY - h1 * s);
    ctx.lineTo(x2, groundY - h2 * s);
    ctx.lineTo(x2, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Doors on this wall
    for (const door of floor.doors) {
      if (door.wallId !== wall.id || effectivePhase(door) === 'demolish') continue;
      const cx = wall.start[axis] + (wall.end[axis] - wall.start[axis]) * door.position;
      const px = mapX(cx);
      const ratio = Math.abs(wall.end[axis] - wall.start[axis]) / Math.max(1, Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y));
      const dw = door.width * ratio * s;
      if (dw < 0.4) continue;
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 0.2;
      ctx.fillRect(px - dw / 2, groundY - door.height * s, dw, door.height * s);
      ctx.strokeRect(px - dw / 2, groundY - door.height * s, dw, door.height * s);
    }

    // Windows on this wall
    for (const win of floor.windows) {
      if (win.wallId !== wall.id || effectivePhase(win) === 'demolish') continue;
      const cx = wall.start[axis] + (wall.end[axis] - wall.start[axis]) * win.position;
      const px = mapX(cx);
      const ratio = Math.abs(wall.end[axis] - wall.start[axis]) / Math.max(1, Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y));
      const ww = win.width * ratio * s;
      if (ww < 0.4) continue;
      const wy = groundY - (win.sillHeight + win.height) * s;
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 0.2;
      ctx.fillRect(px - ww / 2, wy, ww, win.height * s);
      ctx.strokeRect(px - ww / 2, wy, ww, win.height * s);
    }
  }

  // Height reference line
  const levelLabel = units === 'imperial' ? `+${(maxH / 30.48).toFixed(1)} ft` : `+${(maxH / 100).toFixed(2)} m`;
  ctx.setLineDash([1.2, 1]);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 0.15;
  ctx.beginPath();
  ctx.moveTo(rect.x + 2, groundY - maxH * s);
  ctx.lineTo(rect.x + rect.width - 2, groundY - maxH * s);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#475569';
  ctx.font = `${Math.max(1.8, Math.min(2.6, rect.height * 0.06))}px sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(levelLabel, rect.x + rect.width - 2, groundY - maxH * s - 0.5);

  ctx.restore();
}

function drawOnSheetLegend(ctx: CanvasRenderingContext2D, rect: PrintRect, floor: Floor, viewMode: PrintViewMode, language: Locale) {
  if (viewMode !== 'mep' && viewMode !== 'renovation') return;
  const rows: Array<{ color: string; dashed?: boolean; text: string }> = [];
  if (viewMode === 'mep') {
    const counts = new Map<string, number>();
    for (const fi of floor.furniture) {
      if (!fi.catalogId.startsWith('sym_')) continue;
      counts.set(fi.catalogId, (counts.get(fi.catalogId) ?? 0) + 1);
    }
    for (const [id, count] of [...counts.entries()].slice(0, 8)) {
      const cat = getCatalogItem(id);
      rows.push({ color: cat?.color ?? '#2563eb', text: `${cat?.name ?? id} (${count})` });
    }
    if (!rows.length) rows.push({ color: '#64748b', text: '0 MEP symbols placed' });
  } else {
    const walls = floor.walls;
    const demoLen = walls.filter((w) => effectivePhase(w) === 'demolish').reduce((s, w) => s + Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y), 0) / 100;
    const newLen = walls.filter((w) => effectivePhase(w) === 'new').reduce((s, w) => s + Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y), 0) / 100;
    rows.push({ color: '#334155', text: `${translate(language, 'phase.existing')}` });
    rows.push({ color: '#dc2626', dashed: true, text: `${translate(language, 'phase.demolish')}: ${demoLen.toFixed(1)} m` });
    rows.push({ color: '#2563eb', text: `${translate(language, 'phase.new')}: ${newLen.toFixed(1)} m` });
  }

  const boxW = Math.min(58, rect.width * 0.35);
  const rowH = 3.6;
  const boxH = 6 + rows.length * rowH;
  const bx = rect.x + rect.width - boxW - 2;
  const by = rect.y + 2;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.25;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 2.3px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(translate(language, viewMode === 'mep' ? 'print.labelMepLegend' : 'print.labelRenovationLegend').toUpperCase(), bx + 2, by + 1.4);
  ctx.font = '2.1px sans-serif';
  rows.forEach((row, i) => {
    const ry = by + 5.2 + i * rowH;
    ctx.strokeStyle = row.color;
    ctx.lineWidth = 0.7;
    if (row.dashed) ctx.setLineDash([1.2, 0.8]);
    ctx.beginPath();
    ctx.moveTo(bx + 2, ry + 1.2);
    ctx.lineTo(bx + 7, ry + 1.2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#1e293b';
    ctx.fillText(row.text, bx + 8.5, ry);
  });
  ctx.restore();
}

function drawProfessionalChrome(
  ctx: CanvasRenderingContext2D,
  project: Project,
  floor: Floor,
  layout: LayoutResult,
  options: PrintOptions,
  language: Locale,
) {
  const frame = layout.frameRect!;
  const tb = layout.titleBlockRect!;
  const viewMode: PrintViewMode = options.viewMode ?? 'floorplan';
  const settings = get(projectSettings);
  const meta = options.titleBlock ?? {};
  const quantities = computeAreasAndQuantities(project, { floorId: floor.id, mode: settings.wallMeasureMode });
  const phases = computeRenovationSummary(project);
  const paper = PRINT_PAGE_DIMENSIONS_MM[options.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;

  // Outer double border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(frame.x, frame.y, frame.width, frame.height);
  ctx.lineWidth = 0.18;
  ctx.strokeRect(frame.x - 1.2, frame.y - 1.2, frame.width + 2.4, frame.height + 2.4);

  // ISO reference zone grid ticks (A-D, 1-6)
  if (options.showGrid !== false) {
    ctx.save();
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.15;
    ctx.font = 'bold 2px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cols = 6;
    for (let i = 0; i < cols; i++) {
      const cx = frame.x + ((i + 0.5) * frame.width) / cols;
      ctx.fillText(String(i + 1), cx, frame.y - 2.6);
      if (i > 0) {
        const lx = frame.x + (i * frame.width) / cols;
        ctx.beginPath();
        ctx.moveTo(lx, frame.y - 1.2);
        ctx.lineTo(lx, frame.y);
        ctx.stroke();
      }
    }
    const rows = ['A', 'B', 'C', 'D'];
    for (let i = 0; i < rows.length; i++) {
      const cy = frame.y + ((i + 0.5) * frame.height) / rows.length;
      ctx.fillText(rows[i], frame.x - 2.8, cy);
      if (i > 0) {
        const ly = frame.y + (i * frame.height) / rows.length;
        ctx.beginPath();
        ctx.moveTo(frame.x - 1.2, ly);
        ctx.lineTo(frame.x, ly);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Title Block (Cajetín) — 4 crisp columns
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(tb.x, tb.y, tb.width, tb.height);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.45;
  ctx.strokeRect(tb.x, tb.y, tb.width, tb.height);

  const c1 = tb.x + tb.width * 0.36;
  const c2 = tb.x + tb.width * 0.60;
  const c3 = tb.x + tb.width * 0.80;
  ctx.lineWidth = 0.25;
  for (const x of [c1, c2, c3]) {
    ctx.beginPath();
    ctx.moveTo(x, tb.y);
    ctx.lineTo(x, tb.y + tb.height);
    ctx.stroke();
  }

  // Col 1: Project, Subtitle, Client, Architect
  const pad = 2.5;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold ${tb.height >= 30 ? 4.2 : 3.4}px sans-serif`;
  ctx.fillText(meta.projectTitle?.trim() || project.name || translate(language, 'print.sheetUntitled'), tb.x + pad, tb.y + 2.4, c1 - tb.x - pad * 2);
  ctx.font = '2.3px sans-serif';
  ctx.fillStyle = '#475569';
  if (meta.subtitle?.trim()) ctx.fillText(meta.subtitle.trim(), tb.x + pad, tb.y + tb.height * 0.32, c1 - tb.x - pad * 2);
  ctx.fillText(`${translate(language, 'print.labelClient')}: ${meta.client?.trim() || '—'}`, tb.x + pad, tb.y + tb.height * 0.56, c1 - tb.x - pad * 2);
  ctx.fillText(`${translate(language, 'print.labelArchitect')}: ${meta.architect?.trim() || '—'}`, tb.x + pad, tb.y + tb.height * 0.76, c1 - tb.x - pad * 2);

  // Col 2: Areas & Quantities
  const shownFloors = resolveSelectedFloors(project, options.floorSelection ?? 'active');
  const multi = shownFloors.length > 1;
  const totalQ = multi ? computeAreasAndQuantities(project, { mode: settings.wallMeasureMode }) : quantities;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 2.2px sans-serif';
  ctx.fillText(translate(language, 'print.labelAreas').toUpperCase(), c1 + pad, tb.y + 2.5);
  ctx.font = '2.2px sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText(`${multi ? `${shownFloors.length}F` : floor.name} · ${formatArea(totalQ.totals.usableAreaM2, settings.units)}`, c1 + pad, tb.y + tb.height * 0.32);
  ctx.fillText(`${totalQ.totals.doorCount}D / ${totalQ.totals.windowCount}W · ${totalQ.totals.wallLengthM.toFixed(1)} m`, c1 + pad, tb.y + tb.height * 0.55);
  if (phases.hasPhases) {
    ctx.fillStyle = '#b91c1c';
    ctx.fillText(`-${phases.demolishWallLengthM}m`, c1 + pad, tb.y + tb.height * 0.76);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillText(`+${phases.newWallLengthM}m`, c1 + pad + 18, tb.y + tb.height * 0.76);
  }

  // Col 3: Scale Bar + Mini Compass
  const scaleLabel = options.scale === 'fit' ? translate(language, 'print.fit') : layout.scaleLabel;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 2.3px sans-serif';
  ctx.fillText(`${translate(language, 'print.labelScale')}: ${scaleLabel}`, c2 + pad, tb.y + 2.5);
  const bar = computeGraphicScaleBar(1 / layout.mmPerCm, (c3 - c2) * 0.58, settings.units);
  const bx = c2 + pad;
  const by = tb.y + tb.height * 0.58;
  const segW = bar.totalPx / bar.divisions;
  for (let i = 0; i < bar.divisions; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#ffffff';
    ctx.fillRect(bx + i * segW, by, segW, 1.8);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.15;
    ctx.strokeRect(bx + i * segW, by, segW, 1.8);
  }
  ctx.fillStyle = '#334155';
  ctx.font = '1.8px sans-serif';
  ctx.fillText(`0`, bx, by + 2.5);
  ctx.fillText(`${bar.totalValue} ${bar.unitLabel}`, bx + bar.totalPx - 6, by + 2.5);
  drawMiniCompass(ctx, c3 - 7.5, tb.y + tb.height * 0.56, Math.min(5.2, tb.height * 0.2), project.north?.angle ?? 0);

  // Col 4: Sheet Title, Number, Revision, Format, Date
  ctx.fillStyle = '#0f172a';
  ctx.font = `bold ${tb.height >= 30 ? 2.8 : 2.3}px sans-serif`;
  ctx.fillText((meta.sheetTitle?.trim() || viewLabel(viewMode, language)).toUpperCase(), c3 + pad, tb.y + 2.5, tb.x + tb.width - c3 - pad * 2);
  ctx.font = 'bold 3.4px sans-serif';
  ctx.fillText(meta.sheetNumber?.trim() || 'A-01', c3 + pad, tb.y + tb.height * 0.34);
  ctx.font = '2.1px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.fillText(`Rev. ${meta.revision?.trim() || '01'} · ${options.pageSize.toUpperCase()} (${Math.round(paper[0])}×${Math.round(paper[1])})`, c3 + pad, tb.y + tb.height * 0.62);
  ctx.fillText(`${translate(language, 'print.labelDate')}: ${new Date().toLocaleDateString(languageTag(language))}`, c3 + pad, tb.y + tb.height * 0.79);
}

function drawSingleFloorInRect(
  ctx: CanvasRenderingContext2D,
  rect: PrintRect,
  project: Project,
  floor: Floor,
  center: { x: number; y: number },
  mmPerCm: number,
  ppm: number,
  viewMode: PrintViewMode,
  viewVis: PlanExportVisibility,
  settings: ProjectSettings,
  language: Locale,
) {
  const north = viewVis.textAnnotations ? northArrowPlacement(project.north, floor) : null;
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  ctx.translate(rect.x, rect.y);
  ctx.scale(1 / ppm, 1 / ppm);
  const cs: CanvasState = { ctx, width: rect.width * ppm, height: rect.height * ppm, zoom: mmPerCm * ppm, camX: center.x, camY: center.y };
  drawRooms(cs, floor, statedRooms(floor, settings.wallMeasureMode, [], openingOutlinesOn(floor)), null, viewVis.roomLabels, viewVis.roomDimensions, settings);
  const otherStairs = viewVis.stairs ? otherFloorStairLayers(floor) : null;
  otherStairs?.voids(cs);
  ctx.strokeStyle = '#334155';
  ctx.lineCap = 'round';
  for (const wall of viewVis.walls ? floor.walls : []) {
    const a = worldToScreen(cs, wall.start.x, wall.start.y);
    const b = worldToScreen(cs, wall.end.x, wall.end.y);
    const phase = effectivePhase(wall);
    ctx.lineWidth = wall.thickness * cs.zoom;
    if (viewMode === 'renovation' && phase === 'demolish') {
      ctx.strokeStyle = '#dc2626';
      ctx.setLineDash([8 * ppm * 0.4, 5 * ppm * 0.4]);
    } else if (viewMode === 'renovation' && phase === 'new') {
      ctx.strokeStyle = '#2563eb';
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = '#334155';
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    if (wall.curvePoint) {
      const c = worldToScreen(cs, wall.curvePoint.x, wall.curvePoint.y);
      ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    } else ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const door of floor.doors) { const wall = floor.walls.find((w) => w.id === door.wallId); if (wall) drawDoorOnWall(cs, wall, door); }
  for (const win of floor.windows) { const wall = floor.walls.find((w) => w.id === win.wallId); if (wall) drawWindowOnWall(cs, wall, win); }
  if (viewVis.entourage) drawEntourageItems(cs, floor, null, project.customEntourage);
  if (viewVis.furniture) {
    const furn = viewMode === 'mep' ? floor.furniture.filter((f) => f.catalogId.startsWith('sym_')) : floor.furniture;
    for (const item of furn) drawFurnitureItem(cs, item, false, furnitureCaption(item, project, language));
  }
  otherStairs?.stairs(cs);
  for (const item of floor.stairs ?? []) drawStair(cs, item, false);
  for (const item of floor.columns ?? []) drawColumn(cs, item, false);
  if (viewVis.annotations) drawAnnotations(cs, floor, null, settings);
  if (viewVis.measurements) drawPersistedMeasurements(cs, floor, null, settings);
  if (viewVis.textAnnotations) drawTextAnnotations(cs, floor, null, null);
  drawNorthArrow(cs, north);
  ctx.restore();
}

/** Render a full professional architectural sheet (floor plan, dimensions, MEP, renovation, 4 elevations, or multiview). */
export function renderProfessionalPrintSheet(
  canvas: HTMLCanvasElement,
  project: Project,
  sourceFloor: Floor,
  floor: Floor,
  layout: LayoutResult,
  options: PrintOptions,
  language: Locale,
  visibility: PlanExportVisibility,
) {
  const ctx = canvas.getContext('2d')!;
  const { pageWidth, pageHeight, area, center, mmPerCm } = layout;
  const ppm = pixelsPerMmForPage(pageWidth, pageHeight);
  canvas.width = Math.round(pageWidth * ppm);
  canvas.height = Math.round(pageHeight * ppm);
  const px = canvas.width / pageWidth;
  const py = canvas.height / pageHeight;
  ctx.scale(px, py);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, pageWidth, pageHeight);

  const viewMode: PrintViewMode = options.viewMode ?? 'floorplan';
  const settings = get(projectSettings);
  const viewVis = visibilityForPrintView(visibility, viewMode);
  const selectedFloors = resolveSelectedFloors(project, options.floorSelection ?? 'active');

  if (viewMode === 'elevations') {
    const gap = 3;
    const hw = (area.width - gap) / 2;
    const hh = (area.height - gap) / 2;
    drawOrthographicElevation(ctx, { x: area.x, y: area.y, width: hw, height: hh }, sourceFloor, 'north', translate(language, 'print.labelElevNorth'), settings.units);
    drawOrthographicElevation(ctx, { x: area.x + hw + gap, y: area.y, width: hw, height: hh }, sourceFloor, 'south', translate(language, 'print.labelElevSouth'), settings.units);
    drawOrthographicElevation(ctx, { x: area.x, y: area.y + hh + gap, width: hw, height: hh }, sourceFloor, 'east', translate(language, 'print.labelElevEast'), settings.units);
    drawOrthographicElevation(ctx, { x: area.x + hw + gap, y: area.y + hh + gap, width: hw, height: hh }, sourceFloor, 'west', translate(language, 'print.labelElevWest'), settings.units);
  } else if (selectedFloors.length > 1) {
    const cells = computeFloorGridCells(area, selectedFloors.length, 3.5);
    const fixedMmPerCm = options.scale === 'fit' ? undefined : 10 / options.scale;
    const drawCells = cells.map((cell) => ({ x: cell.x, y: cell.y + 6, width: cell.width, height: Math.max(10, cell.height - 6) }));
    const unifiedMmPerCm = computeUnifiedMultiFloorZoom(selectedFloors, project.customEntourage, drawCells, fixedMmPerCm);
    selectedFloors.forEach((fl, idx) => {
      const cell = cells[idx];
      const inner = drawCells[idx];
      const fq = computeAreasAndQuantities(project, { floorId: fl.id, mode: settings.wallMeasureMode });
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.22;
      ctx.strokeRect(cell.x, cell.y, cell.width, cell.height);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(cell.x, cell.y, cell.width, 6);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 2.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fl.name.toUpperCase(), cell.x + 2, cell.y + 3);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = '2.1px sans-serif';
      ctx.fillText(formatArea(fq.totals.usableAreaM2, settings.units), cell.x + cell.width - 2, cell.y + 3);
      const pts = fl.walls.flatMap((w) => [w.start, w.end]);
      const cx = pts.length ? (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2 : 0;
      const cy = pts.length ? (Math.min(...pts.map((p) => p.y)) + Math.max(...pts.map((p) => p.y))) / 2 : 0;
      drawSingleFloorInRect(ctx, inner, project, fl, { x: cx, y: cy }, unifiedMmPerCm, ppm, viewMode, viewVis, settings, language);
    });
    drawOnSheetLegend(ctx, area, sourceFloor, viewMode, language);
  } else {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.2;
    ctx.strokeRect(area.x, area.y, area.width, area.height);
    drawSingleFloorInRect(ctx, area, project, floor, center, mmPerCm, ppm, viewMode, viewVis, settings, language);
    drawOnSheetLegend(ctx, area, sourceFloor, viewMode, language);
  }

  // Multi-view sidebar (2 elevations + room area schedule)
  if (viewMode === 'multiview' && layout.sidePanelRect) {
    const sp = layout.sidePanelRect;
    const gap = 3;
    const elevH = (sp.height - gap * 2) * 0.30;
    drawOrthographicElevation(ctx, { x: sp.x, y: sp.y, width: sp.width, height: elevH }, sourceFloor, 'north', translate(language, 'print.labelElevNorth'), settings.units);
    drawOrthographicElevation(ctx, { x: sp.x, y: sp.y + elevH + gap, width: sp.width, height: elevH }, sourceFloor, 'east', translate(language, 'print.labelElevEast'), settings.units);

    const tableY = sp.y + (elevH + gap) * 2;
    const tableH = sp.height - (elevH + gap) * 2;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 0.22;
    ctx.fillRect(sp.x, tableY, sp.width, tableH);
    ctx.strokeRect(sp.x, tableY, sp.width, tableH);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(sp.x, tableY, sp.width, 5.2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 2.4px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(translate(language, 'print.schedule').toUpperCase(), sp.x + 2, tableY + 2.6);

    const rooms = statedRooms(sourceFloor, settings.wallMeasureMode, [], openingOutlinesOn(sourceFloor));
    ctx.font = '2.1px sans-serif';
    let ry = tableY + 8;
    for (const room of rooms.slice(0, Math.floor((tableH - 10) / 4))) {
      ctx.fillStyle = '#1e293b';
      ctx.textAlign = 'left';
      ctx.fillText(room.name.slice(0, 20), sp.x + 2, ry);
      ctx.textAlign = 'right';
      ctx.fillText(formatArea(room.area, settings.units), sp.x + sp.width - 2, ry);
      ry += 4;
    }
  }

  drawProfessionalChrome(ctx, project, sourceFloor, layout, options, language);
}

/** Generate a multi-sheet professional architectural PDF set (A-01..A-06) in one file. */
export function createProfessionalPdfSet(
  renderFn: (canvas: HTMLCanvasElement, project: Project, opts: PrintOptions, lang: Locale, vis: PlanExportVisibility) => LayoutResult | null,
  project: Project,
  baseOptions: PrintOptions,
  views: readonly PrintViewMode[],
  language: Locale,
  visibility: PlanExportVisibility,
): jsPDF {
  const portrait = PRINT_PAGE_DIMENSIONS_MM[baseOptions.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  const pdf = new jsPDF({
    unit: 'mm',
    format: baseOptions.pageSize === 'a4' || baseOptions.pageSize === 'letter' ? baseOptions.pageSize : [portrait[0], portrait[1]],
    orientation: baseOptions.orientation,
  });
  const active = resolveSelectedFloors(project, baseOptions.floorSelection ?? 'active')[0];
  if (!active || !views.length) return pdf;

  let first = true;
  views.forEach((viewMode, idx) => {
    const sheetCanvas = document.createElement('canvas');
    const opts: PrintOptions = {
      ...baseOptions,
      template: 'professional',
      viewMode,
      scale: viewMode === 'elevations' ? 'fit' : baseOptions.scale,
      titleBlock: {
        ...baseOptions.titleBlock,
        sheetNumber: `A-${String(idx + 1).padStart(2, '0')}`,
        sheetTitle: viewLabel(viewMode, language),
      },
    };
    const layout = renderFn(sheetCanvas, project, opts, language, visibility);
    if (!layout) return;
    if (!first) {
      pdf.addPage(
        baseOptions.pageSize === 'a4' || baseOptions.pageSize === 'letter' ? baseOptions.pageSize : [portrait[0], portrait[1]],
        baseOptions.orientation,
      );
    }
    first = false;
    pdf.addImage(sheetCanvas.toDataURL('image/png'), 'PNG', 0, 0, layout.pageWidth, layout.pageHeight);
  });
  return pdf;
}

/** Generate a multi-page PDF containing one full sheet per floor in the project. */
export function createAllFloorsPrintPdf(
  renderFn: (canvas: HTMLCanvasElement, project: Project, opts: PrintOptions, lang: Locale, vis: PlanExportVisibility) => LayoutResult | null,
  project: Project,
  baseOptions: PrintOptions,
  language: Locale,
  visibility: PlanExportVisibility,
): jsPDF {
  const portrait = PRINT_PAGE_DIMENSIONS_MM[baseOptions.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  const fmt = baseOptions.pageSize === 'a4' || baseOptions.pageSize === 'letter' ? baseOptions.pageSize : [portrait[0], portrait[1]] as [number, number];
  const pdf = new jsPDF({ unit: 'mm', format: fmt, orientation: baseOptions.orientation });
  const floors = resolveSelectedFloors(project, 'all');
  let first = true;
  floors.forEach((fl, idx) => {
    const sheetCanvas = document.createElement('canvas');
    const opts: PrintOptions = {
      ...baseOptions,
      floorSelection: fl.id,
      template: 'professional',
      titleBlock: {
        ...baseOptions.titleBlock,
        sheetNumber: `A-${String(idx + 1).padStart(2, '0')}`,
        sheetTitle: fl.name,
      },
    };
    const layout = renderFn(sheetCanvas, project, opts, language, visibility);
    if (!layout) return;
    if (!first) pdf.addPage(fmt, baseOptions.orientation);
    first = false;
    pdf.addImage(sheetCanvas.toDataURL('image/png'), 'PNG', 0, 0, layout.pageWidth, layout.pageHeight);
  });
  return pdf;
}
