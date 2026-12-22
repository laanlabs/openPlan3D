import * as THREE from 'three';
import { box, cylinder, mat, steel } from '../kit3d';

export type Point = [x: number, y: number, z: number];

/** Dark glossy face of a display. */
export const screen = () => mat('#0f172a', 0.25, 0.3);

/**
 * A straight bar of section sx × sz running from `a` to `b`: braces, scissor arms, tillers, tilted panels.
 * When a and b differ only in y and z the bar keeps `sx` along x, so a wide thin bar is a leaning panel.
 */
export function strut(group: THREE.Group, a: Point, b: Point, sx: number, sz: number, material: THREE.Material): THREE.Mesh {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(sx, 0.01), Math.max(along.length(), 0.01), Math.max(sz, 0.01)), material);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  if (along.lengthSq() > 0) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  group.add(mesh);
  return mesh;
}

/**
 * A stack of `count` drawer fronts with pulls on the +z face of the box sx × sy × sz centred at (x, y, z).
 * The fronts stand proud by `proud`, so leave that much room before the footprint's front edge.
 */
export function drawerFronts(group: THREE.Group, sx: number, sy: number, x: number, y: number, zFace: number, count: number, proud: number,
  material: THREE.Material): void {
  const each = sy / count, pull = steel();
  for (let i = 0; i < count; i++) {
    const cy = y - sy / 2 + each * (i + 0.5);
    box(group, sx * 0.96, each * 0.88, proud, x, cy, zFace + proud / 2, material);
    box(group, sx * 0.5, each * 0.12, proud, x, cy + each * 0.2, zFace + proud * 1.5, pull);
  }
}

/** A table frame: four legs under sx × sz up to `height`, and a shelf at `shelfY` when given. */
export function legFrame(group: THREE.Group, sx: number, sz: number, height: number, t: number, material: THREE.Material, x = 0, z = 0): void {
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    box(group, t, height, t, x + ix * (sx / 2 - t / 2), height / 2, z + iz * (sz / 2 - t / 2), material);
  }
}

/** `count` rollers lying across the conveyor (axis z), evenly spaced from x1 to x2. */
export function rollers(group: THREE.Group, count: number, radius: number, length: number, x1: number, x2: number, y: number, material: THREE.Material): void {
  for (let i = 0; i < count; i++) {
    cylinder(group, radius, length, x1 + (x2 - x1) * (count === 1 ? 0.5 : i / (count - 1)), y, 0, material, 'z', radius, 12);
  }
}

/** Conveyor stand: `count` leg pairs joined by a tie, from the floor to `height`, across the depth sz. */
export function conveyorStand(group: THREE.Group, w: number, sz: number, height: number, count: number, material: THREE.Material): void {
  const t = Math.min(w * 0.015, sz * 0.08);
  for (let i = 0; i < count; i++) {
    const x = -w * 0.42 + w * 0.84 * (count === 1 ? 0.5 : i / (count - 1));
    for (const iz of [-1, 1]) box(group, t, height, t, x, height / 2, iz * (sz / 2 - t / 2), material);
    box(group, t, t, sz - t * 2, x, height * 0.3, 0, material);
  }
}
