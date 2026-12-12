import { derived, get } from 'svelte/store';
import { currentProject, setActiveFloor } from './project';
import { buildingGroups, buildingOfFloor, floorToShow, switchableBuildings } from '$lib/utils/buildings';

/** What the building switcher shows: no groups unless the project has more than one building (or a plot beside one). */
export const buildingSwitcher = derived(currentProject, (project) => {
  const groups = switchableBuildings(project);
  return { groups, active: groups.length ? buildingOfFloor(project, project?.activeFloorId, groups) : undefined };
});

/** The floor last shown in each building, for this visit only: `project id` + `group key` → floor id. */
const lastShown = new Map<string, string>();

/**
 * Show another building. A change of view like choosing a floor (allowed in Look, no undo step):
 * it shows that building's floor and the file's `activeBuildingId` follows, as `activeFloorId` does.
 */
export function setActiveBuilding(key: string) {
  const project = get(currentProject);
  if (!project) return;
  const groups = buildingGroups(project), from = buildingOfFloor(project, project.activeFloorId, groups), to = groups.find(group => group.key === key);
  if (!to || from?.key === key) return;
  const current = project.floors.find(floor => floor.id === project.activeFloorId);
  if (from) lastShown.set(`${project.id}\n${from.key}`, project.activeFloorId);
  const floor = floorToShow(to, current?.level, lastShown.get(`${project.id}\n${key}`));
  if (floor) setActiveFloor(floor.id);
}
