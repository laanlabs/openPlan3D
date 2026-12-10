import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCameraMarker } from '$lib/utils/viewer3d/interiorCameraMarker';

const marker = (fov = 90) => buildCameraMarker(new THREE.Vector3(100, 0, 50), new THREE.Vector3(300, 0, 50), 160, fov);

it('builds a body, lens, direction line, view cone and target, left out of exported scenes', () => {
  const group = marker();
  expect(group.name).toBe('interior_camera');
  expect(group.userData.renderExclude).toBe(true);
  expect(group.children.map(child => child.type)).toEqual(['Mesh', 'Mesh', 'Line', 'LineSegments', 'Mesh']);
  const [body, lens, , , target] = group.children;
  expect(body.position.toArray()).toEqual([100, 160, 50]);
  expect(lens.position.toArray()).toEqual([117, 160, 50]); // 17 cm ahead of the body, towards the target
  expect(target.position.toArray()).toEqual([300, 120, 50]);
});

it('opens the view cone to the field of view', () => {
  const halfWidth = (fov: number) => {
    const points = (marker(fov).children[3] as THREE.LineSegments).geometry.getAttribute('position');
    return [Math.round(points.getX(1)), Math.round(Math.abs(points.getZ(1) - 50))];
  };
  expect(halfWidth(90)).toEqual([250, 150]);
  expect(halfWidth(60)).toEqual([250, 87]);
});
