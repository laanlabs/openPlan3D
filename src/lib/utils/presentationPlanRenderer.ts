/** Renders styled architectural presentation sheets (title block, compass rose, scale bar, shadows) to Canvas/PNG/PDF. */

import jsPDF from 'jspdf';
import { get } from 'svelte/store';
import { languageTag, translate, type Locale } from '$lib/i18n';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import type { CustomEntourageDef, Floor, Point, Project, Room } from '$lib/models/types';
import { formatArea, projectSettings } from '$lib/stores/settings';
import { computeAreasAndQuantities } from './agentHighLevelOps';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import {
  drawAnnotations,
  drawColumn,
  drawDoorOnWall,
  drawEntourageItems,
  drawFurnitureItem,
  drawPersistedMeasurements,
  drawStair,
  drawTextAnnotations,
  drawWindowOnWall,
} from './canvasRenderer';
import { activePrintFloor, printBounds } from './printLayout';
import {
  computeFloorGridCells,
  computeUnifiedMultiFloorZoom,
  drawCompassRose,
  resolveSelectedFloors,
} from './multiFloorLayout';
import { openingOutlinesOn } from './projectStairOpenings';
import { getRoomPolygon, resolveRoomGeometry } from './roomDetection';
import { statedRooms } from './statedRoomArea';
import {
  PRESENTATION_THEMES,
  computeGraphicScaleBar,
  resolvePresentationRoomFill,
  type PresentationOptions,
  type PresentationTheme,
} from './presentationStyles';

export const SHEET_DIMENSIONS = {
  landscape: { width: 2400, height: 1700 },
  portrait: { width: 1700, height: 2400 },
} as const;

interface Rect { x: number; y: number; width: number; height: number }

const PAPER_MM: Record<'a4' | 'a3' | 'a2' | 'a1' | 'a0', [number, number]> = {
  a4: [297, 210],
  a3: [420, 297],
  a2: [594, 420],
  a1: [841, 594],
  a0: [1189, 841],
};

function paperWidthMm(options: Pick<PresentationOptions, 'paperSize' | 'orientation'>): number {
  const [longSide, shortSide] = PAPER_MM[options.paperSize];
  return options.orientation === 'landscape' ? longSide : shortSide;
}

function drawPolygon(ctx: CanvasRenderingContext2D, cs: CanvasState, polygon: Point[]): void {
  if (polygon.length < 3) return;
  const first = worldToScreen(cs, polygon[0].x, polygon[0].y);
  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < polygon.length; i++) {
    const pt = worldToScreen(cs, polygon[i].x, polygon[i].y);
    ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}

function computeViewportTransform(
  floor: Floor,
  customEntourage: CustomEntourageDef[] | undefined,
  viewport: Rect,
  sheetWidthPx: number,
  options: Pick<PresentationOptions, 'paperSize' | 'orientation' | 'scale'>,
) {
  const bounds = printBounds(floor, customEntourage);
  const paperW = paperWidthMm(options);
  const pxPerMm = sheetWidthPx / paperW;

  if (!bounds) {
    const zoom = 1;
    return { zoom, camX: 0, camY: 0, scaleDenominator: 100, cmPerPx: 1 };
  }

  const worldW = Math.max(bounds.maxX - bounds.minX, 100);
  const worldH = Math.max(bounds.maxY - bounds.minY, 100);
  const fitZoom = Math.min((viewport.width * 0.86) / worldW, (viewport.height * 0.86) / worldH);
  const zoom = options.scale === 'auto' ? fitZoom : (10 / options.scale) * pxPerMm;
  const camX = (bounds.minX + bounds.maxX) / 2;
  const camY = (bounds.minY + bounds.maxY) / 2;
  const scaleDenominator = Math.max(1, Math.round((10 * pxPerMm) / zoom));
  const cmPerPx = 1 / zoom;
  return { zoom, camX, camY, scaleDenominator, cmPerPx };
}

function drawViewportBackground(ctx: CanvasRenderingContext2D, rect: Rect, theme: PresentationTheme): void {
  ctx.fillStyle = theme.viewportBg;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  if (theme.gridColor) {
    ctx.strokeStyle = theme.gridColor;
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = rect.x; x <= rect.x + rect.width; x += step) {
      ctx.moveTo(x, rect.y);
      ctx.lineTo(x, rect.y + rect.height);
    }
    for (let y = rect.y; y <= rect.y + rect.height; y += step) {
      ctx.moveTo(rect.x, y);
      ctx.lineTo(rect.x + rect.width, y);
    }
    ctx.stroke();
  }
}

function drawStyledRooms(
  ctx: CanvasRenderingContext2D,
  cs: CanvasState,
  floor: Floor,
  rooms: Room[],
  theme: PresentationTheme,
  units: 'metric' | 'imperial',
): void {
  const faces = resolveRoomGeometry(floor, rooms);
  const roomList = faces.length
    ? faces
    : rooms.map((room) => ({ room, polygon: getRoomPolygon(room, floor.walls) }));

  for (const { room, polygon } of roomList) {
    if (polygon.length < 3 || room.floorOpening) continue;
    drawPolygon(ctx, cs, polygon);
    ctx.fillStyle = resolvePresentationRoomFill(room, theme);
    ctx.fill();
    ctx.strokeStyle = theme.isDark ? 'rgba(219, 234, 254, 0.35)' : 'rgba(44, 42, 41, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle botanical texture dots for outdoor garden zones
    if (room.roomType === 'outdoor' && !theme.isDark) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of polygon) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      ctx.save();
      drawPolygon(ctx, cs, polygon);
      ctx.clip();
      ctx.fillStyle = 'rgba(72, 108, 62, 0.12)';
      const step = Math.max(45, (maxX - minX) / 14);
      for (let gx = minX; gx <= maxX; gx += step) {
        for (let gy = minY; gy <= maxY; gy += step) {
          const sp = worldToScreen(cs, gx + ((Math.round(gy) % 3) * 9), gy);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Room label + area pill
    const cx = polygon.reduce((s, p) => s + p.x, 0) / polygon.length;
    const cy = polygon.reduce((s, p) => s + p.y, 0) / polygon.length;
    const sp = worldToScreen(cs, cx, cy);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = theme.titleBlockInk;
    ctx.fillText(room.name.toUpperCase(), sp.x, sp.y - 11);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = theme.mutedInk;
    ctx.fillText(formatArea(room.area, units), sp.x, sp.y + 13);
    ctx.restore();
  }
}

function drawStyledWalls(
  ctx: CanvasRenderingContext2D,
  cs: CanvasState,
  floor: Floor,
  theme: PresentationTheme,
  showShadows: boolean,
): void {
  const strokeAll = (extraWidth: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const wall of floor.walls) {
      const a = worldToScreen(cs, wall.start.x, wall.start.y);
      const b = worldToScreen(cs, wall.end.x, wall.end.y);
      ctx.lineWidth = Math.max(2, wall.thickness * cs.zoom + extraWidth);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (wall.curvePoint) {
        const c = worldToScreen(cs, wall.curvePoint.x, wall.curvePoint.y);
        ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
      } else {
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
  };

  if (showShadows) {
    ctx.save();
    ctx.shadowColor = theme.shadowColor;
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 9;
    ctx.shadowOffsetY = 9;
    strokeAll(3, theme.wallOutline);
    ctx.restore();
  }

  strokeAll(3, theme.wallOutline);
  strokeAll(-1, theme.wallFill);
}

function drawArtworkInViewport(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  project: Project,
  floor: Floor,
  options: PresentationOptions,
  sheetWidthPx: number,
  language: Locale,
  theme: PresentationTheme,
  forcedZoom?: number,
) {
  const settings = get(projectSettings);
  const tInfo = computeViewportTransform(floor, project.customEntourage, rect, sheetWidthPx, options);
  const zoom = forcedZoom ?? tInfo.zoom;
  const { camX, camY } = tInfo;
  const pxPerMm = sheetWidthPx / paperWidthMm(options);
  const scaleDenominator = forcedZoom ? Math.max(1, Math.round((10 * pxPerMm) / zoom)) : tInfo.scaleDenominator;
  const cmPerPx = forcedZoom ? 1 / zoom : tInfo.cmPerPx;
  const rooms = statedRooms(floor, settings.wallMeasureMode, [], openingOutlinesOn(floor));

  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  drawViewportBackground(ctx, rect, theme);

  ctx.translate(rect.x, rect.y);
  const cs: CanvasState = {
    ctx,
    width: rect.width,
    height: rect.height,
    zoom,
    camX,
    camY,
  };

  drawStyledRooms(ctx, cs, floor, rooms, theme, settings.units);
  drawStyledWalls(ctx, cs, floor, theme, options.showShadows);

  for (const door of floor.doors) {
    const wall = floor.walls.find((w) => w.id === door.wallId);
    if (wall) drawDoorOnWall(cs, wall, door);
  }
  for (const win of floor.windows) {
    const wall = floor.walls.find((w) => w.id === win.wallId);
    if (wall) drawWindowOnWall(cs, wall, win);
  }

  drawEntourageItems(cs, floor, null, project.customEntourage);
  if (options.showFurniture) {
    for (const item of floor.furniture) {
      drawFurnitureItem(cs, item, false, furnitureCaption(item, project, language));
    }
  }
  for (const stair of floor.stairs ?? []) drawStair(cs, stair, false);
  for (const col of floor.columns ?? []) drawColumn(cs, col, false);

  if (options.showDimensions) {
    const dimSettings = {
      ...settings,
      dimensionLineColor: theme.isDark ? '#e0f2fe' : theme.borderInk,
    };
    drawAnnotations(cs, floor, null, dimSettings);
    drawPersistedMeasurements(cs, floor, null, dimSettings);
  }
  drawTextAnnotations(cs, floor, null, null);
  ctx.restore();

  return { scaleDenominator, cmPerPx };
}

function drawTitleBlock(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  project: Project,
  floor: Floor,
  options: PresentationOptions,
  scaleDenominator: number,
  cmPerPx: number,
  language: Locale,
  theme: PresentationTheme,
  shownFloors?: Floor[],
): void {
  const settings = get(projectSettings);
  const quantities = computeAreasAndQuantities(project, { mode: settings.wallMeasureMode });
  const activeList = shownFloors && shownFloors.length > 1 ? shownFloors : [floor];
  const floorIds = new Set(activeList.map((f) => f.id));
  const selectedQ = quantities.floors.filter((f) => floorIds.has(f.floorId));
  const usableM2 = selectedQ.reduce((s, f) => s + f.usableAreaM2, 0);
  const doorCount = selectedQ.reduce((s, f) => s + f.doors.count, 0);
  const windowCount = selectedQ.reduce((s, f) => s + f.windows.count, 0);
  const indoorM2 = activeList.flatMap((fl) => fl.rooms.map((r) => ({ fl, r })))
    .filter(({ r }) => !r.floorOpening && (r.roomType ?? 'indoor') !== 'outdoor')
    .reduce((sum, { fl, r }) => sum + (quantities.floors.find((x) => x.floorId === fl.id)?.rooms.find((x) => x.id === r.id)?.areaM2 ?? r.area ?? 0), 0);
  const outdoorM2 = activeList.flatMap((fl) => fl.rooms.map((r) => ({ fl, r })))
    .filter(({ r }) => !r.floorOpening && r.roomType === 'outdoor')
    .reduce((sum, { fl, r }) => sum + (quantities.floors.find((x) => x.floorId === fl.id)?.rooms.find((x) => x.id === r.id)?.areaM2 ?? r.area ?? 0), 0);
  const floorQ = { usableAreaM2: usableM2, doors: { count: doorCount }, windows: { count: windowCount } };

  ctx.save();
  ctx.fillStyle = theme.titleBlockBg;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  ctx.strokeStyle = theme.borderInk;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

  const c1 = rect.x + rect.width * 0.42;
  const c2 = rect.x + rect.width * 0.65;
  const c3 = rect.x + rect.width * 0.82;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const x of [c1, c2, c3]) {
    ctx.moveTo(x, rect.y);
    ctx.lineTo(x, rect.y + rect.height);
  }
  ctx.stroke();

  // Column 1: Project Title / Subtitle / Coordinates
  const pad = 26;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.titleBlockInk;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText((options.title || project.name || 'OPENPLAN3D').toUpperCase(), rect.x + pad, rect.y + 22, rect.width * 0.42 - pad * 2);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = theme.mutedInk;
  if (options.subtitle.trim()) {
    ctx.fillText(options.subtitle.trim(), rect.x + pad, rect.y + 62, rect.width * 0.42 - pad * 2);
  }
  const metaLine = [options.coordinates.trim(), new Date().toLocaleDateString(languageTag(language))].filter(Boolean).join('  ·  ');
  ctx.font = '16px sans-serif';
  ctx.fillText(metaLine, rect.x + pad, rect.y + 92, rect.width * 0.42 - pad * 2);

  // Column 2: Area summary
  const col2X = c1 + 20;
  ctx.fillStyle = theme.titleBlockInk;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(translate(language, 'presentation.areasHeading').toUpperCase(), col2X, rect.y + 18);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = theme.mutedInk;
  ctx.fillText(`${translate(language, 'presentation.usableArea')}: ${formatArea(floorQ?.usableAreaM2 ?? 0, settings.units)}`, col2X, rect.y + 44);
  ctx.fillText(`${translate(language, 'presentation.indoorArea')}: ${formatArea(indoorM2, settings.units)}`, col2X, rect.y + 66);
  ctx.fillText(`${translate(language, 'presentation.outdoorArea')}: ${formatArea(outdoorM2, settings.units)}`, col2X, rect.y + 88);
  ctx.fillText(`${translate(language, 'presentation.openings')}: ${floorQ?.doors.count ?? 0}D / ${floorQ?.windows.count ?? 0}W`, col2X, rect.y + 110);

  // Column 3: Scale & Graphic Scale Bar
  const col3X = c2 + 20;
  const col3W = c3 - c2 - 40;
  ctx.fillStyle = theme.titleBlockInk;
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(`1:${scaleDenominator}`, col3X, rect.y + 20);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = theme.mutedInk;
  ctx.fillText(translate(language, 'presentation.graphicScale'), col3X, rect.y + 48);

  const bar = computeGraphicScaleBar(cmPerPx, Math.max(80, col3W), settings.units);
  const barY = rect.y + 78;
  const barH = 12;
  const segW = bar.totalPx / bar.divisions;
  for (let i = 0; i < bar.divisions; i++) {
    ctx.fillStyle = i % 2 === 0 ? theme.titleBlockInk : theme.paperBg;
    ctx.fillRect(col3X + i * segW, barY, segW, barH);
    ctx.strokeStyle = theme.titleBlockInk;
    ctx.lineWidth = 1;
    ctx.strokeRect(col3X + i * segW, barY, segW, barH);
  }
  ctx.fillStyle = theme.mutedInk;
  ctx.font = '12px sans-serif';
  for (const tick of bar.ticks) {
    const tx = col3X + tick.ratio * bar.totalPx;
    ctx.textAlign = tick.ratio === 0 ? 'left' : tick.ratio === 1 ? 'right' : 'center';
    const label = tick.ratio === 1 ? `${tick.label} ${bar.unitLabel}` : tick.label;
    ctx.fillText(label, tx, barY + barH + 5);
  }

  // Column 4: Sheet Title & Floor
  const col4X = c3 + (rect.x + rect.width - c3) / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.titleBlockInk;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    (options.sheetTitle || translate(language, 'presentation.defaultSheetTitle')).toUpperCase(),
    col4X,
    rect.y + rect.height * 0.42,
    rect.x + rect.width - c3 - 24,
  );
  ctx.font = '17px sans-serif';
  ctx.fillStyle = theme.mutedInk;
  const subLabel = shownFloors && shownFloors.length > 1 ? shownFloors.map((f) => f.name).join(' · ') : floor.name;
  ctx.fillText(subLabel, col4X, rect.y + rect.height * 0.72, rect.x + rect.width - c3 - 24);
  ctx.restore();
}

/** Render ONLY the clean styled 2D artwork (used as reference input for AI illustration renders). */
export function renderPresentationArtwork(
  canvas: HTMLCanvasElement,
  project: Project,
  options: PresentationOptions,
  language: Locale = 'en',
  width = 1536,
  height = 1024,
): void {
  const floor = activePrintFloor(project);
  if (!floor) return;
  const theme = PRESENTATION_THEMES[options.theme];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  drawArtworkInViewport(ctx, { x: 0, y: 0, width, height }, project, floor, options, width, language, theme);
}

/** Render a complete presentation sheet (borders, artwork or AI render, compass rose, and 4-column title block). */
export function renderPresentationSheet(
  canvas: HTMLCanvasElement,
  project: Project,
  options: PresentationOptions,
  language: Locale = 'en',
  aiArtworkImage?: HTMLImageElement | null,
) {
  const floors = resolveSelectedFloors(project, options.floorSelection ?? 'active');
  const floor = floors[0] ?? activePrintFloor(project);
  const { width, height } = SHEET_DIMENSIONS[options.orientation];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || !floor) return null;

  const theme = PRESENTATION_THEMES[options.theme];
  ctx.fillStyle = theme.paperBg;
  ctx.fillRect(0, 0, width, height);

  const margin = 44;
  const titleBlockH = options.showTitleBlock ? 148 : 0;
  const titleGap = options.showTitleBlock ? 18 : 0;
  const viewport: Rect = {
    x: margin,
    y: margin,
    width: width - margin * 2,
    height: height - margin * 2 - titleBlockH - titleGap,
  };

  let scaleDenominator = 100;
  let cmPerPx = 1;

  if (aiArtworkImage) {
    const tInfo = computeViewportTransform(floor, project.customEntourage, viewport, width, options);
    scaleDenominator = tInfo.scaleDenominator;
    cmPerPx = tInfo.cmPerPx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(viewport.x, viewport.y, viewport.width, viewport.height);
    ctx.clip();
    drawViewportBackground(ctx, viewport, theme);
    const iw = aiArtworkImage.naturalWidth || aiArtworkImage.width || viewport.width;
    const ih = aiArtworkImage.naturalHeight || aiArtworkImage.height || viewport.height;
    const ratio = Math.max(viewport.width / iw, viewport.height / ih);
    const dw = iw * ratio;
    const dh = ih * ratio;
    ctx.drawImage(aiArtworkImage, viewport.x + (viewport.width - dw) / 2, viewport.y + (viewport.height - dh) / 2, dw, dh);
    ctx.restore();
  } else if (floors.length > 1) {
    const cells = computeFloorGridCells(viewport, floors.length, 24);
    const headerH = 44;
    const innerCells = cells.map((c) => ({ x: c.x, y: c.y + headerH, width: c.width, height: Math.max(40, c.height - headerH) }));
    const pxPerMm = width / paperWidthMm(options);
    const fixedZoom = options.scale === 'auto' ? undefined : (10 / options.scale) * pxPerMm;
    const unifiedZoom = computeUnifiedMultiFloorZoom(floors, project.customEntourage, innerCells, fixedZoom);
    const settings = get(projectSettings);
    const qAll = computeAreasAndQuantities(project, { mode: settings.wallMeasureMode });
    floors.forEach((fl, i) => {
      const cell = cells[i];
      const inner = innerCells[i];
      const res = drawArtworkInViewport(ctx, inner, project, fl, options, width, language, theme, unifiedZoom);
      scaleDenominator = res.scaleDenominator;
      cmPerPx = res.cmPerPx;
      ctx.fillStyle = theme.titleBlockBg;
      ctx.fillRect(cell.x, cell.y, cell.width, headerH);
      ctx.strokeStyle = theme.borderInk;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cell.x, cell.y, cell.width, cell.height);
      ctx.fillStyle = theme.titleBlockInk;
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fl.name.toUpperCase(), cell.x + 14, cell.y + headerH / 2);
      const fq = qAll.floors.find((x) => x.floorId === fl.id);
      ctx.fillStyle = theme.mutedInk;
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatArea(fq?.usableAreaM2 ?? 0, settings.units), cell.x + cell.width - 14, cell.y + headerH / 2);
    });
  } else {
    const res = drawArtworkInViewport(ctx, viewport, project, floor, options, width, language, theme);
    scaleDenominator = res.scaleDenominator;
    cmPerPx = res.cmPerPx;
  }

  // Outer frame + viewport border
  ctx.strokeStyle = theme.borderInk;
  ctx.lineWidth = 3;
  ctx.strokeRect(viewport.x, viewport.y, viewport.width, viewport.height);
  ctx.lineWidth = 1;
  ctx.strokeRect(margin - 10, margin - 10, width - (margin - 10) * 2, height - (margin - 10) * 2);

  if (options.showCompass) {
    drawCompassRose(ctx, viewport.x + viewport.width - 78, viewport.y + 78, 42, project.north?.angle ?? 0, theme);
  }

  if (options.showTitleBlock) {
    const blockRect: Rect = {
      x: margin,
      y: viewport.y + viewport.height + titleGap,
      width: width - margin * 2,
      height: titleBlockH,
    };
    drawTitleBlock(ctx, blockRect, project, floor, options, scaleDenominator, cmPerPx, language, theme, floors);
  }

  return { width, height, scaleDenominator, viewportRect: viewport };
}

function safeFilename(name: string): string {
  return (name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
}

export function exportPresentationPng(canvas: HTMLCanvasElement, projectName: string): void {
  const link = document.createElement('a');
  link.download = `${safeFilename(projectName)}-presentation.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function exportPresentationPdf(
  canvas: HTMLCanvasElement,
  options: Pick<PresentationOptions, 'paperSize' | 'orientation'>,
  projectName: string,
): void {
  const [longMm, shortMm] = PAPER_MM[options.paperSize];
  const pdf = new jsPDF({ unit: 'mm', format: [shortMm, longMm], orientation: options.orientation });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pageW, pageH);
  pdf.save(`${safeFilename(projectName)}-presentation.pdf`);
}
