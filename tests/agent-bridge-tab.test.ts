import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { answerAgentRequest, GESTURE_WAIT_MS } from '$lib/services/agentBridge';
import { localStore } from '$lib/services/datastore';
import {
  applyExternalProject, beginUndoGroup, currentProject, endUndoGroup, loadProject, moveFurniture, selectedElementId, undo, undoHistoryStore,
  updateProjectName,
} from '$lib/stores/project';
import { initAutoSave, markClean, saveState } from '$lib/stores/saveStatus';
import { roomProject } from './fixtures/project';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

let stop: () => void;
let storage: Map<string, string>;

function planWithSofa() {
  const project = roomProject();
  project.floors[0].furniture = [{ id: 'sofa-1', catalogId: 'sofa', position: { x: 100, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }];
  return project;
}
const open = () => get(currentProject)!;
const sofa = () => open().floors[0].furniture[0].position.x;
const wallColor = () => open().floors[0].walls[0].color;
const history = () => get(undoHistoryStore).entries.map(e => e.description);
const paintWall = { kind: 'apply', args: { ops: [{ op: 'update', id: 'a-0', set: { color: '#ff0000' } }], description: 'Agent painted a wall' } };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  loadProject(planWithSofa());
  markClean();
  await localStore.save(open());
  stop = initAutoSave();
});
afterEach(() => { stop(); markClean(); vi.useRealTimers(); });

describe('replace_project with open: true', () => {
  it('saves unsaved edits to the current plan before opening the other one', async () => {
    const previousId = open().id;
    updateProjectName('Unsaved edits');
    const other = roomProject();
    other.name = 'Agent plan';
    const result = await answerAgentRequest({ kind: 'replace', args: { project: other, open: true } });
    expect(result).toEqual({ opened: other.id });
    expect((await localStore.load(previousId))!.name).toBe('Unsaved edits');
    expect(open().id).toBe(other.id);
    expect((await localStore.load(other.id))!.name).toBe('Agent plan');
    expect(get(saveState)).toBe('saved');
  });

  it('keeps the current plan open when it cannot be saved', async () => {
    updateProjectName('Cannot lose this');
    const before = open();
    vi.spyOn(localStore, 'save').mockRejectedValue(new DOMException('Full', 'QuotaExceededError'));
    await expect(answerAgentRequest({ kind: 'replace', args: { project: roomProject(), open: true } }))
      .rejects.toThrow('Your current plan could not be saved');
    expect(open()).toBe(before);
  });

  it('opens a project id the library already holds as a copy, leaving the stored plan alone', async () => {
    const stored = roomProject();
    stored.name = 'Stored plan';
    await localStore.save(stored);
    const incoming = structuredClone(stored);
    incoming.name = 'Agent version';
    incoming.floors[0].walls = [];
    const result: any = await answerAgentRequest({ kind: 'replace', args: { project: incoming, open: true } });
    expect(result.copyOf).toBe(stored.id);
    expect(result.opened).not.toBe(stored.id);
    expect(open().id).toBe(result.opened);
    const kept = (await localStore.load(stored.id))!;
    expect(kept.name).toBe('Stored plan');
    expect(kept.floors[0].walls).toHaveLength(4);
  });
});

describe('agent edits during a gesture', () => {
  it('wait for the drag to finish and become their own Undo step', async () => {
    beginUndoGroup(); // pointerdown on the sofa
    moveFurniture('sofa-1', { x: 150, y: 100 });
    const pending = answerAgentRequest(paintWall);
    await Promise.resolve();
    expect(wallColor()).toBe('#eeeeee'); // not applied mid-drag
    moveFurniture('sofa-1', { x: 200, y: 100 });
    endUndoGroup('Moved furniture'); // pointerup
    expect(await pending).toEqual({ applied: true, changed: ['a-0'] });
    expect(sofa()).toBe(200);
    expect(wallColor()).toBe('#ff0000');
    expect(history().slice(-2)).toEqual(['Moved furniture', 'Agent painted a wall']);
    undo();
    expect(wallColor()).toBe('#eeeeee');
    expect(sofa()).toBe(200);
    undo();
    expect(sofa()).toBe(100);
  });

  it('are refused, changing nothing, when the gesture outlasts the wait', async () => {
    beginUndoGroup();
    moveFurniture('sofa-1', { x: 150, y: 100 });
    const pending = answerAgentRequest(paintWall);
    const refused = expect(pending).rejects.toThrow('in the middle of an edit');
    vi.advanceTimersByTime(GESTURE_WAIT_MS);
    await refused;
    endUndoGroup('Moved furniture');
    expect(wallColor()).toBe('#eeeeee');
    expect(history()).toEqual(['Moved furniture']);
  });

  it('are refused when another project was opened while they waited', async () => {
    beginUndoGroup();
    const pending = answerAgentRequest(paintWall);
    loadProject(roomProject());
    await expect(pending).rejects.toThrow('opened another project');
  });

  it('apply at once when no gesture is in progress', async () => {
    expect(await answerAgentRequest(paintWall)).toEqual({ applied: true, changed: ['a-0'] });
    expect(history()).toEqual(['Agent painted a wall']);
  });

  it('cannot be applied directly inside an undo group', () => {
    const next = structuredClone(open());
    next.name = 'Inside a drag';
    beginUndoGroup();
    expect(() => applyExternalProject(next)).toThrow('undo group');
    endUndoGroup();
  });
});

describe('high-level agent tab requests', () => {
  it('selects an element, reads selection, and resizes the selected wall as one Undo step', async () => {
    const selRes: any = await answerAgentRequest({ kind: 'select', args: { id: 'a-0' } });
    expect(selRes).toMatchObject({ selectedElementId: 'a-0', collection: 'walls' });
    expect(get(selectedElementId)).toBe('a-0');

    const info: any = await answerAgentRequest({ kind: 'getSelection', args: {} });
    expect(info.selectedLineTarget).toMatchObject({ kind: 'wall', id: 'a-0', currentLengthCm: 400 });

    const resized: any = await answerAgentRequest({ kind: 'resizeWall', args: { lengthCm: 525, fixed: 'start' } });
    expect(resized).toMatchObject({ applied: true, kind: 'wall', id: 'a-0', lengthCm: 525 });
    expect(open().floors[0].walls[0].end).toEqual({ x: 525, y: 0 });
    expect(open().floors[0].walls[1].start).toEqual({ x: 525, y: 0 });

    undo();
    expect(open().floors[0].walls[0].end).toEqual({ x: 400, y: 0 });
  });

  it('creates rooms, adds openings, and computes quantities', async () => {
    const created: any = await answerAgentRequest({ kind: 'createRoom', args: { name: 'Study', x: 600, y: 0, widthCm: 300, depthCm: 250 } });
    expect(created).toMatchObject({ applied: true, areaM2: 7.5 });

    const opening: any = await answerAgentRequest({ kind: 'addOpening', args: { wallId: created.wallIds[0], kind: 'window', widthCm: 100, heightCm: 120 } });
    expect(opening).toMatchObject({ applied: true, kind: 'window', width: 100, height: 120 });

    const q: any = await answerAgentRequest({ kind: 'quantities', args: {} });
    expect(q.totals.windowCount).toBe(1);
    expect(q.totals.openingsAreaM2).toBe(1.2);
  });

  it('searches catalog, places furniture, audits plan, and reads laser state', async () => {
    const cat: any = await answerAgentRequest({ kind: 'searchCatalog', args: { query: 'table', limit: 5 } });
    expect(cat.count).toBeGreaterThan(0);

    const placed: any = await answerAgentRequest({ kind: 'placeFurniture', args: { catalogId: 'sofa', x: 200, y: 150 } });
    expect(placed).toMatchObject({ applied: true, catalogId: 'sofa' });
    expect(open().floors[0].furniture.some((f) => f.id === placed.id)).toBe(true);

    const audit: any = await answerAgentRequest({ kind: 'auditPlan', args: {} });
    expect(typeof audit.score).toBe('number');
    expect(audit.projectId).toBe(open().id);

    const laser: any = await answerAgentRequest({ kind: 'getLaserState', args: {} });
    expect(laser).toHaveProperty('mode');
    expect(laser).toHaveProperty('autoAdvance');
  });
});
