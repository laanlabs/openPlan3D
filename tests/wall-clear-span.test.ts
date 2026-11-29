import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { loadProject, activeFloor, resizeWallLength, undo } from '$lib/stores/project';
import { drawnWallEnd, drawnWallStatedLength, measuresClearSpan, planStatedWallResize, wallStatedLength, wallStatedSpan } from '$lib/utils/wallClearSpan';
import { wallDimensionLabel } from '$lib/utils/wallDimensionLabel';
import { planWallResize, wallLength } from '$lib/utils/wallEditing';
import { rectangleWalls, roomProject } from './fixtures/project';
import type { Wall } from '$lib/models/types';

// Issue #121: in Edge to edge mode the dimension line showed a wall's clear span while the Length
// field and the readout while drawing showed its centreline length.

const applied = (walls: Wall[], changes: Map<string, Partial<Wall>>) => walls.map(w => ({ ...w, ...changes.get(w.id) }));

describe('the length stated for a wall', () => {
  it('is the number on the dimension line in both modes', () => {
    const walls = rectangleWalls();
    for (const mode of ['centerline', 'edge'] as const) {
      for (const wall of walls) expect(Math.round(wallStatedLength(wall, walls, mode))).toBe(wallDimensionLabel(wall, walls, mode).length);
    }
    expect(walls.map(w => wallStatedLength(w, walls, 'centerline'))).toEqual([400, 300, 400, 300]);
    expect(walls.map(w => wallStatedLength(w, walls, 'edge'))).toEqual([385, 285, 385, 285]);
  });

  it('insets only the ends that meet another wall, by half of that wall\'s thickness', () => {
    const [first, second] = rectangleWalls();
    const thick = { ...second, thickness: 30 };
    expect(wallStatedLength(first, [first], 'edge')).toBe(400);
    expect(wallStatedLength(first, [first, thick], 'edge')).toBe(385);
    expect(wallStatedSpan(first, [first, thick], 'edge')).toEqual({ from: 0, to: 385, length: 385 });
    expect(wallStatedSpan(first, [first, thick], 'centerline')).toEqual({ from: 0, to: 400, length: 400 });
  });

  it('keeps the centreline length of a curved wall, as its dimension line does', () => {
    const walls = rectangleWalls();
    walls[0] = { ...walls[0], curvePoint: { x: 200, y: -80 } };
    expect(measuresClearSpan(walls[0], 'edge')).toBe(false);
    expect(wallStatedLength(walls[0], walls, 'edge')).toBe(wallLength(walls[0]));
    expect(measuresClearSpan(walls[1], 'edge')).toBe(true);
    expect(measuresClearSpan(walls[1], 'centerline')).toBe(false);
  });

  it('follows the dimension line at a T-junction, which measures to the centre line of the wall met mid-span', () => {
    const walls = rectangleWalls();
    const partition: Wall = { id: 'partition', start: { x: 200, y: 0 }, end: { x: 200, y: 300 }, thickness: 10, height: 250, color: '' };
    const all = [...walls, partition];
    expect(wallStatedLength(partition, all, 'edge')).toBe(300);
    expect(wallDimensionLabel(partition, all, 'edge').length).toBe(300);
    // The walls it tees into keep their own spans.
    expect(wallStatedLength(walls[0], all, 'edge')).toBe(385);
  });

  it('never goes below zero for a stub between two thick walls', () => {
    const stub: Wall = { id: 'stub', start: { x: 0, y: 0 }, end: { x: 10, y: 0 }, thickness: 15, height: 250, color: '' };
    const sides: Wall[] = [0, 10].map(x => ({ ...stub, id: `side-${x}`, start: { x, y: 0 }, end: { x, y: 300 }, thickness: 30 }));
    expect(wallStatedLength(stub, [stub, ...sides], 'edge')).toBe(0);
    expect(wallStatedSpan(stub, [stub, ...sides], 'edge')).toEqual({ from: 5, to: 5, length: 0 });
  });
});

describe('resizing a wall to a stated length', () => {
  it('plans the same resize as before in centreline mode', () => {
    const walls = rectangleWalls();
    expect(planStatedWallResize(walls, 'a-0', 500)).toEqual(planWallResize(walls, 'a-0', 500));
    expect(planStatedWallResize(walls, 'a-0', 500, 'end', 'centerline')).toEqual(planWallResize(walls, 'a-0', 500, 'end'));
  });

  it('makes the clear span the typed value in edge mode, moving the joined corner with it', () => {
    const walls = rectangleWalls();
    for (const fixed of ['start', 'end'] as const) {
      const changes = planStatedWallResize(walls, 'a-0', 400, fixed, 'edge'), after = applied(walls, changes);
      expect(wallStatedLength(after[0], after, 'edge')).toBeCloseTo(400, 9);
      expect(wallLength(after[0])).toBeCloseTo(415, 9);
      expect(fixed === 'start' ? after[1].start : after[3].end).toEqual(fixed === 'start' ? after[0].end : after[0].start);
    }
  });

  it('adds only the insets the wall has: a free end adds nothing', () => {
    const [first, second] = rectangleWalls();
    const after = applied([first, second], planStatedWallResize([first, second], first.id, 300, 'start', 'edge'));
    expect(wallLength(after[0])).toBeCloseTo(307.5, 9);
    expect(wallStatedLength(after[0], after, 'edge')).toBeCloseTo(300, 9);
  });

  it('changes nothing when the typed value is already the clear span', () => {
    const walls = rectangleWalls();
    expect(planStatedWallResize(walls, 'a-0', 385, 'start', 'edge').size).toBe(0);
  });

  it('resizes a curved wall by its centreline in edge mode', () => {
    const walls = rectangleWalls();
    walls[0] = { ...walls[0], curvePoint: { x: 200, y: -80 } };
    const length = wallLength(walls[0]) * 1.25;
    expect(planStatedWallResize(walls, 'a-0', length, 'start', 'edge')).toEqual(planWallResize(walls, 'a-0', length));
  });

  it('rejects the same lengths as before', () => {
    const walls = rectangleWalls();
    for (const length of [0, 0.5, -3, NaN, Infinity]) expect(() => planStatedWallResize(walls, 'a-0', length, 'start', 'edge')).toThrow();
    expect(() => planStatedWallResize(walls, 'missing', 100, 'start', 'edge')).toThrow();
  });

  it('follows the insets when the moved corner changes which walls abut', () => {
    // The joined wall starts as a near-straight continuation (no inset) and the resize bends it into a corner.
    const base = { thickness: 20, height: 250, color: '' };
    const wall: Wall = { ...base, id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 } };
    const joined: Wall = { ...base, id: 'j', start: { x: 400, y: 0 }, end: { x: 430, y: 2 } };
    const walls = [wall, joined];
    expect(wallStatedLength(wall, walls, 'edge')).toBe(400);
    const after = applied(walls, planStatedWallResize(walls, 'w', 425, 'start', 'edge'));
    expect(wallLength(after[0])).toBeCloseTo(435, 9);
    expect(wallStatedLength(after[0], after, 'edge')).toBeCloseTo(425, 9);
  });
});

describe('the Length field\'s resize in the store', () => {
  beforeEach(() => loadProject(roomProject()));
  const walls = () => get(activeFloor)!.walls;

  it('keeps setting the centreline length by default', () => {
    expect(resizeWallLength('a-0', 500)).toBeNull();
    expect(wallLength(walls()[0])).toBeCloseTo(500, 9);
  });

  it('sets the clear span in edge mode, as one undo step', () => {
    const before = structuredClone(walls());
    expect(resizeWallLength('a-0', 500, 'start', (walls, id, length, fixed) => planStatedWallResize(walls, id, length, fixed, 'edge'))).toBeNull();
    expect(wallStatedLength(walls()[0], walls(), 'edge')).toBeCloseTo(500, 9);
    expect(walls()[0].end.x).toBeCloseTo(515, 9);
    expect(walls()[1].start).toEqual(walls()[0].end);
    undo();
    expect(walls()).toEqual(before);
  });
});

describe('the readout while drawing a wall', () => {
  const walls = rectangleWalls().slice(0, 2); // an L: (0,0)→(400,0)→(400,300)
  const freeStart = { x: 900, y: 900 }, corner = { x: 400, y: 300 };

  it('is the pointer distance in centreline mode', () => {
    expect(drawnWallStatedLength(corner, { x: 100, y: 300 }, walls, 'centerline')).toBe(300);
    expect(drawnWallEnd(corner, { x: 0, y: 300 }, 250, walls, 'centerline')).toEqual({ x: 150, y: 300 });
  });

  it('is what the dimension line will state once the wall is placed', () => {
    const end = { x: 100, y: 300 };
    const placed: Wall = { id: 'new', start: corner, end, thickness: 15, height: 280, color: '' };
    expect(drawnWallStatedLength(corner, end, walls, 'edge')).toBe(292.5);
    expect(drawnWallStatedLength(corner, end, walls, 'edge')).toBe(wallStatedLength(placed, [...walls, placed], 'edge'));
    // Nothing nearby: the whole centreline.
    expect(drawnWallStatedLength(freeStart, { x: 900, y: 500 }, walls, 'edge')).toBe(400);
    // Continuing a wall in a straight line is not a corner.
    expect(drawnWallStatedLength(corner, { x: 400, y: 500 }, walls, 'edge')).toBe(200);
    // Ending on an existing corner counts the wall it snaps to.
    expect(drawnWallStatedLength({ x: 0, y: 300 }, { x: 0, y: 0 }, walls, 'edge')).toBe(292.5);
  });

  it('places a typed length as that clear span', () => {
    const end = drawnWallEnd(corner, { x: 0, y: 300 }, 250, walls, 'edge');
    expect(end).toEqual({ x: 142.5, y: 300 });
    expect(drawnWallStatedLength(corner, end, walls, 'edge')).toBe(250);
    // A free-standing wall has no faces to measure between.
    expect(drawnWallEnd(freeStart, { x: 900, y: 0 }, 250, walls, 'edge')).toEqual({ x: 900, y: 650 });
    // No direction yet: stay at the pointer, as before.
    expect(drawnWallEnd(corner, corner, 250, walls, 'edge')).toBe(corner);
  });

  it('keeps a typed length that lands on a corner joined to it', () => {
    // From (0,300) up towards (0,0): 292.5 clear plus the corner's 7.5 cm reaches the corner itself.
    const end = drawnWallEnd({ x: 0, y: 300 }, { x: 0, y: 0 }, 292.5, walls, 'edge');
    expect(end).toEqual({ x: 0, y: 0 });
    expect(drawnWallStatedLength({ x: 0, y: 300 }, end, walls, 'edge')).toBe(292.5);
  });
});
