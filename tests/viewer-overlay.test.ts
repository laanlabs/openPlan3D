// The selection outline: a box that follows the item's rotation, projected to canvas pixels.
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { BOX_EDGES, orientedCorners, outlinePath, screenPoint, screenSegment } from '$lib/utils/viewerOverlay';

const camera = (position: [number, number, number], target: [number, number, number]) => {
  const view = new THREE.PerspectiveCamera(90, 2, 5, 20000);
  view.position.set(...position); view.lookAt(...target); view.updateMatrixWorld(true);
  return view;
};

it('boxes a turned item along its own width and depth', () => {
  // A 120 x 60 x 45 table at (300, 200) on the plan, turned 30°, bottom on the floor.
  const table = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(120, 45, 60));
  top.position.y = 22.5;
  table.add(top);
  table.position.set(300, 0, 200);
  table.rotation.y = -30 * Math.PI / 180;
  const corners = orientedCorners([table], 30)!;
  expect(corners).toHaveLength(8);
  expect(corners[0].distanceTo(corners[1])).toBeCloseTo(120);
  expect(corners[1].distanceTo(corners[2])).toBeCloseTo(60);
  expect(corners[0].distanceTo(corners[4])).toBeCloseTo(45);
  expect(corners[0].y).toBeCloseTo(0);
  const center = corners.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).divideScalar(8);
  expect(center.x).toBeCloseTo(300); expect(center.z).toBeCloseTo(200);
  // Aligned to the world axes instead, the same item needs a larger box.
  const loose = orientedCorners([table], 0)!;
  expect(loose[0].distanceTo(loose[1])).toBeGreaterThan(130);
});

it('covers every part of a multi-part element and follows a moved object', () => {
  const left = new THREE.Mesh(new THREE.BoxGeometry(10, 200, 10)), right = left.clone();
  left.position.set(-40, 100, 0); right.position.set(40, 100, 0);
  const corners = orientedCorners([left, right], 0)!;
  expect(corners[0].distanceTo(corners[1])).toBeCloseTo(90);
  left.position.x = -140; // moved since the last render, matrices not yet updated
  expect(orientedCorners([left, right], 0)![0].x).toBeCloseTo(-145);
  expect(orientedCorners([new THREE.Group()], 0)).toBeNull();
  expect(BOX_EDGES).toHaveLength(12);
});

it('projects a world point to canvas pixels, and nothing for a point behind the camera', () => {
  const view = camera([0, 0, 1000], [0, 0, 0]);
  expect(screenPoint(new THREE.Vector3(0, 0, 0), view, 800, 400)).toEqual({ x: 400, y: 200 });
  // 90° vertical field of view: 1000 cm up at 1000 cm away is the top edge.
  const top = screenPoint(new THREE.Vector3(0, 1000, 0), view, 800, 400)!;
  expect(top.x).toBeCloseTo(400); expect(top.y).toBeCloseTo(0);
  const side = screenPoint(new THREE.Vector3(1000, 0, 0), view, 800, 400)!;
  expect(side.x).toBeCloseTo(600); // aspect 2: the half width spans 2000 cm
  expect(screenPoint(new THREE.Vector3(0, 0, 1500), view, 800, 400)).toBeNull();
});

it('cuts a segment at the near plane instead of mirroring the part behind the camera', () => {
  const view = camera([0, 0, 1000], [0, 0, 0]);
  // From in front of the camera to behind it, 100 cm right of the view axis.
  const cut = screenSegment(new THREE.Vector3(100, 0, 0), new THREE.Vector3(100, 0, 2000), view, 800, 400)!;
  expect(cut.x1).toBeCloseTo(420);
  // The far end is clamped at the near plane, far off to the right, not flipped to the left.
  expect(cut.x2).toBeGreaterThan(800);
  expect(screenSegment(new THREE.Vector3(100, 0, 1500), new THREE.Vector3(100, 0, 2000), view, 800, 400)).toBeNull();
  const d = outlinePath([[new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 500, 0)], [new THREE.Vector3(0, 0, 1500), new THREE.Vector3(0, 0, 2000)]], view, 800, 400);
  expect(d).toBe('M400.0 200.0L400.0 100.0');
});
