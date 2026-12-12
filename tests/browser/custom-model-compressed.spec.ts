import { expect, test, type Page } from '@playwright/test';
import { escapeRegExp } from '../fixtures/escape-regexp';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readPackageZip, packageJSON } from '../../src/lib/utils/projectPackageZip';
import { readLocalGLB } from '../../src/lib/utils/localGLB';
import { savedProjects } from './storage';

// A stool in two Draco primitives with three WebP textures, one per WebP container form
// (tooling/local-model-draco-fixture.mjs): base colour 64 x 48, occlusion 16 x 16, emissive 32 x 32.
const fixture = 'tests/fixtures/local-model-draco-webp.glb';
const plain = 'tests/fixtures/local-model-textured-box.glb';
type Seen = { decoded: Record<string, number>; uploads: Record<string, number>; captions: number };

/** Count the fixture's textures being decoded and reaching WebGL, and its name being drawn on the plan. */
function observe() {
  localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  const seen: Seen = { decoded: {}, uploads: {}, captions: 0 };
  (window as any).__compressedModel = seen;
  const sizes = new WeakMap<object, string>(), decode = window.createImageBitmap;
  window.createImageBitmap = async function (...args: any[]) {
    const image = await Reflect.apply(decode, window, args), size = `${image.width}x${image.height}`;
    if (args[0] instanceof Blob && args[0].type === 'image/webp') { sizes.set(image, size); seen.decoded[size] = (seen.decoded[size] ?? 0) + 1; }
    return image;
  } as typeof createImageBitmap;
  for (const method of ['texImage2D', 'texSubImage2D'] as const) {
    const upload = WebGL2RenderingContext.prototype[method];
    WebGL2RenderingContext.prototype[method] = function (this: WebGL2RenderingContext, ...args: any[]) {
      for (const arg of args) if (arg && typeof arg === 'object' && sizes.has(arg)) seen.uploads[sizes.get(arg)!] = (seen.uploads[sizes.get(arg)!] ?? 0) + 1;
      return Reflect.apply(upload, this, args);
    } as any;
  }
  const fillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    if (text === 'Draco stool') seen.captions++;
    return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth);
  };
}
const seen = (page: Page) => page.evaluate(() => structuredClone((window as any).__compressedModel) as Seen);
const textures = ['64x48', '16x16', '32x32'];
const uploaded = async (page: Page) => { const { uploads } = await seen(page); return textures.map(size => uploads[size] ?? 0); };

/** Every request the page makes, and those that leave this server. */
function requests(page: Page, baseURL: string) {
  const all: string[] = [], origin = new URL(baseURL).origin;
  page.on('request', request => all.push(request.url()));
  return { decoder: () => all.filter(url => /draco/i.test(url)).map(url => new URL(url).pathname.replace(/\.[\w-]{8}\./, '.')),
    external: () => all.filter(url => /^(https?|wss?):/.test(url) && new URL(url).origin !== origin) };
}
async function choose(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  const panel = page.getByRole('region', { name: 'My 3D models', exact: true });
  if (!await panel.isVisible()) {
    await page.getByRole('button', { name: 'Objects', exact: true }).click();
    await page.getByRole('tab', { name: 'My items', exact: true }).click();
  }
  await panel.locator('input[type=file]').setInputFiles(file);
  return { panel, dialog: page.getByRole('dialog', { name: 'Import GLB model', exact: true }) };
}
async function show3D(page: Page, since: number[]) {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const viewer = page.getByRole('region', { name: '3D floor plan viewer', exact: true });
  await expect(viewer.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  // The seat's three WebP textures are drawn by the viewer, so it is the model and not its placeholder box.
  await expect.poll(async () => (await uploaded(page)).every((count, index) => count > since[index]), { timeout: 60_000 }).toBe(true);
  return viewer;
}

test.setTimeout(300_000);
test('a Draco model with WebP textures is imported, shown in 2D and 3D, saved, reopened and carried in a project package', async ({ page, baseURL }, testInfo) => {
  await page.addInitScript(observe);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const network = requests(page, baseURL!), bytes = await readFile(fixture);
  await page.goto('/editor');
  // An uncompressed model does not fetch the decoder.
  const first = await choose(page, plain);
  await expect(first.dialog.locator('canvas')).toBeVisible({ timeout: 60_000 });
  await first.dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(network.decoder()).toEqual([]);

  const { panel, dialog } = await choose(page, fixture);
  await expect(dialog.locator('canvas')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(dialog.getByText('Width 40.0 × depth 40.0 × height 45.0 cm')).toBeVisible();
  // The WebAssembly decoder, from this server's own build output, and nothing else.
  expect(network.decoder().sort()).toEqual(['/_app/immutable/assets/draco_decoder.wasm', '/_app/immutable/assets/draco_wasm_wrapper.js']);
  expect((await seen(page)).decoded).toEqual({ '64x48': 1, '16x16': 1, '32x32': 1 });
  // The preview draws the seat with all three.
  await expect.poll(async () => (await uploaded(page)).every(count => count > 0)).toBe(true);
  await testInfo.attach('compressed-model-preview', { body: await dialog.screenshot(), contentType: 'image/png' });
  await dialog.getByLabel('Model name', { exact: true }).fill('Draco stool');
  await dialog.getByRole('button', { name: 'Add to project', exact: true }).click();
  await expect(dialog).toBeHidden();
  await panel.getByRole('button', { name: 'Place at view center', exact: true }).click();
  // 2D: the placed stool is selected and the plan draws its name.
  await expect(page.getByRole('heading', { name: /Draco stool/ })).toBeVisible();
  await expect.poll(async () => (await seen(page)).captions).toBeGreaterThan(0);
  await testInfo.attach('compressed-model-2d', { body: await page.screenshot(), contentType: 'image/png' });
  let viewer = await show3D(page, await uploaded(page));
  await testInfo.attach('compressed-model-3d', { body: await viewer.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  expect(network.decoder()).toHaveLength(2);

  // Saved: the stored model is the compressed file itself.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const stored = async () => Object.values(await savedProjects(page)).filter((project: any) => project.customModels?.length) as any[];
  await expect.poll(async () => (await stored()).length).toBe(1);
  const [saved] = await stored(), model = saved.customModels[0], asset = `assets/${model.assetName}`;
  expect(model).toMatchObject({ name: 'Draco stool', sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length });
  expect(Math.round(model.width * 10)).toBe(400); expect(Math.round(model.depth * 10)).toBe(400); expect(Math.round(model.height * 10)).toBe(450);
  expect(saved.projectPackage.assets[asset]).toBe(bytes.toString('base64'));

  // Reopened after a reload.
  await page.reload();
  await expect.poll(async () => (await seen(page)).captions, { timeout: 30_000 }).toBeGreaterThan(0);
  viewer = await show3D(page, [0, 0, 0]);
  await testInfo.attach('compressed-model-3d-after-reload', { body: await viewer.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: '2D', exact: true }).click();

  // Exported in a project package, byte for byte, with its definition.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project package', exact: true }).click();
  const zip = (await (await pending).path())!, files = readPackageZip(new Uint8Array(await readFile(zip)));
  expect(Buffer.from(files[asset]).equals(bytes)).toBe(true);
  expect(readLocalGLB(files[asset]).document.extensionsRequired).toEqual(['EXT_texture_webp', 'KHR_draco_mesh_compression']);
  expect(packageJSON(files['web.json']).customModels).toEqual(saved.customModels);

  // Imported again from that package: the copy has the same model and shows it.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Import project package', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose project package', exact: true }).click();
  await (await chooser).setFiles(zip);
  const importer = page.getByRole('dialog', { name: 'Import project package', exact: true });
  await importer.getByRole('button', { name: 'Import as copy', exact: true }).click();
  await expect(importer).toHaveCount(0);
  await expect.poll(async () => (await stored()).length).toBe(2);
  const copy = (await stored()).find(project => project.id !== saved.id);
  await expect(page).toHaveURL(new RegExp(`/editor\\?id=${escapeRegExp(copy.id)}$`));
  expect(copy.customModels).toEqual(saved.customModels);
  expect(copy.projectPackage.assets[asset]).toBe(bytes.toString('base64'));
  expect(copy.floors.flatMap((floor: any) => floor.furniture).filter((item: any) => item.customModelId === model.id)).toHaveLength(1);
  viewer = await show3D(page, await uploaded(page));
  await testInfo.attach('compressed-model-3d-from-package', { body: await viewer.screenshot(), contentType: 'image/png' });

  // The decoder was downloaded once per page load (the reload being the second); nothing left this server.
  expect(network.decoder()).toHaveLength(4);
  expect(network.external()).toEqual([]);
  expect(errors).toEqual([]);
});

test('without WebAssembly the same model is decoded by the script decoder', async ({ page, baseURL }) => {
  await page.addInitScript(observe);
  await page.addInitScript(() => { delete (window as any).WebAssembly; });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const network = requests(page, baseURL!);
  await page.goto('/editor');
  expect(await page.evaluate(() => typeof WebAssembly)).toBe('undefined');
  const { dialog } = await choose(page, fixture);
  await expect(dialog.locator('canvas')).toBeVisible({ timeout: 90_000 });
  await expect(dialog.getByText('Width 40.0 × depth 40.0 × height 45.0 cm')).toBeVisible();
  expect(network.decoder()).toEqual(['/_app/immutable/assets/draco_decoder.js']);
  expect(network.external()).toEqual([]); expect(errors).toEqual([]);
});

test('a damaged compressed model and an unreachable decoder are explained, the import can be retried, and a saved plan still opens', async ({ page }) => {
  await page.addInitScript(observe);
  await page.goto('/editor');
  // The decoder cannot be fetched (offline, or a deployment in progress).
  await page.route(/draco_/, route => route.abort());
  let { dialog } = await choose(page, fixture);
  await expect(dialog.getByRole('alert')).toHaveText('The decoder for Draco-compressed models could not be loaded. Check your connection and try again.', { timeout: 60_000 });
  await expect(dialog.locator('canvas')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.unroute(/draco_/);
  // The geometry data is not Draco data.
  const bytes = await readFile(fixture), container = readLocalGLB(new Uint8Array(bytes));
  const view = container.document.bufferViews[container.document.meshes[0].primitives[0].extensions.KHR_draco_mesh_compression.bufferView];
  const damaged = Buffer.from(bytes), binaryStart = 28 + bytes.readUInt32LE(12);
  damaged.fill(0x41, binaryStart + view.byteOffset, binaryStart + view.byteOffset + 24);
  ({ dialog } = await choose(page, { name: 'damaged.glb', mimeType: 'model/gltf-binary', buffer: damaged }));
  await expect(dialog.getByRole('alert')).toHaveText('Invalid GLB compression: The Draco data could not be decoded.', { timeout: 60_000 });
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  // The intact file still imports afterwards.
  let panel;
  ({ panel, dialog } = await choose(page, fixture));
  await expect(dialog.locator('canvas')).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByRole('alert')).toHaveCount(0);

  // A saved plan with such a model still opens while the decoder is unreachable: 3D shows the stool's box,
  // and the stool itself once the decoder can be fetched again.
  await dialog.getByLabel('Model name', { exact: true }).fill('Draco stool');
  await dialog.getByRole('button', { name: 'Add to project', exact: true }).click();
  await panel.getByRole('button', { name: 'Place at view center', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => Object.values(await savedProjects(page)).some((project: any) => project.customModels?.length)).toBe(true);
  const errors: string[] = [], warnings: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'warning' && message.text().includes('Custom model unavailable')) warnings.push(message.text()); });
  await page.route(/draco_/, route => route.abort());
  await page.reload();
  await expect.poll(async () => (await seen(page)).captions, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const viewer = page.getByRole('region', { name: '3D floor plan viewer', exact: true });
  await expect(viewer.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => warnings.length, { timeout: 60_000 }).toBeGreaterThan(0);
  expect(await uploaded(page)).toEqual([0, 0, 0]);
  await page.unroute(/draco_/);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await show3D(page, [0, 0, 0]);
  expect(errors).toEqual([]);
});
