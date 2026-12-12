import type { Floor, FurnitureItem, Point, Stair, Wall } from '$lib/models/types';
import { furnitureElevation } from './furnitureElevation';
import { WALL_SNAP_DIST, worldToScreen, type CanvasState } from './canvasInteraction';
import { getFurnitureSize } from './furnitureCatalog';
import { stairOutline } from './stairOpenings';

// A dragged stair sits flush against what it comes near: a wall face (either side of the wall), or the edge
// of a column or a piece of furniture. Unlike furniture, which turns its back to the wall, a stair keeps its
// rotation and only moves: the edge of its outline that faces the surface is brought onto it. A second
// surface at an angle to the first is honoured too, so the stair slides into a corner.

/** A flat surface a stair can stand against: a segment, and the unit normal pointing away from the solid. */
export interface SnapFace { a: Point; b: Point; nx: number; ny: number }

function rectFaces(centre: Point, width: number, depth: number, rotation: number): SnapFace[] {
  const angle = rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const corner = (x: number, y: number) => ({ x: centre.x + x * c - y * s, y: centre.y + x * s + y * c });
  const corners = [corner(-width / 2, -depth / 2), corner(width / 2, -depth / 2), corner(width / 2, depth / 2), corner(-width / 2, depth / 2)];
  const normals = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  return corners.map((a, i) => ({ a, b: corners[(i + 1) % 4], nx: normals[i][0] * c - normals[i][1] * s, ny: normals[i][0] * s + normals[i][1] * c }));
}

/** Whether a point lies in a wall's body (its centre line widened to its thickness, with square ends). */
function inWall(p: Point, wall: Wall): boolean {
  const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
  if (length < 1) return false;
  const along = ((p.x - wall.start.x) * dx + (p.y - wall.start.y) * dy) / length, across = Math.abs((p.x - wall.start.x) * dy - (p.y - wall.start.y) * dx) / length;
  const half = wall.thickness / 2 + 0.5;
  return along >= -half && along <= length + half && across <= half;
}

/** Furniture a stair can stand against: what stands on the floor. Not a rug or anything else flat, and not
 *  what hangs on a wall or from the ceiling. */
export function standsOnFloor(item: FurnitureItem): boolean {
  return furnitureElevation(item) < FLOOR_OBSTACLE && getFurnitureSize(item).height >= FLOOR_OBSTACLE;
}
/** Lower than this, an item is on the floor; flatter than this, it is no obstacle. In cm. */
const FLOOR_OBSTACLE = 5;

/** Every surface on the floor a stair can snap to. Curved walls have none; a round column offers the square
 *  around it. A wall's end that lies inside another wall (a corner, a T junction) is not a surface: nothing
 *  can stand against it. Pass only what is shown: a hidden layer's elements are not obstacles. */
export function stairSnapFaces(floor: Pick<Floor, 'walls' | 'columns' | 'furniture'>): SnapFace[] {
  const faces: SnapFace[] = [];
  for (const wall of floor.walls) {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
    if (length < 1 || wall.curvePoint) continue;
    const [sideA, endCap, sideB, startCap] = rectFaces({ x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 }, length, wall.thickness, Math.atan2(dy, dx) * 180 / Math.PI);
    faces.push(sideA, sideB);
    for (const [cap, end] of [[endCap, wall.end], [startCap, wall.start]] as const) {
      if (!floor.walls.some(other => other !== wall && inWall(end, other))) faces.push(cap);
    }
  }
  for (const column of floor.columns ?? []) faces.push(...rectFaces(column.position, column.diameter, column.diameter, column.shape === 'square' ? column.rotation : 0));
  for (const item of floor.furniture) {
    if (!standsOnFloor(item)) continue;
    const size = getFurnitureSize(item);
    faces.push(...rectFaces(item.position, size.width, size.depth, item.rotation));
  }
  return faces;
}

/** The stair's own edges, with normals pointing out of it. A spiral stair stands in the square around it. */
function stairEdges(stair: Stair): SnapFace[] {
  if (stair.stairType === 'spiral') { const side = Math.min(stair.width, stair.depth); return rectFaces(stair.position, side, side, stair.rotation); }
  const outline = stairOutline(stair);
  const turn = Math.sign(outline.reduce((sum, p, i) => { const q = outline[(i + 1) % outline.length]; return sum + p.x * q.y - q.x * p.y; }, 0)) || 1;
  return outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length], length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { a, b, nx: turn * (b.y - a.y) / length, ny: -turn * (b.x - a.x) / length };
  });
}

const PARALLEL = Math.cos(2 * Math.PI / 180), ANGLED = Math.sin(10 * Math.PI / 180);

/** Surfaces a stair edge faces squarely, lies alongside, and is within `reach` of: each with how far the stair
 *  must move along the surface's normal to touch it. */
function touching(stair: Stair, faces: SnapFace[], reach: number): { face: SnapFace; shift: number }[] {
  const found: { face: SnapFace; shift: number }[] = [];
  for (const edge of stairEdges(stair)) for (const face of faces) {
    if (edge.nx * face.nx + edge.ny * face.ny > -PARALLEL) continue;
    const shift = (face.a.x - edge.a.x) * face.nx + (face.a.y - edge.a.y) * face.ny;
    if (Math.abs(shift) > reach) continue;
    const ux = -face.ny, uy = face.nx, along = (p: Point) => (p.x - face.a.x) * ux + (p.y - face.a.y) * uy;
    const [e0, e1] = [along(edge.a), along(edge.b)].sort((x, y) => x - y), [f0, f1] = [0, along(face.b)].sort((x, y) => x - y);
    if (Math.min(e1, f1) - Math.max(e0, f0) > 1) found.push({ face, shift });
  }
  return found.sort((x, y) => Math.abs(x.shift) - Math.abs(y.shift));
}

/** Without the last digits of floating-point noise, so a stair against a face at 10 cm is saved at 60, not 59.99999999999999. */
const tidy = (p: Point): Point => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 });

/** The stair's position made flush with the nearest surface, and with a second one at an angle to it when
 *  that is within reach too. `faces` in the result are the surfaces it now touches; none means no change. */
export function snapStairFlush(stair: Stair, position: Point, faces: SnapFace[], reach = WALL_SNAP_DIST): { position: Point; faces: SnapFace[] } {
  const first = touching({ ...stair, position }, faces, reach)[0];
  if (!first) return { position, faces: [] };
  const one = { x: position.x + first.face.nx * first.shift, y: position.y + first.face.ny * first.shift };
  // Keep touching the first surface: the second is reached by sliding along it.
  const ux = -first.face.ny, uy = first.face.nx;
  for (const next of touching({ ...stair, position: one }, faces, reach)) {
    const across = ux * next.face.nx + uy * next.face.ny;
    if (Math.abs(across) < ANGLED) continue;
    const slide = next.shift / across;
    if (Math.abs(slide) > reach * 2) continue;
    return { position: tidy({ x: one.x + ux * slide, y: one.y + uy * slide }), faces: [first.face, next.face] };
  }
  return { position: tidy(one), faces: [first.face] };
}

/** Where a dragged stair goes. Near a surface it stands flush against it and keeps the snap grid only along
 *  that surface, as furniture does against a wall; elsewhere it is on the grid. With `free` (Alt held) it
 *  follows the pointer exactly. `flush` is the Snap to Walls setting. */
export function stairDragTarget(floor: Pick<Floor, 'walls' | 'columns' | 'furniture' | 'stairs'>, stairId: string, pointer: Point,
  snap: (value: number) => number, flush: boolean, free: boolean): { position: Point; faces: SnapFace[] } {
  const stair = floor.stairs?.find(s => s.id === stairId);
  if (free || !stair) return { position: pointer, faces: [] };
  const grid = { x: snap(pointer.x), y: snap(pointer.y) };
  if (!flush) return { position: grid, faces: [] };
  const faces = stairSnapFaces(floor), near = snapStairFlush(stair, pointer, faces);
  if (near.faces.length !== 1) return near.faces.length ? near : snapStairFlush(stair, grid, faces);
  // One surface: slide along it to the grid, which may bring a second surface within reach.
  const ux = -near.faces[0].ny, uy = near.faces[0].nx, along = (grid.x - near.position.x) * ux + (grid.y - near.position.y) * uy;
  const slid = snapStairFlush(stair, { x: near.position.x + ux * along, y: near.position.y + uy * along }, faces);
  return slid.faces.length ? slid : near;
}

/** Marks the surfaces the dragged stair sits against, as the wall indicator of a dragged furniture item does. */
export function drawSnapFaces(cs: CanvasState, faces: SnapFace[]): void {
  const { ctx } = cs;
  if (!faces.length) return;
  ctx.save();
  ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2; ctx.setLineDash([6, 3]);
  for (const face of faces) {
    const a = worldToScreen(cs, face.a.x, face.a.y), b = worldToScreen(cs, face.b.x, face.b.y);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}
