import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildDoors, buildWindows } from '$lib/utils/viewer3d/sceneOpenings';
import { createDefaultFloor } from '$lib/stores/project';
import type { Door, Wall, Window as Win } from '$lib/models/types';
import type { PickTag } from '$lib/utils/viewerPicking';

const wall: Wall = { id: 'w', start: { x: 0, y: 0 }, end: { x: 600, y: 0 }, thickness: 20, height: 260, color: '#cccccc' };
const door = (over: Partial<Door> = {}): Door => ({ id: 'd', wallId: 'w', position: 0.5, width: 160, height: 205, type: 'single', swingDirection: 'left', flipSide: false, ...over });
const win = (over: Partial<Win> = {}) => ({ id: 'n', wallId: 'w', position: 0.5, width: 120, height: 110, sillHeight: 90, type: 'fixed', ...over }) as Win;

function build(doors: Door[], windows: Win[] = []) {
  const floor = Object.assign(createDefaultFloor(0), { walls: [wall], doors, windows });
  const group = new THREE.Group(), tags: (PickTag | null)[] = [];
  buildDoors(floor, group, tag => tags.push(tag));
  buildWindows(floor, group, tag => tags.push(tag));
  const meshes: THREE.Mesh[] = [];
  group.traverse(object => { if (object instanceof THREE.Mesh) meshes.push(object); });
  return { group, tags, meshes, glass: meshes.filter(mesh => mesh.userData.renderExclude) };
}

it('names each opening before building it, including one whose wall is missing', () => {
  const { tags, group } = build([door({ id: 'a', type: 'opening' }), door({ id: 'gone', wallId: 'x' })], [win()]);
  expect(tags).toEqual([{ kind: 'door', id: 'a' }, { kind: 'door', id: 'gone' }, { kind: 'window', id: 'n' }]);
  // A plain doorway is two jambs and a header; the window is 4 frame bars, 2 mullions, 4 panes and a sill.
  expect(group.children).toHaveLength(3 + 11);
});

it('builds the parts each door type needs', () => {
  const parts = (over: Partial<Door>) => { const built = build([door(over)]); return [built.meshes.length - 3, built.glass.length]; };
  expect(parts({ type: 'opening' })).toEqual([0, 0]);
  expect(parts({ type: 'single', width: 90 })).toEqual([2, 0]);  // slab leaf and handle
  expect(parts({ type: 'double' })).toEqual([4, 0]);
  expect(parts({ type: 'garage', width: 240 })).toEqual([4, 0]); // four sections
  expect(parts({ type: 'pocket', width: 90 })).toEqual([3, 0]);  // slab and two pulls
  expect(parts({ type: 'sliding' })[1]).toBe(2);
  expect(parts({ type: 'french' })[1]).toBe(2);
  expect(parts({ type: 'bifold' })[1]).toBe(4);
});

it('builds each wooden leaf style from stiles, rails and panels, glazing the named parts', () => {
  const leaf = (leafStyle: Door['leafStyle']) => { const built = build([door({ width: 90, leafStyle })]); return [built.meshes.length - 4, built.glass.length]; };
  expect(leaf('slab')).toEqual([1, 0]);
  expect(leaf('glazed')).toEqual([5, 1]);
  expect(leaf('shaker')).toEqual([11, 0]);
  expect(leaf('glazedShaker')).toEqual([11, 2]);
  expect(leaf('victorian')).toEqual([11, 0]);
  expect(leaf('glazedVictorian')).toEqual([11, 2]);
});

it('frames a window around its opening and marks every part for the x-ray preview', () => {
  const { group, meshes, glass } = build([], [win()]);
  expect(glass).toHaveLength(4);
  expect(meshes.every(mesh => mesh.userData.xray === true)).toBe(true);
  expect(glass.every(pane => !pane.castShadow)).toBe(true);
  const box = new THREE.Box3().setFromObject(group);
  // The frame bars sit 4 cm around the opening (240..360 wide, 90..200 high); the sill reaches 8 cm past each side.
  expect([box.min.x, box.max.x, box.min.y, box.max.y].map(Math.round)).toEqual([232, 368, 86, 204]);
});

it('follows a chosen frame colour, and skips an opening too small to build', () => {
  const framed = build([door({ type: 'opening', frameColor: '#553311' })]).meshes[0].material as THREE.MeshStandardMaterial;
  expect(framed.color.getHexString()).toBe('553311');
  expect(build([door({ width: 1 })]).group.children).toHaveLength(0);
  expect(build([], [win({ height: 3 })]).group.children).toHaveLength(0);
});
