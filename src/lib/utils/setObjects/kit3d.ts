import * as THREE from 'three';

/**
 * Small vocabulary for the app-drawn 3D shapes of the Commercial and Scientific sets.
 * A builder fills `group` inside the box w × h × d (cm): x across (−w/2 … w/2), y up from the
 * floor (0 … h), z front to back with the FRONT at +d/2 (the bottom edge of the plan symbol) and
 * the back at −d/2. Every size is a share of w, d and h, so a resized object keeps its proportions.
 */
export type SetModelBuilder = (group: THREE.Group, w: number, d: number, h: number, color: string) => void;

export function mat(color: string | number, roughness = 0.7, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** The colour made darker (factor below 1) or lighter (above 1). */
export function shade(color: string, factor: number): string {
  const c = new THREE.Color(color);
  if (factor <= 1) c.multiplyScalar(factor); else c.lerp(new THREE.Color('#ffffff'), Math.min(1, factor - 1));
  return `#${c.getHexString()}`;
}

export const steel = () => mat('#cbd5e1', 0.35, 0.7);
export const darkMetal = () => mat('#374151', 0.5, 0.6);
export const rubber = () => mat('#1f2937', 0.9, 0);
export function glass(color = '#bae6fd', opacity = 0.35): THREE.MeshStandardMaterial {
  const material = mat(color, 0.1, 0.1);
  material.transparent = true; material.opacity = opacity; material.depthWrite = false;
  return material;
}

/** A box of size sx × sy × sz whose CENTRE is at (x, y, z). */
export function box(group: THREE.Group, sx: number, sy: number, sz: number, x: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(sx, 0.01), Math.max(sy, 0.01), Math.max(sz, 0.01)), material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/** An upright cylinder (axis y) whose CENTRE is at (x, y, z). Pass `axis` to lay it along x or z. */
export function cylinder(group: THREE.Group, radius: number, length: number, x: number, y: number, z: number, material: THREE.Material,
  axis: 'x' | 'y' | 'z' = 'y', radiusTop = radius, segments = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(radiusTop, 0), Math.max(radius, 0.01), Math.max(length, 0.01), segments), material);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

export function sphere(group: THREE.Group, radius: number, x: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(Math.max(radius, 0.01), 20, 14), material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/** Four legs of square section `t` from the floor to `height`, inset from the corners of sx × sz. */
export function legs(group: THREE.Group, sx: number, sz: number, height: number, t: number, material: THREE.Material, inset = 0): void {
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    box(group, t, height, t, ix * (sx / 2 - t / 2 - inset), height / 2, iz * (sz / 2 - t / 2 - inset), material);
  }
}

/** Four castors under the corners of sx × sz, each of the given radius, standing on the floor. */
export function castors(group: THREE.Group, sx: number, sz: number, radius: number, inset = 0): void {
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    cylinder(group, radius, radius * 0.8, ix * (sx / 2 - radius - inset), radius, iz * (sz / 2 - radius - inset), rubber(), 'x');
  }
}
