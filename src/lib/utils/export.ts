import { openingOutlinesOn } from './projectStairOpenings';
import { otherFloorStairLayers } from './stairOpeningDraw';
import { prepareEntourageImage } from './entourageImages';
import { languageTag, locale, translate, type Locale, type TranslationKey } from '$lib/i18n';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import { roomHoles, traceRoomRings } from './roomNesting';
import { getEntourageDef } from './entourageCatalog';
import { entouragePlanBounds } from './entouragePlanBounds';
import { planContentBounds } from './planContentBounds';
import { columnPlanBounds } from './columnPlanGeometry';
import { hasPlanExportContent } from './planExportContent';
import { dimensionPlanGeometry } from './dimensionPlanGeometry';
import { textAnnotationBounds, textAnnotationLines } from './textAnnotationLayout';
import { canvasSymbolSvg } from './canvasSymbolSvg';
import { furnitureSvg } from './furnitureSvg';
import { furniturePlanBounds } from './furniturePlanBounds';
import { furnitureCaptionBounds, furnitureCaptionLayout } from './furnitureCaption';
import { canvasPNG } from './canvasPNG';
import { doorSymbol } from './doorSymbol';
import { planOpening } from './planOpening';
import { wallPlanBounds } from './wallPlanGeometry';
import { wallDimensionLabel } from './wallDimensionLabel';
import type { Project, Floor, FurnitureItem } from '$lib/models/types';
import { getCatalogItem, getFurnitureSize } from '$lib/utils/furnitureCatalog';
import { getRoomPolygon, roomLabelPosition } from '$lib/utils/roomDetection';
import { statedRooms } from '$lib/utils/statedRoomArea';
import { drawStair, drawFurnitureItem, drawColumn, drawDoorOnWall, drawWindowOnWall, drawEntourageItems, drawTextAnnotations, drawAnnotations, drawPersistedMeasurements } from '$lib/utils/canvasRenderer';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { projectSettings, formatArea, formatLength } from '$lib/stores/settings';
import { currentPlanExportVisibility } from '$lib/stores/planVisibility';
import { visibleActiveFloor, type PlanExportVisibility } from './exportVisibility';
import { get } from 'svelte/store';
import jsPDF from 'jspdf';
import { pdfText, splitPdfText } from './pdfText';
import { escapeXml } from './exportText';
import { drawNorthArrow, extendBoundsForNorthArrow, northArrowPlacement, northArrowSvg } from './northArrow';

/** SVG strokes for the shared door symbol parts (doorSymbol.ts). */
const DOOR_STROKES = {
  leaf: 'stroke="#444" stroke-width="2.5"',
  panel: 'stroke="#444" stroke-width="2"',
  track: 'stroke="#999" stroke-width="2" stroke-dasharray="4,3"',
  threshold: 'stroke="#999" stroke-width="1" stroke-dasharray="5,4"',
};

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Extend plan bounds so door swing arcs (radius up to door width) aren't clipped.
 */
function extendBoundsForOpenings(
  floor: Floor,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
) {
  for (const d of floor.doors) {
    const wall = floor.walls.find(w => w.id === d.wallId);
    if (!wall) continue;
    const frame = planOpening(wall, d.position, d.width);
    if (!frame) continue;
    const px = frame.wall.start.x + (frame.wall.end.x - frame.wall.start.x) * frame.position;
    const py = frame.wall.start.y + (frame.wall.end.y - frame.wall.start.y) * frame.position;
    bounds.minX = Math.min(bounds.minX, px - d.width);
    bounds.minY = Math.min(bounds.minY, py - d.width);
    bounds.maxX = Math.max(bounds.maxX, px + d.width);
    bounds.maxY = Math.max(bounds.maxY, py + d.width);
  }
}

/** Include label ink, not just its anchor, before framing a plan export. */
function extendBoundsForRoomLabels(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  const rooms = statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor)), polygons = rooms.map(room=>getRoomPolygon(room,floor.walls));
  const holes = roomHoles(polygons);
  for (const [index,room] of rooms.entries()) {
    const poly = polygons[index];
    if (poly.length < 3) continue;
    const anchor = roomLabelPosition(room, poly, holes[index]);
    ctx.font = 'bold 13px sans-serif';
    const nameWidth = ctx.measureText(room.name).width;
    ctx.font = '11px sans-serif';
    const width = Math.max(nameWidth, ctx.measureText(formatArea(room.area, get(projectSettings).units)).width);
    bounds.minX = Math.min(bounds.minX, anchor.x - width / 2);
    bounds.maxX = Math.max(bounds.maxX, anchor.x + width / 2);
    bounds.minY = Math.min(bounds.minY, anchor.y - 13);
    bounds.maxY = Math.max(bounds.maxY, anchor.y + 18);
  }
}

function extendBoundsForMeasurements(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  ctx.font = 'bold 12px sans-serif';
  for (const m of floor.measurements ?? []) {
    const width = ctx.measureText(formatLength(Math.hypot(m.x2-m.x1,m.y2-m.y1),get(projectSettings).units)).width;
    const x=(m.x1+m.x2)/2,y=(m.y1+m.y2)/2;
    bounds.minX=Math.min(bounds.minX,m.x1-3,m.x2-3,x-width/2-2);
    bounds.maxX=Math.max(bounds.maxX,m.x1+3,m.x2+3,x+width/2+2);
    bounds.minY=Math.min(bounds.minY,m.y1-3,m.y2-3,y-20);
    bounds.maxY=Math.max(bounds.maxY,m.y1+3,m.y2+3,y+2);
  }
}

function extendBoundsForDimensions(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  ctx.font = '11px sans-serif';
  for (const note of floor.annotations ?? []) {
    const g = dimensionPlanGeometry(note);
    if (!g) continue;
    const width = ctx.measureText(note.label || formatLength(g.length, get(projectSettings).units)).width;
    const points = [{x:note.x1,y:note.y1},{x:note.x2,y:note.y2},g.start,g.end,
      {x:g.center.x-width/2,y:g.center.y-11},{x:g.center.x+width/2,y:g.center.y+11}];
    bounds.minX=Math.min(bounds.minX,...points.map(p=>p.x-8)); bounds.minY=Math.min(bounds.minY,...points.map(p=>p.y-8));
    bounds.maxX=Math.max(bounds.maxX,...points.map(p=>p.x+8)); bounds.maxY=Math.max(bounds.maxY,...points.map(p=>p.y+8));
  }
}

/** Reuse the editor's complete stair footprint and rotated caption bounds. */
function extendBoundsForStairs(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  if (!floor.stairs?.length) return;
  const context=document.createElement('canvas').getContext('2d');
  if (!context) return;
  const b=planContentBounds({...floor,walls:[],doors:[],windows:[],rooms:[],furniture:[],columns:[],entourage:[],measurements:[],annotations:[],textAnnotations:[],backgroundImage:undefined}, {context,entourageAspect:()=>1});
  if (!b) return;
  bounds.minX=Math.min(bounds.minX,b.minX); bounds.minY=Math.min(bounds.minY,b.minY);
  bounds.maxX=Math.max(bounds.maxX,b.maxX); bounds.maxY=Math.max(bounds.maxY,b.maxY);
}

function extendBoundsForColumns(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  for (const column of floor.columns ?? []) {
    const b = columnPlanBounds(column);
    bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
    bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
  }
}

function extendBoundsForText(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  for (const note of floor.textAnnotations ?? []) {
    const b = textAnnotationBounds(note, ctx);
    bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
    bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
  }
}

/** Furniture captions can be far wider than their symbol; `caption` is what the writer is given for each item. */
function extendBoundsForFurnitureCaptions(floor: Floor, bounds: { minX: number; minY: number; maxX: number; maxY: number }, caption: (item: FurnitureItem) => string | undefined) {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return;
  for (const item of floor.furniture) {
    const b = furnitureCaptionBounds(item, caption(item), ctx);
    if (!b) continue;
    bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
    bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
  }
}

/**
 * Draw all doors and windows onto an export canvas using the shared
 * full-fidelity renderer. The CanvasState below maps world→canvas as
 * `wx - minX + pad`, matching the export drawing convention.
 */
function drawOpeningsOnCanvas(
  ctx: CanvasRenderingContext2D,
  floor: Floor,
  minX: number,
  minY: number,
  pad: number,
) {
  const cs: CanvasState = { ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY };
  for (const opening of [...floor.doors, ...floor.windows]) {
    const source = floor.walls.find(w => w.id === opening.wallId);
    if (!source) continue;
    const frame = planOpening(source, opening.position, opening.width);
    if (!frame) continue;
    if (frame.curve) {
      const { start, control, end } = frame.curve;
      ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = source.thickness + 2; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(start.x-minX+pad, start.y-minY+pad);
      ctx.quadraticCurveTo(control.x-minX+pad, control.y-minY+pad, end.x-minX+pad, end.y-minY+pad);
      ctx.stroke(); ctx.restore();
    }
    const symbol = { ...opening, position: frame.position, width: frame.width };
    if (floor.doors.includes(opening as typeof floor.doors[number])) drawDoorOnWall(cs, frame.wall, symbol as typeof floor.doors[number]);
    else drawWindowOnWall(cs, frame.wall, symbol as typeof floor.windows[number]);
  }
}

/**
 * Export the full floor plan as a high-resolution PNG.
 * Renders all walls/rooms/doors/furniture onto an offscreen canvas
 * so the export isn't limited to the current viewport.
 */
export async function exportAsPNG(canvas: HTMLCanvasElement | null, project?: Project, visibility: PlanExportVisibility = currentPlanExportVisibility()) {
  const name = project?.name || 'floorplan';

  if (project) {
    const snapshot=structuredClone(project);
    // Layers hidden in the 2D view are left out, like its room labels and automatic dimensions.
    const floor = visibleActiveFloor(snapshot, visibility);
    const entourage=(floor?.entourage ?? []).flatMap(item=>{
      const def=getEntourageDef(item.defId),custom=def?undefined:snapshot.customEntourage?.find(d=>d.id===item.defId);
      return def || custom ? [{item,custom,aspect:def?.aspect ?? custom!.aspect}] : [];
    });
    if (floor && (hasPlanExportContent(floor) || entourage.length)) {
      const preparedImages=new Map(await Promise.all([...new Set(entourage.flatMap(e=>e.custom?[e.custom]:[]))].map(async def=>[def.id,await prepareEntourageImage(def)] as const)));
      // Compute bounds of all geometry
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const w of floor.walls) {
        for (const b of [wallPlanBounds(w)]) {
          minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY);
          maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
        }
      }

      const bounds = { minX, minY, maxX, maxY };
      for (const item of floor.furniture) {
        const b = furniturePlanBounds(item);
        bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
        bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
      }
      for(const {item,aspect} of entourage){const b=entouragePlanBounds(item,aspect);
        bounds.minX=Math.min(bounds.minX,b.minX-2);bounds.minY=Math.min(bounds.minY,b.minY-2);
        bounds.maxX=Math.max(bounds.maxX,b.maxX+2);bounds.maxY=Math.max(bounds.maxY,b.maxY+2);
      }
      extendBoundsForOpenings(floor, bounds);
      if (visibility.roomLabels) extendBoundsForRoomLabels(floor, bounds);
      extendBoundsForColumns(floor, bounds);
      extendBoundsForStairs(floor, bounds);
      extendBoundsForText(floor, bounds);
      extendBoundsForDimensions(floor, bounds);
      extendBoundsForMeasurements(floor, bounds);
      extendBoundsForFurnitureCaptions(floor, bounds, item => furnitureCaption(item, snapshot, get(locale)));
      // The north arrow is on the Text notes layer and is kept on the sheet.
      const north = visibility.textAnnotations ? northArrowPlacement(snapshot.north, floor) : null;
      extendBoundsForNorthArrow(bounds, north);
      ({ minX, minY, maxX, maxY } = bounds);
      const pad = 80;
      const w = maxX - minX + pad * 2;
      const h = maxY - minY + pad * 2;
      // Prefer 2x resolution, bounded to 4096 pixels per side.
      const scale = Math.min(2, 4096 / Math.max(w, h));
      const offscreen = document.createElement('canvas');
      // Canvas dimensions truncate fractions, including 4095.9999999999995
      // from a capped scale. Round up to retain the complete drawing extent.
      offscreen.width = Math.min(4096, Math.ceil(w * scale));
      offscreen.height = Math.min(4096, Math.ceil(h * scale));
      const ctx = offscreen.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, w, h);

      // Draw room fills
      const ROOM_COLORS = ['#bfdbfe', '#fde68a', '#bbf7d0', '#fecaca', '#ddd6fe', '#a5f3fc', '#fed7aa'];
      const rooms = statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor));
      const polygons = rooms.map(room => getRoomPolygon(room, floor.walls));
      const holes = roomHoles(polygons);
      for (let ri = 0; ri < rooms.length; ri++) {
        const room = rooms[ri];
        const poly = polygons[ri];
        if (poly.length < 3) continue;
        ctx.fillStyle = ROOM_COLORS[ri % ROOM_COLORS.length];
        ctx.globalAlpha = 0.4;
        traceRoomRings(ctx, poly, holes[ri], p => ({x:p.x-minX+pad,y:p.y-minY+pad}));
        if (!room.floorOpening) ctx.fill('evenodd');
        ctx.globalAlpha = 1;
        if (!visibility.roomLabels) continue;
        // Room label
        const c = roomLabelPosition(room, poly, holes[ri]);
        ctx.fillStyle = '#444';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(room.name, c.x - minX + pad, c.y - minY + pad);
        ctx.fillStyle = '#888';
        ctx.font = '10px sans-serif';
        ctx.fillText(formatArea(room.area, get(projectSettings).units), c.x - minX + pad, c.y - minY + pad + 14);
      }
      // Stair openings lie on the room fills and under everything else, as in the editor.
      const otherStairs = visibility.stairs ? otherFloorStairLayers(floor) : null;
      otherStairs?.voids({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY });

      // Draw walls
      ctx.strokeStyle = '#333';
      ctx.lineCap = 'round';
      for (const wall of visibility.walls ? floor.walls : []) {
        ctx.lineWidth = wall.thickness;
        ctx.beginPath();
        ctx.moveTo(wall.start.x - minX + pad, wall.start.y - minY + pad);
        if (wall.curvePoint) ctx.quadraticCurveTo(wall.curvePoint.x - minX + pad, wall.curvePoint.y - minY + pad, wall.end.x - minX + pad, wall.end.y - minY + pad);
        else ctx.lineTo(wall.end.x - minX + pad, wall.end.y - minY + pad);
        ctx.stroke();
        if (!visibility.wallDimensions) continue;
        // Dimension label
        const { length: len, point: midpoint } = wallDimensionLabel(wall, floor.walls, get(projectSettings).wallMeasureMode);
        const mx = midpoint.x - minX + pad;
        const my = midpoint.y - minY + pad;
        ctx.fillStyle = '#666';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${len} cm`, mx, my);
      }

      // Entourage images are ready before the export is drawn.
      if (floor.entourage?.length) {
        drawEntourageItems({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, snapshot.customEntourage, undefined, preparedImages);
      }

      // Draw doors and windows (shared full-fidelity renderer)
      drawOpeningsOnCanvas(ctx, floor, minX, minY, pad);

      for (const item of floor.furniture) drawFurnitureItem({
        ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY,
      }, item, false, furnitureCaption(item, snapshot, get(locale)));

      ctx.save();
      otherStairs?.stairs({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY });
      for (const stair of floor.stairs ?? []) drawStair({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, stair, false);
      for (const column of floor.columns ?? []) drawColumn({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, column, false);
      drawPersistedMeasurements({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, get(projectSettings));
      ctx.restore();
      drawAnnotations({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, get(projectSettings));
      drawTextAnnotations({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, null);
      drawNorthArrow({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, north);

      // Title
      ctx.fillStyle = '#222';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${name} — ${floor.name}`, 20, 24);

      download(await canvasPNG(offscreen), `${name}.png`);
      return true;
    }
  }

  // Project exports never substitute an unrelated viewport for an empty floor.
  if (project) return false;
  if (!canvas) throw new Error('No viewport available');
  download(await canvasPNG(canvas), `${name}-2d.png`);
  return true;
}

export { downloadProjectJSON as exportAsJSON } from './projectBackup';

/** Returns whether a file was downloaded (an empty floor exports nothing). Hidden layers are left out, as in PNG. */
export function exportAsSVG(project: Project, language: Locale = 'en', visibility: PlanExportVisibility = currentPlanExportVisibility()): boolean {
  const floor = visibleActiveFloor(project, visibility);
  if (!floor) return false;
  const entourage=(floor.entourage ?? []).flatMap(item=>{
    const def=getEntourageDef(item.defId), custom=def?undefined:project.customEntourage?.find(d=>d.id===item.defId);
    return def || custom ? [{item,def,custom,aspect:def?.aspect ?? custom!.aspect}] : [];
  });
  if (!hasPlanExportContent(floor) && !entourage.length) return false;
  // Catalog captions follow the export language, so the frame measures the same strings.
  const caption = (item: FurnitureItem) => furnitureCaption(item, project, language);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const w of floor.walls) {
    for (const b of [wallPlanBounds(w)]) {
      minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
    }
  }
  const svgBounds = { minX, minY, maxX, maxY };
  for (const item of floor.furniture) {
    const b = furniturePlanBounds(item);
    svgBounds.minX = Math.min(svgBounds.minX, b.minX); svgBounds.minY = Math.min(svgBounds.minY, b.minY);
    svgBounds.maxX = Math.max(svgBounds.maxX, b.maxX); svgBounds.maxY = Math.max(svgBounds.maxY, b.maxY);
  }
  for (const {item,aspect} of entourage) {
    const b=entouragePlanBounds(item,aspect);
    svgBounds.minX=Math.min(svgBounds.minX,b.minX-2);svgBounds.minY=Math.min(svgBounds.minY,b.minY-2);
    svgBounds.maxX=Math.max(svgBounds.maxX,b.maxX+2);svgBounds.maxY=Math.max(svgBounds.maxY,b.maxY+2);
  }
  extendBoundsForOpenings(floor, svgBounds);
  if (visibility.roomLabels) extendBoundsForRoomLabels(floor, svgBounds);
  extendBoundsForColumns(floor, svgBounds);
  extendBoundsForStairs(floor, svgBounds);
  extendBoundsForText(floor, svgBounds);
  extendBoundsForDimensions(floor, svgBounds);
  extendBoundsForMeasurements(floor, svgBounds);
  extendBoundsForFurnitureCaptions(floor, svgBounds, caption);
  const north = visibility.textAnnotations ? northArrowPlacement(project.north, floor) : null;
  extendBoundsForNorthArrow(svgBounds, north);
  ({ minX, minY, maxX, maxY } = svgBounds);
  const pad = 50;
  const vw = maxX - minX + pad * 2;
  const vh = maxY - minY + pad * 2;

  let paths = '';

  // Room fills
  const ROOM_COLORS_SVG = ['#bfdbfe', '#fde68a', '#bbf7d0', '#fecaca', '#ddd6fe', '#a5f3fc', '#fed7aa'];
  const rooms = statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor));
  const polygons = rooms.map(room => getRoomPolygon(room, floor.walls));
  const holes = roomHoles(polygons);
  for (let ri = 0; ri < rooms.length; ri++) {
    const room = rooms[ri];
    const poly = polygons[ri];
    if (poly.length < 3) continue;
    const pts = poly.map(p => `${p.x - minX + pad},${p.y - minY + pad}`).join(' ');
    const color = room.floorOpening ? 'none' : ROOM_COLORS_SVG[ri % ROOM_COLORS_SVG.length];
    if (holes[ri].length) {
      const d = [poly,...holes[ri]].map(ring => `M ${ring.map(p=>`${p.x-minX+pad},${p.y-minY+pad}`).join(' L ')} Z`).join(' ');
      paths += `  <path d="${d}" fill="${color}" fill-rule="evenodd" fill-opacity="0.4" stroke="none"/>\n`;
    } else paths += `  <polygon points="${pts}" fill="${color}" fill-opacity="0.4" stroke="none"/>\n`;
    if (!visibility.roomLabels) continue;
    const c = roomLabelPosition(room, poly, holes[ri]);
    const cx = c.x - minX + pad;
    const cy = c.y - minY + pad;
    paths += `  <text x="${cx}" y="${cy}" text-anchor="middle" font-size="12" fill="#444" font-family="sans-serif" font-weight="bold">${escapeXml(room.name)}</text>\n`;
    paths += `  <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="10" fill="#888" font-family="sans-serif">${formatArea(room.area, get(projectSettings).units)}</text>\n`;
  }
  // Stair openings lie on the room fills and under everything else, as in the editor.
  const otherStairs = visibility.stairs ? otherFloorStairLayers(floor) : null;
  if (otherStairs) paths+=`<g data-stair-openings="">${canvasSymbolSvg(ctx=>otherStairs.voids({ctx,width:pad*2,height:pad*2,zoom:1,camX:minX,camY:minY}))}</g>\n`;

  for (const w of visibility.walls ? floor.walls : []) {
    const x1 = w.start.x - minX + pad;
    const y1 = w.start.y - minY + pad;
    const x2 = w.end.x - minX + pad;
    const y2 = w.end.y - minY + pad;
    if (w.curvePoint) paths += `  <path d="M ${x1} ${y1} Q ${w.curvePoint.x - minX + pad} ${w.curvePoint.y - minY + pad} ${x2} ${y2}" fill="none" stroke="#333" stroke-width="${w.thickness}" stroke-linecap="round"/>\n`;
    else paths += `  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#333" stroke-width="${w.thickness}" stroke-linecap="round"/>\n`;
    if (!visibility.wallDimensions) continue;
    // dimension label
    const { length: len, point: midpoint } = wallDimensionLabel(w, floor.walls, get(projectSettings).wallMeasureMode);
    const mx = midpoint.x - minX + pad;
    const my = midpoint.y - minY + pad;
    paths += `  <text x="${mx}" y="${my}" text-anchor="middle" font-size="11" fill="#666" font-family="sans-serif">${len} cm</text>\n`;
  }

  for (const {item,def,custom,aspect} of entourage) {
    const width=item.width,height=width*aspect,scale=width/100;
    paths+=`<g data-entourage="${escapeXml(item.id)}" transform="translate(${item.position.x-minX+pad},${item.position.y-minY+pad}) rotate(${item.rotation || 0})" opacity="${item.opacity ?? 1}">`;
    if (def && scale>.01) {
      paths+=`<g transform="scale(${scale}) translate(-50,${-50*aspect})" fill="none" stroke="#4b5563" stroke-width="${Math.min(1.6/scale,4)}" stroke-linejoin="round" stroke-linecap="round">`;
      for (const path of def.paths) paths+=`<path d="${escapeXml(path)}"/>`;
      paths+='</g>';
    } else if (custom) paths+=`<image href="${escapeXml(custom.dataUrl)}" x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" preserveAspectRatio="none"/>`;
    paths+='</g>\n';
  }

  // Doors: wall gap + jambs + type-specific glyph (swing arc / panels)
  const n2 = (v: number) => v.toFixed(2);
  for (const original of floor.doors) {
    const source = floor.walls.find(w => w.id === original.wallId);
    if (!source) continue;
    const frame = planOpening(source, original.position, original.width);
    if (!frame) continue;
    const wall = frame.wall, d = { ...original, position: frame.position, width: frame.width };
    if (frame.curve) {
      const { start, control, end } = frame.curve;
      paths += `  <path d="M ${start.x-minX+pad} ${start.y-minY+pad} Q ${control.x-minX+pad} ${control.y-minY+pad} ${end.x-minX+pad} ${end.y-minY+pad}" fill="none" stroke="white" stroke-width="${source.thickness+2}" stroke-linecap="butt"/>\n`;
    }
    const wdx = wall.end.x - wall.start.x;
    const wdy = wall.end.y - wall.start.y;
    const wlen = Math.hypot(wdx, wdy) || 1;
    const ux = wdx / wlen, uy = wdy / wlen;
    const nx = -uy, ny = ux;
    const px = wall.start.x + wdx * d.position - minX + pad;
    const py = wall.start.y + wdy * d.position - minY + pad;
    const hw = d.width / 2;
    const th = Math.max(wall.thickness, 4) / 2 + 1;

    // Clear the wall gap
    const gapPts = [
      [px - ux * hw + nx * th, py - uy * hw + ny * th],
      [px + ux * hw + nx * th, py + uy * hw + ny * th],
      [px + ux * hw - nx * th, py + uy * hw - ny * th],
      [px - ux * hw - nx * th, py - uy * hw - ny * th],
    ].map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ');
    paths += `  <polygon points="${gapPts}" fill="white"/>\n`;

    // Jamb ticks
    for (const sign of [-1, 1]) {
      const jx = px + ux * hw * sign;
      const jy = py + uy * hw * sign;
      paths += `  <line x1="${n2(jx + nx * (th + 1))}" y1="${n2(jy + ny * (th + 1))}" x2="${n2(jx - nx * (th + 1))}" y2="${n2(jy - ny * (th + 1))}" stroke="#444" stroke-width="1.5"/>\n`;
    }

    const tx = (x: number) => n2(x - minX + pad), ty = (y: number) => n2(y - minY + pad);
    for (const part of doorSymbol(wall, d)) {
      if (part.role === 'swing') {
        const { cx, cy, r, from, to } = part;
        paths += `  <path d="M ${tx(cx + r * Math.cos(from))} ${ty(cy + r * Math.sin(from))} A ${n2(r)} ${n2(r)} 0 0 ${to > from ? 1 : 0} ${tx(cx + r * Math.cos(to))} ${ty(cy + r * Math.sin(to))}" fill="none" stroke="#666" stroke-width="1"/>\n`;
      } else if (part.role === 'hinge') {
        paths += `  <circle cx="${tx(part.x)}" cy="${ty(part.y)}" r="${part.r}" fill="#444"/>\n`;
      } else if (part.points.length > 2) {
        paths += `  <polyline points="${part.points.map(p => `${tx(p.x)},${ty(p.y)}`).join(' ')}" fill="none" stroke="#444" stroke-width="2"/>\n`;
      } else {
        const [a, b] = part.points;
        paths += `  <line x1="${tx(a.x)}" y1="${ty(a.y)}" x2="${tx(b.x)}" y2="${ty(b.y)}" ${DOOR_STROKES[part.role]}/>\n`;
      }
    }
  }

  // Windows: wall gap + double-line glyph
  for (const original of floor.windows) {
    const source = floor.walls.find(w => w.id === original.wallId);
    if (!source) continue;
    const frame = planOpening(source, original.position, original.width);
    if (!frame) continue;
    const wall = frame.wall, win = { ...original, position: frame.position, width: frame.width };
    if (frame.curve) {
      const { start, control, end } = frame.curve;
      paths += `  <path d="M ${start.x-minX+pad} ${start.y-minY+pad} Q ${control.x-minX+pad} ${control.y-minY+pad} ${end.x-minX+pad} ${end.y-minY+pad}" fill="none" stroke="white" stroke-width="${source.thickness+2}" stroke-linecap="butt"/>\n`;
    }
    const wdx = wall.end.x - wall.start.x;
    const wdy = wall.end.y - wall.start.y;
    const wlen = Math.hypot(wdx, wdy) || 1;
    const ux = wdx / wlen, uy = wdy / wlen;
    const nx = -uy, ny = ux;
    const px = wall.start.x + wdx * win.position - minX + pad;
    const py = wall.start.y + wdy * win.position - minY + pad;
    const hw = win.width / 2;
    const th = Math.max(wall.thickness, 4) / 2 + 1;
    const gap = Math.max(2, Math.max(wall.thickness, 4) * 0.25);

    const gapPts = [
      [px - ux * hw + nx * th, py - uy * hw + ny * th],
      [px + ux * hw + nx * th, py + uy * hw + ny * th],
      [px + ux * hw - nx * th, py + uy * hw - ny * th],
      [px - ux * hw - nx * th, py - uy * hw - ny * th],
    ].map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ');
    paths += `  <polygon points="${gapPts}" fill="white"/>\n`;

    // Frame lines (double line) + end caps
    for (const s of [-1, 1]) {
      paths += `  <line x1="${n2(px - ux * hw + nx * gap * s)}" y1="${n2(py - uy * hw + ny * gap * s)}" x2="${n2(px + ux * hw + nx * gap * s)}" y2="${n2(py + uy * hw + ny * gap * s)}" stroke="#555" stroke-width="1.5"/>\n`;
      paths += `  <line x1="${n2(px + ux * hw * s + nx * gap)}" y1="${n2(py + uy * hw * s + ny * gap)}" x2="${n2(px + ux * hw * s - nx * gap)}" y2="${n2(py + uy * hw * s - ny * gap)}" stroke="#555" stroke-width="1.5"/>\n`;
    }
  }

  // Shared furniture symbols remain editable vector geometry.
  for (const fi of floor.furniture) {
    const fx=fi.position.x-minX+pad, fy=fi.position.y-minY+pad;
    const cat=getCatalogItem(fi.catalogId), {width:fw,depth:fd}=getFurnitureSize(fi);
    const color=fi.color ?? cat?.color ?? '#888888';
    paths+=`  <g data-furniture="${escapeXml(fi.id)}" data-width="${fw}" data-depth="${fd}" transform="translate(${fx},${fy}) rotate(${fi.rotation || 0})">\n`;
    paths+=`<g transform="scale(${Math.sign(fi.scale?.x ?? 1)||1},${Math.sign(fi.scale?.y ?? 1)||1})">${furnitureSvg(fi.catalogId,fw,fd,color)}</g>\n`;
    const label=furnitureCaptionLayout(fi);
    if(label) paths+=`<text x="0" y="${label.y}" text-anchor="middle" dominant-baseline="central" font-size="${label.size}" fill="#374151" font-family="sans-serif">${escapeXml(caption(fi))}</text>\n`;
    paths+='  </g>\n';
  }

  if (otherStairs) paths+=`<g data-stairs-arriving="">${canvasSymbolSvg(ctx=>otherStairs.stairs({ctx,width:pad*2,height:pad*2,zoom:1,camX:minX,camY:minY}))}</g>\n`;
  for (const stair of floor.stairs ?? []) {
    paths+=`<g data-stair="${escapeXml(stair.id)}">${canvasSymbolSvg(ctx=>drawStair({ctx,width:pad*2,height:pad*2,zoom:1,camX:minX,camY:minY},stair,false))}</g>\n`;
  }
  for (const column of floor.columns ?? []) {
    const x = column.position.x - minX + pad, y = column.position.y - minY + pad;
    const r = column.diameter / 2, rotation = column.shape === 'square' ? column.rotation : 0;
    paths += `  <g data-column="${escapeXml(column.id)}" transform="translate(${x},${y}) rotate(${rotation})">\n`;
    const style = `fill="${escapeXml(column.color)}" stroke="#555" stroke-width="1"`;
    paths += column.shape === 'round'
      ? `    <circle r="${r}" ${style}/>\n`
      : `    <rect x="${-r}" y="${-r}" width="${column.diameter}" height="${column.diameter}" ${style}/>\n`;
    paths += `    <path d="M ${-r} ${-r} L ${r} ${r} M ${-r} ${r} L ${r} ${-r}" fill="none" stroke="#888" stroke-opacity="0.5" stroke-width="0.5"/>\n  </g>\n`;
  }

  // Measurements
  if (floor.measurements) {
    for (const m of floor.measurements) {
      const x1 = m.x1 - minX + pad, y1 = m.y1 - minY + pad;
      const x2 = m.x2 - minX + pad, y2 = m.y2 - minY + pad;
      paths += `  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ef4444" stroke-width="1" stroke-dasharray="6,3" stroke-linecap="round"/>\n`;
      paths += `  <circle cx="${x1}" cy="${y1}" r="3" fill="#ef4444"/><circle cx="${x2}" cy="${y2}" r="3" fill="#ef4444"/>\n`;
      const label = formatLength(Math.hypot(m.x2-m.x1,m.y2-m.y1), get(projectSettings).units);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      paths += `  <text x="${mx}" y="${my - 6}" text-anchor="middle" font-size="12" fill="#ef4444" font-family="sans-serif" font-weight="bold">${escapeXml(label)}</text>\n`;
    }
  }

  // Annotations (dimension callouts)
  if (floor.annotations) {
    for (const a of floor.annotations) {
      const ax1 = a.x1 - minX + pad, ay1 = a.y1 - minY + pad;
      const ax2 = a.x2 - minX + pad, ay2 = a.y2 - minY + pad;
      const dx = ax2 - ax1, dy = ay2 - ay1;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const ux = dx / len, uy = dy / len;
      const nx = -uy, ny = ux;
      const offset = a.offset ?? 40;
      const d1x = ax1 + nx * offset, d1y = ay1 + ny * offset;
      const d2x = ax2 + nx * offset, d2y = ay2 + ny * offset;
      // Leader lines
      paths += `  <line x1="${ax1}" y1="${ay1}" x2="${d1x}" y2="${d1y}" stroke="#6366f1" stroke-width="0.75"/>\n`;
      paths += `  <line x1="${ax2}" y1="${ay2}" x2="${d2x}" y2="${d2y}" stroke="#6366f1" stroke-width="0.75"/>\n`;
      // Dimension line
      paths += `  <line x1="${d1x}" y1="${d1y}" x2="${d2x}" y2="${d2y}" stroke="#6366f1" stroke-width="1"/>\n`;
      // Arrowheads
      const arrowLen = 7, arrowW = 3;
      for (const [px, py, dir] of [[d1x, d1y, 1], [d2x, d2y, -1]] as [number, number, number][]) {
        const adx = ux * arrowLen * dir, ady = uy * arrowLen * dir;
        const apx = -uy * arrowW, apy = ux * arrowW;
        paths += `  <polygon points="${px},${py} ${px + adx + apx},${py + ady + apy} ${px + adx - apx},${py + ady - apy}" fill="#6366f1"/>\n`;
      }
      // Label
      const dist = Math.round(Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
      const label = a.label || formatLength(Math.hypot(a.x2-a.x1,a.y2-a.y1), get(projectSettings).units);
      const mx = (d1x + d2x) / 2, my = (d1y + d2y) / 2;
      paths += `  <text x="${mx}" y="${my - 4}" text-anchor="middle" font-size="10" fill="#6366f1" font-family="sans-serif">${escapeXml(label)}</text>\n`;
    }
  }

  // Text annotations
  if (floor.textAnnotations) {
    for (const ta of floor.textAnnotations) {
      const tx = ta.x - minX + pad;
      const ty = ta.y - minY + pad;
      const transform = ta.rotation ? ` transform="rotate(${ta.rotation} ${tx} ${ty})"` : '';
      const { fontSize, lines } = textAnnotationLines(ta);
      paths += `  <text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" font-size="${fontSize}" fill="${escapeXml(ta.color || '#1e293b')}" font-family="sans-serif" xml:space="preserve"${transform}>${lines.map(line => `<tspan x="${tx}" y="${ty + line.y}">${escapeXml(line.text)}</tspan>`).join('')}</text>\n`;
    }
  }

  paths += northArrowSvg(north, pad - minX, pad - minY);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}">
  <rect width="100%" height="100%" fill="white"/>
${paths}</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml' });
  download(blob, `${project.name || 'floorplan'}.svg`);
  return true;
}

export function exportAs3DPNG(renderer: { domElement: HTMLCanvasElement }) {
  renderer.domElement.toBlob((blob: Blob | null) => {
    if (blob) download(blob, 'floorplan-3d.png');
  });
}

export async function exportPDF(project: Project, language: Locale = 'en', visibility: PlanExportVisibility = currentPlanExportVisibility()) {
  const snapshot=structuredClone(project);
  const floor=visibleActiveFloor(snapshot, visibility);
  const definitions=[...new Set((floor?.entourage ?? []).flatMap(item=>{
    const def=getEntourageDef(item.defId)?undefined:snapshot.customEntourage?.find(d=>d.id===item.defId);
    return def?[def]:[];
  }))];
  // Capture the optional main view before waiting, so it belongs to this snapshot.
  const source=document.querySelector<HTMLCanvasElement>('canvas[data-plan3d-canvas="true"]');
  const capture=source?{width:source.width,height:source.height,image:undefined as string|undefined}:null;
  if(source && capture && capture.width>10 && capture.height>10) try {
    const context=source.getContext('webgl2') || source.getContext('webgl');
    if(context && !context.isContextLost()) capture.image=source.toDataURL('image/png');
  } catch { /* The completed plan can still export without the optional view. */ }
  const preparedImages=new Map(await Promise.all(definitions.map(async def=>[def.id,await prepareEntourageImage(def)] as const)));
  return renderPDF(snapshot,preparedImages,capture,language,visibility);
}

function renderPDF(project: Project, preparedImages: ReadonlyMap<string,HTMLImageElement>, capture: {width:number;height:number;image?:string}|null, language: Locale, visibility: PlanExportVisibility) {
  const floor = visibleActiveFloor(project, visibility);
  if (!floor) return;
  const entourage=(floor.entourage ?? []).flatMap(item=>{
    const def=getEntourageDef(item.defId),custom=def?undefined:project.customEntourage?.find(d=>d.id===item.defId);
    return def || custom ? [{item,aspect:def?.aspect ?? custom!.aspect}] : [];
  });
  if (!hasPlanExportContent(floor) && !entourage.length) return;

  const settings = get(projectSettings);
  const label = (key: TranslationKey, variables?: Record<string, string | number>) => translate(language, key, variables);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  // Names and translated labels can be in any script; pdfText keeps vector text where the built-in font allows.
  const lang = languageTag(language);
  const text = (value: string, x: number, y: number) => pdfText(pdf, value, x, y, { lang });
  const pw = pdf.internal.pageSize.getWidth();   // ~297
  const ph = pdf.internal.pageSize.getHeight();   // ~210
  const margin = 10;
  const titleBlockH = 22;

  // ── helpers ──
  function drawPageBorder() {
    pdf.setDrawColor(40);
    pdf.setLineWidth(0.5);
    pdf.rect(margin, margin, pw - margin * 2, ph - margin * 2);
    // inner border
    pdf.setLineWidth(0.15);
    pdf.rect(margin + 1, margin + 1, pw - margin * 2 - 2, ph - margin * 2 - 2);
  }

  function drawTitleBlock() {
    const tbY = ph - margin - titleBlockH;
    const tbW = pw - margin * 2;
    pdf.setDrawColor(40);
    pdf.setLineWidth(0.4);
    pdf.rect(margin, tbY, tbW, titleBlockH);
    // vertical dividers
    const col1 = margin + tbW * 0.45;
    const col2 = margin + tbW * 0.7;
    pdf.line(col1, tbY, col1, tbY + titleBlockH);
    pdf.line(col2, tbY, col2, tbY + titleBlockH);

    // Project name
    pdf.setFontSize(12);
    pdf.setFont('helvetica', 'bold');
    text(project.name || label('library.untitled'), margin + 4, tbY + 9);
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    text(floor.name, margin + 4, tbY + 15);
    if (project.description) {
      pdf.setFontSize(7);
      text([...project.description].slice(0, 60).join(''), margin + 4, tbY + 19);
    }

    // Date / scale
    const today = new Date().toLocaleDateString(languageTag(language), { year: 'numeric', month: 'long', day: 'numeric' });
    pdf.setFontSize(8);
    text(label('pdf.date', { date: today }), col1 + 4, tbY + 9);
    text(label('pdf.units', { units: label(settings.units === 'imperial' ? 'settings.imperial' : 'settings.metric') }), col1 + 4, tbY + 15);

    // Branding
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'bold');
    text('openplan3d.com', col2 + 4, tbY + 9);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    text(label('pdf.createdWith'), col2 + 4, tbY + 15);
  }

  // ── Page 1: Floor Plan ──
  drawPageBorder();

  // Render floor plan onto an offscreen canvas then embed as image
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const w of floor.walls) {
    for (const b of [wallPlanBounds(w)]) {
      minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY);
      maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
    }
  }

  const pdfBounds = { minX, minY, maxX, maxY };
  for (const item of floor.furniture) {
    const b = furniturePlanBounds(item);
    pdfBounds.minX = Math.min(pdfBounds.minX, b.minX); pdfBounds.minY = Math.min(pdfBounds.minY, b.minY);
    pdfBounds.maxX = Math.max(pdfBounds.maxX, b.maxX); pdfBounds.maxY = Math.max(pdfBounds.maxY, b.maxY);
  }
  for(const {item,aspect} of entourage){const b=entouragePlanBounds(item,aspect);
    pdfBounds.minX=Math.min(pdfBounds.minX,b.minX-2);pdfBounds.minY=Math.min(pdfBounds.minY,b.minY-2);
    pdfBounds.maxX=Math.max(pdfBounds.maxX,b.maxX+2);pdfBounds.maxY=Math.max(pdfBounds.maxY,b.maxY+2);
  }
  extendBoundsForOpenings(floor, pdfBounds);
  if (visibility.roomLabels) extendBoundsForRoomLabels(floor, pdfBounds);
  extendBoundsForColumns(floor, pdfBounds);
  extendBoundsForStairs(floor, pdfBounds);
  extendBoundsForText(floor, pdfBounds);
  extendBoundsForDimensions(floor, pdfBounds);
  extendBoundsForMeasurements(floor, pdfBounds);
  extendBoundsForFurnitureCaptions(floor, pdfBounds, item => furnitureCaption(item, project, language));
  const north = visibility.textAnnotations ? northArrowPlacement(project.north, floor) : null;
  extendBoundsForNorthArrow(pdfBounds, north);
  ({ minX, minY, maxX, maxY } = pdfBounds);

  const pad = 80;
  const planW = maxX - minX + pad * 2;
  const planH = maxY - minY + pad * 2;
  const scale = Math.min(2, 4096 / Math.max(planW, planH));
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.min(4096, Math.ceil(planW * scale));
  offscreen.height = Math.min(4096, Math.ceil(planH * scale));
  const ctx = offscreen.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, planW, planH);

  // Room fills
  const ROOM_COLORS = ['#bfdbfe', '#fde68a', '#bbf7d0', '#fecaca', '#ddd6fe', '#a5f3fc', '#fed7aa'];
  const rooms = statedRooms(floor, get(projectSettings).wallMeasureMode, [], openingOutlinesOn(floor));
  const polygons = rooms.map(room => getRoomPolygon(room, floor.walls));
  const holes = roomHoles(polygons);
  for (let ri = 0; ri < rooms.length; ri++) {
    const room = rooms[ri];
    const poly = polygons[ri];
    if (poly.length < 3) continue;
    ctx.fillStyle = ROOM_COLORS[ri % ROOM_COLORS.length];
    ctx.globalAlpha = 0.4;
    traceRoomRings(ctx, poly, holes[ri], p => ({x:p.x-minX+pad,y:p.y-minY+pad}));
    if (!room.floorOpening) ctx.fill('evenodd');
    ctx.globalAlpha = 1;
    if (!visibility.roomLabels) continue;
    const c = roomLabelPosition(room, poly, holes[ri]);
    ctx.fillStyle = '#444';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(room.name, c.x - minX + pad, c.y - minY + pad);
    ctx.fillStyle = '#888';
    ctx.font = '11px sans-serif';
    ctx.fillText(formatArea(room.area, settings.units), c.x - minX + pad, c.y - minY + pad + 15);
  }
  // Stair openings lie on the room fills and under everything else, as in the editor.
  const otherStairs = visibility.stairs ? otherFloorStairLayers(floor) : null;
  otherStairs?.voids({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY });

  // Walls
  ctx.strokeStyle = '#333';
  ctx.lineCap = 'round';
  for (const wall of visibility.walls ? floor.walls : []) {
    ctx.lineWidth = wall.thickness;
    ctx.beginPath();
    ctx.moveTo(wall.start.x - minX + pad, wall.start.y - minY + pad);
    if (wall.curvePoint) ctx.quadraticCurveTo(wall.curvePoint.x - minX + pad, wall.curvePoint.y - minY + pad, wall.end.x - minX + pad, wall.end.y - minY + pad);
        else ctx.lineTo(wall.end.x - minX + pad, wall.end.y - minY + pad);
    ctx.stroke();
    if (!visibility.wallDimensions) continue;
    const { length: len, point: midpoint } = wallDimensionLabel(wall, floor.walls, settings.wallMeasureMode);
    const mx = midpoint.x - minX + pad;
    const my = midpoint.y - minY + pad;
    ctx.fillStyle = '#666';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${len} cm`, mx, my);
  }

  // Entourage symbols
  if (floor.entourage?.length) {
    drawEntourageItems({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, project.customEntourage, undefined, preparedImages);
  }

  // Doors and windows (shared full-fidelity renderer)
  drawOpeningsOnCanvas(ctx, floor, minX, minY, pad);

  for (const item of floor.furniture) drawFurnitureItem({
    ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY,
  }, item, false, furnitureCaption(item, project, language));

  ctx.save();
  otherStairs?.stairs({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY });
      for (const stair of floor.stairs ?? []) drawStair({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, stair, false);
  for (const column of floor.columns ?? []) drawColumn({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, column, false);
  drawPersistedMeasurements({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, get(projectSettings));
  ctx.restore();
  drawAnnotations({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, get(projectSettings));
  drawTextAnnotations({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, floor, null, null);
  drawNorthArrow({ ctx, width: pad * 2, height: pad * 2, zoom: 1, camX: minX, camY: minY }, north);

  // Embed rendered plan into PDF
  const imgData = offscreen.toDataURL('image/png');
  const drawAreaW = pw - margin * 2 - 4;
  const drawAreaH = ph - margin * 2 - titleBlockH - 6;
  const aspect = planW / planH;
  let imgW = drawAreaW;
  let imgH = drawAreaW / aspect;
  if (imgH > drawAreaH) { imgH = drawAreaH; imgW = drawAreaH * aspect; }
  const imgX = margin + 2 + (drawAreaW - imgW) / 2;
  const imgY = margin + 2 + (drawAreaH - imgH) / 2;
  pdf.addImage(imgData, 'PNG', imgX, imgY, imgW, imgH);

  drawTitleBlock();

  // Room schedule: repeat headings and reserve the title block on every page.
  if (rooms.length > 0) {
    const tX = margin + 6;
    const colWidths = [12, 70, 45, 55, 65];
    const headers = ['#', label('pdf.columnName'), label('pdf.columnType'), label('pdf.columnArea'), label('pdf.columnTexture')];
    const tableW = colWidths.reduce((a, b) => a + b, 0);
    const bottom = ph - margin - titleBlockH - 4;
    let tY = 0;
    const beginSchedulePage = () => {
      pdf.addPage('a4', 'landscape');
      drawPageBorder();
      drawTitleBlock();
      pdf.setTextColor(40);
      pdf.setFontSize(14);
      pdf.setFont('helvetica', 'bold');
      text(label('pdf.schedule'), tX, margin + 12);
      tY = margin + 20;
      pdf.setFillColor(50, 50, 60);
      pdf.rect(tX, tY, tableW, 8, 'F');
      pdf.setTextColor(255);
      pdf.setFontSize(9);
      let x = tX;
      headers.forEach((header, i) => { text(header, x + 3, tY + 5.5); x += colWidths[i]; });
      tY += 8;
      pdf.setTextColor(40);
      pdf.setFont('helvetica', 'normal');
    };
    beginSchedulePage();
    let totalArea = 0;
    for (let ri = 0; ri < rooms.length; ri++) {
      const room = rooms[ri];
      totalArea += room.area;
      const values = [String(ri + 1), room.name, room.roomType || 'indoor',
        formatArea(room.area, settings.units), room.floorTexture || '-'];
      const cells: string[][] = values.map((value, i) => splitPdfText(pdf, value, colWidths[i] - 6, { lang }));
      const lineCount = Math.max(1, ...cells.map(cell => cell.length));
      let offset = 0;
      while (offset < lineCount) {
        // Four millimetres per line plus four millimetres of row padding.
        let capacity = Math.floor((bottom - tY - 4) / 4);
        const remaining = lineCount - offset;
        const fullPageCapacity = Math.floor((bottom - (margin + 28) - 4) / 4);
        if (capacity < 1 || (remaining > capacity && remaining <= fullPageCapacity)) {
          beginSchedulePage();
          capacity = fullPageCapacity;
        }
        const count = Math.min(remaining, capacity), height = count * 4 + 4;
        if (ri % 2 === 0) {
          pdf.setFillColor(245, 245, 250);
          pdf.rect(tX, tY, tableW, height, 'F');
        }
        pdf.setDrawColor(200);
        pdf.setLineWidth(0.15);
        pdf.rect(tX, tY, tableW, height);
        let x = tX;
        cells.forEach((cell, i) => {
          cell.slice(offset, offset + count).forEach((line, li) => text(line, x + 3, tY + 5 + li * 4));
          x += colWidths[i];
        });
        tY += height;
        offset += count;
      }
    }
    // Keep the total and summary together, clear of the footer.
    if (tY + 22 > bottom) beginSchedulePage();
    pdf.setFillColor(50, 50, 60);
    pdf.rect(tX, tY, tableW, 8, 'F');
    pdf.setTextColor(255);
    pdf.setFont('helvetica', 'bold');
    text(label('pdf.total'), tX + colWidths[0] + 3, tY + 5.5);
    text(formatArea(totalArea, settings.units), tX + colWidths[0] + colWidths[1] + colWidths[2] + 3, tY + 5.5);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(80);
    // The summary counts the whole floor, including items on hidden layers.
    const all = project.floors.find(f => f.id === floor.id) ?? floor;
    text(label('pdf.summary', { rooms: rooms.length, walls: all.walls.length, doors: all.doors.length, windows: all.windows.length, furniture: all.furniture.length }), tX, tY + 18);
  }

  let omitted3D = Boolean(capture);
  if (capture?.image && capture.width > 10 && capture.height > 10) {
    const completedPages = pdf.getNumberOfPages();
    try {
      const img3d = capture.image;
      if (img3d.length > 100) {
        pdf.addPage('a4', 'landscape');
        drawPageBorder();

        pdf.setFontSize(14);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(40);
        text(label('pdf.perspective'), margin + 6, margin + 12);

        const da3W = pw - margin * 2 - 4;
        const da3H = ph - margin * 2 - titleBlockH - 20;
        const a3 = capture.width / capture.height;
        let w3 = da3W;
        let h3 = da3W / a3;
        if (h3 > da3H) { h3 = da3H; w3 = da3H * a3; }
        const x3 = margin + 2 + (da3W - w3) / 2;
        const y3 = margin + 18 + (da3H - h3) / 2;
        pdf.addImage(img3d, 'PNG', x3, y3, w3, h3);

        drawTitleBlock();
        omitted3D = false;
      }
    } catch {
      // Image encoding may fail after addPage. Keep the completed plan/schedule
      // pages and remove any unfinished optional page before saving.
      while (pdf.getNumberOfPages() > completedPages) pdf.deletePage(pdf.getNumberOfPages());
    }
  }

  pdf.save(`${project.name || 'floorplan'}.pdf`);
  return { omitted3D };
}
