import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { escapeRegExp } from '../fixtures/escape-regexp';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';

// Embed mode, version 1 (docs/embedding-v1.md, issue #175). The test is the host: a small page on another origin
// that frames the editor, hands it a plan with postMessage and records what comes back.
//
// The editor under test is a third server of playwright.config.ts, started with
// PUBLIC_EMBED_ALLOWED_ORIGINS=self,http://127.0.0.1:4199,https://*.refused.test (the last entry is refused and
// logged). The host pages come from two small servers this file starts: an allowed origin and one that is not.
// They are real servers because Chromium refuses a page answered by page.route (which it counts as the public
// internet) a frame on 127.0.0.1.
const EDITOR = process.env.EMBED_EDITOR_ORIGIN ?? 'http://127.0.0.1:4191';
const HOST = 'http://127.0.0.1:4199';
const EVIL = 'http://127.0.0.1:4198';
const pages = new Map<string, string>();
let servers: Server[] = [];

test.beforeAll(async () => {
  servers = await Promise.all([HOST, EVIL].map(origin => new Promise<Server>((resolve, reject) => {
    const server = createServer((request, response) => {
      const body = pages.get(`${origin}${request.url}`);
      response.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(body ?? 'Not found');
    });
    server.once('error', reject);
    server.listen(Number(new URL(origin).port), '127.0.0.1', () => resolve(server));
  })));
});
test.afterAll(async () => {
  await Promise.all(servers.map(server => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); })));
});

type Received = { at: number; data: any };
const envelope = { type: 'openplan3d', version: 1 };

function hostPage(editor: string, extra = '') {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Host</title>
<style>html,body{margin:0;height:100%}#plan{position:fixed;inset:0;width:100%;height:100%;border:0}</style></head><body>
<iframe id="plan" title="Floor plan"></iframe>${extra}
<script>
  const editor = ${JSON.stringify(editor)};
  const frame = document.getElementById('plan');
  window.received = []; window.others = [];
  window.addEventListener('message', event => {
    // What the spec asks of a host: the editor's origin and the frame's own window.
    if (event.origin !== editor || event.source !== frame.contentWindow) { window.others.push(String(event.origin)); return; }
    window.received.push({ at: performance.now(), data: event.data });
  });
  window.send = (message, target) => frame.contentWindow.postMessage(message, target || editor);
  frame.src = editor + '/editor?embed=1';
</script></body></html>`;
}

async function plan() {
  return JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
}

async function openHost(page: Page, { host = HOST, editor = EDITOR, path = '/', extra = '' } = {}) {
  // On the editor's own origin (the sub path arrangement) the page is answered here; elsewhere by this file's servers.
  if (host === EDITOR) await page.route(`${host}${path}`, route => route.fulfill({ contentType: 'text/html', body: hostPage(editor, extra) }));
  else pages.set(`${host}${path}`, hostPage(editor, extra));
  // Not 'load': a frame the browser refuses (the framing rule) never fires it in Firefox.
  await page.goto(`${host}${path}`, { waitUntil: 'domcontentloaded' });
  return page.frameLocator('#plan');
}

/** The plan canvas, whatever language the visit is in. */
const canvas = (frame: FrameLocator) => frame.locator('canvas[aria-describedby="plan-keyboard-help"]');
const received = (page: Page, kind?: string) =>
  page.evaluate(k => ((window as any).received as Received[]).filter(m => !k || m.data?.kind === k), kind);
const send = (page: Page, message: Record<string, unknown>) =>
  page.evaluate(m => (window as any).send(m), { ...envelope, ...message });
async function waitFor(page: Page, kind: string, count = 1) {
  await expect.poll(async () => (await received(page, kind)).length, { timeout: 20_000 }).toBeGreaterThanOrEqual(count);
  return received(page, kind);
}

/** ready → load → loaded, and the editor on screen. */
async function loadPlan(page: Page, frame: FrameLocator, message: Record<string, unknown>) {
  await waitFor(page, 'ready');
  await send(page, { kind: 'load', ...message });
  await waitFor(page, 'loaded');
  await expect(canvas(frame)).toBeVisible();
}

async function drawWall(page: Page, frame: FrameLocator, dy: number) {
  const box = (await canvas(frame).boundingBox())!;
  await frame.getByTestId('top-bar').locator('button.border').press('w'); // the Save button, in any language
  await page.mouse.click(box.x + box.width / 2 - 150, box.y + box.height / 2 + dy);
  await page.mouse.dblclick(box.x + box.width / 2 + 150, box.y + box.height / 2 + dy);
  await page.keyboard.press('Escape');
}

test.beforeEach(async ({ page }) => {
  // Nothing leaves the machine; an embedded editor must not try to (analytics, sharing).
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort());
});

test('ready, load, loaded: the host hands in a plan and the editor shows it', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', request => { const { hostname } = new URL(request.url()); if (hostname !== '127.0.0.1') outside.push(hostname); });
  const frame = await openHost(page);

  // Before the first load: a waiting state, no editor, nothing from the library.
  await expect(frame.getByRole('status')).toHaveText('Waiting for the plan…');
  await expect(canvas(frame)).toHaveCount(0);
  const ready = await waitFor(page, 'ready');
  expect(ready).toHaveLength(1);
  expect(ready[0].data).toEqual({ ...envelope, kind: 'ready', versions: [1] });

  const project = await plan();
  await send(page, { kind: 'load', requestId: 'a1', id: 'house-42-ground-plan', name: 'Musterstraße 5', project, future: { ignored: true } });
  const loaded = await waitFor(page, 'loaded');
  expect(loaded[0].data).toEqual({ ...envelope, kind: 'loaded', requestId: 'a1', id: 'house-42-ground-plan' });
  await expect(canvas(frame)).toBeVisible();

  // The host named the plan: the name is shown and cannot be edited.
  const bar = frame.getByTestId('top-bar');
  await expect(bar.getByText('Musterstraße 5', { exact: true })).toBeVisible();
  await expect(bar.getByTitle('Click to rename', { exact: true })).toHaveCount(0);
  await bar.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(frame.getByPlaceholder('Untitled Project')).toBeDisabled();
  await expect(frame.getByRole('button', { name: 'AI', exact: true })).toHaveCount(0);
  await frame.getByRole('dialog').press('Escape');

  // What is off while embedded is absent; what is kept is there.
  await expect(bar.getByRole('link', { name: 'Projects' })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await bar.getByRole('button', { name: 'File', exact: true }).click();
  for (const name of ['New Project', 'Import JSON', 'Import project package', 'Share with Assistant']) {
    await expect(frame.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await expect(frame.getByRole('button', { name: /^Open in Open/ })).toHaveCount(0);
  for (const name of ['Download JSON', 'Download project package', 'Print', 'SVG', 'PDF']) {
    await expect(frame.getByRole('button', { name: new RegExp(escapeRegExp(name)) }).first()).toBeVisible();
  }
  await frame.locator('body').press('Escape');
  // The command palette has no way to the library either.
  await frame.locator('body').press('Control+k');
  await frame.getByPlaceholder('Search furniture, tools, actions…').fill('New Project');
  await expect(frame.getByText('New Project', { exact: true })).toHaveCount(0);
  await frame.getByPlaceholder('Search furniture, tools, actions…').fill('Undo');
  await expect(frame.getByText('Undo', { exact: true }).last()).toBeVisible();
  await frame.locator('body').press('Escape');

  // Loading a plan is not a change: nothing but ready and loaded reached the host, and nothing went elsewhere.
  await page.waitForTimeout(2500);
  expect((await received(page)).map(m => m.data.kind)).toEqual(['ready', 'loaded']);
  expect(await page.evaluate(() => (window as any).others)).toEqual([]);
  expect(outside).toEqual([]);

  // Nothing the visit did (a menu, a hint, the palette) was written to the browser's stored preferences.
  expect(await page.frames().find(f => f.url().startsWith(EDITOR))!.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('o3d_')))).toEqual([]);

  // The bar's controls are whole and inside the frame.
  const overflow = await bar.evaluate(el => [...el.querySelectorAll('button, a, select')].filter(c => {
    const box = c.getBoundingClientRect();
    return box.width > 0 && (box.left < 0 || box.right > document.documentElement.clientWidth + 0.5);
  }).length);
  expect(overflow).toBe(0);
});

// The embedded bar has no Projects link and one more button (Done). In the widest languages and at every width the
// ordinary bar is checked at (tests/browser/top-bar-fit.spec.ts), each control must be whole and inside the frame.
test('the top bar fits with Done in it', async ({ page }) => {
  test.setTimeout(120_000);
  const project = await plan();
  const frame = await openHost(page);
  for (const language of ['en', 'de', 'fr', 'ja', 'lt']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await loadPlan(page, frame, { id: 'fit', name: 'Mehrfamilienhaus Musterstraße 5, Erdgeschoss', project, settings: { language } });
    await expect(frame.locator('html')).toHaveAttribute('lang', language);
    // A host's side panel can be narrower than a phone.
    for (const width of [1600, 1440, 1366, 1280, 1180, 1024, 820, 768, 390, 360, 320]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      const problems = await frame.getByTestId('top-bar').evaluate(bar => {
        const viewport = document.documentElement.clientWidth;
        const controls = [...bar.querySelectorAll('button, a, select, input')].filter(el => el.getBoundingClientRect().width > 0);
        const boxes = controls.map(el => el.getBoundingClientRect());
        const name = (el: Element) => el.getAttribute('aria-label') || el.textContent?.trim() || el.getAttribute('title') || el.tagName;
        const found: string[] = [];
        controls.forEach((el, i) => {
          const box = boxes[i];
          if (box.left < -0.5 || box.right > viewport + 0.5) found.push(`${name(el)} is outside the frame`);
          if (el.scrollWidth > el.clientWidth + 1 && !el.classList.contains('truncate') && el.tagName !== 'SELECT') found.push(`${name(el)} is cut off`);
          if (i > 0 && !controls[i - 1].contains(el) && !el.contains(controls[i - 1]) && box.left < boxes[i - 1].right - 0.5 && box.top < boxes[i - 1].bottom && box.bottom > boxes[i - 1].top) found.push(`${name(el)} overlaps ${name(controls[i - 1])}`);
        });
        if (bar.scrollWidth > bar.clientWidth + 1) found.push('the bar is wider than the frame');
        // Room to spare, for fonts wider than this machine's (CI runs on Linux): the bar's two flexible gaps.
        const slack = [...bar.children].filter(el => el.classList.contains('flex-1')).reduce((sum, el) => sum + el.getBoundingClientRect().width, 0);
        if (viewport <= 400 && slack < 20) found.push(`only ${Math.round(slack)} px to spare`);
        return found;
      });
      expect(problems, `${language} at ${width}px`).toEqual([]);
      await expect(frame.getByTestId('top-bar').locator('button.bg-white.font-semibold.rounded-lg'), `${language} at ${width}px`).toBeVisible();
    }
    // In the narrow bar Save gives its place to Done and is in the More actions menu.
    await expect(frame.getByTestId('top-bar').locator('button.border')).toBeHidden();
    await frame.getByTestId('top-bar').locator('button:has(circle)').first().click();
    const saveLabel = { en: 'Save', de: 'Speichern', fr: 'Enregistrer', ja: '保存', lt: 'Išsaugoti' }[language]!;
    await expect(frame.locator('[data-popup="menu"]').getByRole('button', { name: saveLabel, exact: true })).toBeVisible();
    await frame.locator('body').press('Escape');
  }
});

test('drawing reports changed with a growing revision, at most once per second, and Done reports done', async ({ page }) => {
  const frame = await openHost(page);
  const project = await plan();
  await loadPlan(page, frame, { id: 'house', project });
  const wallsBefore = project.floors[0].walls.length;

  // Two completed saves inside one second (Save saves at once): the first change goes out at once, the second
  // waits for the second to be over, and it is the latest plan.
  await drawWall(page, frame, -40);
  await frame.getByRole('button', { name: 'Save', exact: true }).click();
  let changed = await waitFor(page, 'changed', 1);
  await drawWall(page, frame, 40);
  await frame.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(frame.getByTestId('save-state')).toContainText('Saved');
  const early = await page.evaluate(() => ({ now: performance.now(), count: ((window as any).received as Received[]).filter(m => m.data.kind === 'changed').length }));
  // Saved, and still inside the second: the host has not been told yet. (On a slow machine the second may be over.)
  if (early.now - changed[0].at < 900) expect(early.count).toBe(1);
  changed = await waitFor(page, 'changed', 2);
  await drawWall(page, frame, 80);
  changed = await waitFor(page, 'changed', 3);
  // Let any further message arrive before counting.
  await page.waitForTimeout(1500);
  changed = await received(page, 'changed');

  expect(changed.map(m => m.data.revision)).toEqual(changed.map((_, i) => i + 1));
  for (let i = 1; i < changed.length; i++) expect(changed[i].at - changed[i - 1].at).toBeGreaterThanOrEqual(950);
  for (const message of changed) {
    expect(Object.keys(message.data).sort()).toEqual(['id', 'kind', 'project', 'revision', 'type', 'version']);
    expect(message.data.id).toBe('house');
    // The web project format, with the id the host's file had and dates as text.
    expect(message.data.project.id).toBe(project.id);
    expect(typeof message.data.project.updatedAt).toBe('string');
  }
  const walls = changed.map(m => m.data.project.floors[0].walls.length);
  expect(walls[0]).toBeGreaterThan(wallsBefore);
  expect(walls.at(-1)).toBe(wallsBefore + 3);
  expect([...walls].sort((a, b) => a - b)).toEqual(walls);

  // Undo is a change too; Done saves and reports the plan on screen with the next revision.
  await frame.getByRole('button', { name: 'Undo', exact: true }).click();
  await frame.getByRole('button', { name: 'Done', exact: true }).click();
  const done = await waitFor(page, 'done');
  await page.waitForTimeout(1500);
  const all = (await received(page)).filter(m => m.data.kind === 'changed' || m.data.kind === 'done');
  expect(all.map(m => m.data.revision)).toEqual(all.map((_, i) => i + 1));
  expect(all.at(-1)!.data.kind).toBe('done');
  expect(done[0].data.project.floors[0].walls).toHaveLength(wallsBefore + 2);
  expect(done[0].data.id).toBe('house');
  // The editor stays open; closing the frame is the host's job.
  await expect(canvas(frame)).toBeVisible();

  // done: false hides the button; a second load starts the revision at 1 again.
  await send(page, { kind: 'load', id: 'house', project: done[0].data.project, done: false });
  await waitFor(page, 'loaded', 2);
  await expect(frame.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
  await drawWall(page, frame, -80);
  const after = await waitFor(page, 'changed', changed.length + 1 + (all.length - changed.length - 1));
  expect(after.at(-1)!.data.revision).toBe(1);
});

test('a refused message answers with a code only and leaves the plan on screen as it was', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', message => { if (message.text().includes('[embed]')) logs.push(message.text()); });
  const frame = await openHost(page);
  const project = await plan();
  await loadPlan(page, frame, { id: 'house', name: 'Kept plan', project });

  const broken = structuredClone(project);
  broken.name = 'Secret plan name';
  broken.floors[0].walls[0].thickness = 'very thick';
  const refusals: [Record<string, unknown>, string][] = [
    [{ kind: 'load', requestId: 'bad-plan', id: 'house', project: broken }, 'invalid-project'],
    [{ kind: 'load', requestId: 'bad-handoff', plan: { openplanHandoffVersion: 1, walls: 'none' } }, 'invalid-project'],
    [{ kind: 'load', requestId: 'both', project, plan: {} }, 'invalid-message'],
    [{ kind: 'load', requestId: 'neither' }, 'invalid-message'],
    [{ kind: 'load', requestId: 'slash', id: '../library', project }, 'invalid-message'],
    [{ kind: 'load', requestId: 'big', project: { ...project, image: 'x'.repeat(65 * 1024 * 1024) } }, 'too-large'],
    [{ kind: 'save', requestId: 'kind' }, 'unknown-kind'],
    [{ kind: 'load', version: 2, requestId: 'version', project }, 'unsupported-version'],
  ];
  for (const [message] of refusals) await send(page, message);
  const errors = await waitFor(page, 'error', refusals.length);
  expect(errors.map(m => [m.data.requestId, m.data.code])).toEqual(refusals.map(([message, code]) => [message.requestId, code]));
  for (const error of errors) {
    // The code only: never a part of the plan or the reason in words.
    expect(Object.keys(error.data).sort()).toEqual(['code', 'kind', 'requestId', 'type', 'version']);
    expect(JSON.stringify(error.data)).not.toContain('Secret');
    expect(JSON.stringify(error.data)).not.toContain('thick');
  }
  // The reason is in the frame's console for the host's developer.
  expect(logs.some(text => text.includes('invalid-project') && text.includes('thickness'))).toBe(true);

  // Nothing changed: same plan, same name, and no changed message.
  await expect(frame.getByTestId('top-bar').getByText('Kept plan', { exact: true })).toBeVisible();
  await frame.getByRole('button', { name: 'Done', exact: true }).click();
  const done = await waitFor(page, 'done');
  expect(done[0].data.revision).toBe(1);
  expect(done[0].data.project.floors[0].walls).toEqual(project.floors[0].walls);
  expect(done[0].data.project.name).toBe('Kept plan');
  expect(await received(page, 'changed')).toEqual([]);
  expect((await received(page, 'loaded'))).toHaveLength(1);

  // Messages that are not of this format get no answer at all.
  for (const data of ['load', 42, null, { type: 'something-else', kind: 'load' }, [envelope]]) await page.evaluate(d => (window as any).send(d), data as any);
  await page.waitForTimeout(500);
  expect(await received(page, 'error')).toHaveLength(refusals.length);
});

test('x- names belong to the host: an x- kind gets no answer and changes nothing, x- fields are ignored or travel with the project', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', message => { if (message.text().includes('[embed]')) logs.push(message.text()); });
  const frame = await openHost(page);
  const project = await plan();
  project['x-host'] = { house: 42 };
  project.floors[0].walls[0]['x-mark'] = 'red';
  await loadPlan(page, frame, { requestId: 'a1', id: 'house', name: 'Kept plan', project,
    'x-start': 'templates', 'x-look': { accent: '#123456' }, settings: { theme: 'dark', 'x-look': 'night', 'x-language': 'de' } });
  // The load went through as if the x- fields were not there; the setting beside them applies.
  expect((await received(page, 'loaded'))[0].data).toEqual({ ...envelope, kind: 'loaded', requestId: 'a1', id: 'house' });
  await expect(frame.locator('html')).toHaveClass(/dark/);
  const bar = frame.getByTestId('top-bar');
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeVisible();

  // Kinds of the host's own, carrying everything a load would, one of them far over the size limit. Messages are
  // handled in order, so when the answer to the last one (a kind without the prefix) is here, the others were read.
  await send(page, { kind: 'x-control', requestId: 'x1', id: 'house', name: 'Other name', project: { ...project, name: 'Other plan' }, done: false,
    settings: { theme: 'light', language: 'de' } });
  await send(page, { kind: 'x-marks', requestId: 'x2', marks: 'x'.repeat(65 * 1024 * 1024) });
  await send(page, { kind: 'x-', requestId: 'x3' });
  await send(page, { kind: 'control', requestId: 'after' });
  const errors = await waitFor(page, 'error');
  await page.waitForTimeout(300);
  expect((await received(page, 'error')).map(m => [m.data.requestId, m.data.code])).toEqual([['after', 'unknown-kind']]);
  expect(errors).toHaveLength(1);
  expect(logs.filter(text => text.includes('refused'))).toHaveLength(1);
  expect(await received(page, 'loaded')).toHaveLength(1);
  expect(await received(page, 'changed')).toEqual([]);
  await expect(bar.getByText('Kept plan', { exact: true })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await expect(frame.locator('html')).toHaveClass(/dark/);
  await expect(frame.locator('html')).toHaveAttribute('lang', 'en');

  // Nothing of an x- field or an x- message reached the browser's storage, except inside the saved plan itself.
  const editorFrame = page.frames().find(f => f.url().startsWith(EDITOR))!;
  expect(await editorFrame.evaluate(() => Object.entries(localStorage).filter(([key, value]) =>
    ['x-look', 'x-start', 'x-language', 'x-control', 'x-marks', 'night', 'templates', 'Other plan'].some(text => (key + value).includes(text))))).toEqual([]);

  // The x- fields inside the project are the host's data: they come back with the plan, in an envelope without any.
  await drawWall(page, frame, -80);
  const changed = (await waitFor(page, 'changed'))[0].data;
  expect(Object.keys(changed).sort()).toEqual(['id', 'kind', 'project', 'revision', 'type', 'version']);
  expect(changed.project['x-host']).toEqual({ house: 42 });
  expect(changed.project.floors[0].walls[0]['x-mark']).toBe('red');
  expect(changed.project.floors[0].walls).toHaveLength(project.floors[0].walls.length + 1);
  expect(changed.project.name).toBe('Kept plan');
});

test('only the parent window on an allowed origin is heard', async ({ page }) => {
  const project = await plan();
  const load = { ...envelope, kind: 'load', requestId: 'intruder', name: 'Intruder', project };
  // Two more frames in the host page: one on the host's own (allowed) origin, one on another origin. Both post a
  // valid load straight into the editor frame. Neither is the editor's parent.
  const intruder = `<!doctype html><script>
    addEventListener('message', event => { if (event.data === 'go') parent.frames[0].postMessage(${JSON.stringify(load)}, '*'); });
    parent.postMessage('intruder-ready', '*');
  </script>`;
  pages.set(`${HOST}/sibling`, intruder);
  pages.set(`${EVIL}/sibling`, intruder);
  const frame = await openHost(page, { extra: `<iframe id="same" src="${HOST}/sibling" hidden></iframe><iframe id="other" src="${EVIL}/sibling" hidden></iframe>` });
  await waitFor(page, 'ready');
  await page.evaluate(() => { for (const id of ['same', 'other']) (document.getElementById(id) as HTMLIFrameElement).contentWindow!.postMessage('go', '*'); });
  // The editor posting to itself is not its parent either.
  await page.frames().find(f => f.url().startsWith(EDITOR))!.evaluate(message => window.postMessage(message, '*'), load);
  await page.waitForTimeout(1500);
  await expect(frame.getByRole('status')).toHaveText('Waiting for the plan…');
  expect((await received(page)).map(m => m.data.kind)).toEqual(['ready']);

  // The parent is heard.
  await send(page, { kind: 'load', requestId: 'host', name: 'From the host', project });
  expect((await waitFor(page, 'loaded'))[0].data.requestId).toBe('host');
  await expect(frame.getByTestId('top-bar').getByText('From the host', { exact: true })).toBeVisible();
  // Once a plan is open the intruders still change nothing.
  await page.evaluate(() => { for (const id of ['same', 'other']) (document.getElementById(id) as HTMLIFrameElement).contentWindow!.postMessage('go', '*'); });
  await page.waitForTimeout(1000);
  await expect(frame.getByTestId('top-bar').getByText('From the host', { exact: true })).toBeVisible();
  expect((await received(page)).map(m => m.data.kind)).toEqual(['ready', 'loaded']);
});

test('a page on an origin that is not allowed cannot frame the editor, and gets no message', async ({ page, request }) => {
  // With the variable set, every page carries the framing rule: the listed origins and the editor's own.
  for (const path of ['/editor', '/editor?embed=1', '/']) {
    expect((await request.get(`${EDITOR}${path}`)).headers()['content-security-policy']).toBe(`frame-ancestors ${HOST} 'self'`);
  }
  // Each browser says in the console that it refused the frame, and names the rule.
  const refusals: string[] = [];
  page.on('console', message => { if (message.text().includes('frame-ancestors')) refusals.push(message.text()); });
  await openHost(page, { host: EVIL });
  await expect.poll(() => refusals.length).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(await received(page)).toEqual([]);
  // No editor runs in the frame: nothing of it can be reached from the page.
  expect(await page.evaluate(() => { try { return (document.getElementById('plan') as HTMLIFrameElement).contentWindow!.length; } catch { return -1; } })).toBe(0);
});

test('second visit: the host plan wins and the browser copy is kept in Version History', async ({ page }) => {
  const project = await plan();
  let frame = await openHost(page);
  await loadPlan(page, frame, { id: 'house', project, settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' } });
  // Settings apply to the visit and are not stored.
  await expect(frame.locator('html')).toHaveAttribute('lang', 'de');
  await expect(frame.locator('html')).toHaveClass(/dark/);
  const editorFrame = () => page.frames().find(f => f.url().startsWith(EDITOR))!;
  expect(await editorFrame().evaluate(() => [localStorage.getItem('o3d_locale'), localStorage.getItem('o3d_theme'), localStorage.getItem('o3d_settings')])).toEqual([null, null, null]);

  // The user draws a wall; the host "loses" that change (it keeps its old copy).
  await drawWall(page, frame, 60);
  const changed = await waitFor(page, 'changed');
  expect(changed[0].data.project.floors[0].walls).toHaveLength(project.floors[0].walls.length + 1);

  // Next visit, same id, the host's older plan.
  await page.reload();
  frame = page.frameLocator('#plan');
  await loadPlan(page, frame, { id: 'house', project });
  await expect(frame.locator('html')).toHaveAttribute('lang', 'en');
  // The first save after the load raises no "changed in another tab", and reports nothing.
  await page.waitForTimeout(2500);
  await expect(frame.getByRole('alert')).toHaveCount(0);
  expect((await received(page)).map(m => m.data.kind)).toEqual(['ready', 'loaded']);
  // The host's plan is on screen.
  await frame.getByRole('button', { name: 'Done', exact: true }).click();
  const done = await waitFor(page, 'done');
  expect(done[0].data.project.floors[0].walls).toHaveLength(project.floors[0].walls.length);

  // What the user drew is a version, named in the language of the visit that replaced it.
  await frame.getByRole('button', { name: 'Version History', exact: true }).click();
  const versions = frame.getByRole('dialog', { name: 'Version History', exact: true });
  await expect(versions.getByRole('group', { name: 'Before load from host', exact: true })).toBeVisible();
  frame.owner().page().once('dialog', dialog => dialog.accept());
  await versions.getByRole('group', { name: 'Before load from host', exact: true }).getByRole('button', { name: 'Restore', exact: true }).click();
  const restored = await waitFor(page, 'changed');
  expect(restored.at(-1)!.data.project.floors[0].walls).toHaveLength(project.floors[0].walls.length + 1);

  // The same plan again is not a second copy: no new version.
  await page.reload();
  frame = page.frameLocator('#plan');
  await loadPlan(page, frame, { id: 'house', project: restored.at(-1)!.data.project });
  await frame.getByRole('button', { name: 'Version History', exact: true }).click();
  await expect(frame.getByRole('dialog', { name: 'Version History', exact: true }).getByRole('group', { name: 'Before load from host', exact: true })).toHaveCount(1);
});

test('a plan in the handoff format opens as a new project and comes back in the web format', async ({ page }) => {
  const handoff = JSON.parse(await readFile('static/test-roomplan.json', 'utf8'));
  const frame = await openHost(page);
  await loadPlan(page, frame, { plan: handoff });
  await drawWall(page, frame, 0);
  const changed = await waitFor(page, 'changed');
  expect(changed[0].data).not.toHaveProperty('id');
  expect(Array.isArray(changed[0].data.project.floors)).toBe(true);
  expect(changed[0].data.project.floors[0].walls.length).toBeGreaterThan(1);
});

test('same origin (self): the library does not list embedded plans and an embedded editor does not open library projects', async ({ page }) => {
  const project = await plan();
  // A library project made in the normal editor on the editor's origin.
  await page.goto(`${EDITOR}/editor`);
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await page.getByTitle('Click to rename', { exact: true }).click();
  await page.getByLabel('Project name').fill('Library plan');
  await page.getByLabel('Project name').press('Enter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('save-state')).toContainText('Saved');
  const libraryId = new URL(page.url()).searchParams.get('id')!;
  expect((await page.request.get(`${EDITOR}/editor`)).headers()['content-security-policy']).toContain("'self'");

  // The host is a page of the same origin (the sub path arrangement): it shares the browser's storage.
  let frame = await openHost(page, { host: EDITOR, path: '/host-page' });
  // Asking for the library project by address changes nothing: the frame waits for the host.
  await page.evaluate(([editor, id]) => { (document.getElementById('plan') as HTMLIFrameElement).src = `${editor}/editor?embed=1&id=${id}`; }, [EDITOR, libraryId]);
  await expect(frame.getByRole('status')).toHaveText('Waiting for the plan…');
  await page.waitForTimeout(1000);
  await expect(canvas(frame)).toHaveCount(0);
  await page.reload();
  frame = page.frameLocator('#plan');
  await loadPlan(page, frame, { id: 'house', name: 'Embedded plan', project: { ...project, id: libraryId } });
  await drawWall(page, frame, 60);
  await waitFor(page, 'changed');

  // The library lists its own project only, and that project was not touched by a host plan with the same id inside.
  await page.goto(`${EDITOR}/`);
  await expect(page.getByRole('link', { name: 'Library plan', exact: true })).toBeVisible();
  await expect(page.getByText('Embedded plan')).toHaveCount(0);
  await expect(page.getByText(project.name)).toHaveCount(0);
  await page.getByRole('link', { name: 'Library plan', exact: true }).click();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText('Library plan');
  // Outside a frame embed=1 does nothing, also on a server that allows embedding.
  await page.goto(`${EDITOR}/editor?embed=1`);
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Projects' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
});

test('the library page in a frame with embed=1 shows no library and becomes the waiting editor', async ({ page }) => {
  const project = await plan();
  // A library project exists on the editor's origin.
  await page.goto(`${EDITOR}/editor`);
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('save-state')).toContainText('Saved');
  const frame = await openHost(page, { host: EDITOR, path: '/host-page' });
  await page.evaluate(editor => { (document.getElementById('plan') as HTMLIFrameElement).src = `${editor}/?embed=1`; }, EDITOR);
  await expect(frame.getByText('Waiting for the plan…')).toBeVisible();
  await expect.poll(() => page.frames().find(f => f.url().startsWith(`${EDITOR}/editor`))?.url()).toBe(`${EDITOR}/editor?embed=1`);
  await expect(frame.getByRole('status')).toHaveText('Waiting for the plan…');
  await expect(frame.getByText('Untitled Project')).toHaveCount(0);
  await expect(frame.getByRole('button', { name: 'New Project' })).toHaveCount(0);
  await expect.poll(() => page.frames().find(f => f.url().startsWith(`${EDITOR}/editor`))?.url()).toBe(`${EDITOR}/editor?embed=1`);
  // It is the embedded editor: it announces itself and takes a plan.
  await expect(async () => {
    await send(page, { kind: 'load', name: 'From the library address', project });
    await expect(frame.getByTestId('top-bar').getByText('From the library address', { exact: true })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
});

test('with PUBLIC_EMBED_ALLOWED_ORIGINS unset, embed=1 does nothing and no framing header is sent', async ({ page, request, baseURL }) => {
  for (const path of ['/editor', '/editor?embed=1', '/']) {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy']).toBeUndefined();
    expect(headers['x-frame-options']).toBeUndefined();
  }
  const frame = await openHost(page, { editor: baseURL! });
  // The ordinary editor: a new library project, the Projects link, no Done, no waiting state.
  await expect(canvas(frame)).toBeVisible();
  await expect(frame.getByRole('link', { name: 'Projects' })).toBeVisible();
  await expect(frame.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
  await expect(frame.getByTitle('Click to rename', { exact: true })).toHaveText('Untitled Project');
  // Messages are ignored: no answer, no change.
  await send(page, { kind: 'load', requestId: 'x', name: 'From a page', project: await plan() });
  await send(page, { kind: 'nonsense' });
  await page.waitForTimeout(2000);
  expect(await received(page)).toEqual([]);
  await expect(frame.getByTitle('Click to rename', { exact: true })).toHaveText('Untitled Project');
  await frame.getByRole('button', { name: 'File', exact: true }).click();
  await expect(frame.getByRole('button', { name: 'Import JSON', exact: true })).toBeVisible();
});
