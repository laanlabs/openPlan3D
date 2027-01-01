import { describe, expect, it, vi } from 'vitest';
import {
  PRINT_PAGE_DIMENSIONS_MM,
  calculatePrintLayout,
  pixelsPerMmForPage,
  type PrintPageSize,
} from '$lib/utils/printLayout';
import { createAllFloorsPrintPdf, createProfessionalPdfSet, PROFESSIONAL_VIEW_ORDER } from '$lib/utils/professionalPrint';
import { computeFloorGridCells, resolveSelectedFloors } from '$lib/utils/multiFloorLayout';
import { renderPresentationSheet } from '$lib/utils/presentationPlanRenderer';
import { createPrintPDF, renderPrintPage } from '$lib/utils/scaledPrint';
import { addOpeningOp, createRoomOp } from '$lib/utils/agentHighLevelOps';
import { roomProject } from './fixtures/project';

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function mockCanvas() {
  const texts: string[] = [];
  const context = new Proxy(
    {
      fillText: (text: string) => { texts.push(String(text)); },
      measureText: (text: string) => ({ width: String(text).length * 2 }),
    },
    { get: (o, k) => o[k as keyof typeof o] ?? (() => {}) },
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toDataURL: () => PNG_1PX,
  } as unknown as HTMLCanvasElement;
  return { canvas, texts };
}

describe('large-format paper sizes & professional print sheets', () => {
  it('supports A4/A3/A2/A1/A0/Letter/Legal/Tabloid/Arch D with exact PDF dimensions', () => {
    const sizes = Object.keys(PRINT_PAGE_DIMENSIONS_MM) as PrintPageSize[];
    expect(sizes).toEqual(['a4', 'a3', 'a2', 'a1', 'a0', 'letter', 'legal', 'tabloid', 'archd']);

    const project = roomProject();
    const { canvas } = mockCanvas();
    for (const pageSize of sizes) {
      const [shortMm, longMm] = PRINT_PAGE_DIMENSIONS_MM[pageSize];
      const layout = calculatePrintLayout({ minX: 0, minY: 0, maxX: 400, maxY: 300 }, { pageSize, orientation: 'landscape', scale: 'fit' });
      expect(layout.pageWidth).toBeCloseTo(longMm, 1);
      expect(layout.pageHeight).toBeCloseTo(shortMm, 1);

      const pdf = createPrintPDF(canvas, project, { pageSize, orientation: 'landscape', scale: 'fit', includeSchedule: false });
      expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(longMm, 1);
      expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(shortMm, 1);
    }
  });

  it('fits a large 12m×10m plan at 1:50 on A2 when A4 overflows, and caps raster density for A1/A0', () => {
    const large = { minX: 0, minY: 0, maxX: 1200, maxY: 1000 };
    expect(calculatePrintLayout(large, { pageSize: 'a4', orientation: 'landscape', scale: 50 }).fits).toBe(false);
    expect(calculatePrintLayout(large, { pageSize: 'a2', orientation: 'landscape', scale: 50 }).fits).toBe(true);

    expect(pixelsPerMmForPage(297, 210)).toBe(6);
    expect(pixelsPerMmForPage(420, 297)).toBe(6);
    expect(pixelsPerMmForPage(594, 420)).toBe(6);
    expect(pixelsPerMmForPage(1189, 841) * 1189).toBeCloseTo(3600, 0);
  });

  it('renders all 6 professional view modes with title block metadata', () => {
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 10; onload: unknown; onerror: unknown; set src(_v: string) {} });
    try {
      let project = createRoomOp(roomProject(), { name: 'Salon', x: 600, y: 0, widthCm: 400, depthCm: 300 }).project;
      project = addOpeningOp(project, { wallId: project.floors[0].rooms[0].walls[0], kind: 'window', widthCm: 140, heightCm: 120 }).project;
      project = addOpeningOp(project, { wallId: project.floors[0].rooms[0].walls[2], kind: 'door', widthCm: 90, heightCm: 210 }).project;
      project.floors[0].walls[0].phase = 'new';
      project.floors[0].furniture.push({ id: 'sym-1', catalogId: 'sym_ev_charger', position: { x: 800, y: 150 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });

      for (const viewMode of PROFESSIONAL_VIEW_ORDER) {
        const { canvas, texts } = mockCanvas();
        const layout = renderPrintPage(
          canvas,
          project,
          {
            pageSize: 'a3',
            orientation: 'landscape',
            scale: viewMode === 'elevations' ? 'fit' : 100,
            template: 'professional',
            viewMode,
            titleBlock: {
              projectTitle: 'Casa Arriba Pro',
              client: 'Familia Lopez',
              architect: 'U. Delval',
              sheetNumber: 'A-09',
              revision: '02',
            },
          },
          'es',
        );
        expect(layout, viewMode).not.toBeNull();
        expect(layout!.titleBlockRect, viewMode).toBeDefined();
        expect(texts.some((t) => t.includes('Casa Arriba Pro')), viewMode).toBe(true);
        expect(texts.some((t) => t.includes('Familia Lopez')), viewMode).toBe(true);
        expect(texts.some((t) => t.includes('A-09')), viewMode).toBe(true);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('builds a multi-sheet professional PDF set in A2 landscape', () => {
    const project = roomProject();
    vi.stubGlobal('document', { createElement: () => mockCanvas().canvas });
    try {
      const pdf = createProfessionalPdfSet(
        renderPrintPage,
        project,
        { pageSize: 'a2', orientation: 'landscape', scale: 'fit', template: 'professional', includeSchedule: false },
        PROFESSIONAL_VIEW_ORDER,
        'es',
        { walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, measurements: true, annotations: true, textAnnotations: true, entourage: true, roomLabels: true, roomDimensions: true, wallDimensions: true },
      );
      expect(pdf.getNumberOfPages()).toBe(PROFESSIONAL_VIEW_ORDER.length);
      expect(pdf.internal.pageSize.getWidth()).toBeCloseTo(594, 1);
      expect(pdf.internal.pageSize.getHeight()).toBeCloseTo(420, 1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders all 3 floors on one sheet and exports 1-page-per-floor PDFs', () => {
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 10; onload: unknown; onerror: unknown; set src(_v: string) {} });
    vi.stubGlobal('document', { createElement: () => mockCanvas().canvas });
    try {
      const base = roomProject();
      base.floors[0].name = 'Planta baja';
      base.floors.push(
        { ...JSON.parse(JSON.stringify(base.floors[0])), id: 'floor-2', name: 'Planta 1', level: 1 },
        { ...JSON.parse(JSON.stringify(base.floors[0])), id: 'floor-3', name: 'Bajo cubierta', level: 2 },
      );

      expect(resolveSelectedFloors(base, 'all').map((f) => f.name)).toEqual(['Planta baja', 'Planta 1', 'Bajo cubierta']);
      expect(resolveSelectedFloors(base, 'active')).toHaveLength(1);
      expect(resolveSelectedFloors(base, 'floor-2')[0].name).toBe('Planta 1');

      const cells = computeFloorGridCells({ x: 0, y: 0, width: 300, height: 150 }, 3, 6);
      expect(cells).toHaveLength(3);
      expect(cells[0].x + cells[0].width).toBeLessThan(cells[1].x);

      const pres = mockCanvas();
      renderPresentationSheet(pres.canvas, base, {
        theme: 'blueprint',
        paperSize: 'a3',
        orientation: 'landscape',
        scale: 'auto',
        floorSelection: 'all',
        title: 'Casa Arriba',
        subtitle: '',
        coordinates: '',
        sheetTitle: 'Plantas',
        showShadows: true,
        showDimensions: true,
        showFurniture: true,
        showCompass: true,
        showTitleBlock: true,
      }, 'es');
      expect(pres.texts.some((t) => t.includes('PLANTA BAJA'))).toBe(true);
      expect(pres.texts.some((t) => t.includes('PLANTA 1'))).toBe(true);
      expect(pres.texts.some((t) => t.includes('BAJO CUBIERTA'))).toBe(true);

      const pr = mockCanvas();
      renderPrintPage(pr.canvas, base, { pageSize: 'a3', orientation: 'landscape', scale: 'fit', floorSelection: 'all', template: 'professional' }, 'es');
      expect(pr.texts.some((t) => t.includes('PLANTA BAJA'))).toBe(true);
      expect(pr.texts.some((t) => t.includes('PLANTA 1'))).toBe(true);
      expect(pr.texts.some((t) => t.includes('BAJO CUBIERTA'))).toBe(true);

      const pdf = createAllFloorsPrintPdf(
        renderPrintPage,
        base,
        { pageSize: 'a3', orientation: 'landscape', scale: 'fit' },
        'es',
        { walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, measurements: true, annotations: true, textAnnotations: true, entourage: true, roomLabels: true, roomDimensions: true, wallDimensions: true },
      );
      expect(pdf.getNumberOfPages()).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
