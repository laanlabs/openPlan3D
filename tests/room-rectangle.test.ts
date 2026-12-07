import { describe, expect, it } from 'vitest';
import type { Point, Wall } from '$lib/models/types';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { ROOM_RESIZE_ERRORS, outlineCorners, planRoomResize, planStatedRoomResize, roomRectangle, roomStatedSize, type RoomAnchor, type RoomAxis } from '$lib/utils/roomRectangle';
import { wallEditingMessage } from '$lib/i18n/wallEditingMessages';
import { rectangleWalls } from './fixtures/project';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 15): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' });
const turn = (p: Point, degrees: number): Point => {
  const a = degrees * Math.PI / 180;
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
};
const turned = (walls: Wall[], degrees: number) => walls.map(w => ({ ...w, start: turn(w.start, degrees), end: turn(w.end, degrees) }));
const faces = (walls: Wall[]) => resolveRoomGeometry({ walls, rooms: [] });
/** The outline of the detected room that contains `inside`. */
function outline(walls: Wall[], inside: Point): Point[] {
  const hit = faces(walls).filter(({ polygon }) => {
    let within = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i], b = polygon[j];
      if ((a.y > inside.y) !== (b.y > inside.y) && inside.x < a.x + (inside.y - a.y) * (b.x - a.x) / (b.y - a.y)) within = !within;
    }
    return within;
  });
  expect(hit).toHaveLength(1);
  return hit[0].polygon;
}
const apply = (walls: Wall[], changes: Map<string, Partial<Wall>>) => walls.map(w => ({ ...w, ...changes.get(w.id) }));
const resize = (walls: Wall[], inside: Point, axis: RoomAxis, size: number, anchor?: RoomAnchor) =>
  apply(walls, planRoomResize(walls, outline(walls, inside), axis, size, anchor));
const ends = (walls: Wall[], id: string) => { const w = walls.find(w => w.id === id)!; return [w.start.x, w.start.y, w.end.x, w.end.y]; };
const size = (walls: Wall[], inside: Point) => { const r = roomRectangle(outline(walls, inside))!; return [r.width, r.depth].map(n => Math.round(n * 1000) / 1000); };

describe('roomRectangle', () => {
  it('reads an axis-aligned room: width runs east, depth south', () => {
    const rect = roomRectangle(outline(rectangleWalls(), { x: 200, y: 150 }))!;
    expect(rect).toMatchObject({ width: 400, depth: 300, minU: 0, maxU: 400, minV: 0, maxV: 300 });
    expect(rect.u).toEqual({ x: 1, y: 0 });
    expect(rect.v.y).toBe(1);
  });

  it.each([0, 1, 2, 3])('does not depend on which corner the outline starts at (%i)', shift => {
    const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
    for (const ring of [corners, [...corners].reverse()]) {
      expect(roomRectangle([...ring.slice(shift), ...ring.slice(0, shift)])).toMatchObject({ width: 400, depth: 300, minU: 0, minV: 0 });
    }
  });

  it.each([[30, 400, 300], [-20, 400, 300], [60, 300, 400], [100, 300, 400], [200, 400, 300]])('reads a room turned %i°', (degrees, width, depth) => {
    const walls = turned(rectangleWalls(), degrees);
    const rect = roomRectangle(outline(walls, turn({ x: 200, y: 150 }, degrees)))!;
    expect(rect.width).toBeCloseTo(width, 6);
    expect(rect.depth).toBeCloseTo(depth, 6);
    // The width axis is the side direction within 45° of east.
    expect(rect.u.x).toBeGreaterThan(Math.SQRT1_2 - 1e-9);
  });

  it('refuses other shapes', () => {
    const l = [[0, 0], [400, 0], [400, 150], [200, 150], [200, 300], [0, 300]].map(([x, y]) => ({ x, y }));
    expect(roomRectangle(l)).toBeNull();
    expect(roomRectangle([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 0, y: 300 }])).toBeNull();
    // A trapezium, a parallelogram, and a corner 2° off square.
    expect(roomRectangle([[0, 0], [400, 0], [350, 300], [50, 300]].map(([x, y]) => ({ x, y })))).toBeNull();
    expect(roomRectangle([[0, 0], [400, 0], [450, 300], [50, 300]].map(([x, y]) => ({ x, y })))).toBeNull();
    expect(roomRectangle([[0, 0], [400, 0], [400, 300], [300 * Math.tan(2 * Math.PI / 180), 300]].map(([x, y]) => ({ x, y })))).toBeNull();
    expect(roomRectangle([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: NaN }, { x: 0, y: 300 }])).toBeNull();
  });

  it('accepts a corner within the tolerance', () => {
    expect(roomRectangle([[0, 0], [400, 0], [400, 300], [2, 300]].map(([x, y]) => ({ x, y })))).not.toBeNull();
  });

  it('ignores T junctions and walls in line along a side', () => {
    // The right side is two walls in line; a neighbour's wall ends on the top wall and another on the lower right wall.
    const walls = [wall('top', 0, 0, 400, 0), wall('r1', 400, 0, 400, 120), wall('r2', 400, 120, 400, 300), wall('bottom', 400, 300, 0, 300), wall('left', 0, 300, 0, 0),
      wall('t1', 150, 0, 150, -200), wall('t2', 400, 200, 600, 200)];
    const polygon = outline(walls, { x: 200, y: 150 });
    expect(polygon.length).toBeGreaterThan(4);
    expect(outlineCorners(polygon)).toHaveLength(4);
    expect(roomRectangle(polygon)).toMatchObject({ width: 400, depth: 300 });
  });

  it('does not take a curved room for a rectangle', () => {
    const walls = rectangleWalls();
    walls[1] = { ...walls[1], curvePoint: { x: 480, y: 150 } };
    for (const face of faces(walls)) expect(roomRectangle(face.polygon)).toBeNull();
  });
});

describe('planRoomResize, centre lines', () => {
  const inside = { x: 200, y: 150 };

  it('moves the right side for width and the bottom side for depth', () => {
    const wider = resize(rectangleWalls(), inside, 'width', 420);
    expect(ends(wider, 'a-0')).toEqual([0, 0, 420, 0]);
    expect(ends(wider, 'a-1')).toEqual([420, 0, 420, 300]);
    expect(ends(wider, 'a-2')).toEqual([420, 300, 0, 300]);
    expect(ends(wider, 'a-3')).toEqual([0, 300, 0, 0]);
    const deeper = resize(wider, inside, 'depth', 310);
    expect(ends(deeper, 'a-0')).toEqual([0, 0, 420, 0]);
    expect(ends(deeper, 'a-1')).toEqual([420, 0, 420, 310]);
    expect(ends(deeper, 'a-2')).toEqual([420, 310, 0, 310]);
    expect(ends(deeper, 'a-3')).toEqual([0, 310, 0, 0]);
  });

  it('keeps the chosen corner fixed', () => {
    const walls = resize(resize(rectangleWalls(), inside, 'width', 250, 'bottom-right'), { x: 300, y: 150 }, 'depth', 200, 'bottom-right');
    expect(ends(walls, 'a-0')).toEqual([150, 100, 400, 100]);
    expect(ends(walls, 'a-1')).toEqual([400, 100, 400, 300]);
    expect(ends(walls, 'a-2')).toEqual([400, 300, 150, 300]);
    expect(ends(walls, 'a-3')).toEqual([150, 300, 150, 100]);
    const mixed = resize(rectangleWalls(), inside, 'depth', 200, 'bottom-left');
    expect(ends(mixed, 'a-0')).toEqual([0, 100, 400, 100]);
    expect(ends(resize(rectangleWalls(), inside, 'width', 200, 'top-right'), 'a-3')).toEqual([200, 300, 200, 0]);
  });

  it('changes nothing for the size the room already has', () => {
    expect(planRoomResize(rectangleWalls(), outline(rectangleWalls(), inside), 'width', 400).size).toBe(0);
  });

  it('resizes a turned room along its own axes', () => {
    const walls = turned(rectangleWalls(), 30), centre = turn(inside, 30);
    const next = resize(walls, centre, 'width', 500);
    expect(size(next, centre)).toEqual([500, 300]);
    // The left wall (a-3) has not moved; the right wall moved 100 cm along the room's width axis.
    expect(next.find(w => w.id === 'a-3')).toEqual(walls.find(w => w.id === 'a-3'));
    const moved = next.find(w => w.id === 'a-1')!, was = walls.find(w => w.id === 'a-1')!;
    expect(moved.start.x - was.start.x).toBeCloseTo(100 * Math.cos(Math.PI / 6), 6);
    expect(moved.start.y - was.start.y).toBeCloseTo(100 * Math.sin(Math.PI / 6), 6);
    expect(size(resize(next, centre, 'depth', 120, 'bottom-left'), turn({ x: 200, y: 250 }, 30))).toEqual([500, 120]);
  });

  it('moves a partition shared with the room next door, along walls that run past it', () => {
    // One long top and bottom wall; the partition ends on both.
    const walls = [wall('top', 0, 0, 800, 0), wall('right', 800, 0, 800, 300), wall('bottom', 800, 300, 0, 300), wall('left', 0, 300, 0, 0), wall('partition', 400, 0, 400, 300)];
    const next = resize(walls, inside, 'width', 500);
    expect(ends(next, 'partition')).toEqual([500, 0, 500, 300]);
    for (const id of ['top', 'right', 'bottom', 'left']) expect(ends(next, id)).toEqual(ends(walls, id));
    expect(size(next, { x: 650, y: 150 })).toEqual([300, 300]);
  });

  it('stretches this room\'s walls and shrinks the neighbour\'s when each room has its own', () => {
    const walls = [...rectangleWalls(), wall('b-top', 400, 0, 800, 0), wall('b-right', 800, 0, 800, 300), wall('b-bottom', 800, 300, 400, 300)];
    const next = resize(walls, inside, 'width', 500);
    expect(ends(next, 'a-0')).toEqual([0, 0, 500, 0]);
    expect(ends(next, 'a-1')).toEqual([500, 0, 500, 300]);
    expect(ends(next, 'b-top')).toEqual([500, 0, 800, 0]);
    expect(ends(next, 'b-bottom')).toEqual([800, 300, 500, 300]);
    expect(size(next, { x: 650, y: 150 })).toEqual([300, 300]);
    // Resizing the neighbour from its far corner moves the same wall back.
    expect(ends(resize(next, { x: 650, y: 150 }, 'width', 400, 'top-right'), 'a-1')).toEqual([400, 0, 400, 300]);
  });

  it('keeps a wall that ends on the moved wall attached', () => {
    const walls = [...rectangleWalls(), wall('t', 400, 150, 600, 150), wall('slanted', 700, 0, 400, 220)];
    const next = resize(walls, inside, 'width', 450);
    expect(ends(next, 't')).toEqual([450, 150, 600, 150]);
    expect(ends(next, 'slanted')).toEqual([700, 0, 450, 220]);
  });

  it('moves every wall in line along the side', () => {
    const walls = [wall('top', 0, 0, 400, 0), wall('r1', 400, 0, 400, 120), wall('r2', 400, 120, 400, 300), wall('bottom', 400, 300, 0, 300), wall('left', 0, 300, 0, 0), wall('t', 400, 120, 600, 120)];
    const next = resize(walls, inside, 'width', 300);
    expect(ends(next, 'r1')).toEqual([300, 0, 300, 120]);
    expect(ends(next, 'r2')).toEqual([300, 120, 300, 300]);
    expect(ends(next, 't')).toEqual([300, 120, 600, 120]);
    expect(size(next, { x: 150, y: 150 })).toEqual([300, 300]);
  });

  describe('a room above another, each with its own right wall', () => {
    const walls = [wall('top', 0, 0, 400, 0), wall('rA', 400, 0, 400, 300), wall('p', 400, 300, 0, 300), wall('lA', 0, 300, 0, 0),
      wall('rB', 400, 300, 400, 600), wall('bB', 400, 600, 0, 600), wall('lB', 0, 600, 0, 300)];
    const below = { x: 200, y: 450 };

    it('widening the upper room leaves the lower one square', () => {
      const next = resize(walls, inside, 'width', 500);
      expect(ends(next, 'rA')).toEqual([500, 0, 500, 300]);
      expect(ends(next, 'p')).toEqual([500, 300, 0, 300]);
      expect(ends(next, 'rB')).toEqual(ends(walls, 'rB'));
      expect(size(next, inside)).toEqual([500, 300]);
      expect(size(next, below)).toEqual([400, 300]);
    });

    it('narrowing the upper room leaves the lower one closed', () => {
      const next = resize(walls, inside, 'width', 300);
      expect(ends(next, 'rA')).toEqual([300, 0, 300, 300]);
      expect(ends(next, 'top')).toEqual([0, 0, 300, 0]);
      // The wall between the rooms still reaches the lower room's corner.
      expect(ends(next, 'p')).toEqual(ends(walls, 'p'));
      expect(size(next, { x: 150, y: 150 })).toEqual([300, 300]);
      expect(size(next, below)).toEqual([400, 300]);
    });

    it('changing the depth moves the wall between them', () => {
      const next = resize(walls, inside, 'depth', 350);
      expect(ends(next, 'p')).toEqual([400, 350, 0, 350]);
      expect(ends(next, 'rA')).toEqual([400, 0, 400, 350]);
      expect(ends(next, 'rB')).toEqual([400, 350, 400, 600]);
      expect(size(next, inside)).toEqual([400, 350]);
      expect(size(next, { x: 200, y: 500 })).toEqual([400, 250]);
    });
  });

  it('refuses impossible sizes and changes nothing', () => {
    const walls = rectangleWalls(), polygon = outline(walls, inside);
    for (const bad of [0, 0.5, -20, NaN, Infinity]) expect(() => planRoomResize(walls, polygon, 'width', bad)).toThrow(ROOM_RESIZE_ERRORS.minimum);
    const l = [[0, 0], [400, 0], [400, 150], [200, 150], [200, 300], [0, 300]].map(([x, y]) => ({ x, y }));
    expect(() => planRoomResize(walls, l, 'width', 500)).toThrow(ROOM_RESIZE_ERRORS.notRectangle);
    // The neighbour is 100 cm wide: taking all of it would collapse its walls.
    const pair = [...rectangleWalls(), wall('b-top', 400, 0, 500, 0), wall('b-right', 500, 0, 500, 300), wall('b-bottom', 500, 300, 400, 300)];
    expect(() => planRoomResize(pair, outline(pair, inside), 'width', 500)).toThrow(ROOM_RESIZE_ERRORS.collapse);
    // A partition pushed past the end of the walls it runs along would leave the room open.
    const run = [wall('top', 0, 0, 800, 0), wall('right', 800, 0, 800, 300), wall('bottom', 800, 300, 0, 300), wall('left', 0, 300, 0, 0), wall('partition', 400, 0, 400, 300)];
    expect(() => planRoomResize(run, outline(run, inside), 'width', 900)).toThrow(ROOM_RESIZE_ERRORS.broken);
    // An outline that no wall lies along.
    expect(() => planRoomResize([], polygon, 'width', 500)).toThrow(ROOM_RESIZE_ERRORS.noWall);
  });

  it('does not move or stretch a locked wall', () => {
    const lock = (id: string) => rectangleWalls().map(w => w.id === id ? { ...w, locked: true } as Wall : w);
    for (const id of ['a-0', 'a-1', 'a-2']) expect(() => planRoomResize(lock(id), outline(lock(id), inside), 'width', 500)).toThrow(ROOM_RESIZE_ERRORS.locked);
    // The left wall stays where it is, so locking it is no obstacle; moving it is.
    expect(planRoomResize(lock('a-3'), outline(lock('a-3'), inside), 'width', 500).size).toBe(3);
    expect(() => planRoomResize(lock('a-3'), outline(lock('a-3'), inside), 'width', 500, 'top-right')).toThrow(ROOM_RESIZE_ERRORS.locked);
  });

  it('has a translated message for every refusal', () => {
    for (const message of Object.values(ROOM_RESIZE_ERRORS)) {
      expect(wallEditingMessage(message, 'de')).not.toBe(message);
    }
  });
});

describe('stated size and resize, edge to edge', () => {
  const inside = { x: 200, y: 150 };

  it('states the clear size between wall faces, and the centre-line size otherwise', () => {
    const walls = rectangleWalls(), rect = roomRectangle(outline(walls, inside))!;
    expect(roomStatedSize(rect, walls, 'centerline')).toEqual({ width: 400, depth: 300, clear: false });
    expect(roomStatedSize(rect, walls, undefined)).toEqual({ width: 400, depth: 300, clear: false });
    expect(roomStatedSize(rect, walls, 'edge')).toEqual({ width: 385, depth: 285, clear: true });
    // Walls of different thickness: 10 cm on the left, 30 cm on the right.
    const uneven = walls.map(w => w.id === 'a-3' ? { ...w, thickness: 10 } : w.id === 'a-1' ? { ...w, thickness: 30 } : w);
    expect(roomStatedSize(rect, uneven, 'edge')).toEqual({ width: 380, depth: 285, clear: true });
  });

  it('states a turned room\'s clear size along its own axes', () => {
    const walls = turned(rectangleWalls(), 30), stated = roomStatedSize(roomRectangle(outline(walls, turn(inside, 30)))!, walls, 'edge');
    expect(stated.width).toBeCloseTo(385, 6);
    expect(stated.depth).toBeCloseTo(285, 6);
  });

  it('falls back to centre lines when the interior cannot be worked out', () => {
    const walls = rectangleWalls().map(w => ({ ...w, thickness: 0 }));
    expect(roomStatedSize(roomRectangle(outline(walls, inside))!, walls, 'edge')).toEqual({ width: 400, depth: 300, clear: false });
  });

  it('resizes to the typed clear size', () => {
    const walls = rectangleWalls();
    const next = apply(walls, planStatedRoomResize(walls, outline(walls, inside), 'width', 420, 'top-left', 'edge'));
    expect(ends(next, 'a-1')).toEqual([435, 0, 435, 300]);
    expect(roomStatedSize(roomRectangle(outline(next, inside))!, next, 'edge')).toEqual({ width: 420, depth: 285, clear: true });
    const deeper = apply(next, planStatedRoomResize(next, outline(next, inside), 'depth', 310, 'bottom-right', 'edge'));
    expect(ends(deeper, 'a-0')).toEqual([0, -25, 435, -25]);
    expect(roomStatedSize(roomRectangle(outline(deeper, inside))!, deeper, 'edge')).toEqual({ width: 420, depth: 310, clear: true });
  });

  it('means centre lines in Centerline mode', () => {
    const walls = rectangleWalls();
    expect(ends(apply(walls, planStatedRoomResize(walls, outline(walls, inside), 'width', 420, 'top-left', 'centerline')), 'a-1')).toEqual([420, 0, 420, 300]);
  });

  it('accounts for uneven wall thickness and refuses a size below 1 cm', () => {
    const walls = rectangleWalls().map(w => w.id === 'a-1' ? { ...w, thickness: 30 } : w);
    const next = apply(walls, planStatedRoomResize(walls, outline(walls, inside), 'width', 200, 'top-left', 'edge'));
    expect(ends(next, 'a-1')).toEqual([222.5, 0, 222.5, 300]);
    expect(() => planStatedRoomResize(walls, outline(walls, inside), 'width', 0.2, 'top-left', 'edge')).toThrow(ROOM_RESIZE_ERRORS.minimum);
  });
});
