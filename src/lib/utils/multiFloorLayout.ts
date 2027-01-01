/** Multi-floor selection, grid partitioning, unified scale, and multi-page PDF export helpers. */

import jsPDF from 'jspdf';
import type { Locale } from '$lib/i18n';
import type { CustomEntourageDef, Floor, Project } from '$lib/models/types';
import { activePrintFloor, printBounds } from './printLayout';
import type { PresentationOptions } from './presentationStyles';

export type FloorSelection = 'active' | 'all' | string;
export interface SheetRect { x: number; y: number; width: number; height: number }

const PRESENTATION_PAPER_MM: Record<'a4' | 'a3' | 'a2' | 'a1' | 'a0', readonly [number, number]> = {
  a4: [297, 210],
  a3: [420, 297],
  a2: [594, 420],
  a1: [841, 594],
  a0: [1189, 841],
};

function floorHasContent(floor: Floor): boolean {
  return (
    floor.walls.length > 0 ||
    floor.furniture.length > 0 ||
    (floor.stairs?.length ?? 0) > 0 ||
    (floor.columns?.length ?? 0) > 0 ||
    (floor.entourage?.length ?? 0) > 0
  );
}

/** Resolve which floor(s) should be printed or rendered on a presentation sheet. */
export function resolveSelectedFloors(project: Project, selection: FloorSelection = 'active'): Floor[] {
  if (!project.floors.length) return [];
  if (selection === 'all') {
    const sorted = [...project.floors].sort((a, b) => a.level - b.level);
    const nonEmpty = sorted.filter(floorHasContent);
    return nonEmpty.length ? nonEmpty : sorted;
  }
  if (selection && selection !== 'active') {
    const match = project.floors.find((f) => f.id === selection);
    if (match) return [match];
  }
  const active = activePrintFloor(project);
  return active ? [active] : [];
}

/** Split `viewport` into a balanced grid of `count` equal cells separated by `gap`. */
export function computeFloorGridCells(viewport: SheetRect, count: number, gap: number): SheetRect[] {
  if (count <= 1) return [{ ...viewport }];
  const isWide = viewport.width >= viewport.height;
  let cols = 1;
  let rows = 1;
  if (count === 2) {
    cols = isWide ? 2 : 1;
    rows = isWide ? 1 : 2;
  } else if (count === 3) {
    cols = isWide ? 3 : 1;
    rows = isWide ? 1 : 3;
  } else if (count === 4) {
    cols = 2;
    rows = 2;
  } else {
    cols = isWide ? Math.ceil(Math.sqrt(count)) : Math.max(1, Math.floor(Math.sqrt(count)));
    rows = Math.ceil(count / cols);
  }
  const cellW = Math.max(1, (viewport.width - gap * (cols - 1)) / cols);
  const cellH = Math.max(1, (viewport.height - gap * (rows - 1)) / rows);
  const cells: SheetRect[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    cells.push({
      x: viewport.x + col * (cellW + gap),
      y: viewport.y + row * (cellH + gap),
      width: cellW,
      height: cellH,
    });
  }
  return cells;
}

/** Pick one shared zoom across all shown floors so every floor is rendered at the exact same scale. */
export function computeUnifiedMultiFloorZoom(
  floors: Floor[],
  customEntourage: CustomEntourageDef[] | undefined,
  cells: SheetRect[],
  fixedZoom?: number,
): number {
  if (fixedZoom !== undefined && Number.isFinite(fixedZoom) && fixedZoom > 0) return fixedZoom;
  let minZoom = Infinity;
  for (let i = 0; i < floors.length; i++) {
    const cell = cells[Math.min(i, cells.length - 1)];
    const bounds = printBounds(floors[i], customEntourage);
    if (!bounds || !cell) continue;
    const worldW = Math.max(bounds.maxX - bounds.minX, 100);
    const worldH = Math.max(bounds.maxY - bounds.minY, 100);
    const fit = Math.min((cell.width * 0.84) / worldW, (cell.height * 0.80) / worldH);
    if (fit < minZoom) minZoom = fit;
  }
  return Number.isFinite(minZoom) && minZoom > 0 ? minZoom : 1;
}

/** Export a multi-page presentation PDF with one full sheet per floor. */
export function exportPresentationAllFloorsPdf(
  renderSheetFn: (
    canvas: HTMLCanvasElement,
    project: Project,
    options: PresentationOptions,
    language: Locale,
  ) => unknown,
  project: Project,
  options: PresentationOptions,
  language: Locale,
): jsPDF {
  const [longMm, shortMm] = PRESENTATION_PAPER_MM[options.paperSize] ?? PRESENTATION_PAPER_MM.a3;
  const pdf = new jsPDF({ unit: 'mm', format: [shortMm, longMm], orientation: options.orientation });
  const floors = resolveSelectedFloors(project, 'all');
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  let first = true;
  for (const floor of floors) {
    const off = document.createElement('canvas');
    const rendered = renderSheetFn(off, project, { ...options, floorSelection: floor.id }, language);
    if (!rendered) continue;
    if (!first) pdf.addPage([shortMm, longMm], options.orientation);
    first = false;
    pdf.addImage(off.toDataURL('image/png'), 'PNG', 0, 0, pageW, pageH);
  }
  const safe = (project.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  pdf.save(`${safe}-presentation-all-floors.pdf`);
  return pdf;
}

/** Draw an 8-point architectural compass rose on a presentation sheet. */
export function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angleDeg: number,
  theme: { isDark: boolean; borderInk: string; mutedInk: string; accentStroke: string; titleBlockInk: string; paperBg: string },
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = theme.isDark ? 'rgba(12, 35, 68, 0.72)' : 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.arc(0, 0, radius + 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = theme.borderInk;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = theme.mutedInk;
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const len = i % 2 === 0 ? radius : radius * 0.62;
    const halfSpread = 0.22;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + halfSpread) * (radius * 0.24), Math.sin(a + halfSpread) * (radius * 0.24));
    ctx.closePath();
    ctx.fillStyle = i === 0 ? theme.accentStroke : theme.titleBlockInk;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a - halfSpread) * (radius * 0.24), Math.sin(a - halfSpread) * (radius * 0.24));
    ctx.closePath();
    ctx.fillStyle = theme.paperBg;
    ctx.fill();
    ctx.strokeStyle = theme.titleBlockInk;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.fillStyle = theme.accentStroke;
  ctx.font = `bold ${Math.round(radius * 0.34)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', 0, -radius - 3);
  ctx.restore();
}
