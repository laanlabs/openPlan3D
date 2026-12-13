import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { exportAsSVG, exportAsPNG, exportPDF } from '$lib/utils/export';
import { exportDXF } from '$lib/utils/cadExport';
import { renderPrintPage } from '$lib/utils/scaledPrint';
import { currentProject, layerVisibility } from '$lib/stores/project';
import { readProject } from '$lib/utils/projectValidation';
import type { Project } from '$lib/models/types';

// Issue #183, review: every export draws a stair opening where the editor does, on the room fills and under
// the walls, the furniture and everything else. A void is filled, so drawn later it cuts through a wall that
// crosses the stair and covers furniture standing beside it.
const { pdfSave } = vi.hoisted(() => ({ pdfSave: vi.fn() }));
vi.mock('jspdf', () => ({ default: class {
  constructor() {
    return new Proxy({ save: pdfSave, splitTextToSize: (value: string) => [value],
      internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
    }, { get: (target, key) => target[key as keyof typeof target] ?? (() => {}) });
  }
} }));

type Mark = { op: string; fill: string; stroke: string; width: number; text?: string };
let marks: Mark[];
let downloaded: Blob[];
let canvas: HTMLCanvasElement;
const previousLayers = get(layerVisibility);

beforeEach(() => {
  marks = []; downloaded = [];
  // A canvas that notes each fill, stroke and text with the style it was drawn in.
  const state: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1 };
  const note = (op: string, text?: string) => { marks.push({ op, fill: String(state.fillStyle), stroke: String(state.strokeStyle), width: Number(state.lineWidth), text }); };
  const methods: Record<string, unknown> = {
    fill: () => note('fill'), stroke: () => note('stroke'), fillRect: () => note('fillRect'), strokeRect: () => note('strokeRect'),
    fillText: (text: string) => note('text', String(text)), measureText: (text: string) => ({ width: text.length * 6 }),
  };
  const ctx = new Proxy(state, {
    get: (target, key: string) => key in methods ? methods[key] : key in target ? target[key] : (() => {}),
    set: (target, key: string, value) => { target[key] = value; return true; },
    has: () => true, // a real canvas: clipping, dashes and transparency are there
  });
  canvas = { width: 400, height: 300, getContext: () => ctx, toDataURL: () => 'data:image/png;base64,test',
    toBlob: (callback: BlobCallback) => callback(new Blob(['png'])) } as unknown as HTMLCanvasElement;
  vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas : { click: vi.fn() }, querySelectorAll: () => [], querySelector: () => null });
  vi.stubGlobal('Image', class { complete = false; naturalWidth = 0; onload: unknown; onerror: unknown; set src(_value: string) {} });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { downloaded.push(blob as Blob); return 'blob:test'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => { layerVisibility.set(previousLayers); currentProject.set(null); });

/** The reviewer's case: a stair on the ground floor; on the first floor a wall across it and a sofa beside it. */
function plan(): Project {
  const outer = (prefix: string) => [[0, 0], [500, 0], [500, 400], [0, 400]].map(([x, y], i, all) => ({ id: `${prefix}${i}`, start: { x, y },
    end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
  const floor = (id: string, level: number, more: object) => ({ id, name: id, level, walls: outer(id), rooms: [], doors: [], windows: [], furniture: [],
    stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...more });
  const project = readProject({ id: 'p', name: 'Order', activeFloorId: 'f1', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z', floors: [
    floor('f0', 0, { stairs: [{ id: 's', position: { x: 70, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight' }] }),
    floor('f1', 1, { walls: [...outer('f1'), { id: 'across', start: { x: 0, y: 200 }, end: { x: 300, y: 200 }, thickness: 20, height: 250, color: '#94a3b8' }],
      furniture: [{ id: 'sofa', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }] }),
  ] });
  currentProject.set(project);
  return project;
}

/** Positions in the drawing order of the void's fill and of the first wall. The void is filled with the plan's paper colour. */
function order(wallStroke: string) {
  const voidAt = marks.findIndex(mark => mark.op === 'fill' && mark.fill === '#f8f9fa');
  const wallAt = marks.findIndex(mark => mark.op === 'stroke' && mark.stroke === wallStroke && mark.width >= 5);
  const lastVoidInk = marks.findLastIndex(mark => mark.op === 'text' && mark.text === 'UP');
  return { voidAt, wallAt, lastVoidInk };
}

it('PNG: the void is drawn before the walls and the furniture', async () => {
  await exportAsPNG(null, plan());
  const { voidAt, wallAt, lastVoidInk } = order('#333');
  expect(voidAt).toBeGreaterThan(-1);
  expect(wallAt).toBeGreaterThan(voidAt);
  expect(wallAt).toBeGreaterThan(lastVoidInk); // the stair showing through it, too
  expect(marks.findIndex(mark => mark.text === 'Sofa')).toBeGreaterThan(wallAt);
});

it('PDF: the void is drawn before the walls and the furniture', async () => {
  await exportPDF(plan());
  const { voidAt, wallAt, lastVoidInk } = order('#333');
  expect(voidAt).toBeGreaterThan(-1);
  expect(wallAt).toBeGreaterThan(voidAt);
  expect(wallAt).toBeGreaterThan(lastVoidInk);
  expect(marks.findIndex(mark => mark.text === 'Sofa')).toBeGreaterThan(wallAt);
});

it('Print Layout: the void is drawn before the walls and the furniture', () => {
  renderPrintPage(canvas, plan(), { pageSize: 'a4', orientation: 'landscape', scale: 'fit' });
  const { voidAt, wallAt, lastVoidInk } = order('#334155');
  expect(voidAt).toBeGreaterThan(-1);
  expect(wallAt).toBeGreaterThan(voidAt);
  expect(wallAt).toBeGreaterThan(lastVoidInk);
  expect(marks.findIndex(mark => mark.text === 'Sofa')).toBeGreaterThan(wallAt);
});

it('SVG: the void comes after the room fills and before the walls and the furniture', async () => {
  exportAsSVG(plan());
  const svg = await downloaded.at(-1)!.text();
  const at = (text: string) => svg.indexOf(text);
  expect(at('data-stair-openings')).toBeGreaterThan(-1);
  expect(at('data-stair-openings')).toBeGreaterThan(at('fill-opacity="0.4"'));
  expect(at('stroke="#333" stroke-width="20"')).toBeGreaterThan(at('data-stair-openings'));
  expect(at('data-furniture="sofa"')).toBeGreaterThan(at('data-stair-openings'));
  // The opening's own ink ends before the first wall starts.
  expect(svg.slice(at('data-stair-openings'), at('stroke="#333" stroke-width="20"'))).toContain('>UP</text>');
});

it('DXF: the opening is linework on the stairs layer (nothing is filled, so nothing is covered)', async () => {
  exportDXF(plan());
  const dxf = await downloaded.at(-1)!.text();
  expect(dxf).toContain('UP');
  expect(dxf).not.toMatch(/\nSOLID\n|\nHATCH\n/);
});

it('no export draws a void when the stairs layer is hidden', async () => {
  const project = plan();
  layerVisibility.update(layers => ({ ...layers, stairs: false }));
  await exportAsPNG(null, project);
  expect(order('#333').voidAt).toBe(-1);
  exportAsSVG(project);
  expect(await downloaded.at(-1)!.text()).not.toContain('data-stair-openings');
});
