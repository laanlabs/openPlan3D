import { openingOutlinesOn } from './projectStairOpenings';
import { otherFloorStairLayers } from './stairOpeningDraw';
import jsPDF from 'jspdf';
import { pdfText, splitPdfText } from './pdfText';
import { languageTag, translate, type Locale } from '$lib/i18n';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { projectSettings, formatArea } from '$lib/stores/settings';
import { currentPlanExportVisibility } from '$lib/stores/planVisibility';
import { visiblePlanFloor, type PlanExportVisibility } from './exportVisibility';
import { statedRooms } from './statedRoomArea';
import { drawRooms, drawDoorOnWall, drawWindowOnWall, drawFurnitureItem, drawStair, drawColumn, drawAnnotations, drawPersistedMeasurements, drawTextAnnotations, drawEntourageItems } from './canvasRenderer';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import {
  PRINT_PAGE_DIMENSIONS_MM,
  pixelsPerMmForPage,
  printPageLayout,
  resolvePrintFloor,
  type PrintInk,
  type PrintOptions,
} from './printLayout';
import { drawNorthArrow, northArrowPlacement } from './northArrow';
import { renderProfessionalPrintSheet } from './professionalPrint';
import { resolveSelectedFloors } from './multiFloorLayout';

/** Labels and furniture captions are measured on the page canvas itself, at the page's pixel density. */
function printInk(canvas: HTMLCanvasElement, project: Project, visibility: PlanExportVisibility, language: Locale, ppm: number): PrintInk | undefined {
  const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  return context ? {
    context, pixelsPerMm: ppm, roomLabels: visibility.roomLabels, roomDimensions: visibility.roomDimensions,
    units: get(projectSettings).units, wallMeasureMode: get(projectSettings).wallMeasureMode,
    furnitureCaption: item => furnitureCaption(item, project, language),
  } : undefined;
}

function pdfFormatFor(options: PrintOptions): string | [number, number] {
  if (options.pageSize === 'a4' || options.pageSize === 'letter') return options.pageSize;
  const dims = PRINT_PAGE_DIMENSIONS_MM[options.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  return [dims[0], dims[1]];
}

/** Preview and PDF use the same fixed physical page, independent of screen size/DPR. Layers hidden in the 2D view are left out. */
export function renderPrintPage(canvas: HTMLCanvasElement, project: Project, options: PrintOptions, language: Locale = 'en', visibility: PlanExportVisibility = currentPlanExportVisibility()) {
  const source = resolvePrintFloor(project, options), floor = source && visiblePlanFloor(source, visibility);
  if (!source || !floor) return null;
  const portrait = PRINT_PAGE_DIMENSIONS_MM[options.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  const pageW = options.orientation === 'portrait' ? portrait[0] : portrait[1];
  const pageH = options.orientation === 'portrait' ? portrait[1] : portrait[0];
  const ppm = pixelsPerMmForPage(pageW, pageH);
  const north = visibility.textAnnotations ? northArrowPlacement(project.north, floor) : null;
  const layout = printPageLayout(floor, project.customEntourage, options, printInk(canvas, project, visibility, language, ppm), north);
  if (!layout) return null;

  const multiAll = options.floorSelection === 'all' && resolveSelectedFloors(project, 'all').length > 1;
  if (multiAll || options.template === 'professional' || (options.viewMode && options.viewMode !== 'floorplan')) {
    renderProfessionalPrintSheet(canvas, project, source, floor, layout, options, language, visibility);
    return layout;
  }

  const ctx = canvas.getContext('2d')!;
  const { pageWidth, pageHeight, area, center, mmPerCm } = layout;
  canvas.width = Math.round(pageWidth * ppm);
  canvas.height = Math.round(pageHeight * ppm);
  const px = canvas.width / pageWidth, py = canvas.height / pageHeight;
  ctx.scale(px, py);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 5px sans-serif';
  ctx.fillText(project.name || translate(language, 'print.sheetUntitled'), 12, 16, pageWidth - 70);
  ctx.font = '3px sans-serif';
  ctx.fillText(floor.name, 12, 22, pageWidth - 70);
  ctx.textAlign = 'right';
  ctx.fillText(translate(language, 'print.sheetScale', { value: options.scale === 'fit' ? translate(language, 'print.fit') : layout.scaleLabel }), pageWidth - 12, 16);
  ctx.fillText(new Date().toLocaleDateString(languageTag(language)), pageWidth - 12, 22);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 0.25;
  ctx.strokeRect(area.x, area.y, area.width, area.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();
  ctx.translate(area.x, area.y);
  ctx.scale(1 / ppm, 1 / ppm);
  const cs: CanvasState = { ctx, width: area.width * ppm, height: area.height * ppm, zoom: mmPerCm * ppm, camX: center.x, camY: center.y };
  const settings = get(projectSettings);
  drawRooms(cs, floor, statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor)), null, visibility.roomLabels, visibility.roomDimensions, settings);
  const otherStairs = visibility.stairs ? otherFloorStairLayers(floor) : null;
  otherStairs?.voids(cs);
  ctx.strokeStyle = '#334155';
  ctx.lineCap = 'round';
  for (const wall of visibility.walls ? floor.walls : []) {
    const a = worldToScreen(cs, wall.start.x, wall.start.y), b = worldToScreen(cs, wall.end.x, wall.end.y);
    ctx.lineWidth = wall.thickness * cs.zoom;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    if (wall.curvePoint) {
      const c = worldToScreen(cs, wall.curvePoint.x, wall.curvePoint.y);
      ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
    } else ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const door of floor.doors) { const wall = floor.walls.find(w => w.id === door.wallId); if (wall) drawDoorOnWall(cs, wall, door); }
  for (const win of floor.windows) { const wall = floor.walls.find(w => w.id === win.wallId); if (wall) drawWindowOnWall(cs, wall, win); }
  drawEntourageItems(cs, floor, null, project.customEntourage);
  for (const item of floor.furniture) drawFurnitureItem(cs, item, false, furnitureCaption(item, project, language));
  otherStairs?.stairs(cs);
  for (const item of floor.stairs ?? []) drawStair(cs, item, false);
  for (const item of floor.columns ?? []) drawColumn(cs, item, false);
  drawAnnotations(cs, floor, null, settings);
  drawPersistedMeasurements(cs, floor, null, settings);
  drawTextAnnotations(cs, floor, null, null);
  drawNorthArrow(cs, north);
  ctx.restore();
  ctx.textAlign = 'left'; ctx.fillStyle = '#64748b'; ctx.font = '2.5px sans-serif';
  ctx.fillText(translate(language, 'print.sheetFooter'), 12, pageHeight - 7, pageWidth - 24);
  const barCm = Math.min(100, 10 ** Math.floor(Math.log10(40 / mmPerCm)));
  const barMm = barCm * mmPerCm;
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(12, pageHeight - 15); ctx.lineTo(12 + barMm, pageHeight - 15); ctx.stroke();
  ctx.fillText(`${barCm} cm`, 14 + barMm, pageHeight - 14);
  return layout;
}

export function createPrintPDF(canvas: HTMLCanvasElement, project: Project, options: PrintOptions, language: Locale = 'en', visibility: PlanExportVisibility = currentPlanExportVisibility()) {
  const source = resolvePrintFloor(project, options), floor = source && visiblePlanFloor(source, visibility);
  if (!source || !floor) throw new Error(translate(language, 'print.empty'));
  const portrait = PRINT_PAGE_DIMENSIONS_MM[options.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  const pageW = options.orientation === 'portrait' ? portrait[0] : portrait[1];
  const pageH = options.orientation === 'portrait' ? portrait[1] : portrait[0];
  const ppm = pixelsPerMmForPage(pageW, pageH);
  const north = visibility.textAnnotations ? northArrowPlacement(project.north, floor) : null;
  const layout = printPageLayout(floor, project.customEntourage, options, printInk(canvas, project, visibility, language, ppm), north);
  if (!layout) throw new Error(translate(language, 'print.empty'));
  if (!layout.fits && options.viewMode !== 'elevations') throw new Error(translate(language, 'print.pdfOverflow'));
  const fmt = pdfFormatFor(options);
  const pdf = new jsPDF({ unit: 'mm', format: fmt, orientation: options.orientation });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, layout.pageWidth, layout.pageHeight);
  if (options.includeSchedule !== false) {
    const rooms = statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor)), lang = languageTag(language);
    let y = layout.pageHeight;
    for (const room of rooms) {
      if (y > layout.pageHeight - 20) {
        pdf.addPage(fmt, options.orientation);
        pdf.setFontSize(14); pdfText(pdf, translate(language, 'print.schedule'), 12, 18, { lang }); y = 30;
      }
      pdf.setFontSize(10);
      const lines = splitPdfText(pdf, room.name, layout.pageWidth - 85, { lang });
      pdfText(pdf, formatArea(room.area, get(projectSettings).units), layout.pageWidth - 12, y, { align: 'right', lang });
      for (const line of lines) {
        if (y > layout.pageHeight - 15) {
          pdf.addPage(fmt, options.orientation); y = 20;
        }
        pdfText(pdf, line, 12, y, { lang });
        y += 5;
      }
      y += 3;
    }
  }
  return pdf;
}
