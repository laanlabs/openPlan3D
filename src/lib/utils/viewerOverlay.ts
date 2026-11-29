import * as THREE from 'three';

/**
 * Geometry for the selection outline and gizmo handles drawn over the 3D canvas as page elements.
 * Drawing them outside WebGL keeps them out of screenshots and exports, clear of the scene's
 * depth buffer and materials (a model that finishes loading needs no re-highlight), and legible on
 * any backdrop.
 */

const corner = new THREE.Vector3();
const box = new THREE.Box3();

/**
 * The eight corners (four at the bottom, then the four above them) of the box around `objects`,
 * aligned to a plan rotation of `rotation` degrees instead of the world axes, so a turned sofa
 * gets a snug outline. Null when the objects hold no mesh.
 */
export function orientedCorners(objects: readonly THREE.Object3D[], rotation: number): THREE.Vector3[] | null {
  const angle = (rotation * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  // Along the item's width (u) and depth (w): plan x and y are world x and z.
  let minU = Infinity, maxU = -Infinity, minW = Infinity, maxW = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const root of objects) {
    root.updateWorldMatrix(true, true);
    root.traverse(node => {
      if (!(node instanceof THREE.Mesh) || !node.visible) return;
      const geometry = node.geometry as THREE.BufferGeometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      box.copy(geometry.boundingBox!);
      if (box.isEmpty()) return;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(node.matrixWorld);
        const u = corner.x * cos + corner.z * sin, w = -corner.x * sin + corner.z * cos;
        minU = Math.min(minU, u); maxU = Math.max(maxU, u);
        minW = Math.min(minW, w); maxW = Math.max(maxW, w);
        minY = Math.min(minY, corner.y); maxY = Math.max(maxY, corner.y);
      }
    });
  }
  if (!Number.isFinite(minU)) return null;
  const at = (u: number, y: number, w: number) => new THREE.Vector3(u * cos - w * sin, y, u * sin + w * cos);
  return [minY, maxY].flatMap(y => [at(minU, y, minW), at(maxU, y, minW), at(maxU, y, maxW), at(minU, y, maxW)]);
}

/** The twelve edges of orientedCorners' box, as pairs of corner indices. */
export const BOX_EDGES: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7],
];

const a = new THREE.Vector3(), b = new THREE.Vector3();

/** Canvas pixels of a camera-space point in front of the camera. */
function toPixels(point: THREE.Vector3, camera: THREE.Camera, width: number, height: number): { x: number; y: number } {
  point.applyMatrix4(camera.projectionMatrix);
  return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 };
}

/** Where a world point appears on a canvas of `width` × `height` CSS pixels, or null behind the camera. */
export function screenPoint(point: THREE.Vector3, camera: THREE.PerspectiveCamera, width: number, height: number): { x: number; y: number } | null {
  a.copy(point).applyMatrix4(camera.matrixWorldInverse);
  return a.z > -camera.near ? null : toPixels(a, camera, width, height);
}

/**
 * A world segment as canvas pixels, cut at the near plane: a line that runs behind the camera
 * would otherwise project to the wrong side of the screen. Null when all of it is behind.
 */
export function screenSegment(from: THREE.Vector3, to: THREE.Vector3, camera: THREE.PerspectiveCamera, width: number, height: number):
  { x1: number; y1: number; x2: number; y2: number } | null {
  a.copy(from).applyMatrix4(camera.matrixWorldInverse);
  b.copy(to).applyMatrix4(camera.matrixWorldInverse);
  const near = -camera.near;
  if (a.z > near && b.z > near) return null;
  if (a.z > near) a.lerp(b, (a.z - near) / (a.z - b.z));
  else if (b.z > near) b.lerp(a, (b.z - near) / (b.z - a.z));
  const p = toPixels(a, camera, width, height), q = toPixels(b, camera, width, height);
  return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
}

/** SVG path data for world segments, skipping what lies behind the camera. */
export function outlinePath(segments: readonly (readonly [THREE.Vector3, THREE.Vector3])[], camera: THREE.PerspectiveCamera, width: number, height: number): string {
  let d = '';
  for (const [from, to] of segments) {
    const s = screenSegment(from, to, camera, width, height);
    if (s) d += `M${s.x1.toFixed(1)} ${s.y1.toFixed(1)}L${s.x2.toFixed(1)} ${s.y2.toFixed(1)}`;
  }
  return d;
}
