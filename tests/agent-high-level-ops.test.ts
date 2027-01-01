import { describe, expect, it } from 'vitest';
import {
  addOpeningOp,
  computeAreasAndQuantities,
  createRoomOp,
  resizeWallOp,
} from '$lib/utils/agentHighLevelOps';
import {
  MCP_TOOL_CATALOG,
  buildClaudeCliCommand,
  buildCurlTestCommand,
  buildMcpJsonConfig,
  buildStdioMcpConfig,
} from '$lib/utils/mcpConfigSnippets';
import { bridgeTools } from '$lib/server/agentBridgeMcp';
import { roomProject } from './fixtures/project';

describe('agentHighLevelOps', () => {
  it('resizes walls (centerline and edge) and refuses locked walls', () => {
    const project = roomProject();
    const res = resizeWallOp(project, { wallId: 'a-0', lengthCm: 500, fixed: 'start', mode: 'centerline' });
    expect(res.kind).toBe('wall');
    expect(res.previousLengthCm).toBe(400);
    expect(res.lengthCm).toBe(500);
    expect(res.changed).toEqual(expect.arrayContaining(['a-0', 'a-1']));
    expect(res.project.floors[0].walls[0].end).toEqual({ x: 500, y: 0 });
    expect(res.project.floors[0].walls[1].start).toEqual({ x: 500, y: 0 });

    const lockedProject = structuredClone(project);
    lockedProject.floors[0].walls[0].locked = true;
    expect(() => resizeWallOp(lockedProject, { wallId: 'a-0', lengthCm: 450 })).toThrow(/locked/i);

    const edgeRes = resizeWallOp(project, { wallId: 'a-0', lengthCm: 385, fixed: 'start', mode: 'edge' });
    expect(edgeRes.project.floors[0].walls[0].end.x).toBeCloseTo(400, 3);
  });

  it('resizes measurement and annotation lines', () => {
    const project = roomProject();
    project.floors[0].measurements = [{ id: 'm-1', x1: 0, y1: 0, x2: 100, y2: 0 }];
    project.floors[0].annotations = [{ id: 'd-1', x1: 0, y1: 20, x2: 100, y2: 20, offset: 40 }];

    const mRes = resizeWallOp(project, { wallId: 'm-1', lengthCm: 250 });
    expect(mRes.kind).toBe('measurement');
    expect(mRes.project.floors[0].measurements![0].x2).toBeCloseTo(250, 4);

    const dRes = resizeWallOp(project, { wallId: 'd-1', lengthCm: 180, fixed: 'end' });
    expect(dRes.kind).toBe('annotation');
    expect(dRes.project.floors[0].annotations![0].x1).toBeCloseTo(-80, 4);
  });

  it('creates a rectangular room with four connected walls', () => {
    const project = roomProject();
    const res = createRoomOp(project, { name: 'Kitchen', x: 500, y: 0, widthCm: 350, depthCm: 280 });
    expect(res.wallIds).toHaveLength(4);
    expect(res.areaM2).toBe(9.8);
    expect(res.project.floors[0].rooms.some((r) => r.id === res.roomId && r.name === 'Kitchen')).toBe(true);
    expect(res.project.floors[0].walls).toHaveLength(8);
  });

  it('adds doors and windows by ratio or distanceFromStartCm and validates width', () => {
    const project = roomProject();
    const door = addOpeningOp(project, { wallId: 'a-0', kind: 'door', distanceFromStartCm: 50, widthCm: 90, heightCm: 210 });
    expect(door.kind).toBe('door');
    expect(door.position).toBeCloseTo((50 + 45) / 400, 4);
    expect(door.project.floors[0].doors).toHaveLength(1);

    const win = addOpeningOp(door.project, { wallId: 'a-1', kind: 'window', position: 0.5, widthCm: 120, heightCm: 120, sillHeightCm: 90 });
    expect(win.kind).toBe('window');
    expect(win.project.floors[0].windows).toHaveLength(1);

    expect(() => addOpeningOp(project, { wallId: 'a-0', kind: 'door', widthCm: 500 })).toThrow(/smaller than wall length/);
  });

  it('computes floor and project areas and quantities', () => {
    const base = createRoomOp(roomProject(), { name: 'Main', x: 0, y: 0, widthCm: 400, depthCm: 300 }).project;
    const withDoor = addOpeningOp(base, { wallId: 'a-0', kind: 'door', widthCm: 100, heightCm: 200 }).project;
    const q = computeAreasAndQuantities(withDoor, { mode: 'centerline' });
    expect(q.totals.doorCount).toBe(1);
    expect(q.totals.windowCount).toBe(0);
    expect(q.totals.openingsAreaM2).toBe(2);
    expect(q.totals.netWallAreaM2).toBeLessThan(q.totals.grossWallAreaM2);
    expect(q.floors[0].doors.items[0].widthCm).toBe(100);
  });
});

describe('mcpConfigSnippets', () => {
  it('builds Claude CLI, JSON, stdio, and curl snippets and matches the local MCP server tool list', () => {
    const url = 'http://localhost:5173/agent-bridge/mcp';
    expect(buildClaudeCliCommand(url)).toContain(url);
    expect(JSON.parse(buildMcpJsonConfig(url)).mcpServers['openplan3d-local'].url).toBe(url);
    expect(JSON.parse(buildStdioMcpConfig(url)).mcpServers['openplan3d-local'].command).toBe('node');
    expect(buildCurlTestCommand(url)).toContain('tools/list');
    expect(MCP_TOOL_CATALOG.map(tool => tool.name).sort()).toEqual(bridgeTools().map(tool => tool.name).sort());
  });
});
