import { get } from 'svelte/store';
import type { Floor, Point } from '$lib/models/types';
import { currentProject } from '$lib/stores/project';
import { stairFloors } from './stairFloors';
import { planVoids, slabOpenings, slabRooms, stairsArrivingFromAbove, type StairOpening } from './stairOpenings';

/** What stairs on other floors of the open project do to this floor, for exports and prints that are handed
 *  one floor (possibly a filtered copy of it). A floor that is not in the open project has none. */
function floorsFor(floor: Pick<Floor, 'id'>) {
  const project = get(currentProject);
  // Its own building's floors: stairs of another building on the plot do nothing to it.
  return project?.floors.some(f => f.id === floor.id) ? stairFloors(project, floor.id) : null;
}
/** Outlines of the openings stairs cut in this floor, in plan cm. */
export function openingOutlinesOn(floor: Pick<Floor, 'id'>): Point[][] {
  const floors = floorsFor(floor);
  return floors ? slabOpenings(floors, floor.id).map(opening => opening.polygon) : [];
}
/** What the plan of this floor draws for stairs of other floors: voids, and Down stairs arriving from above. */
export function stairLayerFromOtherFloors(floor: Pick<Floor, 'id' | 'walls' | 'rooms'>): { voids: StairOpening[]; arriving: StairOpening['stair'][] } {
  const floors = floorsFor(floor);
  if (!floors) return { voids: [], arriving: [] };
  // Room detection is only worth its cost when a stair opens this floor at all.
  const voids = slabOpenings(floors, floor.id).length ? planVoids(floors, floor.id, slabRooms(floor)) : [];
  return { voids, arriving: stairsArrivingFromAbove(floors, floor.id).map(entry => entry.stair) };
}
