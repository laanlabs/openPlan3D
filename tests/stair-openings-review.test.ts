import { describe, expect, it } from 'vitest';
import type { Floor, FurnitureItem, Project, Stair, Wall } from '$lib/models/types';
import { MAX_REAL_RISER, planVoids, sameFootprint, slabOpenings, slabRooms, stairOpeningState, stairOutline, stairRiserHeight, stairsArrivingFromAbove } from '$lib/utils/stairOpenings';
import { statedRoomAreas, statedRooms } from '$lib/utils/statedRoomArea';
import { interiorRoomArea } from '$lib/utils/interiorArea';
import { overlapping } from '$lib/utils/polygonCut';
import { readProject } from '$lib/utils/projectValidation';
import { projectPackageBytes } from '$lib/services/projectPackage';
import { readPackageZip, packageJSON } from '$lib/utils/projectPackageZip';
import { summarizeProject } from '$lib/utils/agentOps';
import { resolveRooms } from '$lib/utils/roomDetection';
import { snapStairFlush, standsOnFloor, stairSnapFaces } from '$lib/utils/stairSnap';

// Issue #183: defects found in review of the stair work.
const stair = (id: string, extra: Partial<Stair> = {}): Stair =>
  ({ id, position: { x: 250, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight', ...extra });
const wall = (id: string, x0: number, y0: number, x1: number, y1: number): Wall =>
  ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 20, height: 250, color: '#94a3b8' } as Wall);
const ring = (prefix: string) => [wall(`${prefix}n`, 0, 0, 500, 0), wall(`${prefix}e`, 500, 0, 500, 400), wall(`${prefix}s`, 500, 400, 0, 400), wall(`${prefix}w`, 0, 400, 0, 0)];
const floor = (id: string, level: number, stairs: Stair[] = [], extra: Partial<Floor> = {}): Floor => ({ id, name: id, level,
  walls: ring(id), rooms: [], doors: [], windows: [], furniture: [], stairs, columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...extra } as unknown as Floor);
const outlines = (floors: Floor[], id: string) => slabOpenings(floors, id).map(o => o.polygon);
const area = (floors: Floor[], id: string, mode: 'centerline' | 'edge' = 'centerline') =>
  statedRooms(floors.find(f => f.id === id)!, mode, [], outlines(floors, id)).map(room => room.area);

describe('an Up stair and the Down stair drawn for it on the floor above', () => {
  const pair = (down: Partial<Stair>, up: Partial<Stair> = {}) => [floor('f0', 0, [stair('up', up)]), floor('f1', 1, [stair('down', { direction: 'down', ...down })])];

  it.each([[5, 0], [30, 0], [0, 40]])('are one stair when drawn %i cm and %i cm apart', (dx, dy) => {
    const floors = pair({ position: { x: 250 + dx, y: 200 + dy } });
    // One opening, with the outline of the stair the upper floor shows: its own Down stair.
    expect(slabOpenings(floors, 'f1').map(o => o.stair.id)).toEqual(['down']);
    expect(area(floors, 'f1')).toEqual([17]);
    expect(planVoids(floors, 'f1', slabRooms(floors[1]))).toEqual([]);          // no second void, no ghost stair upstairs
    expect(stairsArrivingFromAbove(floors, 'f0')).toEqual([]);                  // no second, lighter Up stair downstairs
  });

  it('are one stair when turned as a pair and a little askew', () => {
    const floors = pair({ rotation: 33, position: { x: 256, y: 204 } }, { rotation: 30 });
    expect(slabOpenings(floors, 'f1').map(o => o.stair.id)).toEqual(['down']);
    expect(stairsArrivingFromAbove(floors, 'f0')).toEqual([]);
    expect(area(floors, 'f1')).toEqual([17]);
  });

  it('stay two stairs side by side, and when they merely touch or overlap by less than half', () => {
    for (const dx of [100, 110, 60]) {
      const floors = pair({ position: { x: 250 + dx, y: 200 } });
      expect(slabOpenings(floors, 'f1').map(o => o.stair.id), `${dx} cm apart`).toEqual(['up', 'down']);
      expect(stairsArrivingFromAbove(floors, 'f0').map(a => a.stair.id)).toEqual(['down']);
      expect(planVoids(floors, 'f1', slabRooms(floors[1])).map(o => o.stair.id)).toEqual(['up']);
    }
    expect(area(pair({ position: { x: 360, y: 200 } }), 'f1')).toEqual([14]);
  });

  it('judges by the share of the smaller footprint', () => {
    const a = stairOutline(stair('a')), small = stairOutline(stair('b', { width: 60, depth: 100 }));
    expect(sameFootprint(a, small)).toBe(true);   // wholly inside the larger
    expect(sameFootprint(small, a)).toBe(true);
    expect(sameFootprint(a, stairOutline(stair('c', { position: { x: 250, y: 360 } })))).toBe(false); // 140 of 300 cm shared
    expect(sameFootprint(a, stairOutline(stair('d', { position: { x: 800, y: 200 } })))).toBe(false);
  });
});

describe('a short run is not a stair to the next floor', () => {
  const twoFloors = (extra: Partial<Stair>) => [floor('f0', 0, [stair('s', extra)]), floor('f1', 1)];

  it('opens nothing when its risers would be taller than a step can be, and says why', () => {
    const floors = twoFloors({ riserCount: 3 });
    expect(stairRiserHeight(floors, 'f0', floors[0].stairs![0])).toBe(100);
    expect(stairOpeningState(floors, 'f0', floors[0].stairs![0])).toBe('steep');
    expect(slabOpenings(floors, 'f1')).toEqual([]);
    expect(area(floors, 'f1')).toEqual([20]);
    // A Down stair of three steps does not land on the floor below either.
    const down = [floor('f0', 0), floor('f1', 1, [stair('d', { direction: 'down', riserCount: 3 })])];
    expect(slabOpenings(down, 'f1')).toEqual([]);
    expect(stairsArrivingFromAbove(down, 'f0')).toEqual([]);
  });

  it('opens the floor from the limit down: 3 m in 10 risers is 30 cm, in 9 it is not a stair', () => {
    expect(MAX_REAL_RISER).toBe(30);
    expect(stairOpeningState(twoFloors({ riserCount: 10 }), 'f0', stair('s', { riserCount: 10 }))).toBe('cut');
    expect(slabOpenings(twoFloors({ riserCount: 10 }), 'f1')).toHaveLength(1);
    expect(stairOpeningState(twoFloors({ riserCount: 9 }), 'f0', stair('s', { riserCount: 9 }))).toBe('steep');
    expect(slabOpenings(twoFloors({ riserCount: 9 }), 'f1')).toEqual([]);
  });

  it('names the other reasons for cutting nothing', () => {
    const floors = twoFloors({});
    expect(stairOpeningState(floors, 'f0', stair('s'))).toBe('cut');
    expect(stairOpeningState(floors, 'f0', stair('s', { closedAbove: true }))).toBe('closed');
    expect(stairOpeningState(floors, 'f0', stair('s', { height: 200 }))).toBe('unreached');
    expect(stairOpeningState([floors[0]], 'f0', stair('s'))).toBe('unreached');
    // A three-step run with its own height simply does not reach: it is not called steep.
    expect(stairOpeningState(floors, 'f0', stair('s', { riserCount: 3, height: 54 }))).toBe('unreached');
  });
});

describe('the opening is taken off the outline the area is measured on', () => {
  it('edge to edge: only the part between the wall faces counts (stair half outside the room)', () => {
    // 5 m by 4 m on the centre lines with 20 cm walls: 4.8 by 3.8 between the faces. The stair below is centred
    // on the west wall's line, so 40 cm of its width lies in the room: 0.4 by 3 m.
    const floors = [floor('f0', 0, [stair('s', { position: { x: 0, y: 200 } })]), floor('f1', 1)];
    expect(area(floors, 'f1', 'edge')[0]).toBeCloseTo(18.24 - 1.2, 2);
    expect(area(floors, 'f1', 'centerline')[0]).toBeCloseTo(20 - 1.5, 2);
  });

  it('edge to edge: a partition over the middle of the stair takes its own width off once', () => {
    const upper = floor('f1', 1, [], { walls: [...ring('f1'), wall('mid', 250, 0, 250, 400)] });
    const floors = [floor('f0', 0, [stair('s')]), upper];
    // Each room is 2.3 by 3.8 between the faces, less the 0.4 by 3 m of the stair that is not under the partition.
    expect(area(floors, 'f1', 'edge')).toEqual([7.54, 7.54]);
    expect(area(floors, 'f1', 'centerline')).toEqual([8.5, 8.5]);
  });

  it('agrees with the interior measurement itself', () => {
    const polygon = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 400 }, { x: 0, y: 400 }];
    const inside = [{ x: 200, y: 50 }, { x: 300, y: 50 }, { x: 300, y: 350 }, { x: 200, y: 350 }];
    expect(interiorRoomArea(polygon, [], ring('r'), [inside])).toBeCloseTo(18.24 - 3, 6);
    expect(interiorRoomArea(polygon, [], ring('r'), [])).toBeCloseTo(18.24, 6);
    expect(interiorRoomArea(polygon, [], ring('r'))).toBeCloseTo(18.24, 6);
  });

  it('only measures openings whose box touches the room', () => {
    const polygon = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 500, y: 400 }, { x: 0, y: 400 }];
    const far = [{ x: 900, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 100 }, { x: 900, y: 100 }];
    expect(overlapping(polygon, [far])).toEqual([]);
    const face = { room: { id: 'r', name: 'R', walls: [], area: 20 } as any, polygon };
    expect(statedRoomAreas([face], [], 'centerline', [far])[0]).toBe(face.room);
  });
});

describe('the numbers assistants and packages read', () => {
  function project(): Project {
    const upper = floor('f1', 1);
    upper.rooms = resolveRooms(upper).map(room => ({ ...room, id: 'room-up', name: 'Landing' }));
    const ground = floor('f0', 0, [stair('s')]);
    ground.rooms = resolveRooms(ground).map(room => ({ ...room, id: 'room-down', name: 'Hall' }));
    return readProject({ id: 'p', name: 'Stated', activeFloorId: 'f0', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z', floors: [ground, upper] });
  }

  it('the package statistics take the opening off the room, without touching the stored area or the block\'s shape', () => {
    const source = project(), stored = source.floors.map(f => f.rooms.map(r => r.area));
    const plan = packageJSON(readPackageZip(projectPackageBytes(source))['plan.json']), statistics = plan.statistics;
    const byName = Object.fromEntries(statistics.rooms.map((room: any) => [room.name, room.floorArea]));
    expect(byName.Hall).toBeCloseTo(18.24, 4);          // between the wall faces, as this block always measured
    expect(byName.Landing).toBeCloseTo(18.24 - 3, 4);   // less the stair's opening
    expect(statistics.totals.livingArea).toBeCloseTo(18.24 * 2 - 3, 4);
    expect(Object.keys(statistics.rooms[0]).sort()).toEqual(['ceilingHeight', 'floorArea', 'floorOpening', 'id', 'level', 'name']);
    expect(source.floors.map(f => f.rooms.map(r => r.area))).toEqual(stored);
  });

  it('the agent summary states the area the editor states', () => {
    const source = project(), summary = summarizeProject(source);
    expect(summary.floors.map(f => f.rooms.map((r: any) => [r.name, r.area]))).toEqual([[['Hall', 20]], [['Landing', 17]]]);
    // Closed, the stored value is given as before.
    source.floors[0].stairs![0].closedAbove = true;
    expect(summarizeProject(source).floors[1].rooms[0].area).toBe(20);
  });
});

describe('flush snapping, reviewed', () => {
  const sofa = (extra: Partial<FurnitureItem>): FurnitureItem => ({ id: 'f', catalogId: 'sofa', position: { x: 250, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 200, depth: 80, ...extra });

  it('does not settle a stair inside the through wall of a T junction', () => {
    // A partition meets the long wall from below; its end lies inside the long wall, 10 cm above the long wall's face.
    const walls = [wall('through', 0, 0, 600, 0), wall('partition', 300, 0, 300, 300)];
    const faces = stairSnapFaces({ walls, columns: [], furniture: [] });
    expect(faces).toHaveLength(4 + 3); // the partition's upper end is no surface
    // A stair beside the partition, pushed 6 cm into the long wall: back out to its face (y = 10), not up to the cap (y = 0).
    const pushed = snapStairFlush(stair('s', { depth: 200 }), { x: 420, y: 104 }, faces);
    expect(pushed.position).toEqual({ x: 420, y: 110 });
    // The free end of the partition is still a surface.
    expect(snapStairFlush(stair('s', { depth: 200 }), { x: 300, y: 405 }, faces).position).toEqual({ x: 300, y: 400 });
  });

  it('keeps the outer ends of walls that meet at a corner out of it too', () => {
    const faces = stairSnapFaces({ walls: ring('r'), columns: [], furniture: [] });
    expect(faces).toHaveLength(8);
  });

  it('stands against furniture on the floor, not against a rug, a picture or a ceiling light', () => {
    expect(standsOnFloor(sofa({}))).toBe(true);
    expect(standsOnFloor(sofa({ catalogId: 'rug' }))).toBe(false);
    expect(standsOnFloor(sofa({ catalogId: 'wall_art' }))).toBe(false);
    expect(standsOnFloor(sofa({ catalogId: 'ceiling_light' }))).toBe(false);
    expect(standsOnFloor(sofa({ elevation: 120 }))).toBe(false);
    const near = (item: FurnitureItem) => snapStairFlush(stair('s'), { x: 250, y: 195 }, stairSnapFaces({ walls: [], columns: [], furniture: [item] }));
    expect(near(sofa({})).position).toEqual({ x: 250, y: 190 });
    expect(near(sofa({ catalogId: 'rug' })).faces).toEqual([]);
    expect(near(sofa({ elevation: 120 })).faces).toEqual([]);
  });

  it('ignores what the caller leaves out: a hidden layer is passed as an empty list', () => {
    expect(stairSnapFaces({ walls: [], columns: [], furniture: [] })).toEqual([]);
  });
});
