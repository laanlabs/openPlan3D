import type { Floor, Point, Project } from '$lib/models/types';
import { otherBuildingFloors } from './buildings';
import { outlineBounds, plotBoundary } from './plotSite';
import { plotBoundaryShown } from '$lib/stores/planVisibility';

/**
 * The 2D plan's underlay in a project with several buildings: the floors of the other buildings
 * (and of the plot) on the level being shown, in grey, and the plot boundary. All floors share the
 * plot's coordinates, so everything is drawn where it stands. None of it is part of the active
 * floor: nothing in it can be selected, moved or snapped to. Empty for a project without `buildings`
 * and without a `site.boundary`.
 */
export interface OtherBuildingsUnderlay {
  /** Walls only: the underlay shows where the other buildings stand, not what is in them. */
  floors: Floor[];
  /** Every wall of those floors, so the ghost renderer draws them all in its stronger grey. */
  wallIds: Set<string>;
  /** The plot boundary (utils/plotSite.ts), the same on every floor; null when the file has none. Whether it is drawn is the plan's "Plot boundary" switch. */
  boundary: Point[] | null;
}

export function otherBuildingsUnderlay(project: Project | null | undefined): OtherBuildingsUnderlay {
  const floors = otherBuildingFloors(project).filter(floor => floor.walls.length > 0);
  return { floors, wallIds: new Set(floors.flatMap(floor => floor.walls.map(wall => wall.id))), boundary: plotBoundary(project) };
}

export interface PlanBounds { minX: number; minY: number; maxX: number; maxY: number }

const joined = <B extends PlanBounds>(result: B | PlanBounds | null, bounds: PlanBounds): B | PlanBounds => result
  ? { ...result, minX: Math.min(result.minX, bounds.minX), minY: Math.min(result.minY, bounds.minY), maxX: Math.max(result.maxX, bounds.maxX), maxY: Math.max(result.maxY, bounds.maxY) }
  : bounds;

/**
 * `own` (the active floor's fit, if it has content) grown to hold the other buildings' walls and,
 * while it is drawn, the plot boundary: a plot whose floor has no walls is then not an empty view.
 * `boundaryShown` defaults to the plan's "Plot boundary" switch at the moment of fitting.
 */
export function fitWithOtherBuildings<B extends PlanBounds>(own: B | null | undefined | false | 0, underlay: OtherBuildingsUnderlay,
  boundsOf: (floor: Floor) => PlanBounds | null | undefined, boundaryShown: boolean = plotBoundaryShown()): B | PlanBounds | null {
  let result: B | PlanBounds | null = own || null;
  for (const floor of underlay.floors) {
    const bounds = boundsOf({ ...floor, furniture: [], doors: [], windows: [], columns: [], stairs: [], entourage: [], rooms: [], guides: [],
      measurements: [], annotations: [], textAnnotations: [], backgroundImage: undefined });
    if (bounds) result = joined(result, bounds);
  }
  if (underlay.boundary && boundaryShown) result = joined(result, outlineBounds(underlay.boundary));
  return result;
}
