import type { Floor, Point, Project } from '$lib/models/types';

/**
 * The plot a project file may describe: its boundary, and the simple roof a floor may have.
 * Read and show only (issue #176, the step after utils/buildings.ts). Nothing here writes to a project.
 *
 * The file's fields, both optional and both a host's own before the editor read them:
 * - `site.boundary`: the plot boundary as a list of `{ x, y }` points in plan centimetres. All floors
 *   of all buildings share one coordinate system, the plot's.
 * - `floors[].roof`: `{ shape, pitch, overhang, ridge }`, a simple roof over that floor's walls, set by
 *   a few values rather than drawn.
 *
 * Reading is forgiving, as in utils/buildings.ts: a value the editor cannot use is passed over (no
 * boundary, no roof) and stays in the file exactly as written.
 *
 * WHAT IS ASSUMED. The host has named these fields and given one example; it has not confirmed the
 * details. Everything the editor assumes about them is set in this file, by the constants and the two
 * readers below, so that a correction is made in one place. docs/project-package-v1.md ("The plot
 * boundary and simple roofs") has the same list in the same order; correct both together.
 *
 *  1. `site.boundary` is one outline of `{ x, y }` points, closed by joining the last point to the first.
 *  2. `pitch` is in degrees, 0 to 80 (pitchSlope, MIN_ROOF_PITCH, MAX_ROOF_PITCH).
 *  3. `overhang` is in centimetres past the outer wall faces, the same on all sides, at most 500
 *     (ROOF_OVERHANG_UNIT, MAX_ROOF_OVERHANG).
 *  4. `ridge` is the plan axis the ridge runs along; without it, the longer side. Only RIDGE_SHAPES follow it.
 *  5. The shape names are those of ROOF_SHAPES, spelled exactly so.
 *  6. The eaves are at the top of the walls of the floor that carries the roof, and the roof covers
 *     the bounding rectangle of those walls (roofFootprint and eavesHeight in roofGeometry.ts).
 *  7. A shed is high on SHED_HIGH_SIDE.
 *  8. A half-hip's small hips cut off HALF_HIP_SHARE of the gable.
 *  9. `hip` and `pyramid` slope alike on all four sides; off a square plan a pyramid's faces on the
 *     longer sides have the pitch (roofSolid in roofGeometry.ts).
 * 10. A mansard's `pitch` is its lower slope; MANSARD_BREAK_HEIGHT, MANSARD_MAX_RUN_SHARE and
 *     MANSARD_TOP_PITCH are the editor's own.
 * 11. A flat roof is FLAT_ROOF_THICKNESS thick.
 */

// ── `site.boundary` ───────────────────────────────────────────────────────────────────────────────

/** One closed outline: the last point joins the first. Fewer usable points is no boundary. */
export const MIN_BOUNDARY_POINTS = 3;
/** More points than any survey gives; a longer list is not drawn. */
export const MAX_BOUNDARY_POINTS = 5000;
/** 10 km in plan centimetres, the bound the project package sets for coordinates. A point beyond it means no boundary. */
export const MAX_BOUNDARY_COORDINATE = 1_000_000;

// ── `floors[].roof` ───────────────────────────────────────────────────────────────────────────────

/** The shapes the host uses, spelled as it spells them. Any other `shape` is not drawn. */
export const ROOF_SHAPES = ['gable', 'halfHip', 'hip', 'shed', 'flat', 'pyramid', 'mansard'] as const;
export type RoofShape = typeof ROOF_SHAPES[number];

/** `pitch` is in degrees above the horizontal. Absent, not a number or outside this range: the roof is not drawn. `flat` ignores it. */
export const MIN_ROOF_PITCH = 0;
export const MAX_ROOF_PITCH = 80;
/** A pitch as a slope, centimetres of rise per centimetre of run: the one place that takes `pitch` to be degrees. */
export const pitchSlope = (pitch: number): number => Math.tan(pitch * Math.PI / 180);

/** Plan centimetres per unit of `overhang`: the one place that takes `overhang` to be centimetres. */
export const ROOF_OVERHANG_UNIT = 1;
/** `overhang` is measured outwards from the outer wall faces, the same on every side. Absent, not a number, negative or beyond this many centimetres: no overhang. */
export const MAX_ROOF_OVERHANG = 500;

/** `ridge` is the plan axis the ridge runs along. Anything else: along the longer side of the roof (along x on a square). */
export type RidgeAxis = 'x' | 'y';
/** The shapes that follow `ridge`. The others slope alike on all four sides (`hip`, `pyramid`, `mansard`: a ridge, where there is one, runs along the longer side) or not at all (`flat`). */
export const RIDGE_SHAPES: readonly RoofShape[] = ['gable', 'halfHip', 'shed'];

/** Shed: the high edge runs along the ridge axis. Which side is high is not known; this picks the side with the smaller plan coordinate across the ridge: the top edge of the plan for ridge "x", the left edge for ridge "y". */
export const SHED_HIGH_SIDE: 'min' | 'max' = 'min';

/** Half-hip: the small hip at each gable end cuts off this share of the gable's height, from the top, at the roof's own pitch. */
export const HALF_HIP_SHARE = 1 / 3;

/** Mansard: `pitch` is the steep lower slope, on all four sides. It rises this many centimetres to the break … */
export const MANSARD_BREAK_HEIGHT = 200;
/** … but runs in no further than this share of half the shorter side, so that a top remains on a small or shallow roof. */
export const MANSARD_MAX_RUN_SHARE = 0.5;
/** Mansard: the pitch of the low hipped top above the break, in degrees; never steeper than `pitch`. */
export const MANSARD_TOP_PITCH = 15;

/** Thickness of a flat roof's slab in centimetres. A pitched shape with pitch 0 is the same slab. */
export const FLAT_ROOF_THICKNESS = 20;

// ── Reading ───────────────────────────────────────────────────────────────────────────────────────

type Loose = Record<string, unknown>;
const isRecord = (value: unknown): value is Loose => !!value && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isCoordinate = (value: unknown): value is number => isNumber(value) && Math.abs(value) <= MAX_BOUNDARY_COORDINATE;

/** An axis-aligned rectangle in plan centimetres: the bounds of the boundary, a roof's footprint. */
export interface PlanRect { minX: number; minY: number; maxX: number; maxY: number }

/**
 * The plot boundary as an outline to draw: its corners in order, without a repeated point, the last
 * joining the first. Null when the file has none the editor can use: no `site`, a `boundary` that is
 * not a list, an entry that is not `{ x, y }` with two finite numbers (one such entry spoils the
 * outline: a shape with a corner left out would mislead), fewer than three different points, more
 * than MAX_BOUNDARY_POINTS, or an outline that encloses no area (under 1 cm²). `null` counts as absent.
 */
export function plotBoundary(project: Project | null | undefined): Point[] | null {
  const site = (project as Loose | null | undefined)?.site;
  const list = isRecord(site) ? site.boundary : undefined;
  if (!Array.isArray(list) || list.length < MIN_BOUNDARY_POINTS || list.length > MAX_BOUNDARY_POINTS) return null;
  const points: Point[] = [];
  for (const item of list) {
    if (!isRecord(item) || !isCoordinate(item.x) || !isCoordinate(item.y)) return null;
    const previous = points.at(-1);
    if (!previous || previous.x !== item.x || previous.y !== item.y) points.push({ x: item.x, y: item.y });
  }
  // A host may close the outline itself by repeating the first point.
  if (points.length > 1 && points[0].x === points.at(-1)!.x && points[0].y === points.at(-1)!.y) points.pop();
  if (points.length < MIN_BOUNDARY_POINTS) return null;
  let doubleArea = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length];
    doubleArea += a.x * b.y - b.x * a.y;
  }
  return Math.abs(doubleArea) >= 2 ? points : null;
}

/** The rectangle around an outline, for fitting the view. */
export function outlineBounds(points: readonly Point[]): PlanRect {
  const xs = points.map(point => point.x), ys = points.map(point => point.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

/** A roof as the editor reads it; see the assumptions above for each value. */
export interface RoofSpec {
  shape: RoofShape;
  /** Degrees, MIN_ROOF_PITCH to MAX_ROOF_PITCH; 0 for `flat`. */
  pitch: number;
  /** Centimetres past the outer wall faces; 0 when the file gives none that can be used. */
  overhang: number;
  /** Null: along the longer side. Kept for every shape, used by RIDGE_SHAPES only. */
  ridge: RidgeAxis | null;
}

/**
 * The roof of a floor, or null when the file gives none the editor can draw: no `roof`, a `roof`
 * that is not an object, a `shape` that is not one of ROOF_SHAPES, or (for every shape but `flat`) a
 * `pitch` that is absent, not a number or out of range. An unusable `overhang` counts as none and an
 * unusable `ridge` as "along the longer side": the roof is still drawn. `null` counts as absent.
 */
export function roofOf(floor: Floor | null | undefined): RoofSpec | null {
  const roof = (floor as Loose | null | undefined)?.roof;
  if (!isRecord(roof)) return null;
  const shape = ROOF_SHAPES.find(name => name === roof.shape);
  if (!shape) return null;
  const pitch = shape === 'flat' ? 0 : roof.pitch;
  if (!isNumber(pitch) || pitch < MIN_ROOF_PITCH || pitch > MAX_ROOF_PITCH) return null;
  const given = isNumber(roof.overhang) ? roof.overhang * ROOF_OVERHANG_UNIT : NaN;
  const overhang = given >= 0 && given <= MAX_ROOF_OVERHANG ? given : 0;
  return { shape, pitch, overhang, ridge: roof.ridge === 'x' || roof.ridge === 'y' ? roof.ridge : null };
}
