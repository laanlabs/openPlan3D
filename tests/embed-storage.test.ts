import { mockStorage, rawRecords } from './fixtures/indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalStore } from '$lib/services/datastore';
import { libraryBackup } from '$lib/services/localDatabase';
import { prepareLibraryRestore } from '$lib/services/libraryRestore';
import { openProject, openStoredProject } from '$lib/services/projectOpening';
import { shareWithAssistant } from '$lib/services/assistantShare';
import { openInSiblingPlanner } from '$lib/stores/exportNotice';
import { saveCurrentAsCopy } from '$lib/stores/saveStatus';
import { createDefaultProject, currentProject, loadProject, updateProjectName } from '$lib/stores/project';
import { projectSettings } from '$lib/stores/settings';
import { saveSnapshot } from '$lib/stores/versionHistory';
import { claimEmbedSlot, embedSlotKey } from '$lib/embed/storage';
import { EmbeddedActionError, isEmbedded, startEmbedSession, updateEmbedUi } from '$lib/embed/session';
import { get } from 'svelte/store';
import { rememberedFlag } from '$lib/stores/panelState';
import { favoriteFurnitureIds, noteRecentFurniture, toggleFavoriteFurniture } from '$lib/stores/objectShelf';

const host = 'https://home.example';
const embed = (on: boolean) => startEmbedSession(on ? '?embed=1' : '', on, on ? [host] : []);
let local: Map<string, string>;

beforeEach(() => { local = mockStorage(); embed(false); });
afterEach(() => { embed(false); });

describe('where embedded plans are kept', () => {
  it('gives each host origin and id its own project id, stable between visits', async () => {
    const a = await claimEmbedSlot(host, 'house-1');
    expect(await claimEmbedSlot(host, 'house-1')).toBe(a);
    const ids = new Set([a, await claimEmbedSlot(host, 'house-2'), await claimEmbedSlot('https://other.example', 'house-1'), await claimEmbedSlot(host)]);
    expect(ids.size).toBe(4);
    expect(await claimEmbedSlot(host)).toBe(await claimEmbedSlot(host, undefined));
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('cannot be steered by the parts of the key', () => {
    // An origin has no '#', and an id has only A-Z a-z 0-9 . _ -, so no two pairs share a key.
    expect(embedSlotKey('https://a.example', 'b')).not.toBe(embedSlotKey('https://a.example', 'B'));
    expect(embedSlotKey('https://a.example', '')).toBe(embedSlotKey('https://a.example'));
    expect(embedSlotKey('https://a.example:8443', 'x')).toBe('embed-slot:https://a.example:8443#x');
  });

  it('never hands out the id of a library project', async () => {
    const library = createLocalStore();
    const mine = createDefaultProject('Mine');
    await library.save(mine);
    for (let i = 0; i < 20; i++) expect(await claimEmbedSlot(host, `plan-${i}`)).not.toBe(mine.id);
  });

  it('a fresh claim retires the old id, which stays out of the library', async () => {
    const first = await claimEmbedSlot(host, 'house');
    embed(true);
    const store = createLocalStore();
    await store.load(first);
    await store.save({ ...createDefaultProject('Host plan'), id: first });
    const second = await claimEmbedSlot(host, 'house', true);
    expect(second).not.toBe(first);
    expect(await claimEmbedSlot(host, 'house')).toBe(second);
    embed(false);
    expect(await createLocalStore().list()).toEqual([]);
    expect(await createLocalStore().load(first)).toBeNull();
  });
});

describe('the library and embedded plans stay apart', () => {
  async function seed() {
    const library = createLocalStore();
    const mine = createDefaultProject('Library plan');
    await library.save(mine);
    embed(true);
    const embeddedStore = createLocalStore();
    const id = await claimEmbedSlot(host, 'house');
    const hosted = { ...createDefaultProject('Host plan'), id };
    expect(await embeddedStore.load(id)).toBeNull();
    await embeddedStore.save(hosted);
    await saveSnapshot(hosted, 'Before load from host');
    await embeddedStore.saveThumbnail(id, 'data:image/png;base64,AAAA');
    embed(false);
    return { mine, hosted, id };
  }

  it('the library does not list an embedded plan', async () => {
    const { mine } = await seed();
    const listed = await createLocalStore().list();
    expect(listed.map(p => p.id)).toEqual([mine.id]);
    expect(Object.keys(await rawRecords())).toHaveLength(2);
  });

  it('a normal editor does not open an embedded plan, and cannot overwrite it afterwards', async () => {
    const { hosted, id } = await seed();
    const store = createLocalStore();
    expect(await store.load(id)).toBeNull();
    await expect(store.save({ ...hosted, name: 'Taken over' })).rejects.toMatchObject({ name: 'ProjectConflictError' });
    expect(JSON.parse((await rawRecords())[id]).name).toBe('Host plan');
  });

  it('an embedded editor opens its plan and does not open a library project', async () => {
    const { mine, id } = await seed();
    embed(true);
    const store = createLocalStore();
    expect((await store.load(id))?.name).toBe('Host plan');
    expect(await store.load(mine.id)).toBeNull();
    // An embedded editor writes only under ids registered as embedded plans.
    await expect(store.save({ ...mine, name: 'Changed from a frame' })).rejects.toMatchObject({ name: 'SecurityError' });
    await expect(store.save(createDefaultProject('Never in the library'))).rejects.toMatchObject({ name: 'SecurityError' });
    expect(Object.keys(await rawRecords())).toHaveLength(2);
    expect(JSON.parse((await rawRecords())[mine.id]).name).toBe('Library plan');
  });

  it('the load counts as opening: the first save after it raises no conflict, a second tab is told', async () => {
    const { hosted, id } = await seed();
    embed(true);
    const first = createLocalStore(), second = createLocalStore();
    await first.load(id); await second.load(id);
    await first.save({ ...hosted, name: 'From the host again' });
    await expect(second.save({ ...hosted, name: 'Other frame' })).rejects.toMatchObject({ name: 'ProjectConflictError' });
  });

  it('a library backup leaves embedded plans out, and restoring it works as before', async () => {
    const { mine, id } = await seed();
    const backup = JSON.parse(await libraryBackup());
    expect(Object.keys(backup.projects)).toEqual([mine.id]);
    expect(Object.keys(backup.history)).not.toContain(id);
    expect(Object.keys(backup.thumbnails)).not.toContain(id);
    expect(JSON.stringify(backup)).not.toContain('Host plan');
    const preview = prepareLibraryRestore(JSON.stringify(backup));
    expect(preview.projectCount).toBe(1);
    const restored = await preview.restore();
    expect(restored.projects).toHaveLength(1);
    const listed = await createLocalStore().list();
    expect(listed).toHaveLength(2);
    expect(listed.map(p => p.id)).not.toContain(id);
  });

  it('a library without embedded plans is backed up exactly as before', async () => {
    const store = createLocalStore();
    const mine = createDefaultProject('Only');
    await store.save(mine);
    const backup = JSON.parse(await libraryBackup());
    expect(backup.projects).toEqual(await rawRecords());
  });
});

describe('what is switched off while embedded refuses when called anyway', () => {
  beforeEach(() => embed(true));

  it('opening another project', async () => {
    expect(isEmbedded()).toBe(true);
    await expect(openProject(() => createDefaultProject('Other'))).rejects.toBeInstanceOf(EmbeddedActionError);
    await expect(openProject(() => createDefaultProject('New'), 'new')).rejects.toBeInstanceOf(EmbeddedActionError);
    await expect(openStoredProject('anything')).rejects.toBeInstanceOf(EmbeddedActionError);
    expect(await rawRecords()).toEqual({});
  });

  it('sharing with an assistant calls no endpoint', async () => {
    let called = 0;
    const fetchImpl = (async () => { called++; return new Response('{}'); }) as typeof fetch;
    await expect(shareWithAssistant(createDefaultProject('Plan'), true, fetchImpl)).rejects.toMatchObject({ status: 503 });
    expect(called).toBe(0);
  });

  it('opening in another planner opens no tab', async () => {
    let opened = 0;
    expect(await openInSiblingPlanner(createDefaultProject('Plan'), 'landscape' as never, () => { opened++; return null; })).toBe(false);
    expect(opened).toBe(0);
  });

  it('saving a copy into the library', async () => {
    loadProject(createDefaultProject('Plan'));
    expect(await saveCurrentAsCopy()).toBe(false);
    expect(await rawRecords()).toEqual({});
  });

  it('renaming a plan the host named', () => {
    loadProject(createDefaultProject('Musterstraße 5'));
    updateEmbedUi({ nameLocked: true });
    updateProjectName('Mine now');
    expect(get(currentProject)?.name).toBe('Musterstraße 5');
    updateEmbedUi({ nameLocked: false });
    updateProjectName('Renamed');
    expect(get(currentProject)?.name).toBe('Renamed');
  });

  it('settings changed in the frame are not written to the stored settings', () => {
    vi.stubGlobal('window', {});
    projectSettings.update(s => ({ ...s, wallMeasureMode: 'edge' }));
    expect(get(projectSettings).wallMeasureMode).toBe('edge');
    expect(local.has('o3d_settings')).toBe(false);
    embed(false);
    projectSettings.update(s => ({ ...s, wallMeasureMode: 'centerline' }));
    expect(local.has('o3d_settings')).toBe(true);
  });
});

describe('preferences are not written to browser storage while embedded', () => {
  it('panel choices, favourites and recent objects last for the visit', () => {
    embed(true);
    const flag = rememberedFlag('o3d_properties_open');
    flag.set(true);
    expect(get(flag)).toBe(true);
    toggleFavoriteFurniture('sofa'); noteRecentFurniture('chair');
    expect(get(favoriteFurnitureIds)).toContain('sofa');
    expect([...local.keys()]).toEqual([]);
    embed(false);
    toggleFavoriteFurniture('bed_queen'); rememberedFlag('o3d_other').set(true);
    expect([...local.keys()].sort()).toEqual(['o3d_favorite_furniture', 'o3d_other']);
  });
});

describe('outside embed mode', () => {
  it('the session is off and nothing refuses', async () => {
    expect(isEmbedded()).toBe(false);
    updateEmbedUi({ nameLocked: true }); // ignored: there is no session
    loadProject(createDefaultProject('Plan'));
    updateProjectName('Renamed');
    expect(get(currentProject)?.name).toBe('Renamed');
    const opened = await openProject(() => createDefaultProject('Other'));
    expect(opened?.name).toBe('Other');
  });
});
