import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { readFileSync } from 'node:fs';
import type { Floor, Project } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { MAX_BOUNDARY_COORDINATE, MAX_BOUNDARY_POINTS, MAX_ROOF_OVERHANG, MAX_ROOF_PITCH, ROOF_SHAPES, outlineBounds, plotBoundary, roofOf } from '$lib/utils/plotSite';
import { fitWithOtherBuildings, otherBuildingsUnderlay } from '$lib/utils/otherBuildingsPlan';
import { PLOT_BOUNDARY_DASH, PLOT_BOUNDARY_WIDTH, drawPlotBoundary } from '$lib/utils/plotBoundaryPlan';
import { DARK_CANVAS } from '$lib/utils/canvasPalette';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import { planExportVisibility } from '$lib/utils/exportVisibility';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import { addFloor, addWall, createDefaultProject, currentProject, layerVisibility, loadProject, redo, removeFloor, setActiveFloor, undo, updateWall } from '$lib/stores/project';
import { setActiveBuilding } from '$lib/stores/buildings';
import { currentPlanExportVisibility, plotBoundaryShown } from '$lib/stores/planVisibility';
import { viewOnly } from '$lib/stores/viewOnly';

// Issue #176, the step after buildings: the editor reads `site.boundary` and `floors[].roof` and shows
// them (the boundary on the 2D plan and in 3D, roofs in 3D). It never writes them, and whatever a file
// holds there comes back as written. The example is the one from the issue.
const fixture = () => JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8'));
const plot = () => readProject(fixture());
const withSite = (site: unknown): Project => ({ ...createDefaultProject('P'), site }) as Project;
const withBoundary = (boundary: unknown) => withSite({ id: 'site', boundary });
const withRoof = (roof: unknown): Floor => ({ ...createDefaultProject('P').floors[0], roof });
const SQUARE = [{ x: 0, y: 0 }, { x: 2600, y: 0 }, { x: 2600, y: 1600 }, { x: 0, y: 1600 }];

const previousLayers = get(layerVisibility);
beforeEach(() => viewOnly.set(false));
afterEach(() => layerVisibility.set(previousLayers));

describe('reading the plot boundary', () => {
  it('reads the example: four corners in plan centimetres, in file order', () => {
    expect(plotBoundary(plot())).toEqual(SQUARE);
    expect(outlineBounds(plotBoundary(plot())!)).toEqual({ minX: 0, minY: 0, maxX: 2600, maxY: 1600 });
  });

  it('needs no buildings, no site id and no name: any project with a usable `site.boundary` has one', () => {
    expect(plotBoundary(withSite({ boundary: SQUARE }))).toEqual(SQUARE);
    expect(plotBoundary(withBoundary([{ x: -500.5, y: 20 }, { x: 0, y: -1000 }, { x: 750.25, y: 40, z: 3, label: 'A' }]))).toEqual([{ x: -500.5, y: 20 }, { x: 0, y: -1000 }, { x: 750.25, y: 40 }]);
  });

  it('drops a repeated point, also the first one repeated at the end to close the outline', () => {
    expect(plotBoundary(withBoundary([...SQUARE, SQUARE[0]]))).toEqual(SQUARE);
    expect(plotBoundary(withBoundary([SQUARE[0], SQUARE[0], SQUARE[1], SQUARE[2], SQUARE[2], SQUARE[3]]))).toEqual(SQUARE);
  });

  it.each([
    ['no project', null],
    ['no site', createDefaultProject('P')],
    ['site: null', withSite(null)],
    ['site: text', withSite('none')],
    ['site: a list', withSite([SQUARE])],
    ['site without boundary', withSite({ id: 'site', name: 'Plot' })],
    ['boundary: null', withBoundary(null)],
    ['boundary: text', withBoundary('0,0 2600,0 2600,1600')],
    ['boundary: an object', withBoundary({ points: SQUARE })],
    ['boundary: a number', withBoundary(4)],
    ['boundary: an empty list', withBoundary([])],
    ['two points', withBoundary(SQUARE.slice(0, 2))],
    ['three points that are one', withBoundary([SQUARE[0], SQUARE[0], SQUARE[0]])],
    ['three points, two of them the same', withBoundary([SQUARE[0], SQUARE[1], SQUARE[0]])],
    ['points on one line', withBoundary([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 250, y: 0 }])],
    ['rings of points', withBoundary([SQUARE])],
    ['points as pairs', withBoundary(SQUARE.map(p => [p.x, p.y]))],
    ['a point that is null', withBoundary([...SQUARE, null])],
    ['a point that is text', withBoundary([...SQUARE, '0,0'])],
    ['a point without y', withBoundary([...SQUARE.slice(0, 3), { x: 0 }])],
    ['a coordinate that is text', withBoundary([...SQUARE.slice(0, 3), { x: '0', y: 1600 }])],
    ['a coordinate that is null', withBoundary([...SQUARE.slice(0, 3), { x: null, y: 1600 }])],
    ['a coordinate that is not finite', withBoundary([...SQUARE.slice(0, 3), { x: Infinity, y: 1600 }])],
    ['a coordinate that is NaN', withBoundary([...SQUARE.slice(0, 3), { x: NaN, y: 1600 }])],
    ['a coordinate beyond 10 km', withBoundary([...SQUARE.slice(0, 3), { x: 0, y: MAX_BOUNDARY_COORDINATE + 1 }])],
    ['more points than a survey has', withBoundary(Array.from({ length: MAX_BOUNDARY_POINTS + 1 }, (_, i) => ({ x: Math.cos(i) * 1000, y: Math.sin(i) * 1000 })))],
  ])('has no boundary with %s', (_what, project) => {
    expect(plotBoundary(project as Project | null)).toBeNull();
  });

  it('takes the largest outline it allows, and does not change what it reads', () => {
    const many = Array.from({ length: MAX_BOUNDARY_POINTS }, (_, i) => ({ x: Math.cos(i / MAX_BOUNDARY_POINTS * 2 * Math.PI) * MAX_BOUNDARY_COORDINATE, y: Math.sin(i / MAX_BOUNDARY_POINTS * 2 * Math.PI) * MAX_BOUNDARY_COORDINATE }));
    const project = withBoundary(many), before = JSON.stringify(project);
    expect(plotBoundary(project)).toHaveLength(MAX_BOUNDARY_POINTS);
    expect(JSON.stringify(project)).toBe(before);
    const closed = withBoundary([...SQUARE, SQUARE[0]]), read = plotBoundary(closed)!;
    read[0].x = 99; // the caller's copy
    expect((closed as any).site.boundary).toEqual([...SQUARE, SQUARE[0]]);
  });
});

describe('reading a floor\'s roof', () => {
  it('reads the example as written', () => {
    expect(plot().floors.map(roofOf)).toEqual([null,
      { shape: 'gable', pitch: 35, overhang: 40, ridge: 'x' },
      { shape: 'flat', pitch: 0, overhang: 20, ridge: null },
      { shape: 'shed', pitch: 10, overhang: 10, ridge: null }]);
  });

  it('knows the seven shapes the host uses, spelled as the host spells them', () => {
    expect([...ROOF_SHAPES]).toEqual(['gable', 'halfHip', 'hip', 'shed', 'flat', 'pyramid', 'mansard']);
    for (const shape of ROOF_SHAPES) expect(roofOf(withRoof({ shape, pitch: 30 }))?.shape).toBe(shape);
    for (const shape of ['Gable', 'halfhip', 'half-hip', 'jerkinhead', 'gambrel', 'dome', '', ' hip', 7, null, undefined, ['hip'], { name: 'hip' }]) expect(roofOf(withRoof({ shape, pitch: 30 }))).toBeNull();
  });

  it.each([
    ['no roof', undefined], ['roof: null', null], ['roof: a number', 7], ['roof: text', 'gable'], ['roof: a list', [{ shape: 'gable', pitch: 30 }]], ['roof: true', true],
    ['an empty object', {}], ['no shape', { pitch: 30, overhang: 40 }],
    ['no pitch', { shape: 'gable' }], ['pitch: null', { shape: 'hip', pitch: null }], ['pitch: text', { shape: 'gable', pitch: '35' }],
    ['pitch below 0', { shape: 'shed', pitch: -1 }], ['pitch above 80', { shape: 'gable', pitch: MAX_ROOF_PITCH + 0.01 }],
    ['pitch: NaN', { shape: 'pyramid', pitch: NaN }], ['pitch: Infinity', { shape: 'mansard', pitch: Infinity }], ['pitch: a ratio', { shape: 'gable', pitch: [1, 2] }],
  ])('draws no roof with %s', (_what, roof) => {
    expect(roofOf(withRoof(roof))).toBeNull();
  });

  it('accepts the whole pitch range, and a flat roof with any pitch or none', () => {
    expect(roofOf(withRoof({ shape: 'gable', pitch: 0 }))).toEqual({ shape: 'gable', pitch: 0, overhang: 0, ridge: null });
    expect(roofOf(withRoof({ shape: 'gable', pitch: MAX_ROOF_PITCH }))?.pitch).toBe(80);
    for (const pitch of [undefined, null, 'none', 95, -3, 12]) expect(roofOf(withRoof({ shape: 'flat', pitch }))).toEqual({ shape: 'flat', pitch: 0, overhang: 0, ridge: null });
  });

  it('an overhang it cannot use counts as none, and a ridge it cannot use as "along the longer side"', () => {
    const read = (extra: object) => roofOf(withRoof({ shape: 'gable', pitch: 30, ...extra }))!;
    for (const overhang of [undefined, null, '40', -1, NaN, Infinity, MAX_ROOF_OVERHANG + 1, [40], true]) expect(read({ overhang }).overhang).toBe(0);
    for (const overhang of [0, 0.5, 40, MAX_ROOF_OVERHANG]) expect(read({ overhang }).overhang).toBe(overhang);
    for (const ridge of [undefined, null, '', 'X', 'z', 'north', 0, 90, ['x']]) expect(read({ ridge }).ridge).toBeNull();
    expect([read({ ridge: 'x' }).ridge, read({ ridge: 'y' }).ridge]).toEqual(['x', 'y']);
    expect(roofOf(null)).toBeNull();
  });
});

describe('the fields stay in the file as written', () => {
  const now = () => get(currentProject) as any;
  const kept = (project: any) => ({ site: project.site, roofs: project.floors.map((floor: any) => ['roof' in floor, floor.roof]) });
  const saved = () => readProject(JSON.parse(JSON.stringify(now())));

  it('the example comes back unchanged after reading, editing, undo and redo, switching and saving', () => {
    const raw = fixture(), before = structuredClone(raw);
    loadProject(readProject(raw));
    expect(raw).toEqual(before); // reading does not touch the input
    setActiveBuilding('building:garage');
    addWall({ x: 1800, y: 600 }, { x: 2200, y: 600 });
    updateWall('house-n', { thickness: 36 });
    addFloor(undefined, 'copy');
    undo(); undo(); undo(); redo(); redo(); redo();
    layerVisibility.update(layers => ({ ...layers, plotBoundary: false })); // a view switch, not a field
    const file: any = saved();
    expect(file.site).toEqual(before.site);
    expect(file.floors.slice(0, 4).map((floor: any) => floor.roof)).toEqual(before.floors.map((floor: any) => floor.roof));
    expect(file.floors).toHaveLength(5);
    expect('roof' in file.floors[4]).toBe(false); // a floor the editor adds has no roof
    expect(JSON.stringify(file)).not.toMatch(/plotBoundary|roofsShown/);
    // The editor still reads them from what it saved.
    expect(plotBoundary(file)).toEqual(SQUARE);
    expect(file.floors.map(roofOf).filter(Boolean)).toHaveLength(3);
  });

  it.each([
    ['a boundary that is null', (p: any) => { p.site.boundary = null; }],
    ['a boundary that is text', (p: any) => { p.site.boundary = 'see survey 2026-11'; }],
    ['a boundary of two points', (p: any) => { p.site.boundary = [{ x: 0, y: 0 }, { x: 100, y: 0 }]; }],
    ['a boundary with odd entries', (p: any) => { p.site.boundary = [{ x: 0, y: 0 }, null, 'corner', { x: '5', y: 3 }, [1, 2], { x: 9 }]; }],
    ['a closed boundary with heights and names', (p: any) => { p.site.boundary = [{ x: 0, y: 0, z: 112.4, name: 'A' }, { x: 900, y: 0, z: 112.9 }, { x: 900, y: 700 }, { x: 0, y: 0, z: 112.4, name: 'A' }]; }],
    ['a site that is text', (p: any) => { p.site = 'Flurstück 12'; }],
    ['a site that is null', (p: any) => { p.site = null; }],
    ['roofs that are a number, null and text', (p: any) => { p.floors[1].roof = 7; p.floors[2].roof = null; p.floors[3].roof = 'flat'; }],
    ['roofs with an unknown shape, a text pitch and extras', (p: any) => { p.floors[1].roof = { shape: 'dome', radius: 400 }; p.floors[2].roof = { shape: 'gable', pitch: '35°', overhang: -20, ridge: 'north', tiles: { colour: 'red' } }; p.floors[3].roof = { shape: 'hip', pitch: 95, dormers: [{ at: 0.5 }] }; }],
    ['a roof on the plot\'s floor without walls', (p: any) => { p.floors[0].roof = { shape: 'gable', pitch: 30 }; }],
    ['roofs that are lists or empty', (p: any) => { p.floors[1].roof = [{ shape: 'gable' }]; p.floors[2].roof = {}; }],
  ])('a file with %s opens, can be edited and saves those values as they were', (_what, change) => {
    const raw = fixture(); change(raw);
    const before = kept(structuredClone(raw));
    const read = readProject(JSON.parse(JSON.stringify(raw)));
    expect(kept(read)).toEqual(before);
    // Nothing throws where the editor looks at them: the 2D underlay, its fit, and every floor's roof.
    expect(() => { otherBuildingsUnderlay(read); read.floors.map(roofOf); plotBoundary(read); }).not.toThrow();
    loadProject(read);
    setActiveFloor('garage-eg');
    addWall({ x: 1800, y: 600 }, { x: 2200, y: 600 });
    addFloor(undefined, 'empty'); removeFloor(now().activeFloorId);
    undo(); redo();
    expect(kept(saved())).toEqual(before);
    expect(now().floors.find((floor: Floor) => floor.id === 'garage-eg').walls).toHaveLength(5);
  });

  it('a project without these fields gains nothing', () => {
    loadProject(readProject(JSON.parse(JSON.stringify(createDefaultProject('Plain')))));
    addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
    addFloor(undefined, 'copy');
    expect(JSON.stringify(saved())).not.toMatch(/"site"|"roof"|boundary/i);
    expect(plotBoundary(now())).toBeNull();
  });

  it('the handoff format still carries neither', () => {
    expect(JSON.stringify(projectToPreparedRoomPlan(plot()))).not.toMatch(/"site"|"roof"|"boundary"/);
  });
});

describe('the boundary under the 2D plan', () => {
  const boundsOf = (floor: Floor) => floor.walls.length ? { minX: Math.min(...floor.walls.flatMap(w => [w.start.x, w.end.x])), minY: 0, maxX: Math.max(...floor.walls.flatMap(w => [w.start.x, w.end.x])), maxY: 1 } : null;

  it('is part of the underlay on every floor of every building, and on the plot\'s own floor', () => {
    for (const floorId of ['plot', 'house-eg', 'garage-eg', 'walk-eg']) {
      const project = plot(); project.activeFloorId = floorId;
      expect(otherBuildingsUnderlay(project).boundary).toEqual(SQUARE);
    }
    expect(otherBuildingsUnderlay(null).boundary).toBeNull();
    expect(otherBuildingsUnderlay(createDefaultProject('Plain')).boundary).toBeNull();
    // A project that is one building may have a boundary too.
    expect(otherBuildingsUnderlay(withBoundary(SQUARE))).toMatchObject({ floors: [], boundary: SQUARE });
  });

  it('"Show whole plan" holds the boundary while it is shown, and only then', () => {
    const underlay = otherBuildingsUnderlay(plot()), own = { minX: 400, minY: -5, maxX: 1400, maxY: 9 };
    expect(fitWithOtherBuildings(own, underlay, boundsOf, true)).toEqual({ minX: 0, minY: -5, maxX: 2600, maxY: 1600 });
    expect(fitWithOtherBuildings(own, underlay, boundsOf, false)).toEqual({ minX: 400, minY: -5, maxX: 2300, maxY: 9 });
    // Left out, the argument follows the plan's "Plot boundary" switch.
    expect(fitWithOtherBuildings(own, underlay, boundsOf)).toEqual({ minX: 0, minY: -5, maxX: 2600, maxY: 1600 });
    layerVisibility.update(layers => ({ ...layers, plotBoundary: false }));
    expect(fitWithOtherBuildings(own, underlay, boundsOf)).toEqual({ minX: 400, minY: -5, maxX: 2300, maxY: 9 });
  });

  it('a plot without any wall is not an empty view: the fit is the boundary itself', () => {
    const empty = otherBuildingsUnderlay(withBoundary(SQUARE));
    expect(fitWithOtherBuildings(null, empty, boundsOf, true)).toEqual({ minX: 0, minY: 0, maxX: 2600, maxY: 1600 });
    expect(fitWithOtherBuildings(null, empty, boundsOf, false)).toBeNull();
    // A boundary that lies inside what is drawn changes nothing.
    const inside = { minX: -100, minY: -100, maxX: 3000, maxY: 2000, zoom: 2 };
    expect(fitWithOtherBuildings(inside, empty, boundsOf, true)).toEqual(inside);
    expect(fitWithOtherBuildings(null, otherBuildingsUnderlay(createDefaultProject('Plain')), boundsOf, true)).toBeNull();
  });

  /** A 2D context that records what is called on it and what is set. */
  function recorder() {
    const calls: [string, ...unknown[]][] = [], state: Record<string, unknown> = {};
    const ctx = new Proxy({}, {
      get: (_, key: string) => (...args: unknown[]) => { calls.push([key, ...args]); },
      set: (_, key: string, value) => { state[key] = value; calls.push([`set ${key}`, value]); return true; },
    }) as unknown as CanvasRenderingContext2D;
    return { ctx, calls, state, names: () => calls.map(call => call[0]) };
  }
  const view = (ctx: CanvasRenderingContext2D, extra: Partial<CanvasState> = {}): CanvasState => ({ ctx, width: 800, height: 600, zoom: 0.25, camX: 1300, camY: 800, ...extra });

  it('is one closed dash-dot outline at the plan\'s position and zoom, and leaves the canvas state as it was', () => {
    const { ctx, calls, state, names } = recorder();
    drawPlotBoundary(view(ctx), SQUARE, true);
    expect(names()).toEqual(['save', 'set strokeStyle', 'set lineWidth', 'set lineJoin', 'setLineDash', 'beginPath', 'moveTo', 'lineTo', 'lineTo', 'lineTo', 'closePath', 'stroke', 'restore']);
    // Plan (0, 0) is 1300 cm left of and 800 cm above the view's centre: 325 and 200 px at this zoom.
    expect(calls.filter(call => call[0] === 'moveTo' || call[0] === 'lineTo').map(call => call.slice(1))).toEqual([[75, 100], [725, 100], [725, 500], [75, 500]]);
    expect(calls.find(call => call[0] === 'setLineDash')![1]).toEqual(PLOT_BOUNDARY_DASH);
    expect(PLOT_BOUNDARY_DASH).toHaveLength(4); // dash, gap, dot, gap
    expect(state.lineWidth).toBe(PLOT_BOUNDARY_WIDTH);
    expect(calls.some(call => /fill/i.test(call[0]))).toBe(false); // an outline: the plot is not filled
  });

  it('is lighter on the dark canvas, and the same thin line at every zoom', () => {
    const light = recorder(), dark = recorder(), near = recorder();
    drawPlotBoundary(view(light.ctx), SQUARE, true);
    drawPlotBoundary(view(dark.ctx, { palette: DARK_CANVAS }), SQUARE, true);
    drawPlotBoundary(view(near.ctx, { zoom: 3 }), SQUARE, true);
    expect(light.state.strokeStyle).toBe('#64748b');
    expect(dark.state.strokeStyle).toBe('#94a3b8');
    expect([near.state.lineWidth, near.calls.find(call => call[0] === 'setLineDash')![1]]).toEqual([PLOT_BOUNDARY_WIDTH, PLOT_BOUNDARY_DASH]);
  });

  it('is not drawn without a boundary or with its switch off', () => {
    const { ctx, calls } = recorder();
    drawPlotBoundary(view(ctx), null, true);
    drawPlotBoundary(view(ctx), undefined, true);
    drawPlotBoundary(view(ctx), [], true);
    drawPlotBoundary(view(ctx), SQUARE, false);
    layerVisibility.update(layers => ({ ...layers, plotBoundary: false }));
    drawPlotBoundary(view(ctx), SQUARE);
    expect(calls).toEqual([]);
    layerVisibility.update(layers => ({ ...layers, plotBoundary: true }));
    drawPlotBoundary(view(ctx), SQUARE);
    expect(calls.filter(call => call[0] === 'stroke')).toHaveLength(1);
  });

  it('its switch is on to begin with, lasts for the visit and is no export setting', () => {
    expect(previousLayers.plotBoundary).toBe(true);
    expect(plotBoundaryShown()).toBe(true);
    layerVisibility.update(layers => ({ ...layers, plotBoundary: false }));
    expect(plotBoundaryShown()).toBe(false);
    expect('plotBoundary' in currentPlanExportVisibility()).toBe(false);
    expect('plotBoundary' in planExportVisibility(get(layerVisibility), { showDimensions: true, showExternalDimensions: true, showInternalDimensions: false })).toBe(false);
  });
});
