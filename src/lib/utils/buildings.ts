import type { Floor, Project } from '$lib/models/types';

/**
 * Several buildings in one project (house, garage, shed on one plot). Read and show only.
 *
 * The file's fields, all optional: `buildings` (a list of `{ id, name }`), `floors[].buildingId`,
 * `activeBuildingId`, and `site` with an `id` and a `name` for the plot itself.
 *
 * Rules:
 * - A project without `buildings` (or with an empty list) is one building, as before: every function
 *   here then answers "all floors" and nothing is written to the file.
 * - A floor without `buildingId` belongs to the first building.
 * - These fields were a host's own before the editor read them, so reading is forgiving: a value of
 *   the wrong shape (null, a number, an entry without a text id) is passed over and kept as written.
 * - A floor whose `buildingId` is the site's id (and no building's) belongs to the plot.
 * - A floor whose `buildingId` matches nothing is kept reachable under "other floors".
 * - Which building is shown follows the active floor; `activeBuildingId` is written to match it.
 */

export type BuildingGroupKind = 'building' | 'site' | 'other';

export interface BuildingGroup {
  /** Stable within one project: what a switcher uses as its value. Not a file field. */
  key: string;
  kind: BuildingGroupKind;
  /** The name in the file, trimmed; empty when the file gives none (see buildingGroupName). */
  name: string;
  /** Position among the buildings, counted from 1; 0 for the plot and for other floors. */
  number: number;
  /** In level order, lowest first; floors on one level keep their order in the file. */
  floors: Floor[];
}

export const SITE_GROUP_KEY = 'site';
export const OTHER_GROUP_KEY = 'other';
const buildingKey = (id: string) => `building:${id}`;

type Loose = Record<string, unknown>;
const isRecord = (value: unknown): value is Loose => !!value && typeof value === 'object' && !Array.isArray(value);
const textOf = (value: unknown) => typeof value === 'string' ? value.trim() : '';

function buildingsOf(project: Project | null | undefined): Loose[] {
  const list = (project as Loose | null | undefined)?.buildings;
  return Array.isArray(list) ? list.filter(item => isRecord(item) && typeof item.id === 'string' && item.id !== '') : [];
}

/** The plot's id and name, when the file has a `site` with an id. `site` is otherwise not read. */
function siteOf(project: Project): { id: string; name: string } | null {
  const site = (project as unknown as Loose).site;
  return isRecord(site) && typeof site.id === 'string' && site.id !== '' ? { id: site.id, name: textOf(site.name) } : null;
}

/** Whether the file lists buildings at all. False for every project made before buildings existed. */
export function hasBuildings(project: Project | null | undefined): boolean {
  return buildingsOf(project).length > 0;
}

function byLevel(floors: Floor[]): Floor[] {
  return floors.map((floor, index) => ({ floor, level: Number.isFinite(floor.level) ? floor.level : index }))
    .sort((a, b) => a.level - b.level).map(entry => entry.floor);
}

/**
 * The plot (when it has floors), then every building in file order (also one without floors),
 * then the floors that name no known building. Empty for a project without `buildings`.
 */
export function buildingGroups(project: Project | null | undefined): BuildingGroup[] {
  const buildings = buildingsOf(project);
  if (!project || !buildings.length) return [];
  const ids = new Set(buildings.map(building => building.id as string)), site = siteOf(project);
  const first = buildings[0].id as string;
  const keyOf = (floor: Floor) => {
    // Anything but nonempty text (absent, null, a number) names no building: the first one.
    const id = floor.buildingId;
    if (typeof id !== 'string' || id === '') return buildingKey(first);
    if (ids.has(id)) return buildingKey(id);
    return site && id === site.id ? SITE_GROUP_KEY : OTHER_GROUP_KEY;
  };
  const floors = new Map<string, Floor[]>();
  for (const floor of project.floors) {
    const key = keyOf(floor), list = floors.get(key);
    if (list) list.push(floor); else floors.set(key, [floor]);
  }
  const group = (key: string, kind: BuildingGroupKind, name: string, number: number): BuildingGroup =>
    ({ key, kind, name, number, floors: byLevel(floors.get(key) ?? []) });
  const seen = new Set<string>();
  return [
    ...(floors.has(SITE_GROUP_KEY) ? [group(SITE_GROUP_KEY, 'site', site!.name, 0)] : []),
    // A repeated id (a file the validation would refuse) must not list its floors twice.
    ...buildings.filter(building => !seen.has(building.id as string) && seen.add(building.id as string))
      .map((building, index) => group(buildingKey(building.id as string), 'building', textOf(building.name), index + 1)),
    ...(floors.has(OTHER_GROUP_KEY) ? [group(OTHER_GROUP_KEY, 'other', '', 0)] : []),
  ];
}

/** The groups a switcher offers: none unless there is more than one thing to switch between. */
export function switchableBuildings(project: Project | null | undefined): BuildingGroup[] {
  const groups = buildingGroups(project);
  return groups.length > 1 ? groups : [];
}

/** The group that holds the floor; undefined for a project without `buildings` or an unknown floor. */
export function buildingOfFloor(project: Project | null | undefined, floorId: string | undefined, groups = buildingGroups(project)): BuildingGroup | undefined {
  return groups.find(group => group.floors.some(floor => floor.id === floorId));
}

/** The group of the active floor: the building being shown and edited. */
export function activeBuilding(project: Project | null | undefined): BuildingGroup | undefined {
  return buildingOfFloor(project, project?.activeFloorId);
}

/**
 * The floors that stand in one building with `floorId` (itself included), in the order of
 * `project.floors`. Every floor of the project when it has no `buildings`, so callers may use this
 * wherever they mean "the floors above and below this one": pass the result to the helpers that
 * take a floor list (floorElevations, stairRises, stairwellView, …).
 */
export function floorsOfBuilding(project: Project, floorId: string): Floor[] {
  const group = buildingOfFloor(project, floorId);
  if (!group) return project.floors;
  const ids = new Set(group.floors.map(floor => floor.id));
  return project.floors.filter(floor => ids.has(floor.id));
}

/** Floors of the other buildings (and the plot) on the active floor's level: the grey underlay of the 2D plan. */
export function otherBuildingFloors(project: Project | null | undefined): Floor[] {
  if (!project || !hasBuildings(project)) return [];
  const groups = buildingGroups(project), active = project.floors.find(floor => floor.id === project.activeFloorId);
  const own = buildingOfFloor(project, active?.id, groups);
  if (!active || !own) return [];
  return groups.filter(group => group.key !== own.key).flatMap(group => group.floors).filter(floor => floor.level === active.level);
}

/**
 * The floor to show when switching to a building: the one shown there last (`rememberedId`),
 * else the one on the level being left, else its ground floor or the nearest level above or below it.
 */
export function floorToShow(group: BuildingGroup, level: number | undefined, rememberedId?: string): Floor | undefined {
  return group.floors.find(floor => floor.id === rememberedId)
    ?? group.floors.find(floor => floor.level === level)
    ?? group.floors.find(floor => floor.level >= 0)
    ?? group.floors.at(-1);
}

/**
 * Keep `activeBuildingId` in step with the active floor, in place. Only for a project that lists
 * buildings; any other project is left exactly as it is. The value is the floor's own `buildingId`
 * (a building's id, or the site's for the plot), or the first building's for a floor without one.
 */
export function syncActiveBuilding(project: Project): void {
  const buildings = buildingsOf(project);
  if (!buildings.length) return;
  const floor = project.floors.find(item => item.id === project.activeFloorId);
  if (floor) project.activeBuildingId = buildingIdForNewFloor(project, floor.id) ?? buildings[0].id as string;
}

/** The `buildingId` a floor added beside `floorId` gets: the same one, so it stands in the same building. */
export function buildingIdForNewFloor(project: Project, floorId: string): string | undefined {
  if (!hasBuildings(project)) return undefined;
  const id = project.floors.find(floor => floor.id === floorId)?.buildingId;
  return typeof id === 'string' && id !== '' ? id : undefined;
}

type Words = (key: 'buildings.plot' | 'buildings.other' | 'buildings.numbered', params?: Record<string, string | number>) => string;

/** The name to show: the file's, or "Plot", "Building 2", "Other floors" in the interface language. */
export function buildingGroupName(group: BuildingGroup, words: Words): string {
  if (group.name) return group.name;
  return group.kind === 'site' ? words('buildings.plot') : group.kind === 'other' ? words('buildings.other') : words('buildings.numbered', { number: group.number });
}

/**
 * Floor names for lists that span buildings: "Garage · Ground Floor"; the plain name in a project
 * with nothing to switch between. Groups the project once: make one labeller per list, not one per row.
 */
export function floorLabeller(project: Project | null | undefined, words: Words): (floor: Floor) => string {
  const names = new Map<string, string>();
  for (const group of switchableBuildings(project)) {
    const name = buildingGroupName(group, words);
    for (const floor of group.floors) names.set(floor.id, name);
  }
  return floor => names.has(floor.id) ? `${names.get(floor.id)} · ${floor.name}` : floor.name;
}

/** One floor's label, as floorLabeller gives it. */
export function floorNameWithBuilding(project: Project | null | undefined, floor: Floor, words: Words): string {
  return floorLabeller(project, words)(floor);
}
