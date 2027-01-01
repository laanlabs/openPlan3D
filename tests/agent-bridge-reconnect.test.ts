import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { answerAgentRequest, replyTooLarge, startAgentBridge } from '$lib/services/agentBridge';
import { currentProject, loadProject } from '$lib/stores/project';
import { roomProject } from './fixtures/project';
import { mockStorage } from './fixtures/indexeddb';

vi.mock('$app/env', () => ({ dev: true, browser: false, building: false, version: 'test' }));
vi.mock('$lib/stores/versionHistory', () => ({ saveSnapshot: vi.fn() }));

// Issue #217, the tab's side: what it tells the server after a reconnect, and what it does with answers and
// projects the server cannot take.
const IMAGE = `data:image/png;base64,${'A'.repeat(400)}`;
const open = () => get(currentProject)!;

/** The stream as the tab sees it: the test plays the server and fires its events. */
class FakeEventSource {
  static CLOSED = 2;
  static last: FakeEventSource;
  readyState = 1;
  listeners = new Map<string, ((event: unknown) => void)[]>();
  constructor(public url: string) { FakeEventSource.last = this; }
  addEventListener(name: string, listener: (event: unknown) => void) { this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]); }
  fire(name: string, data: unknown) { for (const listener of this.listeners.get(name) ?? []) listener({ data: JSON.stringify(data) }); }
  close() { this.readyState = 2; }
}

describe('the editor tab and the bridge', () => {
  let posts: { path: string; body: any }[], answer: (path: string, body: any) => { status: number; json?: unknown }, stop: () => void;
  const sent = (path: string) => posts.filter(p => p.path.endsWith(path)).map(p => p.body);
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

  beforeEach(() => {
    mockStorage();
    posts = [];
    answer = () => ({ status: 200, json: {} });
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal('EventSource', FakeEventSource);
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      posts.push({ path: String(url), body });
      const { status, json } = answer(String(url), body);
      return { ok: status < 400, status, json: async () => json ?? {} };
    });
    const first = roomProject();
    first.id = 'plan-first';
    loadProject(first);
    stop = startAgentBridge();
  });
  afterEach(() => { stop(); vi.unstubAllGlobals(); });

  it('tells the server which project is open each time the stream reconnects', async () => {
    const source = FakeEventSource.last;
    expect(source.url).toContain('project=plan-first');
    source.fire('ready', {});
    await settle();
    const second = roomProject();
    second.id = 'plan-second';
    loadProject(second);
    await settle();
    posts.length = 0;
    // The server restarted: the browser reconnects with the first address, and the server answers `ready` again.
    source.fire('ready', {});
    await settle();
    expect(sent('/reply')).toEqual([expect.objectContaining({ hello: true, projectId: 'plan-second' })]);
    expect(sent('/sync')).toEqual([expect.objectContaining({ projectId: 'plan-second' })]);
  });

  it('takes over an edit the mirror holds when it reconnects', async () => {
    const source = FakeEventSource.last;
    source.fire('ready', {});
    await settle();
    const edited = JSON.parse(JSON.stringify(open()));
    edited.floors[0].walls[0].color = '#abcdef';
    edited.updatedAt = new Date(Date.now() + 60_000).toISOString();
    answer = path => path.endsWith('/sync') ? { status: 200, json: { pull: edited } } : { status: 200, json: {} };
    source.fire('ready', {});
    await settle();
    expect(open().floors[0].walls[0].color).toBe('#abcdef');
  });

  it('answers with the reason when the server finds its reply too large', async () => {
    answer = (path, body) => path.endsWith('/reply') && body.ok ? { status: 413 } : { status: 200, json: {} };
    FakeEventSource.last.fire('request', { requestId: 'r1', kind: 'get', args: {} });
    await settle();
    const replies = sent('/reply').filter(body => body.requestId === 'r1');
    expect(replies.map(body => body.ok)).toEqual([true, false]);
    expect(replies[1].error).toBe(replyTooLarge(JSON.stringify(replies[0]).length));
    expect(replies[1].error).toMatch(/BODY_SIZE_LIMIT/);
  });
});

describe('a tab asked to replace or list', () => {
  beforeEach(() => {
    mockStorage();
    const project: any = roomProject();
    project.id = 'plan-images';
    project.floors[0].backgroundImage = { dataUrl: IMAGE, position: { x: 0, y: 0 }, scale: 1, opacity: 0.5, rotation: 0, locked: false };
    loadProject(project);
  });

  it('keeps the background image when the project it showed with full: true is sent back', async () => {
    const read: any = await answerAgentRequest({ kind: 'get', args: {} });
    expect(read.floors[0].backgroundImage.dataUrl).toMatch(/omitted>$/);
    read.name = 'Renamed by the agent';
    await expect(answerAgentRequest({ kind: 'replace', args: { project: read } })).resolves.toMatchObject({ applied: true });
    expect(open().name).toBe('Renamed by the agent');
    expect(open().floors[0].backgroundImage!.dataUrl).toBe(IMAGE);
  });

  it('does not open another project whose image is only a placeholder', async () => {
    const other: any = await answerAgentRequest({ kind: 'get', args: {} });
    other.id = 'plan-other';
    await expect(answerAgentRequest({ kind: 'replace', args: { project: other, open: true } })).rejects.toThrow(/placeholder/);
    expect(open().id).toBe('plan-images');
  });

  it('lists elements with their total', async () => {
    expect(await answerAgentRequest({ kind: 'list', args: { collection: 'walls', limit: 3 } })).toMatchObject({ total: 4, truncated: true });
  });
});
