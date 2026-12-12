import { beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildRoomSurfaces } from '$lib/utils/viewer3d/sceneRooms';
import { buildArrivingStairs, buildFloorIntoGroup } from '$lib/utils/viewer3d/sceneFloors';
import { stairCuts } from '$lib/utils/stairOpenings';
import { createDefaultFloor } from '$lib/stores/project';
import type { Floor, Stair } from '$lib/models/types';

// Issue #183: a stair that reaches the next floor opens that floor's slab and the ceiling below it.
let texts: string[];
beforeEach(() => {
  texts = [];
  const context = new Proxy({ fillText: (text: string) => { texts.push(text); } }, { get: (target, key) => (target as any)[key] ?? (() => {}), set: () => true });
  vi.stubGlobal('Image', class {}); // floor textures load in the background
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

const stair = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 70, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight', ...extra });
function storey(level: number, stairs: Stair[] = []): Floor {
  const points = [[0, 0], [500, 0], [500, 400], [0, 400]];
  const walls = points.map(([x, y], i) => ({ id: `w${level}-${i}`, start: { x, y }, end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
  return Object.assign(createDefaultFloor(level), { id: `f${level}`, walls, stairs }) as Floor;
}
const settings = { wallMeasureMode: 'centerline', units: 'metric' } as const;
/** What a vertical ray at plan (x, y) meets among the meshes, from `from` towards `direction`. */
function ray(group: THREE.Object3D, x: number, y: number, from: number, direction: 1 | -1, only: (mesh: THREE.Object3D) => boolean) {
  group.updateMatrixWorld(true);
  const targets: THREE.Object3D[] = [];
  group.traverse(object => { if (object instanceof THREE.Mesh && only(object)) targets.push(object); });
  return new THREE.Raycaster(new THREE.Vector3(x, from, y), new THREE.Vector3(0, direction, 0)).intersectObjects(targets, false);
}
const isFloor = (mesh: THREE.Object3D) => mesh.userData.renderMaterial === 'floor';
const isCeiling = (mesh: THREE.Object3D) => mesh.userData.renderExclude === true;

function active(floors: Floor[], index: number) {
  const group = new THREE.Group();
  buildRoomSurfaces(floors[index], group, settings, stairCuts(floors, floors[index].id));
  return group;
}

it('opens the upper floor over the stair: slab and finish, with the opening off the label\'s area', () => {
  const floors = [storey(0, [stair()]), storey(1)];
  const upper = active(floors, 1);
  expect(ray(upper, 70, 200, 50, -1, isFloor)).toHaveLength(0);
  expect(ray(upper, 300, 200, 50, -1, isFloor).length).toBeGreaterThanOrEqual(2); // finish, slab top (and its underside)
  expect(ray(upper, 30, 30, 50, -1, isFloor).length).toBeGreaterThanOrEqual(2); // beside the stair, inside the room
  expect(texts).toContain('17.0 m²');
  // The upper floor's own ceiling has no stair through it.
  expect(ray(upper, 70, 200, 100, 1, isCeiling)).toHaveLength(1);
});

it('opens the ceiling of the floor the stair stands on, and leaves its floor whole', () => {
  const floors = [storey(0, [stair()]), storey(1)];
  const ground = active(floors, 0);
  expect(ray(ground, 70, 200, 100, 1, isCeiling)).toHaveLength(0);
  const beside = ray(ground, 300, 200, 100, 1, isCeiling);
  expect(beside).toHaveLength(1);
  expect(beside[0].point.y).toBeCloseTo(250);
  expect(ray(ground, 70, 200, 50, -1, isFloor).length).toBeGreaterThanOrEqual(2);
  expect(texts).toContain('20.0 m²');
});

it('cuts nothing for a stair that stops short or has its opening switched off', () => {
  for (const extra of [{ height: 200 }, { closedAbove: true }]) {
    const floors = [storey(0, [stair(extra)]), storey(1)];
    expect(ray(active(floors, 1), 70, 200, 50, -1, isFloor).length).toBeGreaterThanOrEqual(2);
    expect(ray(active(floors, 0), 70, 200, 100, 1, isCeiling)).toHaveLength(1);
  }
});

it('cuts the slab of another floor in the stacked view, through its whole thickness', () => {
  const floors = [storey(0, [stair()]), Object.assign(storey(1), { slabThickness: 30 })];
  const group = new THREE.Group();
  buildFloorIntoGroup(floors[1], group, 300, 'solid', floors);
  expect(ray(group, 70, 200, 400, -1, isFloor)).toHaveLength(0);
  const beside = ray(group, 300, 200, 400, -1, isFloor);
  expect(beside.map(hit => Math.round(hit.point.y))).toEqual([300]); // front faces only: the slab's top
  const side = new THREE.Raycaster(new THREE.Vector3(70, 285, 200), new THREE.Vector3(1, 0, 0));
  const slab = group.children.find(isFloor)!;
  expect(side.intersectObject(slab)[0].distance).toBeCloseTo(50);
});

it('shows a Down stair from the floor above where it lands, unselectable, at the height it comes from', () => {
  const floors = [storey(0), storey(1, [stair({ direction: 'down' })])];
  const group = new THREE.Group();
  buildArrivingStairs(floors, 'f0', group);
  expect(group.children).toHaveLength(1);
  expect(group.children[0].userData.pick).toBeUndefined();
  const box = new THREE.Box3().setFromObject(group);
  expect([Math.round(box.min.y), Math.round(box.max.y)]).toEqual([0, 300]);
  const none = new THREE.Group();
  buildArrivingStairs(floors, 'f1', none);
  expect(none.children).toHaveLength(0);
});
