import { expect, it } from 'vitest';
import * as THREE from 'three';
import { BASEBOARD_HEIGHT, WALL_THICKNESS, buildWallBodies } from '$lib/utils/viewer3d/sceneWalls';
import { createDefaultFloor } from '$lib/stores/project';
import type { Door, Wall } from '$lib/models/types';

const wall = (over: Partial<Wall> = {}): Wall => ({ id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 10, height: 250, color: '#cccccc', ...over });
const door: Door = { id: 'd', wallId: 'w', position: 0.5, width: 90, height: 200, type: 'single', swingDirection: 'left', flipSide: false };

function build(walls: Wall[], doors: Door[] = []) {
  const floor = Object.assign(createDefaultFloor(0), { walls, doors });
  const group = new THREE.Group(), map = new Map<THREE.Object3D, string>();
  buildWallBodies(floor, group, map);
  const meshes = group.children as THREE.Mesh[];
  return { group, map, bodies: meshes.filter(mesh => map.has(mesh)), boards: meshes.filter(mesh => !map.has(mesh)) };
}
const size = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());

it('builds one body and one baseboard for a plain wall, at least 15 cm thick', () => {
  const { group, map, bodies, boards } = build([wall()]);
  expect(group.children).toHaveLength(2);
  expect([...map.values()]).toEqual(['w']);
  expect(bodies[0].userData).toMatchObject({ wallId: 'w', xray: true });
  expect(bodies[0].castShadow && bodies[0].receiveShadow).toBe(true);
  const body = size(bodies[0]);
  expect([body.x, body.y, body.z].map(Math.round)).toEqual([400, 250, WALL_THICKNESS]);
  const board = size(boards[0]);
  // The baseboard stands 1 cm proud of both faces and reaches 1 cm past each wall end.
  expect([board.x, board.y, board.z].map(Math.round)).toEqual([402, BASEBOARD_HEIGHT, WALL_THICKNESS + 2]);
  expect(boards[0].userData.wallId).toBeUndefined();
});

it('cuts a door out of the body and the baseboard', () => {
  const { bodies, boards } = build([wall()], [door]);
  expect(bodies).toHaveLength(3); // left of the door, above it, right of it
  expect(boards).toHaveLength(2);
  expect(bodies.every(body => body.userData.wallId === 'w')).toBe(true);
});

it('skips a wall shorter than 1 cm and gives a wall below baseboard height no baseboard', () => {
  expect(build([wall({ end: { x: 0.5, y: 0 } })]).group.children).toHaveLength(0);
  const low = build([wall({ height: 5 })]);
  expect([low.bodies.length, low.boards.length]).toEqual([1, 0]);
});

it('paints interior and exterior faces: plan drawing colours keep the defaults, a chosen colour is used', () => {
  const materials = (walls: Wall[]) => build(walls).bodies[0].material as THREE.MeshStandardMaterial[];
  const plain = materials([wall()]);
  expect(plain).toHaveLength(6);
  expect([plain[4].color.getHexString(), plain[5].color.getHexString()]).toEqual(['ffffff', 'd4cfc9']);
  const painted = materials([wall({ color: '#1e3a8a', interiorColor: '#fffdd0' })]);
  expect(painted[4].color.getHexString()).toBe('fffdd0');
  expect(painted[5].color.getHexString()).toBe(new THREE.Color('#1e3a8a').offsetHSL(0, -0.05, -0.1).getHexString());
  expect(materials([wall({ exteriorColor: '#d2691e' })])[5].color.getHexString()).toBe('d2691e');
});

it('builds a curved wall from several straight spans, all selecting the same wall', () => {
  const { bodies, boards, map } = build([wall({ curvePoint: { x: 200, y: 150 } })]);
  expect(bodies.length).toBeGreaterThan(4);
  expect(boards.length).toBe(bodies.length);
  expect(new Set(map.values())).toEqual(new Set(['w']));
});
