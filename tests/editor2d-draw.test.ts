import { beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Floor } from '$lib/models/types';
import { projectSettings } from '$lib/stores/settings';
import type { Editor2D } from '$lib/utils/editor2d/context';
import { draw } from '$lib/utils/editor2d/drawPlan';
import { LIGHT_CANVAS } from '$lib/utils/canvasPalette';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { fakeEditor } from './fixtures/editor2d';
import { roomProject } from './fixtures/project';
import { recordingContext } from './fixtures/recording-context';

/** An editor showing `floor` on a canvas that records the texts drawn on it, with the rooms detected as the component does. */
function drawing(floor: Floor | null, state: Partial<Editor2D> = {}) {
  const { context, texts } = recordingContext();
  const geometry = floor ? resolveRoomGeometry(floor, []) : [];
  const ed = fakeEditor({
    canvas: {} as HTMLCanvasElement, ctx: context, palette: LIGHT_CANVAS, currentFloor: floor,
    detectedRooms: geometry.map(item => item.room), roomPolygons: new Map(geometry.map(({ room, polygon }) => [room.id, polygon])),
    floorBelow: null, otherBuildings: { floors: [], wallIds: new Set() } as unknown as Editor2D['otherBuildings'], stairSnapFaces: [],
    dimSettings: get(projectSettings), showDimensions: true, showGrid: true, showRulers: false, showMinimap: false,
    showFurniture: true, showDoors: true, showWindows: true, showStairs: true,
    currentTool: 'select', measuring: false, annotating: false, northSelected: false, northDrag: null,
    updateZoomControlsPosition() {}, updateDetectedRooms() {}, northPlacement: () => null, getWorldBBox: () => null,
    stairsOfOtherFloors: () => ({ voids: [], arriving: [] }), getFloorBelowOuterIds: () => new Set<string>(),
    ...state,
  });
  ed.getCS = () => ({ ctx: context, width: ed.width, height: ed.height, zoom: ed.zoom, camX: ed.camX, camY: ed.camY, palette: ed.palette, handles: !ed.viewOnly });
  ed.shownRooms = () => ed.detectedRooms;
  return { ed, drawn: () => { texts.length = 0; draw(ed); return texts.map(item => item.text); } };
}

const room = () => roomProject().floors[0]; // 400 x 300 cm
// Room floors ask for their texture image; in these tests it never arrives and the plain colour is drawn.
beforeEach(() => { vi.stubGlobal('Image', class { onload: (() => void) | null = null; onerror: (() => void) | null = null; src = ''; }); });
const empty = () => ({ ...room(), walls: [] });

it('draws nothing on the plan until there is a floor, and no rulers either', () => {
  expect(drawing(null, { showRulers: true }).drawn()).toEqual([]);
});

it('labels the room and, when they are on, the rulers with the origin', () => {
  const { ed, drawn } = drawing(room());
  const plain = drawn();
  expect(plain).toContain('Room 1 (12.0 m²)');
  expect(plain).toContain('4 m'); // the automatic wall dimensions
  expect(plain).not.toContain('100');
  ed.showRulers = true;
  expect(drawn()).toEqual(expect.arrayContaining(['0', '100', '-100', 'Room 1 (12.0 m²)']));
});

it('shows the wall being drawn with its length and angle, the typed length while one is typed, and Shift', () => {
  const { ed, drawn } = drawing(empty(), { currentTool: 'wall', wallStart: { x: 0, y: 0 }, wallSequenceFirst: { x: 0, y: 0 }, mousePos: { x: 300, y: 0 } });
  expect(drawn()).toEqual(['3 m', '0°']);
  ed.typedWallLength = '250';
  expect(drawn()).toEqual(['2.5 m ⏎', '0°']);
  ed.typedWallLength = '';
  ed.shiftDown = true;
  ed.mousePos = { x: 0, y: 300 };
  expect(drawn()).toEqual(['3 m', '90° ⇧']);
  // Another tool: no preview.
  ed.currentTool = 'select';
  expect(drawn()).toEqual([]);
});

it('shows a measurement in progress up to the pointer', () => {
  const { ed, drawn } = drawing(empty(), { currentTool: 'measure', measuring: true, measureStart: { x: 0, y: 0 }, measureEnd: null, mousePos: { x: 300, y: 400 } });
  expect(drawn()).toEqual(['5 m']);
  ed.measureEnd = { x: 0, y: 100 };
  expect(drawn()).toEqual(['1 m']);
});

it('shows the distances from the selected object to the walls of its room, and none when dimensions are off', () => {
  const floor = room();
  floor.furniture = [{ id: 'sofa-1', catalogId: 'sofa', position: { x: 200, y: 150 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 200, depth: 90 } as Floor['furniture'][number]];
  const { ed, drawn } = drawing(floor, { currentSelectedId: 'sofa-1' });
  // 400 x 300 room, 200 x 90 sofa in the middle: 1 m to the left and right walls, 1.05 m to the others.
  const texts = drawn();
  expect(texts.filter(text => text === '1 m')).toHaveLength(2);
  expect(texts.filter(text => text === '1.05 m')).toHaveLength(2);
  ed.showDimensions = false;
  expect(drawn()).not.toContain('1.05 m');
});

it('draws a guide through a dragged object that lines up with another one', () => {
  const sofa = (id: string, x: number, y: number) => ({ id, catalogId: 'sofa', position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 100, depth: 60 }) as Floor['furniture'][number];
  const floor = room();
  floor.furniture = [sofa('dragged', 200, 100), sofa('other', 200, 220)];
  // No grid: its lines also run down the whole canvas.
  const { ed, drawn } = drawing(floor, { currentSelectedId: 'dragged', draggingFurnitureId: 'dragged', showDimensions: false, showGrid: false });
  const ends: string[] = [];
  const context = ed.ctx as unknown as { lineTo: (x: number, y: number) => void };
  const lineTo = context.lineTo;
  ed.ctx = new Proxy(ed.ctx, { get: (target, key) => key === 'lineTo' ? (x: number, y: number) => { ends.push(`${x},${y}`); lineTo(x, y); } : Reflect.get(target, key), set: (target, key, value) => Reflect.set(target, key, value) });
  ed.getCS = () => ({ ctx: ed.ctx, width: ed.width, height: ed.height, zoom: ed.zoom, camX: ed.camX, camY: ed.camY, palette: ed.palette, handles: true });
  const guides = () => { ends.length = 0; drawn(); return ends.filter(end => end === '600,600' || end === '800,400'); };
  // Same x as the other sofa: one vertical guide at the dragged sofa (x = 200 cm is 600 px), down the 600 px canvas.
  expect(guides()).toEqual(['600,600']);
  floor.furniture[1].position = { x: 330, y: 100 }; // now level with it instead: a horizontal guide across the 800 px canvas
  expect(guides()).toEqual(['800,400']);
  floor.furniture[1].position = { x: 330, y: 220 };
  expect(guides()).toEqual([]);
  // The guides belong to the drag: a selected object standing still has none.
  floor.furniture[1].position = { x: 200, y: 220 };
  ed.draggingFurnitureId = null;
  expect(guides()).toEqual([]);
});

it('draws the box around a multi-selection only when several elements are selected', () => {
  const calls: string[] = [];
  const { ed, drawn } = drawing(room());
  const strokeRect = (ed.ctx as unknown as { strokeRect: (...box: number[]) => void }).strokeRect;
  ed.ctx = new Proxy(ed.ctx, { get: (target, key) => key === 'strokeRect' ? (...box: number[]) => { calls.push(box.map(Math.round).join(',')); strokeRect(...box); } : Reflect.get(target, key), set: (target, key, value) => Reflect.set(target, key, value) });
  ed.getCS = () => ({ ctx: ed.ctx, width: ed.width, height: ed.height, zoom: ed.zoom, camX: ed.camX, camY: ed.camY, palette: ed.palette, handles: true });
  // The box spans the selection: here the top and right walls, 400 cm wide and 300 cm high at zoom 1.
  const boxes = () => { calls.length = 0; drawn(); return calls.map(box => box.split(',').map(Number)).filter(([, , width, height]) => width >= 400 && height >= 300); };
  expect(boxes()).toEqual([]);
  ed.currentSelectedIds = new Set(['a-0']);
  expect(boxes()).toEqual([]);
  ed.currentSelectedIds = new Set(['a-0', 'a-1']);
  expect(boxes()).toHaveLength(1);
});
