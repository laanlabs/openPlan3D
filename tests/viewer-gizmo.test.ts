// Pointer maths of the 3D gizmo: where a ray lands on the floor, how far it raised, how far it turned.
import { describe, expect, it } from 'vitest';
import type { FurnitureItem, Wall } from '$lib/models/types';
import { MAX_FURNITURE_ELEVATION, furnitureElevation, storedFurnitureElevation } from '$lib/utils/furnitureElevation';
import {
  arrowPlanAxis, draggedElevation, draggedRotation, furnitureDragTarget, planAngle, rayHeightAt, rayOnFloor, snapPlanPoint, unitsPerPixel,
  type PlanSnap, type RayLike,
} from '$lib/utils/viewerGizmo';
import { rectangleWalls } from './fixtures/project';

const item = (catalogId: string, x = 200, y = 150, updates: Partial<FurnitureItem> = {}): FurnitureItem => ({
  id: catalogId, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...updates,
});
/** A ray from `origin` through `through`. */
const ray = (origin: [number, number, number], through: [number, number, number]): RayLike => {
  const d = through.map((value, i) => value - origin[i]), length = Math.hypot(...d);
  return { origin: { x: origin[0], y: origin[1], z: origin[2] }, direction: { x: d[0] / length, y: d[1] / length, z: d[2] / length } };
};
const SNAP: PlanSnap = { enabled: true, snapToGrid: true, gridSize: 25, snapToWalls: true };

describe('dragging across the floor', () => {
  it('lands where the ray meets the floor, as a plan point (world z is plan y)', () => {
    const hit = rayOnFloor(ray([0, 500, 0], [300, 0, 400]), 0)!;
    expect(hit.x).toBeCloseTo(300); expect(hit.y).toBeCloseTo(400);
    // Straight down, the top-down view.
    expect(rayOnFloor(ray([120, 900, -40], [120, 0, -40]), 0)).toEqual({ x: 120, y: -40 });
  });

  it('uses the level it is given: the grab height of an item, or a stacked floor', () => {
    const hit = rayOnFloor(ray([0, 500, 0], [500, 0, 0]), 300)!;
    expect(hit.x).toBeCloseTo(200); expect(hit.y).toBeCloseTo(0);
  });

  it('has no landing point when the ray rises, runs level, or reaches the plane too far away', () => {
    expect(rayOnFloor(ray([0, 100, 0], [100, 200, 0]), 0)).toBeNull();
    expect(rayOnFloor(ray([0, 100, 0], [100, 100, 0]), 0)).toBeNull();
    // One centimetre of fall per metre: the floor is 100 m off, far beyond the 30 m this drag may reach.
    expect(rayOnFloor(ray([0, 100, 0], [100, 99, 0]), 0, 3000)).toBeNull();
    expect(rayOnFloor(ray([0, 100, 0], [100, 99, 0]), 0)).not.toBeNull();
  });
});

describe('raising and lowering', () => {
  it('reads the height under the pointer on the upright plane through the item, facing the viewer', () => {
    // Viewer 500 cm south of the item at eye height, looking at a point 150 cm up its axis.
    expect(rayHeightAt(ray([200, 160, 650], [200, 150, 150]), { x: 200, z: 150 })).toBeCloseTo(150);
    // A pointer off to the side still reads the height where its ray crosses that plane.
    expect(rayHeightAt(ray([200, 160, 650], [320, 40, 150]), { x: 200, z: 150 })).toBeCloseTo(40);
  });

  it('gives no height looking nearly straight down the axis, so the drag falls back to pixels', () => {
    expect(rayHeightAt(ray([200, 900, 151], [200, 0, 150]), { x: 200, z: 150 })).toBeNull();
    expect(rayHeightAt(ray([200, 900, 150], [200, 0, 150]), { x: 200, z: 150 })).toBeNull();
    // 60° above the horizon is still readable.
    expect(rayHeightAt(ray([200, 866, 650], [200, 0, 150]), { x: 200, z: 150 })).toBeCloseTo(0);
  });

  it('measures a pixel at the item\'s distance', () => {
    // A 90° field of view spans twice the distance; over 1000 px that is 2 cm per pixel at 10 m.
    expect(unitsPerPixel(1000, 90, 1000)).toBeCloseTo(2);
  });

  it('moves in whole centimetres and stays between the floor and the tallest allowed height', () => {
    expect(draggedElevation(0, 38.6)).toBe(39);
    expect(draggedElevation(40, -12.2)).toBe(28);
    expect(draggedElevation(40, -400)).toBe(0);
    expect(draggedElevation(9990, 500)).toBe(MAX_FURNITURE_ELEVATION);
    // An untouched handle leaves a fractional height as it is.
    expect(draggedElevation(120.5, 0)).toBe(120.5);
  });

  it('starts a wall or ceiling item from its catalog default, never from the floor', () => {
    const picture = item('wall_art'), light = item('ceiling_light');
    expect(picture.elevation).toBeUndefined();
    expect(draggedElevation(furnitureElevation(picture), 30)).toBe(150);
    expect(draggedElevation(furnitureElevation(picture), -20)).toBe(100);
    const hung = furnitureElevation(light);
    expect(hung).toBeGreaterThan(200);
    expect(draggedElevation(hung, -10)).toBe(Math.round(hung - 10));
  });

  it('pulls onto a magnet within reach, so the default can be found again and stored as "no height"', () => {
    const sconce = item('wall_sconce', 200, 150, { height: 25 }); // default 180 - height / 2 = 167.5
    const standard = furnitureElevation(sconce);
    expect(Number.isInteger(standard)).toBe(false);
    const back = draggedElevation(standard + 40, -39.2, [standard], 2);
    expect(back).toBe(standard);
    expect(storedFurnitureElevation(sconce, back)).toBeUndefined();
    // Out of reach it is an ordinary whole centimetre, and the nearest of several magnets wins.
    expect(draggedElevation(standard + 40, -30, [standard], 2)).toBe(Math.round(standard + 10));
    expect(draggedElevation(70, 4, [75, 73], 3)).toBe(73);
    expect(draggedElevation(70, 4.6, [75, 73], 3)).toBe(75);
  });
});

describe('turning', () => {
  it('measures plan angles the way item rotation grows: east 0°, south 90° (plan y points down)', () => {
    const center = { x: 100, y: 100 };
    expect(planAngle(center, { x: 200, y: 100 })).toBeCloseTo(0);
    expect(planAngle(center, { x: 100, y: 200 })).toBeCloseTo(90);
    expect(planAngle(center, { x: 0, y: 100 })).toBeCloseTo(180);
  });

  it('turns the item by the angle the pointer swept, as the plan\'s rotate handle does', () => {
    const center = { x: 100, y: 100 };
    const from = planAngle(center, { x: 200, y: 100 }), to = planAngle(center, { x: 100, y: 200 });
    expect(draggedRotation(0, from, to)).toBe(90);
    expect(draggedRotation(45, from, to)).toBe(135);
    // The plan handle reads atan2(dx, -dy): the same quarter turn there is 90° to 180°.
    const plan = (p: { x: number; y: number }) => Math.atan2(p.x - center.x, -(p.y - center.y)) * 180 / Math.PI;
    expect(plan({ x: 100, y: 200 }) - plan({ x: 200, y: 100 })).toBeCloseTo(90);
  });

  it('keeps the result in 0–359, in whole degrees or 15° steps with Shift', () => {
    expect(draggedRotation(350, 0, 20)).toBe(10);
    expect(draggedRotation(10, 0, -20)).toBe(350);
    expect(draggedRotation(0, 0, 37.4)).toBe(37);
    expect(draggedRotation(0, 0, 37.4, true)).toBe(30);
    expect(draggedRotation(0, 0, 38, true)).toBe(45);
    expect(draggedRotation(0, 170, -170)).toBe(20); // across the ±180° seam
    expect(draggedRotation(352, 0, 8, true)).toBe(0);
  });
});

describe('snapping a move like the plan canvas', () => {
  const walls: Wall[] = rectangleWalls(); // 400 x 300, 15 thick, centred on its outline

  it('rounds to the grid, to the fine step with Snap to Grid off, and not at all with snapping off', () => {
    expect(snapPlanPoint({ x: 212, y: 138 }, SNAP)).toEqual({ x: 200, y: 150 });
    expect(snapPlanPoint({ x: 212, y: 138 }, { ...SNAP, snapToGrid: false })).toEqual({ x: 210, y: 140 });
    expect(snapPlanPoint({ x: 212.3, y: 138 }, { ...SNAP, enabled: false })).toEqual({ x: 212.3, y: 138 });
  });

  it('puts furniture on the grid in open floor and keeps its rotation', () => {
    const sofa = item('sofa', 200, 150, { rotation: 30 });
    expect(furnitureDragTarget({ x: 212, y: 138 }, sofa, walls, SNAP, 30)).toEqual({ position: { x: 200, y: 150 }, rotation: 30, wallId: null });
  });

  it('sets furniture flush against a wall within reach, facing into the room', () => {
    const sofa = item('sofa'); // 90 deep
    // Top wall runs along y = 0; its inner face is at 7.5, so a flush sofa is centred at 52.5.
    const landed = furnitureDragTarget({ x: 212, y: 58 }, sofa, walls, SNAP, 30);
    expect(landed.wallId).toBe('a-0');
    expect(landed.position).toEqual({ x: 200, y: 52.5 });
    expect(landed.rotation).toBe(0);
    // Dragged away again, it takes back the rotation it had when the drag began.
    expect(furnitureDragTarget({ x: 212, y: 138 }, sofa, walls, SNAP, 30).rotation).toBe(30);
  });

  it('slides a picture along its wall without leaving it', () => {
    const picture = item('wall_art', 200, 10); // 5 deep: flush at 7.5 + 2.5
    const landed = furnitureDragTarget({ x: 263, y: 14 }, picture, walls, SNAP, 0);
    expect(landed).toEqual({ position: { x: 275, y: 10 }, rotation: 0, wallId: 'a-0' });
  });

  it('ignores walls when Snap to Walls is off', () => {
    const landed = furnitureDragTarget({ x: 212, y: 58 }, item('sofa'), walls, { ...SNAP, snapToWalls: false }, 30);
    expect(landed).toEqual({ position: { x: 200, y: 50 }, rotation: 30, wallId: null });
  });
});

describe('arrow keys on the move handle', () => {
  it('moves along the plan axis nearest the arrow\'s direction on screen', () => {
    // Top-down, north up: screen right is plan +x, screen up is plan -y.
    const right = { x: 1, y: 0 }, ahead = { x: 0, y: -1 };
    expect(arrowPlanAxis('ArrowRight', right, ahead)).toEqual({ x: 1, y: 0 });
    expect(arrowPlanAxis('ArrowLeft', right, ahead)).toEqual({ x: -1, y: 0 });
    expect(arrowPlanAxis('ArrowUp', right, ahead)).toEqual({ x: 0, y: -1 });
    expect(arrowPlanAxis('ArrowDown', right, ahead)).toEqual({ x: 0, y: 1 });
    // Orbited a third of a turn, right on screen is closer to plan +y.
    expect(arrowPlanAxis('ArrowRight', { x: 0.5, y: 0.87 }, { x: 0.87, y: -0.5 })).toEqual({ x: 0, y: 1 });
    expect(arrowPlanAxis('ArrowUp', { x: 0.5, y: 0.87 }, { x: 0.87, y: -0.5 })).toEqual({ x: 1, y: 0 });
    expect(arrowPlanAxis('Enter', right, ahead)).toBeNull();
  });
});
