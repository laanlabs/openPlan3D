import { beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildRoomSurfaces } from '$lib/utils/viewer3d/sceneRooms';
import { createDefaultFloor } from '$lib/stores/project';
import { roomPickId } from '$lib/utils/viewerPicking';
import type { Room, Wall } from '$lib/models/types';
import { rectangleWalls } from './fixtures/project';

// Labels are drawn on a 2D canvas; record the text instead of drawing it.
let texts: string[];
beforeEach(() => {
  texts = [];
  const context = new Proxy({ fillText: (text: string) => { texts.push(text); } }, { get: (target, key) => (target as any)[key] ?? (() => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

const settings = { wallMeasureMode: 'centerline', units: 'metric' } as const;
function build(room: Partial<Room> = {}, walls: Wall[] = rectangleWalls(), units: 'metric' | 'imperial' = 'metric') {
  const rooms = [{ id: 'r', name: 'Study', walls: walls.map(wall => wall.id), floorTexture: '', area: 0, ...room }];
  const floor = Object.assign(createDefaultFloor(0), { walls, rooms });
  const group = new THREE.Group();
  buildRoomSurfaces(floor, group, { ...settings, units });
  const meshes = group.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh);
  return {
    group, meshes,
    floors: meshes.filter(mesh => mesh.userData.pick),
    ceilings: meshes.filter(mesh => mesh.userData.renderExclude),
    labels: group.children.filter(child => child instanceof THREE.Sprite),
  };
}

it('builds a slab, a floor, a label and a ceiling for a room, with the floor selectable', () => {
  const { group, floors, ceilings, labels } = build();
  expect(group.children).toHaveLength(4);
  expect(floors).toHaveLength(2); // slab and finish
  const tag = { kind: 'room', id: roomPickId(['a-0', 'a-1', 'a-2', 'a-3']) };
  expect(floors.map(mesh => mesh.userData.pick)).toEqual([tag, tag]);
  expect(floors.every(mesh => mesh.userData.renderMaterial === 'floor' && mesh.receiveShadow)).toBe(true);
  expect(labels).toHaveLength(1);
  expect(labels[0].position.toArray()).toEqual([200, 30, 150]);
  expect(texts).toEqual(['Study', '12.0 m²']);
  expect(ceilings).toHaveLength(1);
  expect(ceilings[0].position.y).toBe(250);
  expect(ceilings[0].userData.xray).toBe(true);
});

it('shows the area in the chosen units', () => {
  build({}, rectangleWalls(), 'imperial');
  expect(texts[1]).toMatch(/ft²|sq ft/);
});

it('colours a room without a finish from the fallback palette, half transparent, and a solid-colour room as picked', () => {
  const finish = (room: Partial<Room>) => build(room).floors[1].material as THREE.MeshStandardMaterial;
  const fallback = finish({});
  expect([fallback.color.getHexString(), fallback.transparent, fallback.opacity]).toEqual(['bfdbfe', true, 0.5]);
  const solid = finish({ floorTexture: 'none', color: '#bbddcc' });
  expect([solid.color.getHexString(), solid.transparent, solid.opacity]).toEqual(['bbddcc', false, 1]);
});

it('leaves the floor out of a room that is open to the floor below, and the ceiling out under sloped walls', () => {
  const open = build({ floorOpening: true });
  expect([open.floors.length, open.labels.length, open.ceilings.length]).toEqual([0, 1, 1]);
  const sloped = rectangleWalls();
  sloped[0] = { ...sloped[0], startHeight: 160, endHeight: 340 };
  expect(build({}, sloped).ceilings).toHaveLength(0);
});
