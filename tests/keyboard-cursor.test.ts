import { describe, expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { cursorKeyOf, cursorStep, headingPoint, isInView, keepInView, lengthAlongWall, nearestWallSpot, positionText, screenPoint, stepAlongWalls, stepCursor, wallPoint } from '$lib/utils/keyboardCursor';
import { rectangleWalls } from './fixtures/project';

// Upstream issue #174, point 5: drawing and placing without a mouse.

const key = (name: string, modifiers: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
  ({ key: name, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...modifiers });
const grid = { enabled: true, snapToGrid: true, gridSize: 25 };

describe('which keys move the cursor and how far', () => {
  it('takes the arrows, with Shift for large and Alt for fine steps, and leaves Ctrl and Cmd alone', () => {
    expect(cursorKeyOf(key('ArrowLeft'))).toEqual({ key: 'ArrowLeft', modifier: 'none' });
    expect(cursorKeyOf(key('ArrowUp', { shiftKey: true }))).toEqual({ key: 'ArrowUp', modifier: 'large' });
    expect(cursorKeyOf(key('ArrowDown', { altKey: true }))).toEqual({ key: 'ArrowDown', modifier: 'fine' });
    expect(cursorKeyOf(key('ArrowRight', { ctrlKey: true }))).toBeNull();
    expect(cursorKeyOf(key('ArrowRight', { metaKey: true }))).toBeNull();
    expect(cursorKeyOf(key('Enter'))).toBeNull();
  });

  it('steps by the grid size, by 10 cm with the grid step or snapping off', () => {
    expect(cursorStep(grid, 'none', 'metric')).toEqual({ step: 25, exact: false });
    expect(cursorStep({ ...grid, gridSize: 50 }, 'none', 'metric').step).toBe(50);
    expect(cursorStep({ ...grid, snapToGrid: false }, 'none', 'metric').step).toBe(10);
    expect(cursorStep({ ...grid, enabled: false }, 'none', 'metric').step).toBe(10);
  });

  it('takes 1 m with Shift, in whole grid steps so the cursor stays on the grid', () => {
    expect(cursorStep(grid, 'large', 'metric').step).toBe(100);
    expect(cursorStep({ ...grid, gridSize: 30 }, 'large', 'metric').step).toBe(90);
    expect(cursorStep({ ...grid, gridSize: 250 }, 'large', 'metric').step).toBe(250);
    expect(cursorStep({ ...grid, enabled: false }, 'large', 'imperial').step).toBe(100);
  });

  it('takes an exact 1 cm with Alt, half an inch in feet and inches', () => {
    expect(cursorStep(grid, 'fine', 'metric')).toEqual({ step: 1, exact: true });
    expect(cursorStep(grid, 'fine', 'imperial')).toEqual({ step: 1.27, exact: true });
  });
});

describe('stepping', () => {
  const step = { step: 25, exact: false };
  it('moves one step along the key, up being toward the top of the screen', () => {
    expect(stepCursor({ x: 100, y: 50 }, 'ArrowRight', step)).toEqual({ x: 125, y: 50 });
    expect(stepCursor({ x: 100, y: 50 }, 'ArrowLeft', step)).toEqual({ x: 75, y: 50 });
    expect(stepCursor({ x: 100, y: 50 }, 'ArrowUp', step)).toEqual({ x: 100, y: 25 });
    expect(stepCursor({ x: 100, y: 50 }, 'ArrowDown', step)).toEqual({ x: 100, y: 75 });
  });

  it('lands on the grid from a place between grid lines, and leaves the other axis alone', () => {
    expect(stepCursor({ x: 107, y: 33 }, 'ArrowRight', step)).toEqual({ x: 125, y: 33 });
    expect(stepCursor({ x: 107, y: 33 }, 'ArrowLeft', step)).toEqual({ x: 100, y: 33 });
    expect(stepCursor({ x: -7, y: 33 }, 'ArrowLeft', step)).toEqual({ x: -25, y: 33 });
    expect(stepCursor({ x: -7, y: 33 }, 'ArrowRight', step)).toEqual({ x: 0, y: 33 });
    expect(Object.is(stepCursor({ x: -25, y: 0 }, 'ArrowRight', step).x, 0)).toBe(true);
  });

  it('is not thrown off by rounding in a position that is on the grid', () => {
    expect(stepCursor({ x: 0.1 + 0.2, y: 0 }, 'ArrowRight', { step: 0.1, exact: false }).x).toBeCloseTo(0.4, 9);
    expect(stepCursor({ x: 75.00000001, y: 0 }, 'ArrowLeft', step).x).toBe(50);
  });

  it('adds an exact step without rounding', () => {
    expect(stepCursor({ x: 107, y: 33 }, 'ArrowRight', { step: 1, exact: true })).toEqual({ x: 108, y: 33 });
    expect(stepCursor({ x: 107, y: 33 }, 'ArrowUp', { step: 1.27, exact: true }).y).toBeCloseTo(31.73, 9);
  });

  it('gives a typed wall the direction of the last arrow when the cursor has not left its start', () => {
    expect(headingPoint({ x: 50, y: 50 }, 'ArrowRight')).toEqual({ x: 150, y: 50 });
    expect(headingPoint({ x: 50, y: 50 }, 'ArrowUp')).toEqual({ x: 50, y: -50 });
  });
});

describe('keeping the cursor on screen', () => {
  const view = { camX: 0, camY: 0, zoom: 2, width: 800, height: 600 };
  const insets = { left: 56, top: 56, right: 32, bottom: 32 };
  it('leaves the view alone while the cursor is inside the margins', () => {
    expect(screenPoint({ x: 10, y: -20 }, view)).toEqual({ x: 420, y: 260 });
    expect(isInView({ x: 10, y: -20 }, view, insets)).toBe(true);
    expect(keepInView({ x: 10, y: -20 }, view, insets)).toEqual({ camX: 0, camY: 0 });
  });

  it('scrolls just far enough to bring it back to the margin', () => {
    const right = { x: 250, y: 0 }; // 900 px across an 800 px canvas
    expect(isInView(right, view, insets)).toBe(false);
    const camera = keepInView(right, view, insets);
    expect(camera).toEqual({ camX: 66, camY: 0 });
    expect(screenPoint(right, { ...view, ...camera }).x).toBe(800 - 32);
    const top = keepInView({ x: 0, y: -200 }, view, insets);
    expect(screenPoint({ x: 0, y: -200 }, { ...view, ...top }).y).toBe(56);
    expect(isInView({ x: 0, y: -200 }, { ...view, ...top }, insets)).toBe(true);
  });

  it('centres the cursor in a view too small for its margins', () => {
    const tiny = { ...view, width: 60, height: 60 };
    const camera = keepInView({ x: 100, y: 100 }, tiny, insets);
    const at = screenPoint({ x: 100, y: 100 }, { ...tiny, ...camera });
    expect(at.x).toBe((56 + 60 - 32) / 2);
  });
});

describe('doors and windows: travelling along walls', () => {
  // 400 x 300 room: a-0 top (left to right), a-1 right (down), a-2 bottom (right to left), a-3 left (up).
  const walls = rectangleWalls();
  const curved: Wall = { id: 'arc', start: { x: 0, y: 0 }, end: { x: 200, y: 0 }, curvePoint: { x: 100, y: 100 }, thickness: 15, height: 250, color: '#eeeeee' };

  it('starts on the place nearest to where the cursor stood, never closer to a wall end than a door may go', () => {
    const near = nearestWallSpot(walls, { x: 210, y: 20 })!;
    expect(near.wallId).toBe('a-0');
    expect(near.position).toBeCloseTo(0.525, 9);
    expect(nearestWallSpot(walls, { x: 390, y: 290 })).toEqual({ wallId: 'a-1', position: 0.9 });
    expect(nearestWallSpot([], { x: 0, y: 0 })).toBeNull();
  });

  it('slides along the wall with the arrows that run along it', () => {
    const along = stepAlongWalls(walls, { wallId: 'a-0', position: 0.5 }, 'ArrowRight', 25);
    expect(along).toEqual({ spot: { wallId: 'a-0', position: 0.5625 }, moved: 'along' });
    expect(wallPoint(walls[0], along.spot.position)).toEqual({ x: 225, y: 0 });
    // The bottom wall runs right to left: the Right arrow still moves right on screen.
    const bottom = stepAlongWalls(walls, { wallId: 'a-2', position: 0.5 }, 'ArrowRight', 25).spot;
    expect(wallPoint(walls[2], bottom.position).x).toBe(225);
  });

  it('crosses to the wall straight ahead with an arrow across the wall', () => {
    expect(stepAlongWalls(walls, { wallId: 'a-0', position: 0.5 }, 'ArrowDown', 25)).toEqual({ spot: { wallId: 'a-2', position: 0.5 }, moved: 'wall' });
    expect(stepAlongWalls(walls, { wallId: 'a-3', position: 0.5 }, 'ArrowRight', 25)).toEqual({ spot: { wallId: 'a-1', position: 0.5 }, moved: 'wall' });
  });

  it('prefers the wall the arrow points at to a nearer wall off to the side', () => {
    // From the far left of the top wall, Down reaches the bottom wall, not the left wall beside it.
    expect(stepAlongWalls(walls, { wallId: 'a-0', position: 0.1 }, 'ArrowDown', 25).spot).toEqual({ wallId: 'a-2', position: 0.9 });
  });

  it('turns the corner when the arrow runs past the last place on the wall', () => {
    const corner = stepAlongWalls(walls, { wallId: 'a-0', position: 0.9 }, 'ArrowRight', 25);
    expect(corner.moved).toBe('wall');
    expect(corner.spot.wallId).toBe('a-1');
    expect(corner.spot.position).toBeCloseTo(0.1, 9);
  });

  it('stays where it is when no wall lies that way, or its wall is gone', () => {
    expect(stepAlongWalls(walls, { wallId: 'a-0', position: 0.5 }, 'ArrowUp', 25)).toEqual({ spot: { wallId: 'a-0', position: 0.5 }, moved: 'none' });
    expect(stepAlongWalls(walls, { wallId: 'gone', position: 0.5 }, 'ArrowUp', 25).moved).toBe('none');
  });

  it('follows a curved wall and measures along it', () => {
    expect(wallPoint(curved, 0.5)).toEqual({ x: 100, y: 50 });
    const next = stepAlongWalls([curved], { wallId: 'arc', position: 0.5 }, 'ArrowRight', 10);
    expect(next.moved).toBe('along');
    expect(wallPoint(curved, next.spot.position).x).toBeGreaterThan(105);
    expect(lengthAlongWall(curved)).toBeGreaterThan(200);
    expect(lengthAlongWall(curved, 0.5)).toBeCloseTo(lengthAlongWall(curved) / 2, 1);
    expect(lengthAlongWall(walls[0], 0.25)).toBe(100);
  });
});

describe('saying where the cursor is', () => {
  it('uses the project units', () => {
    expect(positionText({ x: 325, y: 50 }, 'metric')).toBe('x 3.25 m, y 50 cm');
    expect(positionText({ x: -0.2, y: -250 }, 'metric')).toBe('x 0 cm, y -250 cm');
    expect(positionText({ x: 30.48, y: 76.2 }, 'imperial')).toBe('x 1\', y 2\'6"');
  });
});
