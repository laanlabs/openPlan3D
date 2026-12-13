import { describe, expect, it } from 'vitest';
import type { Floor, Stair } from '$lib/models/types';
import { ceilingOpenings, floorsJoinedBy, openingsOverFloor, planVoids, slabOpenings, slabRooms, stairCuts, stairOutline, stairsArrivingFromAbove } from '$lib/utils/stairOpenings';
import { statedRoomAreas, statedRooms } from '$lib/utils/statedRoomArea';
import { readProject } from '$lib/utils/projectValidation';
import { PROPERTY_RULES } from '$lib/utils/pasteProperties';
import { applyNativeEdits, nativeToWeb, webToNative } from '$lib/utils/projectPackageBridge';
import { roomProject } from './fixtures/project';

const stair = (id: string, extra: Partial<Stair> = {}): Stair =>
  ({ id, position: { x: 70, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight', ...extra });
function walls(prefix: string) {
  const points = [[0, 0], [500, 0], [500, 400], [0, 400]];
  return points.map(([x, y], i) => ({ id: `${prefix}${i}`, start: { x, y }, end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
}
const floor = (id: string, level: number, stairs: Stair[] = [], extra: Partial<Floor> = {}): Floor => ({ id, name: id, level,
  walls: walls(id), rooms: [], doors: [], windows: [], furniture: [], stairs, columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...extra } as unknown as Floor);
/** One room with a floor over the whole plan. */
const whole = [{ polygon: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 400 }, { x: 0, y: 400 }], holes: [] }];
const footprint = [{ x: 20, y: 50 }, { x: 120, y: 50 }, { x: 120, y: 350 }, { x: 20, y: 350 }];

describe('stair outline', () => {
  it('is the footprint on the plan, rotated and flipped with the stair', () => {
    expect(stairOutline(stair('s'))).toEqual(footprint);
    const turned = stairOutline(stair('s', { rotation: 90 })).map(p => [Math.round(p.x), Math.round(p.y)]);
    expect(turned).toEqual([[220, 150], [220, 250], [-80, 250], [-80, 150]]);
    const l = stair('l', { stairType: 'l-shaped', position: { x: 0, y: 0 } });
    const xs = (s: Stair) => stairOutline(s).map(p => p.x);
    expect(Math.max(...xs(l))).toBe(200);
    expect(Math.min(...xs({ ...l, flipped: true }))).toBe(-200);
    expect(stairOutline(stair('o', { stairType: 'spiral' }))).toHaveLength(24);
  });
});

describe('openings stairs cut in the floor they reach', () => {
  it('cuts the slab above and the ceiling below for a stair to the next floor', () => {
    const floors = [floor('f0', 0, [stair('s')]), floor('f1', 1)];
    expect(floorsJoinedBy(floors, 'f0', floors[0].stairs![0]).map(f => f.id)).toEqual(['f0', 'f1']);
    expect(slabOpenings(floors, 'f1').map(o => o.polygon)).toEqual([footprint]);
    expect(slabOpenings(floors, 'f0')).toEqual([]);
    expect(ceilingOpenings(floors, 'f0').map(o => o.stair.id)).toEqual(['s']);
    expect(ceilingOpenings(floors, 'f1')).toEqual([]);
    expect(stairCuts(floors, 'f1')).toEqual({ floor: [footprint], ceiling: [] });
    expect(stairCuts(undefined, 'f1')).toEqual({ floor: [], ceiling: [] });
  });

  it('cuts nothing on a single floor, for a stair that stops short, or with the opening switched off', () => {
    expect(slabOpenings([floor('f0', 0, [stair('s')])], 'f0')).toEqual([]);
    expect(slabOpenings([floor('f0', 0, [stair('s', { height: 200 })]), floor('f1', 1)], 'f1')).toEqual([]);
    expect(slabOpenings([floor('f0', 0, [stair('s', { closedAbove: true })]), floor('f1', 1)], 'f1')).toEqual([]);
    // A manual height that reaches the floor, or passes it, cuts like the automatic one.
    expect(slabOpenings([floor('f0', 0, [stair('s', { height: 300 })]), floor('f1', 1)], 'f1')).toHaveLength(1);
    expect(slabOpenings([floor('f0', 0, [stair('s', { height: 340 })]), floor('f1', 1)], 'f1')).toHaveLength(1);
  });

  it('follows the floors\' own heights, and a tall stair cuts every floor it passes', () => {
    const floors = [floor('f0', 0, [stair('s', { height: 280 })], { elevation: 0 }), floor('f1', 1, [], { elevation: 280 }), floor('f2', 2, [], { elevation: 600 })];
    expect(slabOpenings(floors, 'f1')).toHaveLength(1);
    expect(slabOpenings(floors, 'f2')).toHaveLength(0);
    Object.assign(floors[0].stairs![0], { height: 600, riserCount: 30 });
    expect(slabOpenings(floors, 'f1')).toHaveLength(1);
    expect(slabOpenings(floors, 'f2')).toHaveLength(1);
  });

  it('does not join two floors that were given the same height', () => {
    const floors = [floor('f0', 0, [stair('s')], { elevation: 0 }), floor('f1', 1, [], { elevation: 0 })];
    expect(floorsJoinedBy(floors, 'f0', floors[0].stairs![0])).toEqual([]);
    expect(slabOpenings(floors, 'f1')).toEqual([]);
  });

  it('gives stacked stairs one opening per floor', () => {
    const floors = [floor('f0', 0, [stair('a')]), floor('f1', 1, [stair('b'), stair('down', { direction: 'down' })]), floor('f2', 2)];
    // One opening, with the outline of the stair that stands on the floor (its own Down stair).
    expect(slabOpenings(floors, 'f1').map(o => o.stair.id)).toEqual(['down']);
    expect(slabOpenings(floors, 'f2').map(o => o.stair.id)).toEqual(['b']);
    // The floor's own stair stands in the opening, so no separate void is drawn.
    expect(planVoids(floors, 'f1', whole)).toEqual([]);
    expect(planVoids(floors, 'f2', whole).map(o => o.stair.id)).toEqual(['b']);
    // An Up stair alone on the middle floor also stands in the opening from below.
    const up = [floor('f0', 0, [stair('a')]), floor('f1', 1, [stair('b')]), floor('f2', 2)];
    expect(slabOpenings(up, 'f1').map(o => o.stair.id)).toEqual(['a']);
    expect(planVoids(up, 'f1', whole)).toEqual([]);
  });

  it('shows an opening only where there is floor over the stair: one rule for the plan, the exports and the 3D well', () => {
    const floors = [floor('f0', 0, [stair('s')]), floor('f1', 1)];
    const openings = slabOpenings(floors, 'f1'), rect = (x0: number, x1: number) => [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 400 }, { x: x0, y: 400 }];
    // The stair stands at x 20 to 120. A room with a floor over it: shown.
    expect(openingsOverFloor(openings, [{ polygon: rect(0, 500), holes: [] }])).toHaveLength(1);
    // Only an open room over it (no slab room there), or no room at all: nothing to open.
    expect(openingsOverFloor(openings, [{ polygon: rect(300, 500), holes: [] }])).toEqual([]);
    expect(openingsOverFloor(openings, [])).toEqual([]);
    expect(planVoids(floors, 'f1', [])).toEqual([]);
    // Inside a room that stands within the slab room (its hole), such as an open stairwell: nothing either.
    expect(openingsOverFloor(openings, [{ polygon: rect(0, 500), holes: [rect(10, 130)] }])).toEqual([]);
    // Straddling an open room and a neighbour with a floor: shown, and it is the neighbour that is cut.
    expect(openingsOverFloor(openings, [{ polygon: rect(70, 500), holes: [] }])).toHaveLength(1);
  });

  it('reads the rooms that have a floor from the plan', () => {
    const upper = floor('f1', 1);
    expect(slabRooms(upper)).toHaveLength(1);
    upper.rooms = [{ id: 'r', name: 'Void', walls: upper.walls.map(w => w.id), area: 20, floorOpening: true }] as any;
    expect(slabRooms(upper)).toEqual([]);
  });

  it('opens the floor a Down stair starts on, and shows it as Up where it lands', () => {
    const floors = [floor('f0', 0), floor('f1', 1, [stair('d', { direction: 'down' })])];
    expect(slabOpenings(floors, 'f1').map(o => o.stair.id)).toEqual(['d']);
    expect(planVoids(floors, 'f1', whole)).toEqual([]);
    expect(ceilingOpenings(floors, 'f0')).toHaveLength(1);
    const arriving = stairsArrivingFromAbove(floors, 'f0');
    expect(arriving.map(a => [a.stair.id, a.stair.direction, a.source.direction, a.floorId])).toEqual([['d', 'up', 'down', 'f1']]);
    expect(stairsArrivingFromAbove(floors, 'f1')).toEqual([]);
    // Not where the lower floor has its own stair at that spot, and not for a Down stair that stops short.
    expect(stairsArrivingFromAbove([floor('f0', 0, [stair('u')]), floors[1]], 'f0')).toEqual([]);
    expect(stairsArrivingFromAbove([floor('f0', 0), floor('f1', 1, [stair('d', { direction: 'down', height: 100 })])], 'f0')).toEqual([]);
  });
});

describe('room area with a stair opening', () => {
  const floors = [floor('f0', 0, [stair('s')]), floor('f1', 1)];
  const openings = slabOpenings(floors, 'f1').map(o => o.polygon);

  it('takes the opening off the room on the floor it is cut in', () => {
    expect(statedRooms(floors[1], 'centerline')[0].area).toBe(20);
    expect(statedRooms(floors[1], 'centerline', [], openings)[0].area).toBe(17);
    // Edge to edge: 4.8 m by 3.8 m between the wall faces, less the 3 m² opening.
    expect(statedRooms(floors[1], 'edge')[0].area).toBeCloseTo(18.24);
    expect(statedRooms(floors[1], 'edge', [], openings)[0].area).toBeCloseTo(15.24);
    expect(statedRooms(floors[0], 'centerline', [], slabOpenings(floors, 'f0').map(o => o.polygon))[0].area).toBe(20);
  });

  it('leaves rooms the opening does not touch as they are', () => {
    const faces = [{ room: { id: 'r', name: 'R', walls: [], area: 12 } as any, polygon: [{ x: 600, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 400 }, { x: 600, y: 400 }] }];
    expect(statedRoomAreas(faces, [], 'centerline', openings)[0]).toBe(faces[0].room);
  });
});

describe('the opening switch in a project file', () => {
  const project = (extra: object) => ({ id: 'p', name: 'p', floors: [{ ...floor('f0', 0), stairs: [{ ...stair('s'), ...extra }] }], activeFloorId: 'f0',
    createdAt: '2026-12-04T12:00:00.000Z', updatedAt: '2026-12-04T12:00:00.000Z' });

  it('accepts closedAbove as a boolean and keeps it', () => {
    expect(readProject(project({ closedAbove: true })).floors[0].stairs![0].closedAbove).toBe(true);
    expect(readProject(project({})).floors[0].stairs![0].closedAbove).toBeUndefined();
    expect(() => readProject(project({ closedAbove: 'yes' }))).toThrow();
  });

  it('is copied by Paste Properties', () => {
    expect(PROPERTY_RULES.stair.copied).toContain('closedAbove');
  });

  it('survives a trip through the iPhone app, which does not know building stairs', () => {
    const source: any = roomProject();
    source.floors[0].stairs = [{ ...stair('s'), closedAbove: true }];
    const { plan, mapping } = webToNative(source, undefined);
    expect(JSON.stringify(plan)).not.toContain('closedAbove');
    const before = nativeToWeb(plan, mapping, source.name);
    const edited = structuredClone(plan);
    edited.walls[0].thickness = 0.3;
    const merged = applyNativeEdits(source, before, nativeToWeb(edited, mapping, source.name));
    expect(merged.floors[0].stairs![0]).toMatchObject({ id: 's', closedAbove: true });
  });
});
