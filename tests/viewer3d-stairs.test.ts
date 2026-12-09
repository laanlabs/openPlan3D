import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildStairs } from '$lib/utils/viewer3d/sceneStairs';
import { createDefaultFloor } from '$lib/stores/project';
import type { Stair } from '$lib/models/types';

const stair = (over: Partial<Stair> = {}): Stair => ({ id: 's', position: { x: 120, y: 340 }, rotation: 90,
  width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight', ...over });

function plan(stairs: Stair[], ...elevations: number[]) {
  const floors = elevations.map((elevation, level) => Object.assign(createDefaultFloor(level), { elevation }));
  floors[1].stairs = stairs;
  return { floors, floor: floors[1] };
}
const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };
const heights = (root: THREE.Object3D) => { const box = new THREE.Box3().setFromObject(root); return [box.min.y, box.max.y]; };

it('builds a tread and a riser per step, from the floor to the next floor, tagged for picking', () => {
  const { floors, floor } = plan([stair()], -280, 0, 315);
  const group = new THREE.Group();
  buildStairs(floors, floor, group);
  expect(group.children).toHaveLength(1);
  const built = group.children[0];
  expect(built.userData.pick).toEqual({ kind: 'stair', id: 's' });
  expect(built.position.toArray()).toEqual([120, 0, 340]);
  expect(built.rotation.y).toBeCloseTo(-Math.PI / 2);
  expect(meshes(built)).toHaveLength(28);
  const [bottom, top] = heights(group);
  expect(bottom).toBeCloseTo(0); expect(top).toBeCloseTo(315);
});

it('a down stair hangs below its floor, and a custom height replaces the automatic rise', () => {
  const { floors, floor } = plan([stair({ direction: 'down' }), stair({ id: 'short', height: 100 })], -280, 0, 315);
  const group = new THREE.Group();
  buildStairs(floors, floor, group, 500);
  expect(heights(group.children[0]).map(Math.round)).toEqual([220, 500]);
  expect(heights(group.children[1]).map(Math.round)).toEqual([500, 600]);
});

it('uses the default rise when the given floors do not hold the stair\'s floor', () => {
  const { floor } = plan([stair()], 0, 0);
  const group = new THREE.Group();
  buildStairs([], floor, group);
  expect(heights(group)[1]).toBeCloseTo(260);
});

it('builds landings for turning stairs, and a post with wedge treads for a spiral', () => {
  const { floors, floor } = plan([stair({ stairType: 'l-shaped' }), stair({ stairType: 'u-shaped' }), stair({ stairType: 'spiral', width: 160, depth: 160 })], 0, 0, 300);
  const group = new THREE.Group();
  buildStairs(floors, floor, group);
  const [l, u, spiral] = group.children;
  expect(meshes(l)).toHaveLength(29); expect(meshes(u)).toHaveLength(29);
  const parts = meshes(spiral);
  expect(parts).toHaveLength(15);
  expect(parts[0].geometry).toBeInstanceOf(THREE.CylinderGeometry);
  expect(parts.slice(1).every(part => part.geometry instanceof THREE.ExtrudeGeometry)).toBe(true);
  expect(heights(spiral)[1]).toBeCloseTo(300);
});

it('draws a reference floor\'s stairs translucent only when asked', () => {
  const { floors, floor } = plan([stair()], 0, 0, 300);
  const solid = new THREE.Group(), faded = new THREE.Group();
  buildStairs(floors, floor, solid);
  buildStairs(floors, floor, faded, 0, 0.35);
  const material = (group: THREE.Group) => meshes(group)[0].material as THREE.MeshStandardMaterial;
  expect([material(solid).transparent, material(solid).opacity]).toEqual([false, 1]);
  expect([material(faded).transparent, material(faded).opacity]).toEqual([true, 0.35]);
});
