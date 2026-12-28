/**
 * Wall straightening for RoomPlan imports: snap near-axis walls to their axis, then join
 * nearby wall ends into corners. Used by roomplanImport.ts.
 */

import type { FurnitureItem, Point, Wall } from '$lib/models/types';

/**
 * How nearby wall ends become one corner.
 * - 'average': every end moves to the cluster's mean point. This is what files that carry their
 *   own import options have always had, and it can turn a wall.
 * - 'intersection': ends meet where their wall lines cross, so no wall turns; a join that would
 *   still turn an oblique wall by more than MAX_OBLIQUE_TURN is left open. Raw captures use this.
 */
export type CornerJoin = 'average' | 'intersection';

/** Most a corner join may turn a wall that is not on an axis, in degrees. */
export const MAX_OBLIQUE_TURN = 1;

/**
 * Straighten walls: snap near-horizontal/vertical walls to axis-aligned,
 * then merge nearby endpoints so corners meet cleanly.
 */
export function straightenWalls(walls: Wall[], angleTolerance = 5, mergeDistance = 15, cornerJoin: CornerJoin = 'average'): void {
  const tolRad = (angleTolerance * Math.PI) / 180;

  // Pass 1: Snap walls that are nearly axis-aligned
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const angle = Math.atan2(dy, dx);
    const len = Math.hypot(dx, dy);
    if (len < 1) continue;

    // Check if near 0°, 90°, 180°, 270°
    const snappedAngle = [0, Math.PI / 2, Math.PI, -Math.PI / 2, -Math.PI].find(
      a => angleDiff(angle, a) < tolRad
    );

    if (snappedAngle !== undefined) {
      // Recalculate endpoints from midpoint + snapped angle
      const mx = (wall.start.x + wall.end.x) / 2;
      const my = (wall.start.y + wall.end.y) / 2;
      const halfLen = len / 2;
      const cdx = Math.cos(snappedAngle) * halfLen;
      const cdy = Math.sin(snappedAngle) * halfLen;
      wall.start.x = Math.round(mx - cdx);
      wall.start.y = Math.round(my - cdy);
      wall.end.x = Math.round(mx + cdx);
      wall.end.y = Math.round(my + cdy);
    }
  }

  // Pass 2: Merge nearby endpoints
  if (cornerJoin === 'intersection') joinWallEnds(walls, mergeDistance);
  else mergeEndpoints(walls, mergeDistance);
}

/** Normalize angle to [-π, π) */
function normalizeAngle(a: number): number {
  a = a % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Smallest absolute angular difference */
export function angleDiff(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

/** Merge nearby wall endpoints to cluster average */
export function mergeEndpoints(walls: Wall[], mergeDistance: number): void {
  const endpoints: { wall: Wall; which: 'start' | 'end' }[] = [];
  for (const wall of walls) {
    endpoints.push({ wall, which: 'start' });
    endpoints.push({ wall, which: 'end' });
  }

  const merged = new Set<number>();
  for (let i = 0; i < endpoints.length; i++) {
    if (merged.has(i)) continue;
    const pi = endpoints[i].which === 'start' ? endpoints[i].wall.start : endpoints[i].wall.end;
    const cluster = [i];

    for (let j = i + 1; j < endpoints.length; j++) {
      if (merged.has(j)) continue;
      const pj = endpoints[j].which === 'start' ? endpoints[j].wall.start : endpoints[j].wall.end;
      if (Math.hypot(pi.x - pj.x, pi.y - pj.y) < mergeDistance) {
        cluster.push(j);
      }
    }

    if (cluster.length > 1) {
      let ax = 0, ay = 0;
      for (const idx of cluster) {
        const p = endpoints[idx].which === 'start' ? endpoints[idx].wall.start : endpoints[idx].wall.end;
        ax += p.x; ay += p.y;
      }
      ax = Math.round(ax / cluster.length);
      ay = Math.round(ay / cluster.length);

      for (const idx of cluster) {
        const ep = endpoints[idx];
        if (ep.which === 'start') { ep.wall.start.x = ax; ep.wall.start.y = ay; }
        else { ep.wall.end.x = ax; ep.wall.end.y = ay; }
        merged.add(idx);
      }
    }
  }
}

type WallEnd = { wall: Wall; which: 'start' | 'end' };

const endPoint = (end: WallEnd): Point => end.wall[end.which];
const farPoint = (end: WallEnd): Point => end.wall[end.which === 'start' ? 'end' : 'start'];

/** A wall on an axis, as straightening leaves the walls it snaps; those are joined as they always were. */
function onAxis(wall: Wall): boolean {
  return Math.abs(wall.end.x - wall.start.x) < 1e-6 || Math.abs(wall.end.y - wall.start.y) < 1e-6;
}

/** Degrees a wall turns when this end moves to `target` and its other end stays. */
function turnTo(end: WallEnd, target: Point): number {
  const far = farPoint(end), at = endPoint(end);
  const ax = at.x - far.x, ay = at.y - far.y, bx = target.x - far.x, by = target.y - far.y;
  // A target on the wall's other end would leave no wall to measure.
  if (Math.hypot(bx, by) < 1) return Infinity;
  return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) * 180 / Math.PI;
}

/**
 * Where a group of wall ends should meet: the point nearest to all of their wall lines (for two
 * walls, where the lines cross), so each end only slides along its own wall. Parallel walls have
 * no such point, and nearly parallel ones cross far away; those meet at the mean of the ends.
 */
function meetingPoint(lines: WallEnd[], others: WallEnd[], reach: number): Point {
  let sxx = 0, sxy = 0, syy = 0, bx = 0, by = 0;
  for (const end of lines) {
    const p = endPoint(end), far = farPoint(end);
    const length = Math.hypot(p.x - far.x, p.y - far.y);
    if (length < 1e-9) continue;
    const dx = (p.x - far.x) / length, dy = (p.y - far.y) / length;
    // Projection onto the wall's normal: I − d·dᵀ.
    const nxx = 1 - dx * dx, nxy = -dx * dy, nyy = 1 - dy * dy;
    sxx += nxx; sxy += nxy; syy += nyy;
    bx += nxx * p.x + nxy * p.y; by += nxy * p.x + nyy * p.y;
  }
  const det = sxx * syy - sxy * sxy;
  if (det > 1e-9) {
    const crossing = { x: (syy * bx - sxy * by) / det, y: (sxx * by - sxy * bx) / det };
    if (lines.every(end => Math.hypot(endPoint(end).x - crossing.x, endPoint(end).y - crossing.y) <= reach)) return crossing;
  }
  const all = [...lines, ...others].map(endPoint);
  return { x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length };
}

/**
 * Join nearby wall ends without turning oblique walls. Ends are grouped as mergeEndpoints groups
 * them. A wall with both ends in one group is shorter than the join distance and collapses, as
 * before (dropCollapsedWalls removes it). An end whose wall is not on an axis and would turn by
 * more than MAX_OBLIQUE_TURN is left where it is and the rest of the group is joined without it.
 */
export function joinWallEnds(walls: Wall[], mergeDistance: number): void {
  const ends: WallEnd[] = walls.flatMap(wall => [{ wall, which: 'start' as const }, { wall, which: 'end' as const }]);
  // Decided once: a join may tilt an axis wall, as it always could, and that must not turn it into an oblique one.
  const axisWalls = new Set(walls.filter(onAxis));
  const joined = new Set<number>();
  for (let i = 0; i < ends.length; i++) {
    if (joined.has(i)) continue;
    const seed = endPoint(ends[i]);
    const cluster = [i];
    for (let j = i + 1; j < ends.length; j++) {
      if (joined.has(j)) continue;
      const p = endPoint(ends[j]);
      if (Math.hypot(seed.x - p.x, seed.y - p.y) < mergeDistance) cluster.push(j);
    }
    if (cluster.length < 2) continue;

    const inCluster = (wall: Wall) => cluster.filter(index => ends[index].wall === wall).length;
    const collapsing = cluster.filter(index => inCluster(ends[index].wall) === 2);
    let meeting = cluster.filter(index => inCluster(ends[index].wall) === 1);
    let target: Point | null = null;
    while (meeting.length + collapsing.length >= 2) {
      const candidate = meetingPoint(meeting.map(index => ends[index]), collapsing.map(index => ends[index]), mergeDistance * 2);
      const turned = meeting.filter(index => !axisWalls.has(ends[index].wall) && turnTo(ends[index], candidate) > MAX_OBLIQUE_TURN);
      if (turned.length === 0) { target = candidate; break; }
      meeting = meeting.filter(index => !turned.includes(index));
    }
    if (!target) continue;

    const members = [...meeting, ...collapsing];
    // Whole centimetres where every wall is on an axis, as before; rounding would turn an oblique wall.
    if (members.every(index => axisWalls.has(ends[index].wall))) target = { x: Math.round(target.x), y: Math.round(target.y) };
    // The crossing is computed, so it can miss an axis wall's own line by a rounding error; put it back on.
    for (const index of members) {
      const far = farPoint(ends[index]);
      if (!axisWalls.has(ends[index].wall)) continue;
      if (Math.abs(target.x - far.x) < 1e-6) target.x = far.x;
      if (Math.abs(target.y - far.y) < 1e-6) target.y = far.y;
    }
    for (const index of members) {
      const p = endPoint(ends[index]);
      p.x = target.x; p.y = target.y;
      joined.add(index);
    }
  }
}

/**
 * Turn the whole layout as one rigid piece so its dominant wall direction (weighted by wall length, folded
 * over 90°) lies on the nearest axis. Angles between walls do not change. Furniture and extra points (room
 * label anchors) ride the same rotation, about the centre of the wall ends. Returns the rotation in radians.
 */
export function turnToDominantAxis(walls: Wall[], furniture?: FurnitureItem[], extraPoints?: Point[]): number {
  let sinSum = 0, cosSum = 0, cx = 0, cy = 0;
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy);
    cx += wall.start.x + wall.end.x;
    cy += wall.start.y + wall.end.y;
    if (len < 1) continue;
    const angle = Math.atan2(dy, dx) * 4;
    sinSum += Math.sin(angle) * len;
    cosSum += Math.cos(angle) * len;
  }
  if (walls.length === 0) return 0;
  cx /= walls.length * 2; cy /= walls.length * 2;
  const dominantAngle = Math.atan2(sinSum, cosSum) / 4;

  let bestAxis = 0, bestDiff = Infinity;
  for (const axis of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const diff = angleDiff(dominantAngle, axis);
    if (diff < bestDiff) { bestDiff = diff; bestAxis = axis; }
  }
  const rotationAngle = bestAxis - dominantAngle;
  rotateLayout(rotationAngle, { x: cx, y: cy }, walls, furniture, extraPoints);
  return rotationAngle;
}

function rotateLayout(rotationAngle: number, centre: Point, walls: Wall[], furniture?: FurnitureItem[], extraPoints?: Point[]): void {
  const cosR = Math.cos(rotationAngle), sinR = Math.sin(rotationAngle);
  const rotatePoint = (p: Point) => {
    const dx = p.x - centre.x, dy = p.y - centre.y;
    p.x = centre.x + dx * cosR - dy * sinR;
    p.y = centre.y + dx * sinR + dy * cosR;
  };
  for (const wall of walls) { rotatePoint(wall.start); rotatePoint(wall.end); }
  for (const item of furniture ?? []) {
    rotatePoint(item.position);
    item.rotation = (item.rotation ?? 0) + (rotationAngle * 180) / Math.PI;
  }
  for (const point of extraPoints ?? []) rotatePoint(point);
}

/** One wall's direction as an offset from its nearest axis, in radians within (-45°, 45°], and its length. */
export interface WallDirection { offset: number; length: number }
const QUARTER = Math.PI / 2;
const fold = (angle: number) => angle - Math.round(angle / QUARTER) * QUARTER;
export const wallDirection = (dx: number, dy: number): WallDirection => ({ offset: fold(Math.atan2(dy, dx)), length: Math.hypot(dx, dy) });

/**
 * Where the layout's main walls point, as an offset from the axes in radians: the middle of the group of walls
 * that share a direction (parallel or at right angles, within `sameDirection` degrees) and have the greatest
 * total length. Walls at other angles (a cut corner, a bay) have no say in it.
 */
export function mainWallOffset(dirs: WallDirection[], sameDirection = 2.5): number {
  const same = (sameDirection * Math.PI) / 180;
  if (dirs.length === 0) return 0;
  let best = 0, bestLength = -1;
  for (const candidate of dirs) {
    let total = 0, weighted = 0;
    for (const other of dirs) {
      const apart = fold(other.offset - candidate.offset);
      if (Math.abs(apart) <= same) { total += other.length; weighted += apart * other.length; }
    }
    // On a tie the group nearer an axis wins, so an already square layout stays where it is.
    const offset = candidate.offset + weighted / total;
    if (total > bestLength + 1e-6 || (Math.abs(total - bestLength) <= 1e-6 && Math.abs(offset) < Math.abs(best))) {
      bestLength = total; best = offset;
    }
  }
  // A scan often leaves the horizontal walls tilted one way and the vertical ones the other. Settle on the middle
  // of everything near the main group (twice the tolerance), so both sets end up close enough to snap.
  let total = 0, weighted = 0;
  for (const dir of dirs) {
    const apart = fold(dir.offset - best);
    if (Math.abs(apart) <= same * 2) { total += dir.length; weighted += apart * dir.length; }
  }
  return best + weighted / total;
}

/** Walls further than this from the main walls' axes are meant to be at an angle; scan noise stays well below it. Degrees. */
export const OBLIQUE_FROM = 10;
/** Shorter walls than this, in metres, do not decide anything: door reveals, scan fragments. */
const OBLIQUE_MIN_LENGTH_M = 0.25;

/**
 * Does this layout have a wall that is clearly neither parallel nor square to its main walls? Lengths are metres.
 * Decides the import default for a raw scan: with such a wall the scanned angles are kept, without one every wall
 * is forced to a right angle as before.
 */
export function hasObliqueWall(dirs: WallDirection[]): boolean {
  const main = mainWallOffset(dirs), limit = (OBLIQUE_FROM * Math.PI) / 180;
  return dirs.some(dir => dir.length >= OBLIQUE_MIN_LENGTH_M && Math.abs(fold(dir.offset - main)) > limit);
}

/**
 * Turn the whole layout as one rigid piece so that its main walls lie exactly on an axis: the group of walls that
 * share a direction (parallel or at right angles, within `sameDirection` degrees: the snap tolerance, so the group
 * is the walls that straightening will then put on the axes) and have the greatest total length.
 * Unlike turnToDominantAxis, walls at other angles (a cut corner, a bay) have no say in it, so the walls that were
 * square to each other in the scan land on the axes and every other wall keeps its angle to them. A layout whose main walls are
 * already within the tolerance of an axis is not touched. Returns the rotation in radians.
 */
export function turnMainWallsToAxis(walls: Wall[], furniture?: FurnitureItem[], extraPoints?: Point[], sameDirection = 2.5): number {
  const same = (sameDirection * Math.PI) / 180;
  const dirs: WallDirection[] = [];
  let cx = 0, cy = 0;
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, length = Math.hypot(dx, dy);
    cx += wall.start.x + wall.end.x;
    cy += wall.start.y + wall.end.y;
    if (length >= 1) dirs.push(wallDirection(dx, dy));
  }
  if (dirs.length === 0) return 0;
  const best = mainWallOffset(dirs, sameDirection);
  // Already within the snap tolerance of the axes: leave the scan where it is and let snapping do the rest.
  if (Math.abs(best) <= same) return 0;
  rotateLayout(-best, { x: cx / (walls.length * 2), y: cy / (walls.length * 2) }, walls, furniture, extraPoints);
  return -best;
}
