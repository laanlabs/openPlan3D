import { beforeEach, expect, it, vi } from 'vitest';
import { exportAsSVG, exportAsPNG, exportPDF } from '$lib/utils/export';
import { detectRooms, getRoomPolygon } from '$lib/utils/roomDetection';
import { pointInPolygon } from '$lib/utils/hitTesting';
import { wallLengthLabels } from '$lib/utils/planExportMarks';
import type { Project } from '$lib/models/types';
import { rectangleWalls, roomProject } from './fixtures/project';

// Issue #196: the PNG, SVG and PDF exports filled rooms from a fixed list of pastels by position, whatever
// colour the room had been given, and printed each wall length on the wall, under the doors and windows.
const { pdfSave } = vi.hoisted(() => ({ pdfSave: vi.fn() }));
vi.mock('jspdf', () => ({ default: class {
  constructor() {
    return new Proxy({ save: pdfSave, splitTextToSize: (value: string) => [value],
      internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
    }, { get: (target, key) => target[key as keyof typeof target] ?? (() => {}) });
  }
} }));

type Mark = { op: string; fill: string; alpha: number; text?: string };
let marks: Mark[];
let downloaded: Blob[];
let canvas: HTMLCanvasElement;

beforeEach(() => {
  marks = []; downloaded = [];
  // A canvas that notes each fill, stroke and text with the style it was drawn in.
  const state: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1 };
  const note = (op: string, text?: string) => { marks.push({ op, fill: String(state.fillStyle), alpha: Number(state.globalAlpha), text }); };
  const methods: Record<string, unknown> = {
    fill: () => note('fill'), stroke: () => note('stroke'), fillRect: () => note('fillRect'), strokeRect: () => note('strokeRect'),
    fillText: (text: string) => note('text', String(text)), measureText: (text: string) => ({ width: text.length * 6 }),
  };
  const ctx = new Proxy(state, {
    get: (target, key: string) => key in methods ? methods[key] : key in target ? target[key] : (() => {}),
    set: (target, key: string, value) => { target[key] = value; return true; },
    has: () => true,
  });
  canvas = { width: 400, height: 300, getContext: () => ctx, toDataURL: () => 'data:image/png;base64,test',
    toBlob: (callback: BlobCallback) => callback(new Blob(['png'])) } as unknown as HTMLCanvasElement;
  vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas : { click: vi.fn() }, querySelectorAll: () => [], querySelector: () => null });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { downloaded.push(blob as Blob); return 'blob:test'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

/** Two rooms side by side, 200 cm apart; the first one has a door and a window, and thick walls. */
function plan(colours: (string | undefined)[]): Project {
  const project = roomProject(), floor = project.floors[0];
  floor.walls = [...rectangleWalls('a', 0), ...rectangleWalls('b', 600)].map(wall => ({ ...wall, thickness: 30 }));
  floor.rooms = detectRooms(floor.walls).map((room, i) => ({ ...room, name: `Room ${i + 1}`, ...(colours[i] ? { color: colours[i] } : {}) }));
  expect(floor.rooms).toHaveLength(2);
  floor.doors = [{ id: 'door', wallId: 'a-1', position: 0.5, width: 90, height: 205, type: 'single', swingDirection: 'left', flipSide: false }];
  floor.windows = [{ id: 'window', wallId: 'a-0', position: 0.5, width: 120, height: 120, sillHeight: 90, type: 'standard' }];
  return project;
}

const roomFills = () => marks.filter(mark => mark.op === 'fill' && mark.alpha === 0.4).map(mark => mark.fill);

it('fills each room with the colour it was given in SVG, PNG and PDF', async () => {
  const project = plan(['#b8a082', '#b8a082']);
  expect(exportAsSVG(project)).toBe(true);
  const svg = await downloaded.at(-1)!.text();
  expect([...svg.matchAll(/<polygon points="[^"]+" fill="(#[0-9a-f]+)" fill-opacity="0.4"/g)].map(m => m[1])).toEqual(['#b8a082', '#b8a082']);
  marks = []; await exportAsPNG(canvas, project);
  expect(roomFills()).toEqual(['#b8a082', '#b8a082']);
  marks = []; await exportPDF(project);
  expect(roomFills()).toEqual(['#b8a082', '#b8a082']);
});

it('keeps the pastel fills for rooms without a colour, and for a colour that is not a hex value', async () => {
  const project = plan([undefined, 'url(#x)']);
  exportAsSVG(project);
  const svg = await downloaded.at(-1)!.text();
  expect([...svg.matchAll(/<polygon points="[^"]+" fill="([^"]+)" fill-opacity="0.4"/g)].map(m => m[1])).toEqual(['#bfdbfe', '#fde68a']);
  marks = []; await exportAsPNG(canvas, project);
  expect(roomFills()).toEqual(['#bfdbfe', '#fde68a']);
});

it('writes the wall lengths last in the SVG, after the walls, doors and windows', async () => {
  exportAsSVG(plan([]));
  const svg = await downloaded.at(-1)!.text();
  const lengths = [...svg.matchAll(/<text data-wall-length=""[^>]*>(\d+ cm)<\/text>/g)];
  expect(lengths.map(m => m[1]).sort()).toEqual(['300 cm', '300 cm', '300 cm', '300 cm', '400 cm', '400 cm', '400 cm', '400 cm']);
  const firstLength = lengths[0].index;
  for (const drawn of ['stroke-width="30"', 'fill="white"/>', 'A 90.00 90.00']) {
    expect(svg.lastIndexOf(drawn), drawn).toBeGreaterThan(0);
    expect(svg.lastIndexOf(drawn), drawn).toBeLessThan(firstLength);
  }
  // Each label has a white halo and upright walls carry their length along the wall.
  expect(lengths.every(m => m[0].includes('paint-order="stroke"') && m[0].includes('stroke="white"'))).toBe(true);
  expect(lengths.filter(m => m[0].includes('rotate(-90 '))).toHaveLength(4);
});

it('draws the wall lengths last in PNG and PDF', async () => {
  const project = plan([]);
  for (const run of [() => exportAsPNG(canvas, project), () => exportPDF(project)]) {
    marks = []; await run();
    const lengths = marks.flatMap((mark, i) => mark.op === 'text' && /^\d+ cm$/.test(mark.text ?? '') ? [i] : []);
    expect(lengths).toHaveLength(8);
    const lastShape = marks.findLastIndex(mark => mark.op === 'fill' || mark.op === 'stroke');
    expect(Math.min(...lengths)).toBeGreaterThan(lastShape);
  }
});

it('places each length beside its wall, outside the room', () => {
  const floor = plan([]).floors[0];
  const polygons = floor.rooms.map(room => getRoomPolygon(room, floor.walls));
  const labels = wallLengthLabels(floor, floor.walls, 'centerline', polygons);
  floor.walls.forEach((wall, i) => {
    const label = labels[i], upright = wall.start.x === wall.end.x;
    // 15 cm of wall, then a 9 cm gap to the middle of the text
    const away = upright ? Math.abs(label.x - wall.start.x) : Math.abs(label.y - wall.start.y);
    expect(away).toBeCloseTo(24);
    expect(polygons.some(polygon => pointInPolygon(label, polygon))).toBe(false);
    expect(label.angle).toBe(upright ? -90 : 0);
  });
});

it('puts the length above a wall that has a room on both sides, and left of an upright one', () => {
  const floor = plan([]).floors[0];
  floor.walls = [...rectangleWalls('a', 0), ...rectangleWalls('b', 400)];
  const middle = floor.walls.find(wall => wall.id === 'a-1')!;
  const polygons = detectRooms(floor.walls).map(room => getRoomPolygon(room, floor.walls));
  const label = wallLengthLabels(floor, [middle], 'centerline', polygons)[0];
  expect(label).toMatchObject({ text: '300 cm', y: 150, angle: -90 });
  expect(label.x).toBeCloseTo(400 - 7.5 - 9);
});
