import { describe, expect, it } from 'vitest';
import type { Column, Floor, FurnitureItem, Stair, Wall } from '$lib/models/types';
import { snapStairFlush, stairDragTarget, stairSnapFaces } from '$lib/utils/stairSnap';

// Issue #183: a dragged stair sits flush against wall faces, columns and furniture, and slides into corners.
const stair = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 250, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight', ...extra });
const wall = (id: string, x0: number, y0: number, x1: number, y1: number, extra: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 20, height: 250, color: '#94a3b8', ...extra } as Wall);
// A room 5 m by 4 m on the centre lines: its inner faces are at 10 and 490, 10 and 390.
const room = [wall('n', 0, 0, 500, 0), wall('e', 500, 0, 500, 400), wall('s', 500, 400, 0, 400), wall('w', 0, 400, 0, 0)];
const floor = (extra: Partial<Floor> = {}) => ({ walls: room, columns: [] as Column[], furniture: [] as FurnitureItem[], stairs: [stair()], ...extra });
const snapTo = (s: Stair, x: number, y: number, f = floor()) => snapStairFlush(s, { x, y }, stairSnapFaces(f));
const round = (p: { x: number; y: number }) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 });

describe('surfaces a stair can stand against', () => {
  it('gives a straight wall its two faces and two ends, and a curved wall none', () => {
    const faces = stairSnapFaces({ walls: [room[0], wall('curve', 0, 100, 500, 100, { curvePoint: { x: 250, y: 150 } })], columns: [], furniture: [] });
    expect(faces).toHaveLength(4);
    expect(faces.map(f => [Math.round(f.nx), Math.round(f.ny)])).toEqual([[0, -1], [1, 0], [0, 1], [-1, 0]]);
    expect(round(faces[2].a)).toEqual({ x: 500, y: 10 });
    expect(round(faces[2].b)).toEqual({ x: 0, y: 10 });
  });

  it('adds the sides of columns (the square around a round one) and of furniture', () => {
    const faces = stairSnapFaces({ walls: [], columns: [{ id: 'c', position: { x: 100, y: 100 }, rotation: 45, shape: 'round', diameter: 40, height: 250, color: '#ccc' }],
      furniture: [{ id: 'f', catalogId: 'none', position: { x: 300, y: 300 }, rotation: 0, scale: { x: 2, y: 1, z: 1 }, width: 60, depth: 40 }] });
    expect(faces).toHaveLength(8);
    expect(round(faces[0].a)).toEqual({ x: 80, y: 80 }); // not turned with the round column
    expect(round(faces[5].a)).toEqual({ x: 360, y: 280 }); // the scaled width
  });
});

describe('flush to a wall', () => {
  it('brings the stair\'s edge onto a wall face within 12 cm, inside the room', () => {
    const snapped = snapTo(stair(), 68, 200);
    expect(snapped.position).toEqual({ x: 60, y: 200 });
    expect(snapped.faces).toHaveLength(1);
    expect(round(snapped.faces[0].a).x).toBe(10);
    expect(snapTo(stair(), 55, 200).position).toEqual({ x: 60, y: 200 }); // pushed 5 cm into the wall: back out
    expect(snapTo(stair(), 433, 200).position).toEqual({ x: 440, y: 200 });
  });

  it('works on the outside of the wall too', () => {
    expect(snapTo(stair(), -68, 200).position).toEqual({ x: -60, y: 200 });
    expect(snapTo(stair(), 250, 565).position).toEqual({ x: 250, y: 560 });
  });

  it('leaves the stair where it is beyond 12 cm, beside the wall\'s end, or at an angle to it', () => {
    expect(snapTo(stair(), 75, 200)).toEqual({ position: { x: 75, y: 200 }, faces: [] });
    expect(snapTo(stair(), 68, 700).faces).toEqual([]); // past the end of the west wall
    expect(snapTo(stair({ rotation: 20 }), 68, 200).faces).toEqual([]);
  });

  it('slides into a corner: flush with both walls', () => {
    const snapped = snapTo(stair(), 65, 165);
    expect(snapped.position).toEqual({ x: 60, y: 160 });
    expect(snapped.faces).toHaveLength(2);
    expect(snapTo(stair(), 436, 245).position).toEqual({ x: 440, y: 240 });
    // The second wall out of reach: one face only.
    expect(snapTo(stair(), 65, 190)).toMatchObject({ position: { x: 60, y: 190 } });
    expect(snapTo(stair(), 65, 190).faces).toHaveLength(1);
  });

  it('uses the turned stair\'s own edges', () => {
    expect(round(snapTo(stair({ rotation: 90 }), 165, 65).position)).toEqual({ x: 160, y: 60 });
    // A wall at 45° and a stair turned with it: the gap closes along the wall's normal.
    const diagonal = { walls: [wall('d', 0, 0, 400, 400)], columns: [], furniture: [], stairs: [] };
    const turned = stair({ rotation: -45 });
    const start = { x: 200 + 65 * Math.SQRT1_2, y: 200 - 65 * Math.SQRT1_2 }; // its long edge 5 cm from the face
    const snapped = snapStairFlush(turned, start, stairSnapFaces(diagonal));
    expect(snapped.faces).toHaveLength(1);
    expect(round(snapped.position)).toEqual(round({ x: 200 + 60 * Math.SQRT1_2, y: 200 - 60 * Math.SQRT1_2 }));
  });

  it('snaps the outline of other stair types: an L, a winder, a spiral in its square', () => {
    // The winder's outline reaches from -50 to 150 around its position.
    expect(snapTo(stair({ stairType: 'winder' }), 65, 200).position).toEqual({ x: 60, y: 200 });
    expect(snapTo(stair({ stairType: 'winder' }), 335, 200).position).toEqual({ x: 340, y: 200 });
    expect(snapTo(stair({ stairType: 'l-shaped', flipped: true }), 215, 200).position).toEqual({ x: 210, y: 200 });
    expect(snapTo(stair({ stairType: 'spiral' }), 65, 200).position).toEqual({ x: 60, y: 200 });
  });
});

describe('flush to columns and furniture', () => {
  it('stands against a square column and a piece of furniture', () => {
    const withColumn = floor({ walls: [], columns: [{ id: 'c', position: { x: 100, y: 200 }, rotation: 0, shape: 'square', diameter: 40, height: 250, color: '#ccc' }] });
    expect(snapTo(stair(), 175, 200, withColumn).position).toEqual({ x: 170, y: 200 });
    const withSofa = floor({ walls: [], furniture: [{ id: 'f', catalogId: 'none', position: { x: 250, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 200, depth: 80 }] });
    expect(snapTo(stair(), 250, 195, withSofa).position).toEqual({ x: 250, y: 190 });
  });
});

describe('where a dragged stair goes', () => {
  const grid = (value: number) => Math.round(value / 25) * 25;

  it('takes the grid position, then closes the gap to a near surface', () => {
    const target = stairDragTarget(floor(), 's', { x: 68, y: 207 }, grid, true, false);
    expect(target.position).toEqual({ x: 60, y: 200 }); // flush across the wall, on the grid along it
    expect(target.faces).toHaveLength(1);
    expect(stairDragTarget(floor(), 's', { x: 262, y: 207 }, grid, true, false)).toEqual({ position: { x: 250, y: 200 }, faces: [] });
  });

  it('only uses the grid with Snap to Walls off, and follows the pointer exactly with Alt', () => {
    expect(stairDragTarget(floor(), 's', { x: 68, y: 207 }, grid, false, false)).toEqual({ position: { x: 75, y: 200 }, faces: [] });
    expect(stairDragTarget(floor(), 's', { x: 68, y: 207 }, grid, true, true)).toEqual({ position: { x: 68, y: 207 }, faces: [] });
    expect(stairDragTarget(floor(), 'gone', { x: 68, y: 207 }, grid, true, false)).toEqual({ position: { x: 68, y: 207 }, faces: [] });
  });
});
