import * as THREE from 'three';
import { box, cylinder, mat, shade, steel } from '../kit3d';

export type Point3 = [number, number, number];

/**
 * A child group in which a shape is written at its catalogue size in cm and then stretched to
 * w × h × d. Used for shapes with tilted or round parts: stretching the whole group keeps them
 * inside the box at any size, which shares of w, d and h cannot promise for a turned part.
 */
export function atSize(group: THREE.Group, w: number, d: number, h: number, refW: number, refD: number, refH: number): THREE.Group {
  const inner = new THREE.Group();
  inner.scale.set(w / refW, h / refH, d / refD);
  group.add(inner);
  return inner;
}

/** A round bar from one point to another: tilted tubes, struts, tripod legs. */
export function tube(group: THREE.Group, radius: number, from: Point3, to: Point3, material: THREE.Material, radiusTo = radius, open = false): THREE.Mesh {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), axis = b.clone().sub(a);
  const length = Math.max(axis.length(), 0.01);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(radiusTo, 0.01), Math.max(radius, 0.01), length, 20, 1, open), material);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.divideScalar(length));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  group.add(mesh);
  return mesh;
}

/** A ring around the direction `axis` (a foot ring, a lens mount, one turn of a spring). */
export function ring(group: THREE.Group, radius: number, thickness: number, at: Point3, axis: Point3, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, Math.max(thickness, 0.01), 8, 24), material);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize());
  mesh.position.set(...at);
  group.add(mesh);
  return mesh;
}

/**
 * A side profile, given as [z, y] points, made `width` wide across x and centred on `x`:
 * sloped consoles, C-frames, gussets. Turn the mesh about y afterwards for another direction.
 */
export function profile(group: THREE.Group, points: [number, number][], width: number, x: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: Math.max(width, 0.01), bevelEnabled: false });
  geometry.translate(0, 0, -Math.max(width, 0.01) / 2);
  const mesh = new THREE.Mesh(geometry, material);
  // The shape's x becomes the model's z; its extrusion runs across x.
  mesh.rotation.y = -Math.PI / 2;
  mesh.position.x = x;
  group.add(mesh);
  return mesh;
}

/** A material seen from both sides, for open tubes and the dish. */
export function twoSided(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.side = THREE.DoubleSide;
  return material;
}

export const screen = () => mat('#0f172a', 0.25, 0.1);
export const white = () => mat('#f8fafc', 0.6, 0);
export const marker = (color: string) => mat(color, 0.5, 0);

/** A bar handle across x on a front face at z, standing `out` proud of it. */
export function handle(group: THREE.Group, length: number, x: number, y: number, z: number, out: number, upright = false): void {
  const r = out * 0.3;
  if (upright) cylinder(group, r, length, x, y, z + out, steel());
  else cylinder(group, r, length, x, y, z + out, steel(), 'x');
  for (const side of [-1, 1]) {
    const off = side * length * 0.4;
    box(group, r * 1.6, r * 1.6, out, x + (upright ? 0 : off), y + (upright ? off : 0), z + out / 2, steel());
  }
}

/** A plain table: a top slab on four square legs with rails under it. Returns the leg section. */
export function tableFrame(group: THREE.Group, w: number, d: number, topY: number, slab: number, top: THREE.Material, frame: THREE.Material, railY = 0.3): number {
  const t = Math.min(w, d) * 0.06, under = topY - slab;
  box(group, w, slab, d, 0, topY - slab / 2, 0, top);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    box(group, t, under - t * 0.3, t, ix * (w / 2 - t * 0.8), (under + t * 0.3) / 2, iz * (d / 2 - t * 0.8), frame);
    // Levelling foot.
    cylinder(group, t * 0.6, t * 0.3, ix * (w / 2 - t * 0.8), t * 0.15, iz * (d / 2 - t * 0.8), steel());
  }
  // Back rail and side rails low down; the front stays open for knees.
  box(group, w - t * 2.6, t * 0.7, t * 0.6, 0, under * railY, -(d / 2 - t * 0.8), frame);
  for (const ix of [-1, 1]) box(group, t * 0.6, t * 0.7, d - t * 2.6, ix * (w / 2 - t * 0.8), under * railY, 0, frame);
  // Apron under the top.
  box(group, w - t * 2.6, t * 0.8, t * 0.5, 0, under - t * 0.4, -(d / 2 - t * 0.8), frame);
  return t;
}

/**
 * An upright frame at the BACK of a bench carrying shelves over the worktop: two posts from the
 * floor to `h` and shelves `depth` deep at the given heights (top faces).
 */
export function backShelves(group: THREE.Group, w: number, d: number, h: number, fromY: number, depth: number, heights: number[], color: string): void {
  const t = Math.min(w, d) * 0.05, frame = mat(shade(color, 0.55), 0.5, 0.4), board = mat(shade(color, 1.75), 0.6, 0);
  for (const ix of [-1, 1]) box(group, t, h - fromY, t, ix * (w / 2 - t / 2), (h + fromY) / 2, -d / 2 + t / 2, frame);
  const slab = Math.max(h * 0.012, 0.01);
  for (const y of heights) {
    box(group, w - t * 2, slab, depth, 0, y - slab / 2, -d / 2 + depth / 2, board);
    // Brackets under each shelf.
    for (const ix of [-1, 1]) box(group, t * 0.4, slab * 1.6, depth, ix * (w / 2 - t * 1.2), y - slab * 1.8, -d / 2 + depth / 2, frame);
  }
  // Light rail under the lowest shelf.
  box(group, w * 0.7, slab * 0.8, depth * 0.2, 0, Math.min(...heights) - slab * 1.4, -d / 2 + depth * 0.75, white());
}

/** A base cabinet between y0 and y1 with a recessed plinth; doors or drawers on the front (+z), and on the back too for an island. */
export function baseCabinet(group: THREE.Group, x: number, zc: number, cw: number, cd: number, y0: number, y1: number, color: string, kind: 'doors' | 'drawers', bothSides = false): void {
  const plinth = (y1 - y0) * 0.12, body = mat(color), front = mat(shade(color, 1.25)), skin = cd * 0.02;
  box(group, cw * 0.94, plinth, cd * 0.86, x, y0 + plinth / 2, zc, mat(shade(color, 0.45)));
  box(group, cw, y1 - y0 - plinth, cd - skin * 2, x, (y1 + y0 + plinth) / 2, zc, body);
  const fy0 = y0 + plinth, fh = y1 - fy0;
  for (const side of bothSides ? [1, -1] : [1]) {
    const z = zc + side * (cd / 2 - skin / 2);
    if (kind === 'doors') {
      for (const ix of [-1, 1]) {
        box(group, cw * 0.47, fh * 0.94, skin, x + ix * cw * 0.245, fy0 + fh / 2, z, front);
        box(group, cw * 0.03, fh * 0.2, skin, x + ix * cw * 0.05, fy0 + fh * 0.75, z + side * skin, steel());
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const y = fy0 + fh * (i + 0.5) / 3;
        box(group, cw * 0.94, fh * 0.3, skin, x, y, z, front);
        box(group, cw * 0.4, fh * 0.03, skin, x, y + fh * 0.08, z + side * skin, steel());
      }
    }
  }
}
