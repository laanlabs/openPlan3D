import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BridgeError, connectTab, mirrorSave, reply, request, tabHello, WRITTEN_MAX } from '$lib/server/agentBridge';
import { BRIDGE_MCP_MAX_BATCH, handleBridgeMcpBody } from '$lib/server/agentBridgeMcp';
import { roomProject } from './fixtures/project';

// Issue #210: the save cache, reply matching and batch size of the local agent bridge.
const hub = () => (globalThis as any).__openplanAgentBridge as { written: Map<string, string>; pending: Map<string, unknown> };
const project = (id: string) => { const p: any = JSON.parse(JSON.stringify(roomProject())); p.id = id; return p; };
const text = (p: unknown) => JSON.stringify(p, null, 1);

describe('replies are bound to the tab that was asked', () => {
  const disconnects: (() => void)[] = [];
  afterEach(() => { for (const d of disconnects.splice(0)) d(); });

  it('drops a reply from another tab and still takes the real tab’s answer', async () => {
    const asked: any[] = [];
    disconnects.push(connectTab('tab-real-0001', (event, data) => { if (event === 'request') asked.push(data); }));
    tabHello('tab-real-0001', 'plan-1');
    const pending = request('summary', { projectId: 'plan-1' }, 5_000);
    expect(asked).toHaveLength(1);
    const { requestId } = asked[0];
    // a second tab that claims the same project does not get to answer a request it was never sent
    disconnects.push(connectTab('tab-other-0002', () => {}));
    tabHello('tab-other-0002', 'plan-1');
    expect(reply('tab-other-0002', requestId, true, { forged: true })).toBe(false);
    expect(reply('tab-never-connected', requestId, false, 'forged refusal')).toBe(false);
    expect(hub().pending.has(requestId)).toBe(true);
    expect(reply('tab-real-0001', requestId, true, { rooms: 1 })).toBe(true);
    await expect(pending).resolves.toEqual({ rooms: 1 });
    expect(reply('tab-real-0001', requestId, true, { again: true })).toBe(false);
  });
});

describe('JSON-RPC batches are capped', () => {
  const ping = (id: number) => ({ jsonrpc: '2.0', id, method: 'ping' });
  let disconnect = () => {};
  afterEach(() => disconnect());

  it('answers a batch up to the cap and a single message as before', async () => {
    const single = await handleBridgeMcpBody(ping(1));
    expect(single).toMatchObject({ status: 200, body: { id: 1 } });
    const batch = await handleBridgeMcpBody(Array.from({ length: BRIDGE_MCP_MAX_BATCH }, (_, i) => ping(i)));
    expect(batch.status).toBe(200);
    expect(batch.body).toHaveLength(BRIDGE_MCP_MAX_BATCH);
    expect(await handleBridgeMcpBody([{ jsonrpc: '2.0', method: 'notifications/initialized' }])).toEqual({ status: 200, body: null });
  });
  it('refuses a larger batch without relaying any of it to a tab', async () => {
    const relayed: unknown[] = [];
    disconnect = connectTab('tab-batch-0001', (event, data) => { if (event === 'request') relayed.push(data); });
    const before = hub().pending.size;
    const call = (id: number) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'get_project', arguments: {} } });
    const answer: any = await handleBridgeMcpBody(Array.from({ length: BRIDGE_MCP_MAX_BATCH + 1 }, (_, i) => call(i)));
    expect(answer.status).toBe(400);
    expect(answer.body).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: -32600 } });
    expect(answer.body.error.message).toMatch(/Batch too large/);
    expect(relayed).toEqual([]);
    expect(hub().pending.size).toBe(before);
  });
});

describe('the save mirror', () => {
  const dirs: string[] = [];
  const folder = () => { const dir = mkdtempSync(join(tmpdir(), 'op3d-mirror-hardening-')); dirs.push(dir); return dir; };
  afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

  it('remembers a hash of what it wrote, not the text', async () => {
    const dir = folder(), p = project('hash-test');
    expect(await mirrorSave('tab-x', p, text(p), dir)).toBe(join(dir, 'hash-test.json'));
    expect(readFileSync(join(dir, 'hash-test.json'), 'utf8')).toBe(text(p));
    expect(hub().written.get('hash-test')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('forgets the oldest ids instead of growing with every project saved', async () => {
    const dir = folder(), extra = 8;
    for (let i = 0; i < WRITTEN_MAX + extra; i++) { const p = project(`evict-${i}`); await mirrorSave('tab-x', p, text(p), dir, WRITTEN_MAX * 4); }
    expect(hub().written.size).toBe(WRITTEN_MAX);
    expect(hub().written.has('evict-0')).toBe(false);
    expect(hub().written.has(`evict-${extra - 1}`)).toBe(false);
    expect(hub().written.has(`evict-${extra}`)).toBe(true);
    expect(hub().written.has(`evict-${WRITTEN_MAX + extra - 1}`)).toBe(true);
    // writing an id again makes it the newest
    const again = project(`evict-${extra}`); await mirrorSave('tab-x', again, text(again), dir, WRITTEN_MAX * 4);
    const next = project('evict-next'); await mirrorSave('tab-x', next, text(next), dir, WRITTEN_MAX * 4);
    expect(hub().written.has(`evict-${extra}`)).toBe(true);
    expect(hub().written.has(`evict-${extra + 1}`)).toBe(false);
  }, 60_000);
  it('refuses a body that is not a valid project and writes nothing', async () => {
    const dir = folder();
    for (const bad of [{ id: 'not-a-project' }, { id: 'half', name: 'Half', floors: 'none' }, { ...project('bad-floor'), floors: [{ id: 'f', walls: [{ id: 'w' }] }] }]) {
      await expect(mirrorSave('tab-x', bad, text(bad), dir), String(bad.id)).rejects.toBeInstanceOf(BridgeError);
    }
    expect(readdirSync(dir)).toEqual([]);
    expect(hub().written.has('not-a-project')).toBe(false);
  });
  it('takes no new project once the folder is full, and still updates the ones it holds', async () => {
    const dir = folder(), a = project('full-a'), b = project('full-b'), c = project('full-c');
    await mirrorSave('tab-x', a, text(a), dir, 2);
    await mirrorSave('tab-x', b, text(b), dir, 2);
    await expect(mirrorSave('tab-x', c, text(c), dir, 2)).rejects.toThrow(/already holds 2 projects/);
    expect(readdirSync(dir).sort()).toEqual(['full-a.json', 'full-b.json']);
    a.name = 'Renamed';
    expect(await mirrorSave('tab-x', a, text(a), dir, 2)).toBe(join(dir, 'full-a.json'));
    expect(JSON.parse(readFileSync(join(dir, 'full-a.json'), 'utf8')).name).toBe('Renamed');
  });
  it('does nothing without a mirror folder', async () => {
    expect(await mirrorSave('tab-x', { id: 'anything' }, '{}', '')).toBeNull();
  });
});
