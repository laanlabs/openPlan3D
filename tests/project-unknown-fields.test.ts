import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { readProject } from '$lib/utils/projectValidation';
import { createDefaultProject, currentProject, addWall, updateWall, undo, redo, renameFloor, updateProjectName, loadProject, addFloor, setActiveFloor } from '$lib/stores/project';

// Hosts and forks may add their own fields to a project file. The editor does not read them, but
// it must hand them back unchanged: see "Fields the editor does not know" in docs/project-package-v1.md.
function extended(): any {
  const project: any = createDefaultProject('Plot');
  project.buildings = [{ id: 'b1', name: 'House' }, { id: 'b2', name: 'Garage', links: ['b1'] }];
  project.site = { boundary: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 3000 }], terrain: { points: [[0, 0, 12.5]] } };
  project['x-host'] = { revision: 7, nested: { list: [1, 'two', null, { three: true }] } };
  const floor = project.floors[0];
  floor.buildingId = 'b1';
  floor.roof = { shape: 'gable', pitch: 35, overhang: 40 };
  floor.walls.push({ id: 'w1', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 250, color: '#ffffff', source: { kind: 'laser', at: '2026-12-01' } });
  floor.doors.push({ id: 'd1', wallId: 'w1', position: 0.5, width: 90, height: 205, type: 'single', swingDirection: 'left', hostNote: 'front door' });
  return project;
}

const foreign = (project: any) => ({
  buildings: project.buildings, site: project.site, host: project['x-host'],
  buildingId: project.floors[0].buildingId, roof: project.floors[0].roof,
  wallSource: project.floors[0].walls.find((w: any) => w.id === 'w1')?.source,
  doorNote: project.floors[0].doors.find((d: any) => d.id === 'd1')?.hostNote,
});

describe('fields the editor does not know', () => {
  it('are kept when a project file is read', () => {
    const input = extended(), before = structuredClone(input);
    const read = readProject(JSON.parse(JSON.stringify(input)));
    expect(foreign(read)).toEqual(foreign(before));
    expect(input).toEqual(before);
  });

  it('are kept through edits, undo and redo, and in the saved JSON', () => {
    const input = extended(), expected = foreign(structuredClone(input));
    currentProject.set(readProject(input));
    addWall({ x: 400, y: 0 }, { x: 400, y: 300 });
    updateWall('w1', { thickness: 20 });
    renameFloor(get(currentProject)!.floors[0].id, 'Ground');
    updateProjectName('Plot 2');
    expect(foreign(get(currentProject))).toEqual(expected);
    undo(); undo();
    expect(foreign(get(currentProject))).toEqual(expected);
    redo(); redo();
    const saved = readProject(JSON.parse(JSON.stringify(get(currentProject))));
    expect(foreign(saved)).toEqual(expected);
    expect(saved.name).toBe('Plot 2');
    expect(saved.floors[0].walls.find(w => w.id === 'w1')!.thickness).toBe(20);
  });

  // Since the editor reads `buildings`, `floors[].buildingId` and `activeBuildingId` (utils/buildings.ts), what it
  // still does not read there must stay: a host's fields inside a building, the whole `site`, and each floor's `roof`.
  // (`site.boundary` and `roof` are read and shown since then, never written: tests/plot-site.test.ts.)
  it('are kept inside buildings, the site and roofs, also when a building is switched and a floor added', () => {
    const input = extended();
    input.buildings[0].ifcClass = 'IfcBuilding';
    input.site.id = 'site'; input.site.referenceHeight = 112.5;
    const expected = foreign(structuredClone(input));
    loadProject(readProject(input));
    addFloor(undefined, 'copy');
    setActiveFloor(input.floors[0].id);
    undo(); redo();
    const saved: any = readProject(JSON.parse(JSON.stringify(get(currentProject))));
    expect(foreign(saved)).toEqual(expected);
    expect(saved.floors[1].buildingId).toBe('b1');
    expect('roof' in saved.floors[1]).toBe(false); // a new floor does not copy the roof it does not understand
    expect(saved.activeBuildingId).toBe('b1');
  });
});
