import { stairOutline } from './stairOpenings';
import { openingOutlinesOn } from './projectStairOpenings';
import type { CustomEntourageDef, Floor, FurnitureItem, Point, Project } from '$lib/models/types';
import { furnitureCaptionBounds } from './furnitureCaption';
import { getFurnitureSize } from './furnitureCatalog';
import { wallPointAt, entourageAspect } from './canvasRenderer';
import { planContentBounds } from './planContentBounds';
import { getRoomPolygon } from './roomDetection';
import { statedRooms } from './statedRoomArea';
import { northArrowBounds } from './northArrow';

export type PrintPageSize = 'a4' | 'a3' | 'a2' | 'a1' | 'a0' | 'letter' | 'legal' | 'tabloid' | 'archd';
export type PrintScale = 'fit' | 20 | 25 | 50 | 75 | 100 | 150 | 200 | 250 | 500;
export type PrintTemplate = 'standard' | 'professional';
export type PrintViewMode = 'floorplan' | 'dimensions' | 'mep' | 'renovation' | 'elevations' | 'multiview';

export interface PrintTitleBlockMeta {
  projectTitle?: string;
  subtitle?: string;
  client?: string;
  architect?: string;
  sheetTitle?: string;
  sheetNumber?: string;
  revision?: string;
}

export type PrintOptions = {
  pageSize: PrintPageSize;
  orientation: 'landscape' | 'portrait';
  scale: PrintScale;
  floorSelection?: 'active' | 'all' | string;
  template?: PrintTemplate;
  viewMode?: PrintViewMode;
  titleBlock?: PrintTitleBlockMeta;
  showGrid?: boolean;
  includeSchedule?: boolean;
};

export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
export type PrintRect = { x: number; y: number; width: number; height: number };

/** Portrait [widthMm, heightMm] dimensions for ISO and ANSI/ARCH paper sizes. */
export const PRINT_PAGE_DIMENSIONS_MM: Record<PrintPageSize, readonly [number, number]> = {
  a4: [210, 297],
  a3: [297, 420],
  a2: [420, 594],
  a1: [594, 841],
  a0: [841, 1189],
  letter: [215.9, 279.4],
  legal: [215.9, 355.6],
  tabloid: [279.4, 431.8],
  archd: [609.6, 914.4],
};

export const PRINT_PAGE_OPTIONS: ReadonlyArray<{ id: PrintPageSize; label: string; cssSize: string }> = [
  { id: 'a4', label: 'A4 (210×297 mm)', cssSize: 'A4' },
  { id: 'a3', label: 'A3 (297×420 mm)', cssSize: 'A3' },
  { id: 'a2', label: 'A2 (420×594 mm)', cssSize: 'A2' },
  { id: 'a1', label: 'A1 (594×841 mm)', cssSize: 'A1' },
  { id: 'a0', label: 'A0 (841×1189 mm)', cssSize: 'A0' },
  { id: 'letter', label: 'Letter (8.5×11")', cssSize: 'letter' },
  { id: 'legal', label: 'Legal (8.5×14")', cssSize: 'legal' },
  { id: 'tabloid', label: 'Tabloid (11×17")', cssSize: '279.4mm 431.8mm' },
  { id: 'archd', label: 'Arch D (24×36")', cssSize: '609.6mm 914.4mm' },
];

export const PRINT_SCALES: readonly number[] = [20, 25, 50, 75, 100, 150, 200, 250, 500];

/** Exact 6 px/mm for A4/A3/A2/Letter/Legal; capped to 3600 px on the longest side for A1/A0/Arch D. */
export function pixelsPerMmForPage(pageWidth: number, pageHeight: number): number {
  return Math.min(6, 3600 / Math.max(pageWidth, pageHeight));
}

/** Conservative geometry bounds include wall thickness, curves and rotated objects. */
export function printBounds(floor: Floor, customEntourage?: CustomEntourageDef[]): Bounds | null {
  const points: Point[] = [];
  const box = (p: Point, width: number, depth = width, angle = 0) => {
    const r = angle * Math.PI / 180;
    for (const x of [-width / 2, width / 2]) for (const y of [-depth / 2, depth / 2]) {
      points.push({ x: p.x + x * Math.cos(r) - y * Math.sin(r), y: p.y + x * Math.sin(r) + y * Math.cos(r) });
    }
  };
  for (const wall of floor.walls) {
    for (const p of [wall.start, wall.end, ...(wall.curvePoint ? [wall.curvePoint] : [])]) box(p, wall.thickness);
  }
  for (const opening of [...floor.doors, ...floor.windows]) {
    const wall = floor.walls.find(w => w.id === opening.wallId);
    if (wall) box(wallPointAt(wall, opening.position), opening.width * 2);
  }
  for (const item of floor.furniture) {
    const size = getFurnitureSize(item);
    box(item.position, size.width, size.depth, item.rotation);
  }
  for (const item of floor.stairs ?? []) {
    if (item.stairType === 'winder') points.push(...stairOutline(item));
    else box(item.position, item.width, item.depth, item.rotation);
  }
  for (const item of floor.columns ?? []) box(item.position, item.diameter, item.diameter, item.rotation);
  for (const item of floor.entourage ?? []) box(item.position, item.width, item.width * entourageAspect(item.defId, customEntourage), item.rotation);
  for (const item of floor.measurements ?? []) points.push({ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 });
  for (const item of floor.annotations ?? []) {
    box({ x: item.x1, y: item.y1 }, Math.abs(item.offset ?? 40) * 2);
    box({ x: item.x2, y: item.y2 }, Math.abs(item.offset ?? 40) * 2);
  }
  for (const item of floor.textAnnotations ?? []) box({ x: item.x, y: item.y }, item.fontSize * Math.max(item.text.length, 1), item.fontSize * 2, item.rotation);
  const valid = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!valid.length) return null;
  return { minX: Math.min(...valid.map(p => p.x)), minY: Math.min(...valid.map(p => p.y)), maxX: Math.max(...valid.map(p => p.x)), maxY: Math.max(...valid.map(p => p.y)) };
}

/** What the page draws in text, measured on its canvas: labels keep a pixel size on paper, so their extent depends on the scale. */
export type PrintInk = {
  context: CanvasRenderingContext2D; pixelsPerMm: number; roomLabels: boolean; roomDimensions: boolean; units: 'metric' | 'imperial';
  wallMeasureMode?: 'centerline' | 'edge';
  furnitureCaption?: (item: FurnitureItem) => string | undefined;
};

/**
 * Lay the floor out on the page with room labels, notes, furniture captions and stair, measurement and
 * dimension captions inside the drawing area, not only the geometry.
 */
export function printPageLayout(floor: Floor, customEntourage: CustomEntourageDef[] | undefined, options: PrintOptions, ink?: PrintInk, north?: Point | null) {
  const geometry = printBounds(floor, customEntourage);
  if (!geometry) return null;
  if (north) {
    const b = northArrowBounds(north);
    geometry.minX = Math.min(geometry.minX, b.minX); geometry.minY = Math.min(geometry.minY, b.minY);
    geometry.maxX = Math.max(geometry.maxX, b.maxX); geometry.maxY = Math.max(geometry.maxY, b.maxY);
  }
  let layout = calculatePrintLayout(geometry, options);
  if (!ink) return layout;
  const rooms = ink.roomLabels || ink.roomDimensions ? statedRooms(floor, ink.wallMeasureMode, [], openingOutlinesOn(floor)).map(room => ({ room, polygon: getRoomPolygon(room, floor.walls) })) : [];
  for (let pass = 0; pass < 8; pass++) {
    const zoom = layout.mmPerCm * ink.pixelsPerMm;
    const text = planContentBounds(floor, { context: ink.context, zoom, units: ink.units,
      entourageAspect: id => entourageAspect(id, customEntourage) || 1,
      roomLabels: ink.roomLabels ? rooms : undefined,
      automaticDimensions: { external: false, internal: ink.roomDimensions, edge: ink.wallMeasureMode === 'edge' },
      dimensionRooms: ink.roomDimensions ? rooms : undefined });
    const bounds = text ? { minX: Math.min(geometry.minX, text.minX), minY: Math.min(geometry.minY, text.minY),
      maxX: Math.max(geometry.maxX, text.maxX), maxY: Math.max(geometry.maxY, text.maxY) } : { ...geometry };
    for (const item of floor.furniture) {
      const b = furnitureCaptionBounds(item, ink.furnitureCaption?.(item), ink.context, zoom);
      if (!b) continue;
      bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
      bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
    }
    const next = calculatePrintLayout(bounds, options);
    const settled = Math.abs(next.mmPerCm - layout.mmPerCm) <= layout.mmPerCm * 1e-5;
    layout = next;
    if (settled) break;
  }
  return layout;
}

export function calculatePrintLayout(bounds: Bounds, options: PrintOptions) {
  const portrait = PRINT_PAGE_DIMENSIONS_MM[options.pageSize] ?? PRINT_PAGE_DIMENSIONS_MM.a4;
  const [pageWidth, pageHeight] = options.orientation === 'portrait' ? portrait : [portrait[1], portrait[0]];
  const isPro = options.template === 'professional' || (options.viewMode !== undefined && options.viewMode !== 'floorplan');

  let area: PrintRect;
  let titleBlockRect: PrintRect | undefined;
  let sidePanelRect: PrintRect | undefined;
  let frameRect: PrintRect | undefined;

  if (!isPro) {
    area = { x: 12, y: 30, width: pageWidth - 24, height: pageHeight - 52 };
  } else {
    const leftMargin = pageWidth >= 400 ? 20 : 14;
    const margin = pageWidth >= 400 ? 10 : 8;
    const titleBlockH = pageHeight >= 400 ? 34 : 26;
    const innerW = pageWidth - leftMargin - margin;
    const innerH = pageHeight - margin * 2;
    frameRect = { x: leftMargin, y: margin, width: innerW, height: innerH };
    titleBlockRect = { x: leftMargin, y: margin + innerH - titleBlockH, width: innerW, height: titleBlockH };
    const workH = innerH - titleBlockH - 4;

    if (options.viewMode === 'multiview') {
      const sidePanelW = Math.min(130, Math.max(76, Math.round(innerW * 0.30)));
      sidePanelRect = { x: leftMargin + innerW - sidePanelW, y: margin + 2, width: sidePanelW - 2, height: workH };
      area = { x: leftMargin + 3, y: margin + 3, width: innerW - sidePanelW - 6, height: workH - 2 };
    } else {
      area = { x: leftMargin + 3, y: margin + 3, width: innerW - 6, height: workH - 2 };
    }
  }

  const width = Math.max(bounds.maxX - bounds.minX, 1), height = Math.max(bounds.maxY - bounds.minY, 1);
  const mmPerCm = options.scale === 'fit' ? Math.min(area.width / width, area.height / height) : 10 / options.scale;
  return {
    pageWidth, pageHeight, area, mmPerCm,
    fits: options.viewMode === 'elevations' || (width * mmPerCm <= area.width + 1e-6 && height * mmPerCm <= area.height + 1e-6),
    center: { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 },
    scaleLabel: options.scale === 'fit' ? 'Fit to page' : `1:${options.scale}`,
    ...(frameRect ? { frameRect } : {}),
    ...(titleBlockRect ? { titleBlockRect } : {}),
    ...(sidePanelRect ? { sidePanelRect } : {}),
  };
}

export function activePrintFloor(project: Project) {
  return project.floors.find(f => f.id === project.activeFloorId) ?? project.floors[0];
}

export function resolvePrintFloor(project: Project, options?: Pick<PrintOptions, 'floorSelection'>) {
  const sel = options?.floorSelection;
  if (sel && sel !== 'active' && sel !== 'all') {
    const match = project.floors.find(f => f.id === sel);
    if (match) return match;
  }
  return activePrintFloor(project);
}
