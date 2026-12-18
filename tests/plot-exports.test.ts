import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { readFileSync } from 'node:fs';
import type { Project } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { exportAsPNG, exportAsSVG, exportPDF } from '$lib/utils/export';
import { exportDXF } from '$lib/utils/cadExport';
import { renderPrintPage } from '$lib/utils/scaledPrint';
import { layerVisibility } from '$lib/stores/project';

// Issue #176: the plot boundary is an underlay of the 2D plan, like the floor below and the other
// buildings' grey walls, and roofs are drawn in 3D only. Neither reaches a 2D export: PNG, PDF, SVG,
// DXF and print show the active floor alone, exactly as they did before these fields were read.
// The harness is the one of tests/export-visibility.test.ts, recording every drawing call.
const { pdfCalls } = vi.hoisted(() => ({ pdfCalls: [] as unknown[][] }));
vi.mock('jspdf', () => ({ default: class {
  constructor() {
    return new Proxy({ splitTextToSize: (value: string) => [value], internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } } },
      { get: (target, key) => target[key as keyof typeof target] ?? ((...args: unknown[]) => { pdfCalls.push([String(key), ...args]); }) });
  }
} }));

const fixture = () => JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8'));
const previousLayers = get(layerVisibility);
let downloaded: Blob[], drawn: unknown[][], canvas: HTMLCanvasElement;

beforeEach(() => {
  downloaded = []; drawn = []; pdfCalls.length = 0;
  const ctx = new Proxy({ measureText: (text: string) => ({ width: text.length * 6 }) }, {
    get: (target, key) => target[key as keyof typeof target] ?? ((...args: unknown[]) => { drawn.push([String(key), ...args]); }),
    set: (_, key, value) => { drawn.push([`set ${String(key)}`, value]); return true; },
  });
  canvas = { width: 400, height: 300, getContext: () => ctx, toDataURL: () => 'data:image/png;base64,test', toBlob: (callback: BlobCallback) => callback(new Blob(['png'])) } as unknown as HTMLCanvasElement;
  vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas : { click: vi.fn() }, querySelectorAll: () => [], querySelector: () => null });
  vi.stubGlobal('Image', class { complete = false; naturalWidth = 0; onload: unknown; onerror: unknown; set src(_value: string) {} });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { downloaded.push(blob as Blob); return 'blob:test'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => layerVisibility.set(previousLayers));

/** A DXF file without its handles (group codes 5, 105, 330, 340, 350, 360): the writer numbers them on from one file to the next. */
function withoutHandles(dxf: string) {
  const lines = dxf.trim().split(/\r?\n/).map(line => line.trim());
  return lines.filter((_, i) => !['5', '105', '330', '340', '350', '360'].includes(lines[i - i % 2])).join('\n');
}

/** Everything each plan export produced for the project. */
async function exported(project: Project) {
  drawn = []; await exportAsPNG(null, project);
  const png = JSON.stringify(drawn);
  drawn = []; pdfCalls.length = 0; await exportPDF(project);
  const pdf = JSON.stringify([drawn, pdfCalls]);
  exportAsSVG(project);
  const svg = await downloaded.at(-1)!.text();
  exportDXF(project);
  const dxf = withoutHandles(await downloaded.at(-1)!.text());
  drawn = []; renderPrintPage(canvas, project, { pageSize: 'letter', orientation: 'landscape', scale: 'fit' });
  return { png, pdf, svg, dxf, print: JSON.stringify(drawn) };
}
const KINDS = ['png', 'pdf', 'svg', 'dxf', 'print'] as const;

it('PNG, PDF, SVG, DXF and print are the same with and without a plot boundary and roofs', async () => {
  const without: any = fixture();
  delete without.site.boundary;
  for (const floor of without.floors) delete floor.roof;
  const plain = await exported(readProject(without)), full = await exported(readProject(fixture()));
  // The harness sees real output: the house's walls are in every file.
  expect(plain.svg).toContain('<svg');
  expect(plain.dxf).toContain('LINE');
  for (const kind of KINDS) expect(plain[kind].length, kind).toBeGreaterThan(500);
  for (const kind of KINDS) expect(full[kind] === plain[kind], kind).toBe(true);
  // The comparison is not blind: a wall end moved by 10 cm changes every one of them.
  const moved: any = fixture();
  moved.floors[1].walls[0].end.x += 10;
  const other = await exported(readProject(moved));
  for (const kind of KINDS) expect(other[kind] === plain[kind], kind).toBe(false);
});

it('the plan\'s "Plot boundary" switch changes no export, and neither does the building being shown', async () => {
  const shown = await exported(readProject(fixture()));
  layerVisibility.update(layers => ({ ...layers, plotBoundary: false }));
  const hidden = await exported(readProject(fixture()));
  for (const kind of KINDS) expect(hidden[kind] === shown[kind], kind).toBe(true);
  // The plot's own floor has no walls: there is still nothing to export there, boundary or not.
  const plotFloor = readProject(fixture()); plotFloor.activeFloorId = 'plot';
  layerVisibility.update(layers => ({ ...layers, plotBoundary: true }));
  drawn = [];
  expect(exportAsSVG(plotFloor)).toBe(false);
  expect(exportDXF(plotFloor)).toBe('empty');
});
