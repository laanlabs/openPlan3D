import { mockStorage, rawRecords, failWrites } from './fixtures/indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { startEmbedController, BUSY_WAIT_MS } from '$lib/embed/controller';
import { embedUi, requestEmbedDone, startEmbedSession } from '$lib/embed/session';
import { addWall, beginUndoGroup, createDefaultProject, currentProject, endUndoGroup } from '$lib/stores/project';
import { autoSave, saveConflict, saveError, saveState } from '$lib/stores/saveStatus';
import { getSnapshots } from '$lib/stores/versionHistory';
import { createLocalStore } from '$lib/services/datastore';
import { projectSettings } from '$lib/stores/settings';
import { locale } from '$lib/i18n';
import { rectangleWalls } from './fixtures/project';

// The editor's side of the message format, driven as a host would drive it: a stand-in parent window records
// what is posted to it, and messages are handed to the listener the controller registered.
const HOST = 'https://home.example', OTHER = 'https://nas.local:8443';
const envelope = { type: 'openplan3d', version: 1 };
type Posted = { message: any; origin: string };

let posted: Posted[];
let listener: ((event: any) => void) | null;
let parent: { postMessage: (message: unknown, origin: string) => void };
let stop: () => void;
let shown: number;
let local: Map<string, string>;

function plan(name = 'Host plan', walls = 4) {
  const project = createDefaultProject(name);
  project.id = 'host-file-id';
  project.floors[0].walls = rectangleWalls().slice(0, walls);
  return JSON.parse(JSON.stringify(project));
}
const of = (kind: string) => posted.filter(p => p.message.kind === kind);
async function deliver(data: unknown, origin = HOST, source: unknown = parent) {
  listener!({ data, origin, source });
}
async function until(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out; posted: ${JSON.stringify(posted.map(p => [p.message.kind, p.message.code]))}`);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}
async function load(message: Record<string, unknown>, origin = HOST) {
  const before = of('loaded').length + of('error').length;
  await deliver({ ...envelope, kind: 'load', ...message }, origin);
  await until(() => of('loaded').length + of('error').length > before);
}
/** An edit as the editor makes one, then the autosave that follows it. */
async function edit() {
  const x = Math.random() * 1000;
  addWall({ x, y: 500 }, { x: x + 100, y: 500 });
  saveState.set('unsaved');
  return autoSave();
}

beforeEach(async () => {
  local = mockStorage();
  posted = []; listener = null; shown = 0;
  parent = { postMessage: (message, origin) => { posted.push({ message: structuredClone(message), origin }); } };
  vi.stubGlobal('window', {
    parent,
    location: { origin: 'https://editor.example', search: '?embed=1' },
    addEventListener: (type: string, handler: (event: any) => void) => { if (type === 'message') listener = handler; },
    removeEventListener: (type: string) => { if (type === 'message') listener = null; },
    postMessage: () => { throw new Error('the editor must post to its parent, not to itself'); },
  });
  currentProject.set(null);
  saveState.set('saved'); saveError.set(null); saveConflict.set(false);
  startEmbedSession('?embed=1', true, [HOST, OTHER]);
  await locale.set('en');
  stop = startEmbedController(() => { shown++; });
});
afterEach(() => { stop(); startEmbedSession('', false, []); });

describe('ready and who is heard', () => {
  it('posts ready once to each allowed origin and never to *', () => {
    expect(posted).toEqual([
      { message: { ...envelope, kind: 'ready', versions: [1] }, origin: HOST },
      { message: { ...envelope, kind: 'ready', versions: [1] }, origin: OTHER },
    ]);
  });

  it('drops a valid load from another window or another origin without an answer', async () => {
    const message = { ...envelope, kind: 'load', project: plan() };
    await deliver(message, HOST, {});               // a sibling frame on the host's origin
    await deliver(message, HOST, window);           // the editor itself
    await deliver(message, 'https://evil.example'); // the parent, were it on another origin
    await deliver(message, 'null');
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(posted).toHaveLength(2);
    expect(get(currentProject)).toBeNull();
    expect(get(embedUi).waiting).toBe(true);
    expect(shown).toBe(0);
  });

  it('answers an error to the origin it came from, with the code and the requestId only', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await deliver({ ...envelope, kind: 'load', requestId: 'r1', id: 'a/b', project: plan('Secret') }, OTHER);
    expect(posted.at(-1)).toEqual({ message: { ...envelope, kind: 'error', code: 'invalid-message', requestId: 'r1' }, origin: OTHER });
    expect(warn.mock.calls.flat().join(' ')).toContain('id must be');
  });

  it('after the first accepted load, everything goes to that origin and only it is heard', async () => {
    await load({ id: 'house', project: plan() }, OTHER);
    expect(posted.at(-1)).toMatchObject({ message: { kind: 'loaded', id: 'house' }, origin: OTHER });
    await deliver({ ...envelope, kind: 'load', requestId: 'late', project: plan('From the first origin') }, HOST);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(of('loaded')).toHaveLength(1);
    expect(get(currentProject)?.name).toBe('Host plan');
    await edit();
    await until(() => of('changed').length === 1);
    expect(of('changed')[0].origin).toBe(OTHER);
    expect(posted.every(p => p.origin === HOST || p.origin === OTHER)).toBe(true);
  });
});

describe('load', () => {
  it('shows the plan, keeps it under an id of its own and reports nothing for it', async () => {
    await load({ requestId: 'a1', id: 'house', name: 'Musterstraße 5', project: plan(), done: false });
    expect(of('loaded')[0].message).toEqual({ ...envelope, kind: 'loaded', requestId: 'a1', id: 'house' });
    const open = get(currentProject)!;
    expect(open.name).toBe('Musterstraße 5');
    expect(open.id).not.toBe('host-file-id');
    expect(Object.keys(await rawRecords())).toEqual([open.id]);
    expect(get(embedUi)).toEqual({ active: true, waiting: false, nameLocked: true, showDone: false });
    expect(shown).toBe(1);
    expect(get(saveState)).toBe('saved');
    expect(get(saveError)).toBeNull();
    await new Promise(resolve => setTimeout(resolve, 1200));
    expect(of('changed')).toEqual([]);
  });

  it('a plan that fails validation changes nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await load({ id: 'house', project: plan() });
    const before = get(currentProject), stored = await rawRecords();
    const broken = plan('Broken'); broken.floors[0].walls[0].thickness = 'thick';
    await load({ requestId: 'bad', id: 'house', name: 'Renamed', project: broken, settings: { language: 'de', wallMeasure: 'edge' }, done: false });
    expect(posted.at(-1)!.message).toEqual({ ...envelope, kind: 'error', code: 'invalid-project', requestId: 'bad' });
    expect(get(currentProject)).toBe(before);
    expect(await rawRecords()).toEqual(stored);
    expect(get(locale)).toBe('en');
    expect(get(projectSettings).wallMeasureMode).toBe('centerline');
    expect(get(embedUi)).toMatchObject({ nameLocked: false, showDone: true });
    await load({ requestId: 'bad-plan', plan: { openplanHandoffVersion: 1, walls: 'x' } });
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'error', code: 'invalid-project', requestId: 'bad-plan' });
    await load({ requestId: 'not-a-plan', plan: { hello: 'world' } });
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'error', code: 'invalid-project' });
    expect(get(currentProject)).toBe(before);
  });

  it('answers busy while the user is in the middle of a drag, and loads when asked again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await load({ id: 'house', project: plan() });
    const before = get(currentProject);
    beginUndoGroup();
    const started = Date.now();
    await load({ requestId: 'mid-drag', id: 'house', project: plan('Other') });
    expect(posted.at(-1)!.message).toEqual({ ...envelope, kind: 'error', code: 'busy', requestId: 'mid-drag' });
    expect(Date.now() - started).toBeGreaterThanOrEqual(BUSY_WAIT_MS - 20);
    expect(get(currentProject)).toBe(before);
    endUndoGroup();
    await load({ requestId: 'again', id: 'house', project: plan('Other') });
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'loaded', requestId: 'again' });
    expect(get(currentProject)?.name).toBe('Other');
  });

  it('waits out a drag that ends in time', async () => {
    await load({ id: 'house', project: plan() });
    beginUndoGroup();
    setTimeout(() => endUndoGroup(), 60);
    await load({ requestId: 'short-drag', id: 'house', project: plan('Other') });
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'loaded', requestId: 'short-drag' });
  });

  it('applies settings to the visit without storing them', async () => {
    await load({ project: plan(), settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' } });
    expect(get(locale)).toBe('de');
    expect(get(projectSettings).wallMeasureMode).toBe('edge');
    expect([...local.keys()].filter(key => ['o3d_locale', 'o3d_theme', 'o3d_settings'].includes(key))).toEqual([]);
    projectSettings.update(settings => ({ ...settings, wallMeasureMode: 'centerline' }));
  });

  it('handles loads one at a time, in order', async () => {
    void deliver({ ...envelope, kind: 'load', requestId: '1', id: 'house', project: plan('First') });
    void deliver({ ...envelope, kind: 'load', requestId: '2', id: 'house', project: plan('Second') });
    void deliver({ ...envelope, kind: 'load', requestId: '3', id: 'house', project: plan('Third') });
    await until(() => of('loaded').length === 3);
    expect(of('loaded').map(p => p.message.requestId)).toEqual(['1', '2', '3']);
    expect(get(currentProject)?.name).toBe('Third');
  });
});

describe('changed and done', () => {
  it('reports a saved change with the host file id, text dates and a growing revision', async () => {
    await load({ id: 'house', project: plan() });
    await edit();
    await until(() => of('changed').length === 1);
    const first = of('changed')[0].message;
    expect(Object.keys(first).sort()).toEqual(['id', 'kind', 'project', 'revision', 'type', 'version']);
    expect(first).toMatchObject({ id: 'house', revision: 1 });
    expect(first.project.id).toBe('host-file-id');
    expect(typeof first.project.updatedAt).toBe('string');
    expect(typeof first.project.createdAt).toBe('string');
    expect(first.project.floors[0].walls).toHaveLength(5);
    await edit(); await edit();
    await until(() => of('changed').length === 2, 3000);
    expect(of('changed')[1].message.revision).toBe(2);
    expect(of('changed')[1].message.project.floors[0].walls).toHaveLength(7);
    await requestEmbedDone();
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'done', id: 'house', revision: 3 });
  });

  it('Done reports the plan also when nothing changed, and saves first', async () => {
    await load({ project: plan() });
    await requestEmbedDone();
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'done', revision: 1 });
    expect(posted.at(-1)!.message).not.toHaveProperty('id');
    addWall({ x: 0, y: 900 }, { x: 100, y: 900 });
    saveState.set('unsaved');
    await requestEmbedDone();
    const done = posted.at(-1)!.message;
    expect(done).toMatchObject({ kind: 'done', revision: 2 });
    expect(done.project.floors[0].walls).toHaveLength(5);
    expect(JSON.parse(Object.values(await rawRecords())[0]).floors[0].walls).toHaveLength(5);
    await new Promise(resolve => setTimeout(resolve, 1200));
    expect(of('changed')).toEqual([]);
  });

  it('sends nothing for a save refused because another tab changed the plan', async () => {
    await load({ id: 'house', project: plan() });
    const id = get(currentProject)!.id;
    const otherTab = createLocalStore();
    const theirs = (await otherTab.load(id))!;
    theirs.name = 'Changed in another tab';
    await otherTab.save(theirs);
    expect(await edit()).toBe(false);
    expect(get(saveConflict)).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 1200));
    expect(of('changed')).toEqual([]);
  });

  it('still reports to the host when the browser cannot save at all', async () => {
    await load({ id: 'house', project: plan() });
    const restore = failWrites();
    expect(await edit()).toBe(false);
    restore();
    expect(get(saveConflict)).toBe(false);
    await until(() => of('changed').length === 1);
    expect(of('changed')[0].message.project.floors[0].walls).toHaveLength(5);
  });
});

describe('two copies of the same plan', () => {
  it('the host plan wins and the differing browser copy becomes a version', async () => {
    const hostCopy = plan();
    await load({ id: 'house', project: hostCopy });
    const id = get(currentProject)!.id;
    await edit();
    stop();
    // The next visit: the host hands in its older plan.
    stop = startEmbedController(() => {});
    await load({ id: 'house', project: hostCopy });
    expect(get(currentProject)!.id).toBe(id);
    expect(get(currentProject)!.floors[0].walls).toHaveLength(4);
    expect(get(saveError)).toBeNull();
    expect(get(saveConflict)).toBe(false);
    const versions = await getSnapshots(id);
    expect(versions.map(v => v.description)).toEqual(['Before load from host']);
    expect(JSON.parse(versions[0].data).floors[0].walls).toHaveLength(5);
    expect(JSON.parse((await rawRecords())[id]).floors[0].walls).toHaveLength(4);
    // The same plan again is not a second copy.
    await load({ id: 'house', project: hostCopy });
    expect(await getSnapshots(id)).toHaveLength(1);
  });

  it('keeps what could not be saved (another tab changed the plan) as a version too', async () => {
    const hostCopy = plan();
    await load({ id: 'house', project: hostCopy });
    const id = get(currentProject)!.id;
    const otherTab = createLocalStore();
    const theirs = (await otherTab.load(id))!;
    theirs.name = 'Other tab';
    await otherTab.save(theirs);
    expect(await edit()).toBe(false);               // this frame's wall is refused: a conflict
    await load({ id: 'house', project: hostCopy });
    expect(get(saveConflict)).toBe(false);
    const versions = (await getSnapshots(id)).map(v => JSON.parse(v.data));
    expect(versions.map(v => [v.name, v.floors[0].walls.length])).toEqual([['Host plan', 5], ['Other tab', 4]]);
    expect(get(currentProject)!.floors[0].walls).toHaveLength(4);
  });

  it('names the version in the language of the visit', async () => {
    await load({ id: 'house', project: plan() });
    await edit();
    await load({ id: 'house', project: plan(), settings: { language: 'de' } });
    expect((await getSnapshots(get(currentProject)!.id)).map(v => v.description)).toEqual(['Vor dem Laden von der Host-Seite']);
  });

  it('keeps plans of different ids and origins apart', async () => {
    await load({ id: 'house', project: plan('House') });
    const house = get(currentProject)!.id;
    await load({ id: 'garage', project: plan('Garage') });
    const garage = get(currentProject)!.id;
    expect(garage).not.toBe(house);
    expect(Object.keys(await rawRecords()).sort()).toEqual([house, garage].sort());
    expect(await createLocalStore().list()).toEqual([]);
  });

  it('a different id taking over first sends what was waiting for the plan that leaves', async () => {
    await load({ id: 'house', project: plan('House') });
    await edit();                              // sent at once
    await edit();                              // waits for the second to be over
    expect(of('changed')).toHaveLength(1);
    await load({ id: 'garage', project: plan('Garage') });
    expect(of('changed').map(p => [p.message.id, p.message.revision])).toEqual([['house', 1], ['house', 2]]);
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'loaded', id: 'garage' });
    await edit();
    await until(() => of('changed').length === 3);
    expect(of('changed')[2].message).toMatchObject({ id: 'garage', revision: 1 });
  });

  it('without an id there is one slot per origin and no history across visits', async () => {
    await load({ project: plan('First') });
    const id = get(currentProject)!.id;
    await edit();
    stop();
    stop = startEmbedController(() => {});
    await load({ project: plan('Second') });
    expect(get(currentProject)!.id).toBe(id);
    expect(get(currentProject)!.name).toBe('Second');
    expect(await getSnapshots(id)).toEqual([]);
    expect(Object.keys(await rawRecords())).toEqual([id]);
    // A second load in the same visit keeps what the user drew, as with an id.
    await edit();
    await load({ project: plan('Third') });
    expect((await getSnapshots(id)).map(v => v.description)).toEqual(['Before load from host']);
  });

  it('opens the plan for the visit when browser storage is not available', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('indexedDB', undefined);
    await load({ requestId: 'no-storage', id: 'house', project: plan() });
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'loaded', requestId: 'no-storage' });
    expect(get(currentProject)?.name).toBe('Host plan');
    expect(get(saveError)).not.toBeNull();
    await edit();
    await until(() => of('changed').length === 1);
    await requestEmbedDone();
    expect(posted.at(-1)!.message).toMatchObject({ kind: 'done', revision: 2 });
  });
});
