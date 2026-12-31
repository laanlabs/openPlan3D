import { describe, expect, it } from 'vitest';
import { computeSolarPosition } from '$lib/utils/solarStudy';
import { buildIfc4String, summarizeIfcEntities } from '$lib/utils/ifcExport';
import { addOpeningOp, createRoomOp } from '$lib/utils/agentHighLevelOps';
import { roomProject } from './fixtures/project';

describe('solarStudy', () => {
  it('computes higher summer noon altitude than winter noon and handles night', () => {
    const summer = computeSolarPosition({ latitude: 43.35, longitude: -8.34, month: 6, day: 21, hourLocal: 12 });
    const winter = computeSolarPosition({ latitude: 43.35, longitude: -8.34, month: 12, day: 21, hourLocal: 12 });
    const night = computeSolarPosition({ latitude: 43.35, longitude: -8.34, month: 12, day: 21, hourLocal: 2 });

    expect(summer.isDaylight).toBe(true);
    expect(winter.isDaylight).toBe(true);
    expect(summer.altitudeDeg).toBeGreaterThan(winter.altitudeDeg + 30);
    expect(summer.shadowLengthFactor).toBeLessThan(winter.shadowLengthFactor);
    expect(night.isDaylight).toBe(false);
    expect(night.shadowLengthFactor).toBe(0);

    const rotated = computeSolarPosition({ latitude: 43.35, longitude: -8.34, month: 6, day: 21, hourLocal: 12, northAngleDeg: 90 });
    expect((rotated.planAzimuthDeg - summer.planAzimuthDeg + 360) % 360).toBeCloseTo(90, 1);
  });
});

describe('ifcExport (ISO 16739 IFC4)', () => {
  it('emits valid IFC4 STEP structure, 22-char GlobalIds, and core BIM entities', () => {
    let project = createRoomOp(roomProject(), { name: 'Living', x: 0, y: 0, widthCm: 400, depthCm: 300 }).project;
    project = addOpeningOp(project, { wallId: 'a-0', kind: 'door', widthCm: 90, heightCm: 210 }).project;
    project = addOpeningOp(project, { wallId: 'a-1', kind: 'window', widthCm: 120, heightCm: 120, sillHeightCm: 90 }).project;
    project.floors[0].walls[0].phase = 'new';
    project.floors[0].columns = [{ id: 'col-1', position: { x: 100, y: 100 }, rotation: 0, shape: 'square', diameter: 25, height: 250, color: '#cccccc' }];
    project.floors[0].stairs = [{ id: 'st-1', position: { x: 250, y: 150 }, rotation: 0, width: 100, depth: 250, riserCount: 14, direction: 'up', stairType: 'straight' }];
    project.floors[0].furniture = [{ id: 'f-1', catalogId: 'sofa', position: { x: 200, y: 80 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];

    const counts = summarizeIfcEntities(project);
    expect(counts).toMatchObject({
      IfcBuildingStorey: 1,
      IfcDoor: 1,
      IfcWindow: 1,
      IfcColumn: 1,
      IfcStair: 1,
      IfcFurnishingElement: 1,
    });

    const ifc = buildIfc4String(project, { latitude: 43.35, longitude: -8.34 });
    expect(ifc.startsWith('ISO-10303-21;\n')).toBe(true);
    expect(ifc).toContain("FILE_SCHEMA(('IFC4'));");
    expect(ifc.trimEnd().endsWith('END-ISO-10303-21;')).toBe(true);
    for (const entity of [
      'IFCPROJECT(',
      'IFCSITE(',
      'IFCBUILDING(',
      'IFCBUILDINGSTOREY(',
      'IFCWALL(',
      'IFCOPENINGELEMENT(',
      'IFCRELVOIDSELEMENT(',
      'IFCDOOR(',
      'IFCWINDOW(',
      'IFCRELFILLSELEMENT(',
      'IFCSPACE(',
      'IFCSLAB(',
      'IFCCOLUMN(',
      'IFCSTAIR(',
      'IFCFURNISHINGELEMENT(',
      'Pset_OpenPlan3D',
      "IFCLABEL('new')",
    ]) {
      expect(ifc).toContain(entity);
    }

    const guids = [...ifc.matchAll(/'([0-9A-Za-z_$]{22})'/g)].map((m) => m[1]);
    expect(guids.length).toBeGreaterThan(10);
  });
});
