import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { elementRow, unfoldElementList } from './helpers/element-list';

// Issue #183: a quarter-turn stair with winders, the fifth stair type.
test.describe.configure({ timeout: 240_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // The stair captions each canvas has drawn, and the quarter circles of the plan canvas.
    const state = ((window as any).__stairs = { captions: [] as string[], arcs: 0 });
    const fill = CanvasRenderingContext2D.prototype.fillText, arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, ...rest: [number, number]) {
      if (/^(UP|DN)\b/.test(text)) state.captions.push(`${this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' ? 'plan' : 'export'}: ${text}`);
      return fill.call(this, text, ...rest);
    };
    CanvasRenderingContext2D.prototype.arc = function (x: number, y: number, r: number, from: number, to: number, ccw?: boolean) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && Math.abs(Math.abs(to - from) - Math.PI / 2) < 1e-6) state.arcs++;
      return arc.call(this, x, y, r, from, to, ccw);
    };
  });
});

const floor = (id: string, name: string, level: number, more: object = {}) => ({ id, name, level, elevation: level * 300,
  walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...more });
const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight' };

async function importPlan(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
async function download(page: Page, button: string) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return readFile((await (await pending).path())!);
}
const savedStair = async (page: Page) => JSON.parse((await download(page, 'Download JSON')).toString()).floors[0].stairs[0];
const captions = (page: Page) => page.evaluate(() => (window as any).__stairs.captions as string[]);

/** The stair's 3D parts in cm relative to its position: tread tops, and the extent of everything. */
async function stairIn3D(page: Page) {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  const scene = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  const parts: number[][][] = scene.meshes.filter((mesh: any) => mesh.material === 'proxy')
    .map((mesh: any) => mesh.vertices.map(([x, y, z]: number[]) => [x * 100 - stair.position.x, y * 100, z * 100 - stair.position.y]))
    .filter((mesh: number[][]) => mesh.every(([x, , z]) => Math.abs(x) < 400 && Math.abs(z) < 400));
  const all = parts.flat(), column = (k: number) => all.map(v => v[k]);
  const treads = parts.filter(part => Math.abs(Math.max(...part.map(v => v[1])) - Math.min(...part.map(v => v[1])) - 3) < 0.01)
    .map(part => ({ top: Math.max(...part.map(v => v[1])), x: part.reduce((sum, v) => sum + v[0], 0) / part.length, z: part.reduce((sum, v) => sum + v[2], 0) / part.length }))
    .sort((a, b) => a.top - b.top);
  return { treads, minX: Math.min(...column(0)), maxX: Math.max(...column(0)), minZ: Math.min(...column(2)), maxZ: Math.max(...column(2)), top: Math.max(...column(1)) };
}

test('a stair becomes a quarter turn with winders: panel, plan, 3D, saved file and undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await importPlan(page, { id: 'winder', name: 'Winder stair', activeFloorId: 'ground', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
    floors: [floor('ground', 'Ground Floor', 0, { stairs: [stair] }), floor('upper', 'Upper Floor', 1)] } as any);
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  const select = async () => {
    await elementRow(page, 'stairs', 'Stair 1 (up)').click();
    await expect(panel.getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  };
  await select();
  const winders = panel.locator('[data-stair-winders] select');
  await expect(winders).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Flip stair' })).toHaveCount(0);

  // The fifth type. Three winders unless set; the file gets the type and no number.
  await panel.locator('select').first().selectOption({ label: 'Quarter turn with winders' });
  await expect(winders).toHaveValue('3');
  await expect(panel.locator('[data-stair-winders]')).toContainText('Steps that turn the corner without a landing.');
  expect(await savedStair(page)).toEqual({ ...stair, stairType: 'winder' });
  await expect.poll(async () => (await captions(page)).at(-1)).toBe('plan: UP (winder)');
  expect(await page.evaluate(() => (window as any).__stairs.arcs)).toBeGreaterThan(0);

  // 3D: 15 steps of 20 cm up to the floor above; the stair turns from -y to +x on its plan footprint.
  const built = await stairIn3D(page);
  expect(built.treads).toHaveLength(15);
  built.treads.forEach((tread, i) => expect(tread.top).toBeCloseTo((i + 1) * 20, 3));
  expect(built.top).toBeCloseTo(300, 3);
  // Risers are 2 cm thick, centred on their line, so the foot's riser stands 1 cm proud.
  const near = (values: number[], expected: number[]) => values.forEach((value, i) => expect(Math.abs(value - expected[i]), `${value} for ${expected[i]}`).toBeLessThanOrEqual(1.5));
  near([built.minX, built.maxX, built.minZ, built.maxZ], [-50, 150, -50, 150]);
  expect(built.treads[0].z).toBeGreaterThan(100);       // the foot, at the end of the first run
  expect(built.treads[14].x).toBeGreaterThan(100);      // the head, at the end of the second run
  expect(Math.abs(built.treads[7].x)).toBeLessThan(50); // a winder, in the corner
  expect(Math.abs(built.treads[7].z)).toBeLessThan(50);

  // Five winders, as its own undo step.
  await select();
  await winders.selectOption('5');
  expect(await savedStair(page)).toEqual({ ...stair, stairType: 'winder', winders: 5 });
  expect((await stairIn3D(page)).treads).toHaveLength(15);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await savedStair(page)).toEqual({ ...stair, stairType: 'winder' });
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect((await savedStair(page)).winders).toBe(5);

  // Flip turns it the other way, in the file and in 3D.
  await select();
  await panel.getByRole('button', { name: 'Flip stair' }).click();
  await expect(panel.locator('[data-stair-flip]')).toContainText('Mirrors the stair so it turns the other way.');
  expect(await savedStair(page)).toEqual({ ...stair, stairType: 'winder', winders: 5, flipped: true });
  const flipped = await stairIn3D(page);
  near([flipped.minX, flipped.maxX], [-150, 50]);
  expect(flipped.treads[14].x).toBeLessThan(-100);
  expect(errors).toEqual([]);
});

test('a winder stair opens from a file, survives a reload, and is in every plan export', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const winder = { ...stair, stairType: 'winder', winders: 4, rotation: 30, direction: 'down' };
  const walls = [[0, 0], [700, 0], [700, 800], [0, 800]].map(([x, y], i, all) => ({ id: `w${i}`, start: { x, y },
    end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
  await importPlan(page, { id: 'winder-exports', name: 'Winder exports', activeFloorId: 'ground', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
    floors: [floor('ground', 'Ground Floor', 0, { walls, stairs: [winder] })] } as any);
  expect(await savedStair(page)).toEqual(winder);

  const svg = (await download(page, 'Export as SVG')).toString();
  expect((svg.match(/data-stair=/g) ?? []).length).toBe(1);
  expect(svg).toContain('>DN (winder)</text>');
  expect(svg).toMatch(/A 50 50 0 0 1 /); // the walking line's quarter circle
  expect(svg).not.toMatch(/NaN|Infinity/);
  const dxf = (await download(page, 'Export as DXF')).toString();
  expect(dxf).toContain('DN (winder)');
  expect(dxf).toContain('\nSPLINE\n');
  expect(dxf).not.toMatch(/NaN|Infinity/);
  await page.evaluate(() => { (window as any).__stairs.captions = []; });
  expect((await download(page, 'Export 2D as PNG')).subarray(1, 4).toString()).toBe('PNG');
  expect((await captions(page)).filter(caption => caption.startsWith('export'))).toEqual(['export: DN (winder)']);
  await page.evaluate(() => { (window as any).__stairs.captions = []; });
  expect((await download(page, 'Export as PDF')).subarray(0, 5).toString()).toBe('%PDF-');
  expect((await captions(page)).filter(caption => caption.startsWith('export'))).toContain('export: DN (winder)');

  // Print Layout draws it on the page as well.
  await page.evaluate(() => { (window as any).__stairs.captions = []; });
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Print Layout', exact: true }).click();
  await expect.poll(async () => (await captions(page)).filter(caption => caption.startsWith('export'))).toContain('export: DN (winder)');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await expect.poll(() => savedStair(page)).toEqual(winder);
  expect(errors).toEqual([]);
});
