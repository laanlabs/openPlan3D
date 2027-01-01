/** Renovation phasing helpers: Existing / Demolition / New Build filtering and quantity rollups. */

import type { Project, RenovationPhase } from '$lib/models/types';
import { getWallEndHeight, getWallStartHeight } from '$lib/models/types';
import { wallLength } from './wallEditing';

export type PhaseViewMode = 'all' | 'existing' | 'demolition' | 'proposed';

export function effectivePhase(item: { phase?: RenovationPhase }): RenovationPhase {
  return item.phase ?? 'existing';
}

export function isVisibleInPhaseView(phase: RenovationPhase, view: PhaseViewMode): boolean {
  switch (view) {
    case 'all':
      return true;
    case 'existing':
    case 'demolition':
      return phase !== 'new';
    case 'proposed':
      return phase !== 'demolish';
  }
}

export interface RenovationSummary {
  existingWallLengthM: number;
  existingWallAreaM2: number;
  demolishWallLengthM: number;
  demolishWallAreaM2: number;
  demolishDoors: number;
  demolishWindows: number;
  newWallLengthM: number;
  newWallAreaM2: number;
  newDoors: number;
  newWindows: number;
  hasPhases: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function computeRenovationSummary(project: Project): RenovationSummary {
  let existingLen = 0;
  let existingArea = 0;
  let demolishLen = 0;
  let demolishArea = 0;
  let demolishDoors = 0;
  let demolishWindows = 0;
  let newLen = 0;
  let newArea = 0;
  let newDoors = 0;
  let newWindows = 0;

  for (const floor of project.floors) {
    for (const wall of floor.walls) {
      const lenM = wallLength(wall) / 100;
      const avgH = (getWallStartHeight(wall) + getWallEndHeight(wall)) / 200;
      const areaM2 = lenM * avgH;
      const phase = effectivePhase(wall);
      if (phase === 'demolish') {
        demolishLen += lenM;
        demolishArea += areaM2;
      } else if (phase === 'new') {
        newLen += lenM;
        newArea += areaM2;
      } else {
        existingLen += lenM;
        existingArea += areaM2;
      }
    }
    for (const door of floor.doors) {
      const phase = effectivePhase(door);
      if (phase === 'demolish') demolishDoors++;
      else if (phase === 'new') newDoors++;
    }
    for (const win of floor.windows) {
      const phase = effectivePhase(win);
      if (phase === 'demolish') demolishWindows++;
      else if (phase === 'new') newWindows++;
    }
  }

  return {
    existingWallLengthM: r2(existingLen),
    existingWallAreaM2: r2(existingArea),
    demolishWallLengthM: r2(demolishLen),
    demolishWallAreaM2: r2(demolishArea),
    demolishDoors,
    demolishWindows,
    newWallLengthM: r2(newLen),
    newWallAreaM2: r2(newArea),
    newDoors,
    newWindows,
    hasPhases: demolishLen > 0 || newLen > 0 || demolishDoors > 0 || demolishWindows > 0 || newDoors > 0 || newWindows > 0,
  };
}
