import { stairFloors } from './stairFloors';
import type { Floor, Project } from '$lib/models/types';
import type { ProjectSettings } from '$lib/stores/settings';
import { floorBelow, stairRises } from './stairLevels';
import type { StackedFloorsStyle } from './floorStack';
import { stairCuts, stairsArrivingFromAbove } from './stairOpenings';
import { plotBoundary } from './plotSite';

function renderedFloor(floor: Floor) {
  // These fields belong to the 2D canvas. In particular, never walk embedded
  // background images or item photo payloads just to decide whether to rebuild.
  const { backgroundImage, guides, measurements, annotations, textAnnotations,
    groups, entourage, ...rendered } = floor;
  const withoutDetails = <T extends { details?: unknown }>(items: T[]) =>
    items.map(({ details, ...item }) => item);
  return { ...rendered,
    walls: withoutDetails(floor.walls), rooms: withoutDetails(floor.rooms),
    doors: withoutDetails(floor.doors), windows: withoutDetails(floor.windows),
    furniture: withoutDetails(floor.furniture),
  };
}

/** What stairs do to the active floor shown alone: holes in its slab and ceiling, the stairs seen through
 *  them, and Down stairs arriving from above. Nothing when no stair joins this floor to another. */
function stairsOfOtherFloors(project: Project, floor: Floor) {
  const floors = stairFloors(project, floor.id);
  const cuts = stairCuts(floors, floor.id), arriving = stairsArrivingFromAbove(floors, floor.id);
  if (!cuts.floor.length && !cuts.ceiling.length && !arriving.length) return {};
  return { stairOpenings: { cuts, arriving, rises: stairRises(floors, floor.id),
    below: cuts.floor.length ? floorBelow(floors, floor.id)?.stairs ?? [] : [] } };
}

/** A value snapshot also detects in-place edits and history's cloned objects.
 * Keep all other floor/item fields conservatively: geometry, finish overrides,
 * room labels, elevations and future render fields must still invalidate. */
export function sceneSignature(project: Project, floor: Floor, stacked: boolean, units: ProjectSettings['units'],
  otherFloors: StackedFloorsStyle = 'translucent'): string {
  // How other floors are drawn only matters while they are shown.
  return JSON.stringify({ projectId: project.id, activeFloorId: floor.id, stacked, units,
    otherFloors: stacked ? otherFloors : null,
    customModels: project.customModels,
    floors: (stacked ? project.floors : [floor]).map(renderedFloor),
    // The stacked view also draws the plot boundary (left out of the signature when there is none);
    // each floor's `roof` is among its fields above.
    ...(stacked ? { plotBoundary: plotBoundary(project) ?? undefined } : {}),
    // Stairs reach the neighbouring floors, so their elevations matter even on the active floor alone.
    ...(!stacked && floor.stairs?.length ? { stairRises: stairRises(stairFloors(project, floor.id), floor.id) } : {}),
    // An opening on the active floor alone shows the stairs below it, down to that floor.
    ...(!stacked && floor.rooms.some(room => room.floorOpening)
      ? { stairwell: { rises: stairRises(stairFloors(project, floor.id), floor.id), stairs: floorBelow(stairFloors(project, floor.id), floor.id)?.stairs ?? [] } } : {}),
    ...(!stacked ? stairsOfOtherFloors(project, floor) : {}) });
}
