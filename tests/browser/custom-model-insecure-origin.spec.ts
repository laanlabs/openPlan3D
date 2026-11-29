import { chromium, expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { savedProjects } from './storage';

// A page served over plain HTTP from anything but localhost (a self-hosted copy on a LAN address, the dev
// server opened from a phone) is not a secure context: crypto.subtle, crypto.randomUUID, Web Locks,
// navigator.storage and the async clipboard do not exist there.
const fixture = 'tests/fixtures/local-model-textured-box.glb';

/** Count the fixture's 32 x 24 texture reaching WebGL, and its name being drawn on the plan. */
function observe() {
  localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  const seen = { uploads: 0, captions: 0 };
  (window as any).__insecureModel = seen;
  const images = new WeakSet<object>(), decode = window.createImageBitmap;
  window.createImageBitmap = async function (...args: any[]) {
    const image = await Reflect.apply(decode, window, args);
    if (image.width === 32 && image.height === 24) images.add(image);
    return image;
  } as typeof createImageBitmap;
  for (const method of ['texImage2D', 'texSubImage2D'] as const) {
    const upload = WebGL2RenderingContext.prototype[method];
    WebGL2RenderingContext.prototype[method] = function (this: WebGL2RenderingContext, ...args: any[]) {
      if (args.some(arg => arg && typeof arg === 'object' && images.has(arg))) seen.uploads++;
      return Reflect.apply(upload, this, args);
    } as any;
  }
  const fillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    if (text === 'Plain HTTP box') seen.captions++;
    return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth);
  };
}
const counts = (page: Page) => page.evaluate(() => ({ ...(window as any).__insecureModel as { uploads: number; captions: number } }));

async function importPlaceSaveReload(page: Page, testInfo: { attach: (name: string, options: { body: Buffer; contentType: string }) => Promise<void> }) {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const bytes = await readFile(fixture);
  await page.goto('/editor');
  expect(await page.evaluate(() => ({ subtle: typeof crypto.subtle, uuid: typeof (crypto as any).randomUUID, random: typeof crypto.getRandomValues })))
    .toEqual({ subtle: 'undefined', uuid: 'undefined', random: 'function' });
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('tab', { name: 'My items', exact: true }).click();
  const panel = page.getByRole('region', { name: 'My 3D models', exact: true });
  await panel.locator('input[type=file]').setInputFiles(fixture);
  const dialog = page.getByRole('dialog', { name: 'Import GLB model', exact: true });
  await expect(dialog.locator('canvas')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(dialog.getByText('Width 100.0 × depth 75.0 × height 50.0 cm')).toBeVisible();
  await dialog.getByLabel('Model name', { exact: true }).fill('Plain HTTP box');
  await dialog.getByRole('button', { name: 'Add to project', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Place at view center', exact: true }).click();
  // 2D: the placed item is selected and the plan draws its name.
  await expect(page.getByRole('heading', { name: /Plain HTTP box/ })).toBeVisible();
  await expect.poll(async () => (await counts(page)).captions).toBeGreaterThan(0);
  await testInfo.attach('plain-http-2d', { body: await page.screenshot(), contentType: 'image/png' });
  // 3D: the stored bytes are verified against their digest again, then the model's own texture is drawn.
  const before = await counts(page);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const viewer = page.getByRole('region', { name: '3D floor plan viewer', exact: true });
  await expect(viewer.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => (await counts(page)).uploads, { timeout: 60_000 }).toBeGreaterThan(before.uploads);
  await testInfo.attach('plain-http-3d', { body: await viewer.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const stored = async () => Object.values(await savedProjects(page)).find((project: any) => project.customModels?.length) as any;
  await expect.poll(stored).toBeTruthy();
  const saved = await stored(), model = saved.customModels[0];
  // The digest made without WebCrypto is the file's real SHA-256, so the same file is one model on every origin.
  expect(model).toMatchObject({ name: 'Plain HTTP box', sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length });
  expect(saved.projectPackage.assets[`assets/${model.assetName}`]).toBe(bytes.toString('base64'));
  const placed = saved.floors.flatMap((floor: any) => floor.furniture).filter((item: any) => item.customModelId === model.id);
  expect(placed).toHaveLength(1);
  expect(placed[0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  await page.reload();
  await expect.poll(async () => (await counts(page)).captions, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(viewer.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () => (await counts(page)).uploads, { timeout: 60_000 }).toBeGreaterThan(0);
  await testInfo.attach('plain-http-3d-after-reload', { body: await viewer.screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
}

test.setTimeout(240_000);
test('a local model is imported, shown in 2D and 3D, saved and reopened without secure-context APIs', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    for (const name of ['subtle', 'randomUUID']) delete (Crypto.prototype as any)[name];
    for (const name of ['locks', 'storage', 'clipboard']) delete (Navigator.prototype as any)[name];
  });
  await page.addInitScript(observe);
  await importPlaceSaveReload(page, testInfo);
});

test('the same works on a real plain-HTTP origin that is not localhost', async ({ browserName, baseURL }, testInfo) => {
  // Only Chromium can be told to resolve a made-up host name to this machine.
  test.skip(browserName !== 'chromium', 'Needs --host-resolver-rules');
  const port = new URL(baseURL!).port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP lan-copy.test 127.0.0.1'] });
  try {
    const page = await browser.newPage({ baseURL: `http://lan-copy.test:${port}`, viewport: { width: 1440, height: 900 } });
    await page.addInitScript(observe);
    await page.goto('/editor');
    expect(await page.evaluate(() => ({ secure: isSecureContext, locks: 'locks' in navigator, storage: 'storage' in navigator })))
      .toEqual({ secure: false, locks: false, storage: false });
    await importPlaceSaveReload(page, testInfo);
  } finally { await browser.close(); }
});
