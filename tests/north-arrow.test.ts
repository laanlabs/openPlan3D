import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import Drawing from 'dxf-writer';
import {
  NORTH_ARROW_EXTENT, NORTH_ARROW_GAP, NORTH_ARROW_RADIUS, automaticNorthPosition, drawNorthArrow, drawNorthArrowDxf,
  extendBoundsForNorthArrow, hitTestNorthArrow, normalizeNorthAngle, northAngleToward, northArrowBounds, northArrowGeometry,
  northArrowPlacement, northArrowSvg, northRotateHandle, northVector, parseNorthAngle,
} from '$lib/utils/northArrow';
import { readProject } from '$lib/utils/projectValidation';
import { clearNorth, currentProject, loadProject, moveNorthArrow, redo, setNorthAngle, setNorthArrowShown, undo, undoHistoryStore,
  beginUndoGroup, endUndoGroup, selectedElementId } from '$lib/stores/project';
import { northArrowSelected } from '$lib/stores/northArrow';
import { exportAsSVG, exportAsPNG } from '$lib/utils/export';
import { exportDXF } from '$lib/utils/cadExport';
import { planExportVisibility } from '$lib/utils/exportVisibility';
import { printPageLayout } from '$lib/utils/printLayout';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import { projectPackageBytes, readProjectPackage } from '$lib/services/projectPackage';
import { webToNative } from '$lib/utils/projectPackageBridge';
import { sceneSignature } from '$lib/utils/sceneSignature';
import { undoMessage } from '$lib/i18n/undoMessages';
import { projectSettings } from '$lib/stores/settings';
import { DARK_CANVAS } from '$lib/utils/canvasPalette';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { furniturePlanBounds } from '$lib/utils/furniturePlanBounds';
import { roomProject } from './fixtures/project';

// roomProject(): a 400 × 300 cm room of 15 cm walls, so its plan spans −7.5 … 407.5 by −7.5 … 307.5.
const floor = () => roomProject().floors[0];
const allLayers = { walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, entourage: true,
  measurements: true, annotations: true, textAnnotations: true, roomLabels: true };
const visibility = (layers: Partial<typeof allLayers> = {}) => planExportVisibility({ ...allLayers, ...layers }, get(projectSettings));

describe('north angle', () => {
  it('keeps angles within 0–360, clockwise from up', () => {
    expect([0, 30, 359.94, 360, 390, -90, -0, 719.96, NaN, Infinity].map(normalizeNorthAngle)).toEqual([0, 30, 359.9, 0, 30, 270, 0, 0, 0, 0]);
    expect(Object.is(normalizeNorthAngle(-0), 0)).toBe(true);
    // 0 = up (−y), 90 = right (+x), 180 = down, 270 = left.
    const vectors = [0, 90, 180, 270].map(northVector).map(v => [Math.round(v.x) || 0, Math.round(v.y) || 0]);
    expect(vectors).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]]);
  });

  it('reads typed degrees and refuses anything else', () => {
    expect(['30', ' 30° ', '-45', '12,5', '+7.26', '400', '.5'].map(parseNorthAngle)).toEqual([30, 30, 315, 12.5, 7.3, 40, 0.5]);
    expect(['', 'north', '30 40', '1e2', '--3', '°'].map(parseNorthAngle)).toEqual([null, null, null, null, null, null]);
  });

  it('turns towards the pointer: whole degrees, or 15° steps with snapping', () => {
    const centre = { x: 100, y: 100 };
    expect(northAngleToward(centre, { x: 100, y: 0 })).toBe(0);
    expect(northAngleToward(centre, { x: 200, y: 100 })).toBe(90);
    expect(northAngleToward(centre, { x: 0, y: 100 })).toBe(270);
    expect(northAngleToward(centre, { x: 100 + Math.sin(0.6) * 50, y: 100 - Math.cos(0.6) * 50 })).toBe(34); // 34.38°
    expect(northAngleToward(centre, { x: 100 + Math.sin(0.6) * 50, y: 100 - Math.cos(0.6) * 50 }, true)).toBe(30);
    expect(northAngleToward(centre, { x: 99, y: 0 }, true)).toBe(0); // 359.4° snaps to 0, not 360
    expect(northAngleToward(centre, centre)).toBeNull();
  });
});

describe('north arrow placement', () => {
  it('draws nothing until north is set, or while its arrow is switched off', () => {
    expect(northArrowPlacement(undefined, floor())).toBeNull();
    expect(northArrowPlacement({ angle: 30, showArrow: false }, floor())).toBeNull();
    expect(northArrowPlacement({ angle: 30 }, null)).toBeNull();
  });

  it('sits beside the top right corner of the plan until the user places it', () => {
    const auto = northArrowPlacement({ angle: 30 }, floor())!;
    expect(auto).toEqual({ x: 407.5 + NORTH_ARROW_GAP + NORTH_ARROW_EXTENT, y: -7.5 + NORTH_ARROW_EXTENT, angle: 30, automatic: true });
    // Clear of the plan on the right, and level with its top edge.
    expect(northArrowBounds(auto).minX - 407.5).toBe(NORTH_ARROW_GAP);
    expect(northArrowBounds(auto).minY).toBe(-7.5);
    expect(northArrowPlacement({ angle: 30, position: { x: -50, y: 20 } }, floor())).toEqual({ x: -50, y: 20, angle: 30, automatic: false });
  });

  it('follows each floor while automatic and ignores notes and dimensions', () => {
    const upper = floor();
    upper.walls = upper.walls.map(wall => ({ ...wall, start: { x: wall.start.x / 2, y: wall.start.y }, end: { x: wall.end.x / 2, y: wall.end.y } }));
    upper.textAnnotations = [{ id: 'far', x: 5000, y: -5000, text: 'Far away', fontSize: 16, color: '#000', rotation: 0 }];
    expect(automaticNorthPosition(upper).x).toBe(207.5 + NORTH_ARROW_GAP + NORTH_ARROW_EXTENT);
    const empty = { ...floor(), walls: [] };
    expect(automaticNorthPosition(empty)).toEqual({ x: NORTH_ARROW_GAP + NORTH_ARROW_EXTENT, y: NORTH_ARROW_EXTENT });
    const furnished = { ...empty, furniture: [{ id: 'f', catalogId: 'chair', position: { x: 1000, y: 500 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 100, depth: 100 }] };
    const chair = furniturePlanBounds(furnished.furniture[0]);
    expect(automaticNorthPosition(furnished)).toEqual({ x: chair.maxX + NORTH_ARROW_GAP + NORTH_ARROW_EXTENT, y: chair.minY + NORTH_ARROW_EXTENT });
    expect(chair.maxX).toBeGreaterThan(1040);
  });

  it('keeps every part of the symbol inside its bounds at any angle', () => {
    for (let angle = 0; angle < 360; angle += 7.5) {
      const p = { x: 10, y: -20, angle, automatic: false }, g = northArrowGeometry(p), b = northArrowBounds(p);
      const letter = g.label.size * 0.6;
      const points = [...g.west, ...g.east, { x: g.label.x - letter, y: g.label.y - letter }, { x: g.label.x + letter, y: g.label.y + letter }];
      for (const q of points) {
        expect(q.x).toBeGreaterThanOrEqual(b.minX); expect(q.x).toBeLessThanOrEqual(b.maxX);
        expect(q.y).toBeGreaterThanOrEqual(b.minY); expect(q.y).toBeLessThanOrEqual(b.maxY);
      }
      // The tip is on the circle, towards north; the letter is beyond it on the same line.
      const n = northVector(angle);
      expect(g.tip.x).toBeCloseTo(10 + n.x * NORTH_ARROW_RADIUS); expect(g.tip.y).toBeCloseTo(-20 + n.y * NORTH_ARROW_RADIUS);
      expect((g.label.x - 10) * n.y - (g.label.y + 20) * n.x).toBeCloseTo(0);
    }
  });

  it('grabs the handle only while selected, and the symbol at any zoom', () => {
    const p = { x: 0, y: 0, angle: 90, automatic: false };
    expect(hitTestNorthArrow({ x: 10, y: 5 }, p, 1, false)).toBe('body');
    expect(hitTestNorthArrow({ x: 46, y: 0 }, p, 1, false)).toBe('body'); // the letter
    expect(hitTestNorthArrow({ x: 0, y: 55 }, p, 1, false)).toBeNull();
    const handle = northRotateHandle(p, 1);
    expect(handle).toEqual({ x: NORTH_ARROW_EXTENT + 16, y: expect.closeTo(0) });
    expect(hitTestNorthArrow(handle, p, 1, false)).toBeNull();
    expect(hitTestNorthArrow(handle, p, 1, true)).toBe('rotate');
    // Zoomed far out the symbol is a few pixels wide; a finger still finds it, and the handle keeps its distance on screen.
    expect(hitTestNorthArrow({ x: 100, y: 0 }, p, 0.1, false)).toBe('body');
    expect(northRotateHandle(p, 0.1).x).toBe(NORTH_ARROW_EXTENT + 160);
    expect(hitTestNorthArrow(northRotateHandle(p, 0.1), p, 0.1, true)).toBe('rotate');
    expect(hitTestNorthArrow({ x: 0, y: 0 }, null, 1, true)).toBeNull();
  });
});

describe('north in the project file', () => {
  it('accepts a valid north and leaves projects without one untouched', () => {
    const plain = roomProject();
    expect('north' in readProject(plain)).toBe(false);
    const project = { ...roomProject(), north: { angle: 30, showArrow: false, position: { x: 1, y: 2 } } };
    expect(readProject(project).north).toEqual({ angle: 30, showArrow: false, position: { x: 1, y: 2 } });
    expect(readProject({ ...roomProject(), north: { angle: 360 } }).north).toEqual({ angle: 0 });
  });

  it.each([
    ['north', 30], ['north', null], ['north', []],
    ['north.angle', {}], ['north.angle', { angle: '30' }], ['north.angle', { angle: -1 }], ['north.angle', { angle: 361 }], ['north.angle', { angle: NaN }],
    ['north.showArrow', { angle: 0, showArrow: 'yes' }],
    ['north.position', { angle: 0, position: [1, 2] }], ['north.position.y', { angle: 0, position: { x: 1 } }],
  ])('rejects an invalid %s', (path, north) => {
    expect(() => readProject({ ...roomProject(), north })).toThrow(`Invalid project: ${path} `);
  });

  it('survives JSON and the project package, and stays out of the family formats', () => {
    const project = { ...roomProject(), north: { angle: 212.5, position: { x: 600, y: -40 } } };
    expect(readProject(JSON.parse(JSON.stringify(project))).north).toEqual(project.north);
    const returned = readProjectPackage(projectPackageBytes(project)).project;
    expect(returned.north).toEqual(project.north);
    // Native plan.json and the interchange file know nothing about it.
    expect(JSON.stringify(webToNative(project, undefined).plan)).not.toMatch(/north|212\.5/i);
    expect(JSON.stringify(projectToPreparedRoomPlan(project))).not.toMatch(/"north"|212\.5/);
  });

  it('does not rebuild the 3D scene', () => {
    const project = roomProject(), before = sceneSignature(project, project.floors[0], true, 'metric');
    expect(sceneSignature({ ...project, north: { angle: 90 } }, project.floors[0], true, 'metric')).toBe(before);
  });
});

describe('north in the store', () => {
  beforeEach(() => loadProject(roomProject()));
  const north = () => get(currentProject)!.north;
  const steps = () => get(undoHistoryStore).entries.map(entry => entry.description);

  it('records one Undo step per change and none for a change that changes nothing', () => {
    setNorthArrowShown(true);
    expect(north()).toEqual({ angle: 0 });
    setNorthArrowShown(true);
    setNorthAngle(390);
    expect(north()).toEqual({ angle: 30 });
    moveNorthArrow({ x: 500, y: 20 });
    moveNorthArrow({ x: 500, y: 20 });
    setNorthArrowShown(false);
    expect(north()).toEqual({ angle: 30, position: { x: 500, y: 20 }, showArrow: false });
    moveNorthArrow(null);
    setNorthArrowShown(true);
    expect(north()).toEqual({ angle: 30 });
    clearNorth();
    clearNorth();
    expect(north()).toBeUndefined();
    expect(steps()).toEqual(['Changed north arrow', 'Set north direction', 'Moved north arrow', 'Changed north arrow', 'Moved north arrow', 'Changed north arrow', 'Removed north direction']);
    undo();
    expect(north()).toEqual({ angle: 30 });
    for (let i = 0; i < 6; i++) undo();
    expect(get(currentProject)).not.toHaveProperty('north');
    redo(); redo();
    expect(north()).toEqual({ angle: 30 });
  });

  it('sets north by typing an angle on a project without one, with the arrow shown', () => {
    setNorthAngle(45);
    expect(north()).toEqual({ angle: 45 });
    expect(northArrowPlacement(north(), get(currentProject)!.floors[0])?.angle).toBe(45);
    setNorthAngle(Number.NaN);
    moveNorthArrow({ x: Number.NaN, y: 0 });
    expect(north()).toEqual({ angle: 45 });
    expect(steps()).toEqual(['Set north direction']);
  });

  it('makes a whole drag one step, and a press without movement none', () => {
    setNorthAngle(10);
    beginUndoGroup();
    endUndoGroup('Moved north arrow');
    expect(steps()).toEqual(['Set north direction']);
    beginUndoGroup();
    for (const angle of [15, 30, 45, 60]) setNorthAngle(angle);
    endUndoGroup('Set north direction');
    beginUndoGroup();
    for (const x of [500, 520, 540]) moveNorthArrow({ x, y: 0 });
    endUndoGroup('Moved north arrow');
    expect(steps()).toEqual(['Set north direction', 'Set north direction', 'Moved north arrow']);
    undo();
    expect(north()).toEqual({ angle: 60 });
    undo();
    expect(north()).toEqual({ angle: 10 });
  });

  it('translates its history entries', () => {
    const entries = ['Set north direction', 'Changed north arrow', 'Moved north arrow', 'Removed north direction'];
    for (const language of ['pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh', 'lt'] as const) {
      const translated = entries.map(entry => undoMessage(entry, language));
      expect(translated.filter((value, i) => value === entries[i])).toEqual([]);
      expect(new Set(translated).size).toBe(4);
    }
  });

  it('deselects the arrow when something else is selected or another project opens', () => {
    northArrowSelected.set(true);
    selectedElementId.set(null);
    expect(get(northArrowSelected)).toBe(true);
    selectedElementId.set('a-0');
    expect(get(northArrowSelected)).toBe(false);
    selectedElementId.set(null);
    // Opening another project deselects it too; an edit to the same project does not.
    northArrowSelected.set(true);
    setNorthAngle(20);
    expect(get(northArrowSelected)).toBe(true);
    loadProject({ ...roomProject(), id: 'another-project' });
    expect(get(northArrowSelected)).toBe(false);
  });
});

describe('north arrow drawing and exports', () => {
  let downloaded: Blob[];
  let drawn: string[];
  let canvasSize: { width: number; height: number };

  beforeEach(() => {
    downloaded = []; drawn = [];
    const ctx = new Proxy({ fillText: (text: string, x: number, y: number) => { drawn.push(`${text}@${Math.round(x)},${Math.round(y)}`); }, measureText: () => ({ width: 30 }) } as Record<string, unknown>, {
      get: (target, key) => target[key as string] ?? (() => {}),
      set: () => true,
    });
    canvasSize = { width: 0, height: 0 };
    const canvas = { getContext: () => ctx, toDataURL: () => 'data:image/png;base64,test', toBlob: (callback: BlobCallback) => callback(new Blob(['png'])),
      set width(value: number) { canvasSize.width = value; }, get width() { return canvasSize.width; },
      set height(value: number) { canvasSize.height = value; }, get height() { return canvasSize.height; } };
    vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas : { click: vi.fn() }, querySelectorAll: () => [], querySelector: () => null });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { downloaded.push(blob as Blob); return 'blob:test'; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  const svgOf = async (project: ReturnType<typeof roomProject>, layers?: Partial<typeof allLayers>) => {
    expect(exportAsSVG(project, 'en', visibility(layers))).toBe(true);
    return downloaded.at(-1)!.text();
  };
  const viewBox = (svg: string) => /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!.slice(1).map(Number);

  it('uses the theme on screen and fixed ink in exports', () => {
    const colours: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_, key) => key === 'measureText' ? () => ({ width: 10 }) : () => {},
      set: (_, key, value) => { if (key === 'fillStyle' || key === 'strokeStyle') colours.push(String(value)); return true; },
    }) as unknown as CanvasRenderingContext2D;
    const cs: CanvasState = { ctx, width: 800, height: 600, zoom: 1, camX: 0, camY: 0 };
    const p = { x: 0, y: 0, angle: 30, automatic: true };
    drawNorthArrow(cs, p);
    expect(new Set(colours)).toEqual(new Set(['#1e293b']));
    colours.length = 0;
    drawNorthArrow({ ...cs, palette: DARK_CANVAS }, p);
    expect(new Set(colours)).toEqual(new Set([DARK_CANVAS.caption]));
    colours.length = 0;
    drawNorthArrow(cs, null, { selected: true });
    expect(colours).toEqual([]);
  });

  it('leaves the SVG of a project without north exactly as it was', async () => {
    const plain = await svgOf(roomProject());
    expect(plain).not.toContain('north-arrow');
    const hiddenArrow = await svgOf({ ...roomProject(), north: { angle: 30, showArrow: false } });
    expect(hiddenArrow).toBe(plain);
    const hiddenLayer = await svgOf({ ...roomProject(), north: { angle: 30 } }, { textAnnotations: false });
    expect(hiddenLayer).toBe(plain);
  });

  it('writes the arrow into the SVG, inside a sheet grown to hold it', async () => {
    const [plainWidth, plainHeight] = viewBox(await svgOf(roomProject()));
    const svg = await svgOf({ ...roomProject(), north: { angle: 30 } });
    expect(svg).toContain('<g id="north-arrow" data-north-angle="30"');
    expect(svg).toMatch(/<text [^>]*font-weight="bold"[^>]*>N<\/text>/);
    const [width, height] = viewBox(svg);
    // Automatic: right of the plan by the gap plus the symbol's width; the plan is already taller than the symbol.
    expect(width - plainWidth).toBe(NORTH_ARROW_GAP + NORTH_ARROW_EXTENT * 2);
    expect(height).toBe(plainHeight);
    const cx = Number(/<circle cx="([\d.]+)"/.exec(svg.slice(svg.indexOf('north-arrow')))![1]);
    expect(cx + NORTH_ARROW_EXTENT + 50).toBe(width); // 50 = the SVG export's margin
    // The tip of the filled half points 30° clockwise from up.
    const [tipX, tipY] = /<polygon points="([\d.]+),([\d.]+)/.exec(svg.slice(svg.indexOf('north-arrow')))!.slice(1).map(Number);
    const cy = Number(/cy="([\d.]+)"/.exec(svg.slice(svg.indexOf('north-arrow')))![1]);
    expect(Math.atan2(tipX - cx, -(tipY - cy)) * 180 / Math.PI).toBeCloseTo(30, 1);
  });

  it('grows the sheet to a placed arrow wherever it is', async () => {
    const [plainWidth, plainHeight] = viewBox(await svgOf(roomProject()));
    const [width, height] = viewBox(await svgOf({ ...roomProject(), north: { angle: 0, position: { x: -200, y: -300 } } }));
    expect(width - plainWidth).toBe(-7.5 - (-200 - NORTH_ARROW_EXTENT));
    expect(height - plainHeight).toBe(-7.5 - (-300 - NORTH_ARROW_EXTENT));
    expect(northArrowSvg(null)).toBe('');
    const bounds = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    extendBoundsForNorthArrow(bounds, null);
    expect(bounds).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 });
  });

  it('draws the arrow in the PNG and follows the Text notes layer', async () => {
    const project = { ...roomProject(), north: { angle: 90 } };
    expect(await exportAsPNG(null, project, visibility())).toBe(true);
    // PNG margin 80: the letter is beyond the tip, to the right of the centre.
    const centre = { x: 407.5 + NORTH_ARROW_GAP + NORTH_ARROW_EXTENT + 7.5 + 80, y: NORTH_ARROW_EXTENT + 80 };
    expect(drawn).toContain(`N@${Math.round(centre.x + NORTH_ARROW_RADIUS * 1.55)},${Math.round(centre.y)}`);
    const wide = canvasSize.width;
    drawn.length = 0;
    expect(await exportAsPNG(null, project, visibility({ textAnnotations: false }))).toBe(true);
    expect(drawn.filter(text => text.startsWith('N@'))).toEqual([]);
    expect(wide - canvasSize.width).toBe((NORTH_ARROW_GAP + NORTH_ARROW_EXTENT * 2) * 2); // 2× resolution
  });

  it('writes the arrow to its own DXF layer with the y axis flipped', async () => {
    expect(exportDXF({ ...roomProject(), north: { angle: 0, position: { x: 600, y: 100 } } }, 'en', visibility())).toBe(true);
    const dxf = await downloaded.at(-1)!.text();
    expect(dxf).toMatch(/\nLAYER\n[\s\S]*?\nNORTH\n/);
    expect(dxf).toMatch(/\nCIRCLE\n[\s\S]{0,80}?\n8\nNORTH\n10\n600\n20\n-100\n(30\n0\n)?40\n30\n/);
    expect(exportDXF(roomProject(), 'en', visibility())).toBe(true);
    expect(await downloaded.at(-1)!.text()).not.toContain('NORTH');
    expect(exportDXF({ ...roomProject(), north: { angle: 0 } }, 'en', visibility({ textAnnotations: false }))).toBe(true);
    expect(await downloaded.at(-1)!.text()).not.toContain('NORTH');
    // The filled half is hatched from the tip, which is north of the centre (above it in CAD).
    const d = new Drawing(), lines: number[][] = [];
    drawNorthArrowDxf(Object.assign(d, { drawLine: (...args: number[]) => { lines.push(args); return d; } }), { x: 0, y: 0, angle: 0, automatic: false });
    expect(lines).toHaveLength(3);
    for (const [x1, y1, x2] of lines) { expect(x1).toBeCloseTo(0); expect(y1).toBeCloseTo(NORTH_ARROW_RADIUS); expect(x2).toBeLessThan(0); }
  });

  it('keeps the arrow on the printed page', () => {
    const f = floor(), options = { pageSize: 'a4', orientation: 'landscape', scale: 'fit' } as const;
    const plain = printPageLayout(f, undefined, options)!;
    const placed = northArrowPlacement({ angle: 0 }, f)!;
    const withNorth = printPageLayout(f, undefined, options, undefined, placed)!;
    expect(withNorth.center.x - plain.center.x).toBeCloseTo((NORTH_ARROW_GAP + NORTH_ARROW_EXTENT * 2) / 2);
    expect(withNorth.mmPerCm).toBeLessThan(plain.mmPerCm);
    // At a fixed scale the arrow counts towards the overflow check.
    const far = printPageLayout(f, undefined, { ...options, scale: 25 }, undefined, { x: 3000, y: 0 })!;
    expect(printPageLayout(f, undefined, { ...options, scale: 25 })!.fits).toBe(true);
    expect(far.fits).toBe(false);
  });
});
