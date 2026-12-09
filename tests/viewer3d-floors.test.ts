import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { addFloorLabel, buildColumns, buildFloorIntoGroup, buildStairwellBelow } from '$lib/utils/viewer3d/sceneFloors';
import { STACKED_FLOOR_OPACITY } from '$lib/utils/floorStack';
import { createDefaultFloor } from '$lib/stores/project';
import type { Column, Stair } from '$lib/models/types';
import { rectangleWalls } from './fixtures/project';

const column = (over: Partial<Column> = {}): Column => ({ id: 'c', position: { x: 100, y: 200 }, rotation: 0, shape: 'round', diameter: 40, height: 260, color: '#888888', ...over });
const stair: Stair = { id: 's', position: { x: 200, y: 150 }, rotation: 0, width: 100, depth: 200, riserCount: 10, direction: 'up', stairType: 'straight' };
const meshes = (root: THREE.Object3D) => { const found: THREE.Mesh[] = []; root.traverse(o => { if (o instanceof THREE.Mesh) found.push(o); }); return found; };
const heights = (root: THREE.Object3D) => { const box = new THREE.Box3().setFromObject(root); return [box.min.y, box.max.y].map(Math.round); };

it('stands each column on the floor, selectable, 280 cm tall and grey when it has no height or colour', () => {
  const floor = Object.assign(createDefaultFloor(0), { columns: [column(), column({ id: 'bare', height: 0, color: '' })] });
  const group = new THREE.Group();
  buildColumns(floor, group);
  const [first, bare] = group.children as THREE.Mesh[];
  expect(first.userData.pick).toEqual({ kind: 'column', id: 'c' });
  expect(first.position.toArray()).toEqual([100, 130, 200]);
  expect(bare.position.y).toBe(140);
  expect((bare.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('cccccc');
  expect(first.castShadow && first.receiveShadow).toBe(true);
});

it('builds a well below an open room: a bottom, a side per edge, and the lower floor\'s stairs, none selectable', () => {
  const below = Object.assign(createDefaultFloor(0), { elevation: 0 }), above = Object.assign(createDefaultFloor(1), { elevation: 300 });
  const opening = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  const group = new THREE.Group();
  buildStairwellBelow({ below, depth: 300, openings: [opening], stairs: [stair] }, group, [below, above]);
  expect(group.children).toHaveLength(1 + 4 + 1);
  const [bottom, ...rest] = group.children as THREE.Mesh[];
  expect(bottom.position.y).toBe(-300);
  expect(bottom.userData.renderMaterial).toBe('floor');
  expect(heights(rest[0])).toEqual([-300, -1]);
  const stairs = rest[4];
  expect(stairs.userData.pick).toBeUndefined();
  expect(heights(stairs)).toEqual([-300, 0]);
});

it('builds another floor at its height: wall bodies, room slab, stairs and columns, without picking tags', () => {
  const walls = rectangleWalls();
  const floor = Object.assign(createDefaultFloor(1), { walls, rooms: [{ id: 'r', name: 'Loft', walls: walls.map(w => w.id), floorTexture: '', area: 0 }], stairs: [stair], columns: [column()] });
  const build = (style: 'translucent' | 'solid') => { const group = new THREE.Group(); buildFloorIntoGroup(floor, group, 300, style, [floor]); return group; };
  const group = build('translucent');
  const direct = group.children as THREE.Mesh[];
  expect(direct.filter(child => child.userData.renderMaterial === 'wall')).toHaveLength(4);
  expect(direct.filter(child => child.userData.renderMaterial === 'floor')).toHaveLength(1);
  expect(direct).toHaveLength(4 + 1 + 1 + 1);
  expect(direct[6].position.toArray()).toEqual([100, 430, 200]); // the column, raised with its floor
  expect(heights(direct[0])).toEqual([300, 550]);
  const materials = (root: THREE.Object3D) => meshes(root).flatMap(mesh => mesh.material) as THREE.MeshStandardMaterial[];
  expect(materials(group).every(material => material.transparent && material.opacity === STACKED_FLOOR_OPACITY)).toBe(true);
  expect(materials(build('solid')).every(material => !material.transparent && material.opacity === 1)).toBe(true);
  expect(meshes(group).every(mesh => mesh.userData.pick === undefined)).toBe(true);
});

it('labels a stacked floor beside the plan, above its floor', () => {
  const drawn: string[] = [];
  const context = new Proxy({ fillText: (text: string) => { drawn.push(text); } }, { get: (target, key) => (target as any)[key] ?? (() => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  const group = new THREE.Group();
  addFloorLabel(group, 'Upper floor', 300, -200, 150);
  expect(drawn).toEqual(['Upper floor']);
  expect(group.children[0]).toBeInstanceOf(THREE.Sprite);
  expect(group.children[0].position.toArray()).toEqual([-200, 430, 150]);
});
