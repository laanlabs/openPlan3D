import type { Floor, Project } from '$lib/models/types';
import { otherBuildingFloors } from './buildings';

/**
 * The 2D plan's grey underlay in a project with several buildings: the floors of the other
 * buildings (and of the plot) on the level being shown. All floors share the plot's coordinates,
 * so they are drawn where they stand. They are not part of the active floor: nothing in them can
 * be selected, moved or snapped to. Empty for a project without `buildings`.
 */
export interface OtherBuildingsUnderlay {
  /** Walls only: the underlay shows where the other buildings stand, not what is in them. */
  floors: Floor[];
  /** Every wall of those floors, so the ghost renderer draws them all in its stronger grey. */
  wallIds: Set<string>;
}

export function otherBuildingsUnderlay(project: Project | null | undefined): OtherBuildingsUnderlay {
  const floors = otherBuildingFloors(project).filter(floor => floor.walls.length > 0);
  return { floors, wallIds: new Set(floors.flatMap(floor => floor.walls.map(wall => wall.id))) };
}

export interface PlanBounds { minX: number; minY: number; maxX: number; maxY: number }

/** `own` (the active floor's fit, if it has content) grown to hold the other buildings' walls. */
export function fitWithOtherBuildings<B extends PlanBounds>(own: B | null | undefined | false | 0, underlay: OtherBuildingsUnderlay,
  boundsOf: (floor: Floor) => PlanBounds | null | undefined): B | PlanBounds | null {
  let result: B | PlanBounds | null = own || null;
  for (const floor of underlay.floors) {
    const bounds = boundsOf({ ...floor, furniture: [], doors: [], windows: [], columns: [], stairs: [], entourage: [], rooms: [], guides: [],
      measurements: [], annotations: [], textAnnotations: [], backgroundImage: undefined });
    if (!bounds) continue;
    result = result ? { ...result, minX: Math.min(result.minX, bounds.minX), minY: Math.min(result.minY, bounds.minY),
      maxX: Math.max(result.maxX, bounds.maxX), maxY: Math.max(result.maxY, bounds.maxY) } : bounds;
  }
  return result;
}
