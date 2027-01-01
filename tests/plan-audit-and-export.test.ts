import { describe, expect, it, vi } from 'vitest';
import { addOpeningOp, createRoomOp, placeFurnitureOp, searchCatalogOp } from '$lib/utils/agentHighLevelOps';
import { auditProjectPlan } from '$lib/utils/planAudit';
import { buildQuantitiesCsv } from '$lib/utils/quantitiesExport';
import { forwardJsonRpcLine } from '../tooling/mcp-stdio.mjs';
import { roomProject } from './fixtures/project';

describe('catalog & furniture MCP ops', () => {
  it('searches catalog and places furniture by coordinates or room centroid', () => {
    const search = searchCatalogOp({ query: 'sofa', limit: 10 });
    expect(search.count).toBeGreaterThan(0);
    expect(search.items.some((item) => item.id === 'sofa')).toBe(true);

    const project = createRoomOp(roomProject(), { name: 'Living', x: 600, y: 0, widthCm: 400, depthCm: 300 }).project;
    const roomId = project.floors[0].rooms[0].id;
    const placedByRoom = placeFurnitureOp(project, { catalogId: 'sofa', roomId, rotation: 90 });
    expect(placedByRoom.position.x).toBeCloseTo(800, 1);
    expect(placedByRoom.position.y).toBeCloseTo(150, 1);

    const placedByCoord = placeFurnitureOp(placedByRoom.project, { catalogId: 'chair', x: 100, y: 100 });
    expect(placedByCoord.project.floors[0].furniture).toHaveLength(2);
    expect(() => placeFurnitureOp(project, { catalogId: 'nonexistent_item', x: 0, y: 0 })).toThrow(/search_catalog/);
  });
});

describe('auditProjectPlan', () => {
  it('detects degenerate walls, near-miss gaps, oversized/overlapping openings, doorless rooms, and furniture overlaps', () => {
    const project = createRoomOp(roomProject(), { name: 'Closed Room', x: 500, y: 0, widthCm: 300, depthCm: 300 }).project;
    project.floors[0].walls.push({
      id: 'short-1',
      start: { x: 400, y: 10 }, // 10 cm gap from (400, 0)
      end: { x: 408, y: 10 }, // 8 cm short wall
      thickness: 15,
      height: 250,
      color: '#eeeeee',
    });
    project.floors[0].doors.push(
      { id: 'd1', wallId: 'a-0', position: 0.5, width: 120, height: 210, type: 'single', swingDirection: 'left', flipSide: false },
      { id: 'd2', wallId: 'a-0', position: 0.55, width: 120, height: 210, type: 'single', swingDirection: 'left', flipSide: false },
      { id: 'd3', wallId: 'short-1', position: 0.5, width: 90, height: 210, type: 'single', swingDirection: 'left', flipSide: false },
    );
    project.floors[0].furniture.push(
      { id: 'f1', catalogId: 'sofa', position: { x: 200, y: 200 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
      { id: 'f2', catalogId: 'coffee_table', position: { x: 210, y: 200 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
    );

    const report = auditProjectPlan(project);
    const codes = new Set(report.issues.map((i) => i.code));
    expect(codes.has('degenerate_wall')).toBe(true);
    expect(codes.has('unconnected_wall_endpoint')).toBe(true);
    expect(codes.has('overlapping_openings')).toBe(true);
    expect(codes.has('opening_exceeds_wall')).toBe(true);
    expect(codes.has('room_without_door')).toBe(true);
    expect(codes.has('overlapping_furniture')).toBe(true);
    expect(report.score).toBeLessThan(100);
  });
});

describe('quantities CSV export', () => {
  it('builds a UTF-8 BOM CSV with totals, rooms, and openings schedule', () => {
    const withRoom = createRoomOp(roomProject(), { name: 'Room, "A"', x: 0, y: 0, widthCm: 400, depthCm: 300 }).project;
    const withDoor = addOpeningOp(withRoom, { wallId: 'a-0', kind: 'door', widthCm: 90, heightCm: 210 }).project;
    const csv = buildQuantitiesCsv(withDoor, 'centerline');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('TOTAL,');
    expect(csv).toContain('"Room, ""A"""'); // RFC-4180 escaped quotes and comma
    expect(csv).toContain('OPENING,');
    expect(csv).toContain(',door,');
  });
});

describe('mcp-stdio bridge', () => {
  it('forwards JSON-RPC lines, ignores 202 notifications, and formats parse/network errors', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 200, text: async () => '{"jsonrpc":"2.0","id":1,"result":{"ok":true}}' });
    const res = await forwardJsonRpcLine('{"jsonrpc":"2.0","id":1,"method":"ping"}', 'http://localhost:5173/agent-bridge/mcp', mockFetch);
    expect(res).toBe('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}');

    const notifyFetch = vi.fn().mockResolvedValueOnce({ ok: true, status: 202, text: async () => '' });
    expect(await forwardJsonRpcLine('{"jsonrpc":"2.0","method":"notifications/initialized"}', 'http://localhost:5173/agent-bridge/mcp', notifyFetch)).toBeNull();

    const badJson = await forwardJsonRpcLine('{broken', 'http://localhost:5173/agent-bridge/mcp', mockFetch);
    expect(JSON.parse(badJson!).error.code).toBe(-32700);

    const failFetch = vi.fn().mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const netErr = await forwardJsonRpcLine('{"jsonrpc":"2.0","id":7,"method":"ping"}', 'http://localhost:5173/agent-bridge/mcp', failFetch);
    expect(JSON.parse(netErr!)).toMatchObject({ id: 7, error: { code: -32000 } });
  });
});
