import type { Floor, Project, Wall } from '$lib/models/types';
import { getWallEndHeight, getWallStartHeight } from '$lib/models/types';
import { wallPathSpans } from './wallProfiles';
import { FLAT_ROOF_THICKNESS, HALF_HIP_SHARE, MANSARD_BREAK_HEIGHT, MANSARD_MAX_RUN_SHARE, MANSARD_TOP_PITCH, RIDGE_SHAPES, SHED_HIGH_SIDE,
  pitchSlope, roofOf, type PlanRect, type RidgeAxis, type RoofSpec } from './plotSite';

/**
 * The shape of a simple roof (`floors[].roof`, read by utils/plotSite.ts) as plain numbers: no
 * renderer is needed to build or test it. utils/viewer3d/scenePlot.ts turns the result into a mesh.
 *
 * A roof stands on the axis-aligned rectangle around the outer faces of its floor's walls, grown by
 * the overhang on every side: an L-shaped floor gets one roof over its bounding rectangle. Its eaves
 * are at the top of the floor's highest wall. Every shape is a closed solid with a flat underside at
 * the eaves, so it looks right from above and from inside the rooms. What each value of the file
 * means (which slope `pitch` is, where a shed is high, …) is set by the constants in plotSite.ts.
 */

/** A corner of a roof: plan centimetres, and `z` centimetres above the eaves. */
export interface RoofPoint { x: number; y: number; z: number }

/** A closed solid: each face is a flat convex polygon, given as indices into `points`. Every edge belongs to exactly two faces. */
export interface RoofSolid { points: RoofPoint[]; faces: number[][] }

/** A floor's roof, ready to draw. */
export interface FloorRoof {
  spec: RoofSpec;
  /** The footprint: the walls' outer faces plus the overhang. */
  rect: PlanRect;
  /** The eaves above the floor's own surface, in centimetres: the top of its highest wall. */
  eaves: number;
  solid: RoofSolid;
}

/** The walls the 3D view draws: it leaves out a wall shorter than a centimetre. */
function drawnSpans(wall: Wall) {
  const spans = wallPathSpans(wall).map(span => ({ ...span, length: Math.hypot(span.end.x - span.start.x, span.end.y - span.start.y) }));
  const total = spans.reduce((sum, span) => sum + span.length, 0);
  return total >= 1 ? spans.filter(span => span.length > 0) : [];
}

/**
 * The rectangle a floor's roof covers: around the outer faces of its walls (each wall's thickness
 * included, a curved wall by the facets it is drawn with), grown by `overhang` on every side. Null
 * for a floor without walls. `minThickness` is the least thickness the view draws a wall with.
 */
export function roofFootprint(walls: readonly Wall[], overhang = 0, minThickness = 0): PlanRect | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const wall of walls) {
    const half = (Number.isFinite(wall.thickness) ? Math.max(wall.thickness, minThickness) : minThickness) / 2;
    for (const { start, end, length } of drawnSpans(wall)) {
      const nx = -(end.y - start.y) / length * half, ny = (end.x - start.x) / length * half;
      for (const point of [start, end]) for (const side of [-1, 1]) {
        const x = point.x + side * nx, y = point.y + side * ny;
        minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
  }
  if (![minX, minY, maxX, maxY, overhang].every(Number.isFinite)) return null;
  return { minX: minX - overhang, minY: minY - overhang, maxX: maxX + overhang, maxY: maxY + overhang };
}

/** The top of the highest wall above the floor's surface, in centimetres: where the eaves sit. Null without walls. */
export function eavesHeight(walls: readonly Wall[]): number | null {
  const tops = walls.filter(wall => drawnSpans(wall).length).map(wall => Math.max(getWallStartHeight(wall), getWallEndHeight(wall)));
  return tops.length ? Math.max(...tops) : null;
}

/** The roof in its own frame: `a` runs along the ridge from 0 to `length`, `c` across it from −`half` to +`half`, `z` up from the eaves. */
interface Frame { length: number; half: number; at(a: number, c: number, z: number): RoofPoint }

function frameAlong(rect: PlanRect, axis: RidgeAxis): Frame {
  const width = rect.maxX - rect.minX, depth = rect.maxY - rect.minY;
  return axis === 'x'
    ? { length: width, half: depth / 2, at: (a, c, z) => ({ x: rect.minX + a, y: (rect.minY + rect.maxY) / 2 + c, z }) }
    : { length: depth, half: width / 2, at: (a, c, z) => ({ x: (rect.minX + rect.maxX) / 2 + c, y: rect.minY + a, z }) };
}

const longerSide = (rect: PlanRect): RidgeAxis => rect.maxX - rect.minX >= rect.maxY - rect.minY ? 'x' : 'y';

/** The axis a roof's ridge runs along: the file's `ridge` for the shapes that follow it, else the longer side. */
export function ridgeAxis(spec: RoofSpec, rect: PlanRect): RidgeAxis {
  return RIDGE_SHAPES.includes(spec.shape) && spec.ridge ? spec.ridge : longerSide(rect);
}

/** The four eaves corners, going round: (0, −half), (length, −half), (length, +half), (0, +half). */
const corners = (f: Frame, z = 0) => [f.at(0, -f.half, z), f.at(f.length, -f.half, z), f.at(f.length, f.half, z), f.at(0, f.half, z)];

function slab(f: Frame, thickness: number): RoofPoint[][] {
  const [b0, b1, b2, b3] = corners(f), [t0, t1, t2, t3] = corners(f, thickness);
  return [[b0, b1, b2, b3], [t0, t1, t2, t3], [b0, b1, t1, t0], [b1, b2, t2, t1], [b2, b3, t3, t2], [b3, b0, t0, t3]];
}

/** Two slopes meeting at the ridge, and a vertical gable triangle at each end. */
function gable(f: Frame, rise: number): RoofPoint[][] {
  const [b0, b1, b2, b3] = corners(f), r0 = f.at(0, 0, rise), r1 = f.at(f.length, 0, rise);
  return [[b0, b1, b2, b3], [b0, b1, r1, r0], [b2, b3, r0, r1], [b3, b0, r0], [b1, b2, r1]];
}

/** A gable roof whose gable ends are clipped by a small hip over the top HALF_HIP_SHARE of their height. */
function halfHip(f: Frame, rise: number): RoofPoint[][] {
  const [b0, b1, b2, b3] = corners(f), { length, half } = f;
  const clip = (1 - HALF_HIP_SHARE) * rise, inset = HALF_HIP_SHARE * half;
  // At the roof's own pitch the small hip runs in as far as it is wide; on a very short roof the two meet in the middle.
  const run = Math.min(inset, length / 2);
  const r0 = f.at(run, 0, rise), r1 = f.at(length - run, 0, rise);
  const c0 = f.at(0, -inset, clip), c1 = f.at(length, -inset, clip), c2 = f.at(length, inset, clip), c3 = f.at(0, inset, clip);
  return [[b0, b1, b2, b3], [b0, b1, c1, r1, r0, c0], [b2, b3, c3, r0, r1, c2], [b3, b0, c0, c3], [b1, b2, c2, c1], [c0, r0, c3], [c1, c2, r1]];
}

/** One slope from the high edge on SHED_HIGH_SIDE down to the eaves opposite, a wall under the high edge and a triangle at each end. */
function shed(f: Frame, rise: number): RoofPoint[][] {
  const high = (SHED_HIGH_SIDE === 'min' ? -1 : 1) * f.half;
  const h0 = f.at(0, high, 0), h1 = f.at(f.length, high, 0), l0 = f.at(0, -high, 0), l1 = f.at(f.length, -high, 0);
  const t0 = f.at(0, high, rise), t1 = f.at(f.length, high, rise);
  return [[h0, h1, l1, l0], [t0, t1, l1, l0], [h0, h1, t1, t0], [h0, t0, l0], [h1, t1, l1]];
}

/** Four slopes of one pitch: the ridge is shorter than the roof by the hip run (half the span) at each end. A pyramid on a square. */
function hip(f: Frame, rise: number): RoofPoint[][] {
  const [b0, b1, b2, b3] = corners(f), run = Math.min(f.half, f.length / 2);
  const r0 = f.at(run, 0, rise), r1 = f.at(f.length - run, 0, rise);
  return [[b0, b1, b2, b3], [b0, b1, r1, r0], [b2, b3, r0, r1], [b3, b0, r0], [b1, b2, r1]];
}

/** Four triangles meeting at one apex over the centre. */
function pyramid(f: Frame, rise: number): RoofPoint[][] {
  const [b0, b1, b2, b3] = corners(f), apex = f.at(f.length / 2, 0, rise);
  return [[b0, b1, b2, b3], [b0, b1, apex], [b1, b2, apex], [b2, b3, apex], [b3, b0, apex]];
}

/** Steep slopes on all four sides up to the break, and a low hipped top above it. */
function mansard(f: Frame, pitch: number): RoofPoint[][] {
  const slope = pitchSlope(pitch), { length, half } = f;
  const run = Math.min(MANSARD_BREAK_HEIGHT / slope, MANSARD_MAX_RUN_SHARE * half), breakHeight = run * slope;
  const base = corners(f), [b0, b1, b2, b3] = base;
  const deck = [f.at(run, run - half, breakHeight), f.at(length - run, run - half, breakHeight), f.at(length - run, half - run, breakHeight), f.at(run, half - run, breakHeight)];
  const [d0, d1, d2, d3] = deck, topHalf = half - run, topRise = pitchSlope(Math.min(MANSARD_TOP_PITCH, pitch)) * topHalf;
  const r0 = f.at(run + topHalf, 0, breakHeight + topRise), r1 = f.at(length - run - topHalf, 0, breakHeight + topRise);
  return [base, [b0, b1, d1, d0], [b1, b2, d2, d1], [b2, b3, d3, d2], [b3, b0, d0, d3], [d0, d1, r1, r0], [d2, d3, r0, r1], [d3, d0, r0], [d1, d2, r1]];
}

/** A pitched shape that would rise less than this many centimetres is drawn as the flat slab: a solid that thin flickers on screen. */
const MIN_PITCHED_RISE = 1;

/** Faces given by their corners → shared points and index lists; a corner that coincides with its neighbour is dropped. */
function solidOf(faces: RoofPoint[][]): RoofSolid {
  const points: RoofPoint[] = [], known = new Map<string, number>();
  const indexOf = (point: RoofPoint) => {
    const key = [point.x, point.y, point.z].map(value => Math.round(value * 1e4)).join(',');
    if (!known.has(key)) { known.set(key, points.length); points.push(point); }
    return known.get(key)!;
  };
  return { points, faces: faces.map(face => face.map(indexOf).filter((index, i, all) => index !== all[(i + all.length - 1) % all.length])).filter(face => face.length >= 3) };
}

/**
 * The roof solid over `rect` (the footprint, overhang included). Null for a footprint without size.
 * A shape with no rise (`flat`, any shape at pitch 0, or one so shallow that it would rise less
 * than MIN_PITCHED_RISE) is a slab FLAT_ROOF_THICKNESS thick.
 * Rise above the eaves: tan(pitch) × half the span across the ridge for `gable` and `halfHip`; the
 * same over half the shorter side for `hip` and `pyramid`; tan(pitch) × the whole span for `shed`.
 */
export function roofSolid(spec: RoofSpec, rect: PlanRect): RoofSolid | null {
  const width = rect.maxX - rect.minX, depth = rect.maxY - rect.minY;
  if (![rect.minX, rect.minY, width, depth, spec.pitch].every(Number.isFinite) || width <= 0 || depth <= 0) return null;
  const f = frameAlong(rect, ridgeAxis(spec, rect)), slope = pitchSlope(spec.pitch);
  const pitched = (): RoofPoint[][] => {
    switch (spec.shape) {
      case 'gable': return gable(f, slope * f.half);
      case 'halfHip': return halfHip(f, slope * f.half);
      case 'shed': return shed(f, slope * f.half * 2);
      case 'hip': return hip(f, slope * f.half);
      case 'pyramid': return pyramid(f, slope * f.half);
      case 'mansard': return mansard(f, spec.pitch);
      case 'flat': return [];
    }
  };
  const solid = slope > 0 ? solidOf(pitched()) : null;
  return solid && solid.faces.length && roofRise(solid) >= MIN_PITCHED_RISE ? solid : solidOf(slab(f, FLAT_ROOF_THICKNESS));
}

/** How high the roof stands above its eaves, in centimetres. */
export function roofRise(solid: RoofSolid): number {
  return Math.max(...solid.points.map(point => point.z));
}

/** The roof of a floor: null when the file gives it none that can be drawn (plotSite.ts) or the floor has no walls to carry one. */
export function floorRoof(floor: Floor, minWallThickness = 0): FloorRoof | null {
  const spec = roofOf(floor);
  if (!spec) return null;
  const rect = roofFootprint(floor.walls, spec.overhang, minWallThickness), eaves = eavesHeight(floor.walls);
  const solid = rect && roofSolid(spec, rect);
  return rect && solid && eaves !== null ? { spec, rect, eaves, solid } : null;
}

/** Whether any floor of the project has a roof to draw. */
export function hasRoofs(project: Project | null | undefined): boolean {
  return !!project?.floors.some(floor => floorRoof(floor) !== null);
}

/**
 * The solid as triangles for a 3D scene whose axes are (plan x, height, plan y): nine numbers per
 * triangle, wound counter-clockwise seen from outside, so the faces show from outside and light
 * correctly. Every shape here is convex, which is what lets the centre decide which way a face looks.
 */
export function roofTriangles(solid: RoofSolid): number[] {
  const scene = solid.points.map(point => [point.x, point.z, point.y]);
  const centre = [0, 1, 2].map(axis => scene.reduce((sum, point) => sum + point[axis], 0) / scene.length);
  const triangles: number[] = [];
  for (const face of solid.faces) {
    // Newell's sum: the normal of a flat polygon whatever three corners it starts with.
    const normal = [0, 0, 0];
    for (const [i, index] of face.entries()) {
      const p = scene[index], q = scene[face[(i + 1) % face.length]];
      normal[0] += (p[1] - q[1]) * (p[2] + q[2]); normal[1] += (p[2] - q[2]) * (p[0] + q[0]); normal[2] += (p[0] - q[0]) * (p[1] + q[1]);
    }
    const first = scene[face[0]];
    const outward = normal[0] * (first[0] - centre[0]) + normal[1] * (first[1] - centre[1]) + normal[2] * (first[2] - centre[2]) >= 0;
    const ordered = outward ? face : [...face].reverse();
    for (let i = 1; i + 1 < ordered.length; i++) triangles.push(...scene[ordered[0]], ...scene[ordered[i]], ...scene[ordered[i + 1]]);
  }
  return triangles;
}
