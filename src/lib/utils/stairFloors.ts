import type { Floor, Project } from '$lib/models/types';
import { floorsOfBuilding } from './buildings';

/** The floors a stair on `floorId` can reach, and that stairs can reach it from: the floors of its own
 *  building. On a plot with several buildings a garage stair must not open the house's upper floor, and
 *  "the floor above" is the one in the same building. A project without `buildings` gives all its floors,
 *  as before. Pass the result to the stair helpers that take a floor list (stairOpenings, stairLevels,
 *  stairwell, the 3D scene builders). */
export function stairFloors(project: Project | null | undefined, floorId: string | undefined): Floor[] {
  if (!project) return [];
  return floorId ? floorsOfBuilding(project, floorId) : project.floors;
}
