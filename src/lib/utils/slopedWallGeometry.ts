import * as THREE from 'three';

/** A wall piece: a box whose top may slope from `topYLeft` to `topYRight`. Its faces are six material
 * groups: +X, −X, top, bottom, front (+Z) and back (−Z).
 *
 * With `cuts` (local x positions inside the piece) the front and the back are divided there into runs,
 * so that a run can be painted on its own (a room's wall colour, see roomWallColors.ts). The groups are
 * then: the four faces above, the front runs from left to right, the back runs from left to right. The
 * other faces and the outline stay one piece, so a cut shows no seam. */
export function createSlopedBoxGeometry(
  width: number,
  thickness: number,
  bottomY: number,
  topYLeft: number,
  topYRight: number,
  cuts: number[] = []
): THREE.BufferGeometry {
  const hLeft = topYLeft - bottomY;
  const hRight = topYRight - bottomY;
  if (hLeft === hRight && !cuts.length) {
    const h = Math.max(0, hLeft);
    const geo = new THREE.BoxGeometry(width, h, thickness);
    geo.translate(0, bottomY + h / 2, 0);
    return geo;
  }

  const hw = width / 2;
  const ht = thickness / 2;
  const yb = bottomY;
  const ytl = Math.max(yb, topYLeft);
  const ytr = Math.max(yb, topYRight);
  const topAt = (x: number) => x === -hw ? ytl : x === hw ? ytr : ytl + (ytr - ytl) * (x + hw) / width;
  const edges = [-hw, ...cuts, hw];

  // Four vertices per face; the front and the back have one face per run.
  const positions = [
    // +X face (right)
    hw, yb, +ht,   hw, yb, -ht,   hw, ytr, -ht,   hw, ytr, +ht,
    // -X face (left)
    -hw, yb, -ht,  -hw, yb, +ht,  -hw, ytl, +ht,  -hw, ytl, -ht,
    // +Y face (top sloped)
    -hw, ytl, +ht,  hw, ytr, +ht,  hw, ytr, -ht, -hw, ytl, -ht,
    // -Y face (bottom)
    -hw, yb, -ht,   hw, yb, -ht,   hw, yb, +ht,  -hw, yb, +ht,
  ];

  const dx = width;
  const dy = ytr - ytl;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const normals = [
    // +X face
    1, 0, 0,  1, 0, 0,  1, 0, 0,  1, 0, 0,
    // -X face
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
    // +Y face
    nx, ny, 0,  nx, ny, 0,  nx, ny, 0,  nx, ny, 0,
    // -Y face
    0, -1, 0,  0, -1, 0,  0, -1, 0,  0, -1, 0,
  ];
  // +Z faces (front / interior), then -Z faces (back / exterior)
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1], b = edges[i];
    positions.push(a, yb, +ht,   b, yb, +ht,   b, topAt(b), +ht,   a, topAt(a), +ht);
    normals.push(0, 0, 1,   0, 0, 1,   0, 0, 1,   0, 0, 1);
  }
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1], b = edges[i];
    positions.push(b, yb, -ht,   a, yb, -ht,   a, topAt(a), -ht,   b, topAt(b), -ht);
    normals.push(0, 0, -1,  0, 0, -1,  0, 0, -1,  0, 0, -1);
  }

  const faces = positions.length / 12;
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < faces; i++) {
    uvs.push(0, 0,  1, 0,  1, 1,  0, 1);
    const offset = i * 4;
    indices.push(offset, offset + 1, offset + 2);
    indices.push(offset, offset + 2, offset + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);

  for (let i = 0; i < faces; i++) {
    geo.addGroup(i * 6, 6, i);
  }

  return geo;
}

/** Real-world size of one wall texture tile, in centimetres. */
export const WALL_TEXTURE_TILE_CM = 200;

/** Map the UVs of a createSlopedBoxGeometry wall piece in wall units, so a texture
 * tile covers the same `tile` centimetres on every piece and face and the pattern runs
 * on across the pieces cut around openings and along curves. `along` is the distance
 * from the wall's start to the piece's local origin. Each face keeps BoxGeometry's
 * texture orientation; the top keeps it at any slope. */
export function mapWallUVs(geometry: THREE.BufferGeometry, along: number, tile = WALL_TEXTURE_TILE_CM) {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const x = along + position.getX(i), y = position.getY(i), z = position.getZ(i);
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    let u: number, v: number;
    if (Math.abs(nz) > 0.5) { u = nz > 0 ? x : -x; v = y; } // interior and exterior faces
    else if (Math.abs(ny) > 1e-6) { u = x; v = ny > 0 ? -z : z; } // top, bottom, sills and heads
    else { u = nx > 0 ? -z : z; v = y; } // vertical wall ends and opening reveals
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return geometry;
}
