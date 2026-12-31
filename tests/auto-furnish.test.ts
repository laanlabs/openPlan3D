import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { addOpeningOp, createRoomOp } from '$lib/utils/agentHighLevelOps';
import { autoFurnishRoomOp, inferRoomPreset, proposeRoomLayouts } from '$lib/utils/autoFurnish';
import { pointInPolygon, pointToSegmentDist } from '$lib/utils/hitTesting';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { answerAgentRequest } from '$lib/services/agentBridge';
import { currentProject, loadProject, undo } from '$lib/stores/project';
import { roomProject } from './fixtures/project';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

function makeFurnishableProject(name: string, widthCm: number, depthCm: number) {
  let p = createRoomOp(roomProject(), { name, x: 1000, y: 0, widthCm, depthCm }).project;
  const newRoom = p.floors[0].rooms.find((r) => r.name === name)!;
  const doorWall = newRoom.walls[2];
  const winWall = newRoom.walls[1];
  p = addOpeningOp(p, { wallId: doorWall, kind: 'door', position: 0.25, widthCm: 90, heightCm: 210 }).project;
  p = addOpeningOp(p, { wallId: winWall, kind: 'window', position: 0.5, widthCm: 140, heightCm: 120 }).project;
  return { project: p, roomId: newRoom.id };
}

function itemCorners(pos: { x: number; y: number }, w: number, d: number, rotDeg: number) {
  const rad = (rotDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const vx = -uy;
  const vy = ux;
  const hw = w / 2;
  const hd = d / 2;
  return [
    { x: pos.x - ux * hw - vx * hd, y: pos.y - uy * hw - vy * hd },
    { x: pos.x + ux * hw - vx * hd, y: pos.y + uy * hw - vy * hd },
    { x: pos.x + ux * hw + vx * hd, y: pos.y + uy * hw + vy * hd },
    { x: pos.x - ux * hw + vx * hd, y: pos.y - uy * hw + vy * hd },
  ];
}

describe('autoFurnish engine', () => {
  beforeEach(() => {
    const { project } = makeFurnishableProject('Living Room', 460, 380);
    loadProject(project);
  });

  it('infers multilingual room presets with area fallbacks', () => {
    expect(inferRoomPreset({ name: 'Salón principal' }, 22)).toBe('living');
    expect(inferRoomPreset({ name: 'Dormitorio Suite' }, 14)).toBe('bedroom');
    expect(inferRoomPreset({ name: 'Comedor' }, 12)).toBe('dining');
    expect(inferRoomPreset({ name: 'Despacho' }, 9)).toBe('office');
    expect(inferRoomPreset({ name: 'Cocina' }, 10)).toBe('kitchen');
    expect(inferRoomPreset({ name: 'Baño' }, 4.5)).toBe('bathroom');
    expect(inferRoomPreset({ name: 'Room 1' }, 5)).toBe('bathroom');
    expect(inferRoomPreset({ name: 'Room 2' }, 18)).toBe('living');
  });

  it('proposes 2-3 valid, collision-free layouts respecting doors and windows', () => {
    const cases: Array<[string, number, number]> = [
      ['Living Room', 460, 380],
      ['Bedroom', 380, 340],
      ['Office', 320, 280],
      ['Bathroom', 260, 230],
    ];
    for (const [name, w, d] of cases) {
      const { project, roomId } = makeFurnishableProject(name, w, d);
      const proposal = proposeRoomLayouts(project.floors[0], roomId);
      expect(proposal.variants.length).toBeGreaterThanOrEqual(2);
      expect(proposal.variants.length).toBeLessThanOrEqual(3);

      for (const variant of proposal.variants) {
        expect(variant.items.length).toBeGreaterThan(0);
        for (const item of variant.items) {
          expect(getCatalogItem(item.catalogId)).toBeDefined();
          const corners = itemCorners(item.position, item.width, item.depth, item.rotation);
          for (const c of corners) {
            expect(pointInPolygon(c, proposal.polygon)).toBe(true);
          }
          if (item.height > 110) {
            for (const wz of proposal.windowZones) {
              for (const c of corners) {
                expect(pointToSegmentDist(c, { x: wz.x1, y: wz.y1 }, { x: wz.x2, y: wz.y2 })).toBeGreaterThanOrEqual(39);
              }
            }
          }
        }
        expect(variant.doorClearanceOk).toBe(true);
      }
    }
  });

  it('supports previewOnly, replaceExisting, preserves locked items, and undoes in one step', async () => {
    const { project, roomId } = makeFurnishableProject('Living Room', 480, 400);
    // Add one locked item inside room and one item in another room
    project.floors[0].furniture.push(
      { id: 'locked-1', catalogId: 'potted_plant', position: { x: 1050, y: 50 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, locked: true },
      { id: 'other-1', catalogId: 'chair', position: { x: 200, y: 150 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
    );
    loadProject(project);

    const preview = autoFurnishRoomOp(get(currentProject)!, { roomId, previewOnly: true });
    expect(preview.applied).toBe(false);
    expect(preview.variants.length).toBeGreaterThanOrEqual(2);
    expect(get(currentProject)!.floors[0].furniture).toHaveLength(2);

    const appliedRes: any = await answerAgentRequest({
      kind: 'autoFurnish',
      args: { roomId, variantIndex: 0, replaceExisting: true },
    });
    expect(appliedRes.applied).toBe(true);
    const afterFirst = get(currentProject)!.floors[0].furniture;
    expect(afterFirst.some((f) => f.id === 'locked-1')).toBe(true);
    expect(afterFirst.some((f) => f.id === 'other-1')).toBe(true);
    expect(afterFirst.length).toBeGreaterThan(2);

    const appliedSecond: any = await answerAgentRequest({
      kind: 'autoFurnish',
      args: { roomId, variantIndex: 1, replaceExisting: true },
    });
    expect(appliedSecond.applied).toBe(true);
    expect(appliedSecond.removedIds.length).toBeGreaterThan(0);

    undo();
    expect(get(currentProject)!.floors[0].furniture.length).toBe(afterFirst.length);
  });
});
