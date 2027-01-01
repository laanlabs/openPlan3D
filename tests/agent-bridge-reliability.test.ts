import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connectTab, mirrorSave, request, syncTab, tabHello } from '$lib/server/agentBridge';
import { handleBridgeMcpMessage } from '$lib/server/agentBridgeMcp';
import { AgentOpError, applyAgentOps, leanProject, listElements, listElementsPage, restoreOmitted } from '$lib/utils/agentOps';
import { roomProject } from './fixtures/project';

// Issue #217: edits lost after a reconnect or in parallel, image placeholders stored as images, and smaller slips
// of edit_project and list_elements.
const IMAGE = `data:image/png;base64,${'A'.repeat(400)}`;
const plan = (id = 'plan-217') => {
  const p: any = JSON.parse(JSON.stringify(roomProject()));
  p.id = id;
  p.floors[0].furniture = [{ id: 'sofa-1', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  return p;
};
const stored = (dir: string, id: string) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'));

describe('the mirror folder', () => {
  let dir: string, disconnects: (() => void)[];
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'openplan-bridge-'));
    process.env.OPENPLAN3D_MIRROR_DIR = dir;
    disconnects = [];
  });
  afterEach(() => {
    for (const d of disconnects) d();
    delete process.env.OPENPLAN3D_MIRROR_DIR;
    rmSync(dir, { recursive: true, force: true });
  });
  const seed = (p: any) => writeFileSync(join(dir, `${p.id}.json`), JSON.stringify(p));

  it('keeps every one of several edits sent at the same time', async () => {
    seed(plan());
    const colours = ['#110000', '#220000', '#330000', '#440000'];
    const results = await Promise.allSettled(colours.map((color, i) =>
      request('apply', { projectId: 'plan-217', ops: [{ op: 'update', id: `a-${i}`, set: { color } }] })));
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
    expect(stored(dir, 'plan-217').floors[0].walls.map((w: any) => w.color)).toEqual(colours);
    expect(readdirSync(dir)).toEqual(['plan-217.json']); // no temporary file is left behind
  });

  it('does not lose an edit when a save from a tab arrives at the same moment', async () => {
    seed(plan());
    const saved = plan();
    saved.name = 'Saved by the tab';
    const [, edit] = await Promise.allSettled([
      mirrorSave('tab-saving-0001', saved, JSON.stringify(saved, null, 1), dir),
      request('apply', { projectId: 'plan-217', ops: [{ op: 'update', id: 'a-0', set: { color: '#123456' } }] }),
    ]);
    expect(edit.status).toBe('fulfilled');
    expect(stored(dir, 'plan-217')).toMatchObject({ name: 'Saved by the tab' });
    expect(stored(dir, 'plan-217').floors[0].walls[0].color).toBe('#123456');
  });

  it('sends a mirror edit to a tab that reports the project while the edit is being written', async () => {
    seed(plan());
    const events: { event: string; data: any }[] = [];
    disconnects.push(connectTab('tab-reconnect-01', (event, data) => events.push({ event, data }), ''));
    // The hub still believes the tab has no project (a reconnect carries the address of the first connection), so the
    // edit goes to the mirror file. The tab says which project it has before the write is done.
    const edit = request('apply', { projectId: 'plan-217', ops: [{ op: 'update', id: 'a-0', set: { color: '#abcdef' } }] });
    tabHello('tab-reconnect-01', 'plan-217');
    await expect(edit).resolves.toMatchObject({ applied: true, via: 'mirror' });
    const external = events.filter(e => e.event === 'external');
    expect(external).toHaveLength(1);
    expect(external[0].data.project.floors[0].walls[0].color).toBe('#abcdef');
  });

  it('hands a tab that reconnects the edit made in the mirror meanwhile', async () => {
    const before = plan();
    before.updatedAt = '2026-12-31T10:00:00.000Z';
    seed(before);
    await request('apply', { projectId: 'plan-217', ops: [{ op: 'update', id: 'a-0', set: { color: '#abcdef' } }] });
    disconnects.push(connectTab('tab-reconnect-02', () => {}, ''));
    const answer: any = await syncTab('tab-reconnect-02', 'plan-217', before.updatedAt);
    expect(answer.pull.floors[0].walls[0].color).toBe('#abcdef');
  });

  it('puts the images back when a project read with full: true is sent back to replace_project', async () => {
    const original = plan();
    original.floors[0].backgroundImage = { dataUrl: IMAGE, position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false };
    seed(original);
    const read: any = await request('get', { projectId: 'plan-217' });
    expect(read.floors[0].backgroundImage.dataUrl).toBe(`<${IMAGE.length} chars omitted>`);
    read.name = 'Renamed by the agent';
    await expect(request('replace', { project: read })).resolves.toMatchObject({ applied: true });
    expect(stored(dir, 'plan-217')).toMatchObject({ name: 'Renamed by the agent' });
    expect(stored(dir, 'plan-217').floors[0].backgroundImage.dataUrl).toBe(IMAGE);
  });

  it('refuses a placeholder for an image it cannot put back, and changes nothing', async () => {
    const fresh = plan('plan-new');
    fresh.floors[0].backgroundImage = { dataUrl: '<400 chars omitted>', position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false };
    await expect(request('replace', { project: fresh, open: true })).rejects.toThrow(/placeholder/);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe('a tab that reconnects', () => {
  it('keeps its place when the stream it replaced closes afterwards', async () => {
    const closeOld = connectTab('tab-twice-000001', () => {}, 'plan-a');
    const asked: unknown[] = [];
    const closeNew = connectTab('tab-twice-000001', (event, data) => { if (event === 'request') asked.push(data); }, 'plan-a');
    closeOld(); // the old stream is cancelled after the new one connected
    void request('summary', { projectId: 'plan-a' }, 50).catch(() => {});
    expect(asked).toHaveLength(1);
    closeNew();
    await expect(request('summary', { projectId: 'plan-a' }, 50)).rejects.toThrow(/No editor tab/);
  });

  it('keeps the project the hub last heard of over the one in the address of the first connection', () => {
    const close1 = connectTab('tab-stale-000001', () => {}, '');
    tabHello('tab-stale-000001', 'plan-now');
    const asked: unknown[] = [];
    const close2 = connectTab('tab-stale-000001', (event, data) => { if (event === 'request') asked.push(data); }, '');
    close1();
    void request('summary', { projectId: 'plan-now' }, 50).catch(() => {});
    expect(asked).toHaveLength(1);
    close2();
  });
});

describe('placeholders for omitted images', () => {
  const withImages = () => {
    const p = plan();
    p.floors[0].backgroundImage = { dataUrl: IMAGE, position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false };
    p.customEntourage = [{ id: 'custom-tree', name: 'Tree', dataUrl: IMAGE, aspect: 2 }];
    return p;
  };

  it('restores each omitted value from the current project and leaves real values alone', () => {
    const current = withImages(), lean: any = leanProject(current);
    expect(lean.customEntourage[0].dataUrl).toMatch(/^<\d+ chars omitted>$/);
    const restored: any = restoreOmitted(lean, current);
    expect(restored.floors[0].backgroundImage.dataUrl).toBe(IMAGE);
    expect(restored.customEntourage[0].dataUrl).toBe(IMAGE);
    expect(lean.floors[0].backgroundImage.dataUrl).toMatch(/omitted>$/); // the input is not changed
    const other = `data:image/png;base64,${'B'.repeat(40)}`;
    lean.floors[0].backgroundImage.dataUrl = other;
    expect((restoreOmitted(lean, current) as any).floors[0].backgroundImage.dataUrl).toBe(other);
  });

  it('names the field when there is nothing to restore it from', () => {
    const lean: any = leanProject(withImages());
    expect(() => restoreOmitted(lean, null)).toThrow(AgentOpError);
    expect(() => restoreOmitted(lean, plan())).toThrow(/floors\[0\]\.backgroundImage\.dataUrl/);
    lean.floors[0].backgroundImage = undefined;
    expect(() => restoreOmitted(lean, plan())).toThrow(/customEntourage\[0\]\.dataUrl/);
  });
});

describe('edit_project operations', () => {
  const wallOf = (project: any, id: string) => project.floors[0].walls.find((w: any) => w.id === id);

  it('sets a sloped wall to one height, as the editor does', () => {
    const p = plan();
    Object.assign(p.floors[0].walls[0], { height: 250, startHeight: 250, endHeight: 180 });
    const flat = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { height: 200 } }]).project;
    expect(wallOf(flat, 'a-0')).toMatchObject({ height: 200, startHeight: 200, endHeight: 200 });
    const sloped = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { height: 300, endHeight: 220 } }]).project;
    expect(wallOf(sloped, 'a-0')).toMatchObject({ height: 250, startHeight: 250, endHeight: 220 }); // the taller end, as in the editor
    const ends = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { startHeight: 320 } }]).project;
    expect(wallOf(ends, 'a-0')).toMatchObject({ height: 320, startHeight: 320, endHeight: 180 });
    const plain = applyAgentOps(p, [{ op: 'update', id: 'a-1', set: { height: 200 } }]).project;
    expect(wallOf(plain, 'a-1')).toMatchObject({ height: 200 });
    expect(wallOf(plain, 'a-1')).not.toHaveProperty('startHeight');
  });

  it('does not move, resize or remove a locked wall, and says how to unlock it', () => {
    const p = plan();
    p.floors[0].walls[0].locked = true;
    expect(() => applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { end: { x: 500, y: 0 } } }])).toThrow(/locked.*"locked": null/s);
    expect(() => applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { thickness: 30 } }])).toThrow(/locked/);
    expect(() => applyAgentOps(p, [{ op: 'remove', id: 'a-0' }])).toThrow(/locked/);
    // looks and heights stay editable, and so does a geometry field sent with the value it has
    const painted = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { color: '#ff0000', height: 260, start: { x: 0, y: 0 } } }]).project;
    expect(wallOf(painted, 'a-0')).toMatchObject({ color: '#ff0000', height: 260, locked: true });
    // unlocking, in the same operation or an earlier one of the call, lets the geometry change
    const moved = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { locked: null, thickness: 30 } }]).project;
    expect(wallOf(moved, 'a-0')).toMatchObject({ thickness: 30 });
    expect(wallOf(moved, 'a-0')).not.toHaveProperty('locked');
    const twoSteps = applyAgentOps(p, [{ op: 'update', id: 'a-0', set: { locked: false } }, { op: 'update', id: 'a-0', set: { thickness: 30 } }]).project;
    expect(wallOf(twoSteps, 'a-0').thickness).toBe(30);
  });

  it('takes a removed element out of its group and drops a group left with one member', () => {
    const p = plan(), floor = p.floors[0];
    floor.furniture.push({ id: 'chair-1', catalogId: 'chair', position: { x: 200, y: 200 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
      { id: 'lamp-1', catalogId: 'floor_lamp', position: { x: 250, y: 250 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
    floor.groups = [{ id: 'g', elementIds: ['sofa-1', 'chair-1', 'lamp-1'] }];
    const one: any = applyAgentOps(p, [{ op: 'remove', id: 'lamp-1' }]).project;
    expect(one.floors[0].groups).toEqual([{ id: 'g', elementIds: ['sofa-1', 'chair-1'] }]);
    const two: any = applyAgentOps(p, [{ op: 'remove', id: 'lamp-1' }, { op: 'remove', id: 'chair-1' }]).project;
    expect(two.floors[0].groups ?? []).toEqual([]);
  });
});

describe('list_elements', () => {
  const crowded = () => {
    const p = plan();
    p.floors[0].furniture = Array.from({ length: 250 }, (_, i) => ({ id: `chair-${i}`, catalogId: 'chair', position: { x: i, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }));
    p.floors[0].annotations = [{ id: 'dim-1', x1: 0, y1: 0, x2: 100, y2: 0, offset: 40, label: 'Chimney breast' }];
    return p;
  };

  it('finds an annotation by its label', () => {
    expect(listElements(crowded(), { query: 'chimney' }).map(e => e.id)).toEqual(['dim-1']);
  });

  it('says when the list stops before the end, and how many elements match', () => {
    const page = listElementsPage(crowded(), { collection: 'furniture' });
    expect(page.items).toHaveLength(200);
    expect(page).toMatchObject({ total: 250, truncated: true });
    expect(page.note).toMatch(/200 of 250/);
    const all = listElementsPage(crowded(), { collection: 'furniture', limit: 300 });
    expect(all.items).toHaveLength(250);
    expect(all).toEqual({ items: all.items, total: 250 });
    expect(listElements(crowded(), { collection: 'furniture' })).toHaveLength(200);
  });

  it('reports it through the tool', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'openplan-bridge-'));
    process.env.OPENPLAN3D_MIRROR_DIR = dir;
    try {
      writeFileSync(join(dir, 'plan-217.json'), JSON.stringify(crowded()));
      const answer: any = await handleBridgeMcpMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_elements', arguments: { projectId: 'plan-217', collection: 'furniture' } } });
      expect(answer.result.structuredContent).toMatchObject({ total: 250, truncated: true });
      expect(answer.result.structuredContent.items).toHaveLength(200);
    } finally {
      delete process.env.OPENPLAN3D_MIRROR_DIR;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
