import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { readFileSync } from 'node:fs';
import type { Floor, Project } from '$lib/models/types';
import { readProject, MAX_BUILDINGS } from '$lib/utils/projectValidation';
import { activeBuilding, buildingGroupName, buildingGroups, buildingOfFloor, floorLabeller, floorNameWithBuilding, floorToShow, floorsOfBuilding,
  hasBuildings, otherBuildingFloors, switchableBuildings, syncActiveBuilding } from '$lib/utils/buildings';
import { fitWithOtherBuildings, otherBuildingsUnderlay } from '$lib/utils/otherBuildingsPlan';
import { getFloorBelow } from '$lib/utils/floors';
import { mergeRoomPlanFloors } from '$lib/utils/roomplanMerge';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import { addFloor, addWall, createDefaultProject, currentProject, loadProject, redo, removeFloor, setActiveFloor, undo } from '$lib/stores/project';
import { buildingSwitcher, setActiveBuilding } from '$lib/stores/buildings';
import { viewOnly } from '$lib/stores/viewOnly';
import { translate } from '$lib/i18n';

// The example from issue #176: a plot with a house, a garage and a covered walkway, as an outside host writes it.
const fixture = () => JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8'));
const plot = () => readProject(fixture());
const words = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) => translate('en', key, params);
const floor = (id: string, level: number, buildingId?: string): Floor => ({ id, name: id, level, walls: [], rooms: [], doors: [], windows: [], furniture: [],
  stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...(buildingId === undefined ? {} : { buildingId }) });
const project = (floors: Floor[], extra: Record<string, unknown> = {}): Project =>
  ({ id: 'p', name: 'P', floors, activeFloorId: floors[0].id, createdAt: new Date(0), updatedAt: new Date(0), ...extra }) as Project;
const names = (p: Project) => buildingGroups(p).map(group => [buildingGroupName(group, words), group.floors.map(f => f.id)]);

beforeEach(() => viewOnly.set(false));

describe('which building a floor belongs to', () => {
  it('a project without buildings is one building: no groups, every floor, nothing to switch', () => {
    for (const p of [createDefaultProject('Plain'), project([floor('a', 0), floor('b', 1)], { buildings: [] }), project([floor('a', 0, 'x'), floor('b', 1)])]) {
      expect(hasBuildings(p)).toBe(false);
      expect(buildingGroups(p)).toEqual([]);
      expect(switchableBuildings(p)).toEqual([]);
      expect(activeBuilding(p)).toBeUndefined();
      expect(floorsOfBuilding(p, p.floors[0].id)).toBe(p.floors);
      expect(otherBuildingFloors(p)).toEqual([]);
      expect(floorNameWithBuilding(p, p.floors[0], words)).toBe(p.floors[0].name);
      const before = JSON.stringify(p);
      syncActiveBuilding(p);
      expect(JSON.stringify(p)).toBe(before);
    }
  });

  it('groups the example: the plot first, then the buildings in file order', () => {
    expect(names(plot())).toEqual([['Plot', ['plot']], ['House', ['house-eg']], ['Garage', ['garage-eg']], ['Covered walkway', ['walk-eg']]]);
    expect(activeBuilding(plot())?.key).toBe('building:house');
    expect(otherBuildingFloors(plot()).map(f => f.id)).toEqual(['plot', 'garage-eg', 'walk-eg']);
  });

  it('a floor without buildingId, or with an empty one, belongs to the first building', () => {
    const p = project([floor('a', 0), floor('b', 1, ''), floor('g', 0, 'garage')], { buildings: [{ id: 'house', name: 'House' }, { id: 'garage', name: 'Garage' }] });
    expect(names(p)).toEqual([['House', ['a', 'b']], ['Garage', ['g']]]);
    expect(floorsOfBuilding(p, 'b').map(f => f.id)).toEqual(['a', 'b']);
  });

  it('a floor that names no known building stays reachable under "Other floors"', () => {
    const p = project([floor('a', 0, 'house'), floor('lost', 0, 'gone'), floor('lost2', 1, 'also-gone')], { buildings: [{ id: 'house', name: 'House' }] });
    expect(names(p)).toEqual([['House', ['a']], ['Other floors', ['lost', 'lost2']]]);
    expect(switchableBuildings(p)).toHaveLength(2);
    // Without a site, a floor naming "site" is such a floor too.
    const q = project([floor('a', 0, 'house'), floor('s', 0, 'site')], { buildings: [{ id: 'house' }] });
    expect(names(q)).toEqual([['Building 1', ['a']], ['Other floors', ['s']]]);
  });

  it('the plot is named by site.name, and a building wins over a site with the same id', () => {
    const p = project([floor('s', 0, 'site'), floor('a', 0, 'h')], { buildings: [{ id: 'h', name: ' Haus ' }], site: { id: 'site' } });
    expect(names(p)).toEqual([['Plot', ['s']], ['Haus', ['a']]]);
    (p as any).site.name = 'Flurstück 12';
    expect(names(p)[0][0]).toBe('Flurstück 12');
    const q = project([floor('a', 0, 'x')], { buildings: [{ id: 'x', name: 'X' }], site: { id: 'x', name: 'Plot' } });
    expect(names(q)).toEqual([['X', ['a']]]);
  });

  it('one building holding every floor needs no switcher; a building without floors is still listed', () => {
    const one = project([floor('a', 0), floor('b', 1, 'h')], { buildings: [{ id: 'h', name: 'House' }] });
    expect(buildingGroups(one)).toHaveLength(1);
    expect(switchableBuildings(one)).toEqual([]);
    const two = project([floor('a', 0)], { buildings: [{ id: 'h', name: 'House' }, { id: 'shed', name: 'Shed' }] });
    expect(names(two)).toEqual([['House', ['a']], ['Shed', []]]);
  });

  it('floors are listed lowest first and "the floor below" stays inside the building', () => {
    const p = project([floor('h1', 1, 'h'), floor('g0', 0, 'g'), floor('h0', 0, 'h'), floor('g-1', -1, 'g')], { buildings: [{ id: 'h' }, { id: 'g' }] });
    expect(buildingOfFloor(p, 'h1')!.floors.map(f => f.id)).toEqual(['h0', 'h1']);
    expect(floorsOfBuilding(p, 'g0').map(f => f.id)).toEqual(['g0', 'g-1']);
    expect(getFloorBelow({ ...p, activeFloorId: 'h1' })?.id).toBe('h0');
    expect(getFloorBelow({ ...p, activeFloorId: 'h0' })).toBeNull(); // not the garage's basement
    expect(getFloorBelow({ ...p, activeFloorId: 'g0' })?.id).toBe('g-1');
    expect(otherBuildingFloors({ ...p, activeFloorId: 'h1' })).toEqual([]);
    expect(otherBuildingFloors({ ...p, activeFloorId: 'g0' }).map(f => f.id)).toEqual(['h0']);
  });

  it('switching shows the remembered floor, else the same level, else the ground floor', () => {
    const p = project([floor('h0', 0, 'h'), floor('h1', 1, 'h'), floor('h2', 2, 'h'), floor('b', -1, 'c')], { buildings: [{ id: 'h' }, { id: 'c' }] });
    const [house, cellar] = buildingGroups(p);
    expect(floorToShow(house, 1)?.id).toBe('h1');
    expect(floorToShow(house, 1, 'h2')?.id).toBe('h2');
    expect(floorToShow(house, 7, 'gone')?.id).toBe('h0');
    expect(floorToShow(cellar, 3)?.id).toBe('b');
    expect(floorToShow({ ...cellar, floors: [] }, 0)).toBeUndefined();
  });

  it('names floors with their building where a list spans buildings', () => {
    const p = plot();
    expect(floorNameWithBuilding(p, p.floors[2], words)).toBe('Garage · Garage');
    expect(floorNameWithBuilding(p, p.floors[0], words)).toBe('Plot · Plot');
  });
});

describe('reading the file', () => {
  it('accepts the example and keeps what it does not read', () => {
    const raw = fixture(), read: any = readProject(fixture());
    expect(read.buildings).toEqual(raw.buildings); // ifcClass and links included
    expect(read.site).toEqual(raw.site);
    expect(read.activeBuildingId).toBe('house');
    expect(read.floors.map((f: any) => [f.buildingId, f.roof])).toEqual(raw.floors.map((f: any) => [f.buildingId, f.roof]));
  });

  it('adds nothing to a project without these fields', () => {
    const read: any = readProject(JSON.parse(JSON.stringify(createDefaultProject('Plain'))));
    for (const key of ['buildings', 'activeBuildingId', 'site']) expect(key in read).toBe(false);
    expect('buildingId' in read.floors[0]).toBe(false);
  });

  it('refuses only what would mislead the editor: a repeated id and an absurd list', () => {
    const bad = (change: (p: any) => void) => { const p = fixture(); change(p); return () => readProject(p); };
    expect(bad(p => { p.buildings[2].id = 'house'; })).toThrow('buildings[2].id duplicates another building');
    expect(bad(p => { p.buildings = Array.from({ length: MAX_BUILDINGS + 1 }, (_, i) => ({ id: `b${i}` })); })).toThrow('buildings has too many entries');
    // Not read in this step, so not judged: site, roof, and a host's own fields in a building.
    expect(bad(p => { p.site = 'none'; p.floors[1].roof = 7; p.buildings[0].links = 'x'; delete p.buildings[1].name; p.activeBuildingId = 'nowhere'; p.floors[2].buildingId = 'nowhere'; })).not.toThrow();
  });

  // These fields were kept without being read until the editor learned them: a file that opened then opens now.
  it.each([
    ['buildings: null', (p: any) => { p.buildings = null; }, false],
    ['buildings: an object', (p: any) => { p.buildings = { house: {} }; }, false],
    ['buildings: text', (p: any) => { p.buildings = 'house'; }, false],
    ['activeBuildingId: null', (p: any) => { p.activeBuildingId = null; }, true],
    ['activeBuildingId: a number', (p: any) => { p.activeBuildingId = 3; }, true],
    ['a floor with buildingId: null', (p: any) => { p.floors[1].buildingId = null; }, true],
    ['a floor with buildingId: a list', (p: any) => { p.floors[2].buildingId = ['garage']; }, true],
    ['entries that are null, text or a list', (p: any) => { p.buildings.push(null, 'shed', ['x']); }, true],
    ['entries without a text id, also twice', (p: any) => { p.buildings.push({ name: 'A' }, { id: 7, name: 'B' }, { id: 7 }, { id: '' }, { id: '' }, { id: null }); }, true],
    ['a name that is not text', (p: any) => { p.buildings[1].name = 5; p.buildings[2].name = null; }, true],
  ])('opens a file with %s and keeps it as written', (_what, change, switchable) => {
    const raw = fixture(); change(raw);
    const kept = (p: any) => [p.buildings, p.activeBuildingId, p.floors.map((f: any) => f.buildingId)];
    const read: any = readProject(JSON.parse(JSON.stringify(raw)));
    expect(kept(read)).toEqual(kept(raw));
    expect(JSON.parse(JSON.stringify(read)).buildings).toEqual(raw.buildings);
    // Whatever was passed over, every floor is still in exactly one place.
    const groups = buildingGroups(read);
    expect(groups.length > 1).toBe(switchable);
    if (switchable) expect(groups.flatMap(group => group.floors.map(f => f.id)).sort()).toEqual(raw.floors.map((f: any) => f.id).sort());
    else expect(floorsOfBuilding(read, 'garage-eg')).toBe(read.floors);
    // The store works on it: a floor change and a new floor do not throw.
    loadProject(read);
    setActiveFloor('garage-eg'); addFloor(undefined, 'empty'); undo();
    expect(get(currentProject)!.floors).toHaveLength(4);
  });

  it('passes over unusable values: such a floor stands in the first building, such an entry is not listed', () => {
    const p: any = fixture();
    p.floors[2].buildingId = null; p.floors[3].buildingId = 12;
    p.buildings.splice(1, 0, null, { name: 'No id' }, { id: 9 });
    p.buildings[0].name = 42;
    const read = readProject(p);
    expect(names(read)).toEqual([['Plot', ['plot']], ['Building 1', ['house-eg', 'garage-eg', 'walk-eg']], ['Garage', []], ['Covered walkway', []]]);
    loadProject(read);
    setActiveFloor('garage-eg');
    expect((get(currentProject) as any).activeBuildingId).toBe('house');
    addFloor(undefined, 'empty');
    expect('buildingId' in get(currentProject)!.floors.at(-1)!).toBe(false);
    expect((get(currentProject) as any).floors[2].buildingId).toBeNull(); // kept as written
  });

  it('groups a large file in one pass', () => {
    const floors = Array.from({ length: 30_000 }, (_, i) => floor(`f${i}`, i, i % 2 ? 'a' : 'b'));
    const p = project(floors, { buildings: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] });
    const started = performance.now();
    const groups = buildingGroups(p), label = floorLabeller(p, words);
    expect(floors.map(label).at(-1)).toBe('A · f29999');
    expect(groups.map(group => group.floors.length)).toEqual([15_000, 15_000]);
    expect(performance.now() - started).toBeLessThan(1000); // copying each group per floor took several seconds
  });
});

describe('the store with several buildings', () => {
  const now = () => get(currentProject) as any;
  const view = () => [now().activeBuildingId, now().activeFloorId];

  it('switching is a view change: no undo step, allowed in Look, activeBuildingId follows', () => {
    loadProject(plot());
    expect(get(buildingSwitcher).groups.map(g => g.key)).toEqual(['site', 'building:house', 'building:garage', 'building:walkway']);
    viewOnly.set(true);
    setActiveBuilding('building:garage');
    expect(view()).toEqual(['garage', 'garage-eg']);
    expect(get(buildingSwitcher).active?.key).toBe('building:garage');
    setActiveBuilding('site');
    expect(view()).toEqual(['site', 'plot']); // the plot's floor names the site
    viewOnly.set(false);
    undo(); // nothing to undo
    expect(view()).toEqual(['site', 'plot']);
    setActiveFloor('walk-eg'); // choosing a floor directly keeps the two in step as well
    expect(view()).toEqual(['walkway', 'walk-eg']);
    setActiveBuilding('nowhere');
    expect(view()).toEqual(['walkway', 'walk-eg']);
  });

  it('remembers the floor last shown in a building', () => {
    loadProject(plot());
    addFloor(undefined, 'empty');
    const upper = now().activeFloorId;
    setActiveBuilding('building:garage');
    expect(now().activeFloorId).toBe('garage-eg'); // the garage has no level 1: its ground floor
    setActiveBuilding('building:house');
    expect(now().activeFloorId).toBe(upper);
  });

  it('a new floor joins the active building, one level up, and undo takes it away again', () => {
    loadProject(plot());
    setActiveBuilding('building:garage');
    addFloor(undefined, 'empty');
    const added = now().floors.at(-1);
    expect([added.buildingId, added.level, 'elevation' in added]).toEqual(['garage', 1, false]);
    expect(view()).toEqual(['garage', added.id]);
    expect(floorsOfBuilding(now(), added.id).map((f: Floor) => f.id)).toEqual(['garage-eg', added.id]);
    addFloor(undefined, 'empty', 'below');
    expect([now().floors.at(-1).buildingId, now().floors.at(-1).level]).toEqual(['garage', -1]);
    undo(); undo();
    expect(now().floors.map((f: Floor) => f.id)).toEqual(['plot', 'house-eg', 'garage-eg', 'walk-eg']);
    expect(view()).toEqual(['garage', 'garage-eg']);
    redo();
    expect(view()).toEqual(['garage', added.id]);
  });

  it('a floor added in the first building, whose floors name none, names none either', () => {
    const p = fixture(); delete p.floors[1].buildingId; delete p.activeBuildingId;
    loadProject(readProject(p));
    addFloor(undefined, 'empty');
    expect('buildingId' in now().floors.at(-1)).toBe(false);
    expect(view()).toEqual(['house', now().floors.at(-1).id]);
    expect(buildingOfFloor(now(), now().activeFloorId)?.key).toBe('building:house');
  });

  it('removing a floor stays in the building, and its last floor cannot be removed', () => {
    loadProject(plot());
    removeFloor('house-eg');
    expect(now().floors).toHaveLength(4);
    addFloor(undefined, 'empty');
    const upper = now().activeFloorId;
    removeFloor(upper);
    expect(view()).toEqual(['house', 'house-eg']);
    undo();
    removeFloor('house-eg');
    expect(view()).toEqual(['house', upper]);
  });

  it('edits, undo, redo and saving leave buildings, site and roofs as they were', () => {
    const raw = fixture();
    loadProject(plot());
    setActiveBuilding('building:garage');
    addWall({ x: 1800, y: 600 }, { x: 2200, y: 600 });
    undo(); redo();
    const saved: any = readProject(JSON.parse(JSON.stringify(now())));
    expect(saved.buildings).toEqual(raw.buildings);
    expect(saved.site).toEqual(raw.site);
    expect(saved.floors.map((f: any) => [f.id, f.buildingId, f.roof])).toEqual(raw.floors.map((f: any) => [f.id, f.buildingId, f.roof]));
    expect([saved.activeBuildingId, saved.activeFloorId]).toEqual(['garage', 'garage-eg']);
    expect(saved.floors[2].walls).toHaveLength(5);
  });

  it('a project without buildings gains no field from floor changes', () => {
    loadProject(createDefaultProject('Plain'));
    addFloor(undefined, 'empty');
    setActiveFloor(now().floors[0].id);
    removeFloor(now().floors[1].id);
    expect(get(buildingSwitcher)).toEqual({ groups: [], active: undefined });
    expect(JSON.stringify(now())).not.toMatch(/building/i);
  });
});

describe('what else looks at neighbouring floors', () => {
  it('the grey underlay holds the other buildings\' walls on this level, and the fit includes them', () => {
    const underlay = otherBuildingsUnderlay(plot());
    expect(underlay.floors.map(f => f.id)).toEqual(['garage-eg', 'walk-eg']); // the plot's floor has no walls
    expect(underlay.wallIds.size).toBe(6);
    const boundsOf = (f: Floor) => f.walls.length ? { minX: Math.min(...f.walls.flatMap(w => [w.start.x, w.end.x])), minY: 0, maxX: Math.max(...f.walls.flatMap(w => [w.start.x, w.end.x])), maxY: 1 } : null;
    // The example also has a plot boundary, which the fit holds while it is shown (tests/plot-site.test.ts): `false` leaves it out.
    expect(fitWithOtherBuildings({ minX: 400, minY: -5, maxX: 1400, maxY: 9 }, underlay, boundsOf, false)).toEqual({ minX: 400, minY: -5, maxX: 2300, maxY: 9 });
    expect(fitWithOtherBuildings(null, underlay, boundsOf, false)).toEqual({ minX: 1400, minY: 0, maxX: 2300, maxY: 1 });
    expect(fitWithOtherBuildings(null, otherBuildingsUnderlay(createDefaultProject('Plain')), boundsOf)).toBeNull();
  });

  it('a scan added to the plan lands in the building being shown', () => {
    const p = plot(); p.activeFloorId = 'garage-eg';
    const scan = (level: number) => ({ ...floor(`scan${level}`, level), walls: [{ id: `sw${level}`, start: { x: 0, y: 0 }, end: { x: 300, y: 0 }, thickness: 10, height: 250, color: '#000000' }] });
    const merged = mergeRoomPlanFloors(p, [scan(0), scan(1)]).project;
    expect(merged.floors.find(f => f.id === 'garage-eg')!.walls).toHaveLength(5);
    expect(merged.floors.find(f => f.id === 'plot')!.walls).toHaveLength(0);
    expect([merged.floors.at(-1)!.level, merged.floors.at(-1)!.buildingId]).toEqual([1, 'garage']);
  });

  it('the handoff format is unchanged: every floor is a storey of its own, and no building field is written', () => {
    const shared: any = projectToPreparedRoomPlan(plot());
    expect(JSON.stringify(shared)).not.toMatch(/buildingId|activeBuildingId|"buildings"|"site"|"roof"/);
    // Floors on one level are told apart by counting up, as before: house 1, garage 2, walkway 3 (the empty plot is 0).
    expect([...new Set(shared.walls.map((w: any) => w.story))]).toEqual([1, 2, 3]);
  });
});
