import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #183 on a plot with several buildings (#176): a stair belongs to the building its floor is in. A
// garage stair opens the garage's upper floor and not the house's floor on the same level, even where that
// floor lies over it.
test.describe.configure({ timeout: 240_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // The dash patterns the plan canvas has used since the test last cleared the record.
    const state = ((window as any).__plan = { dashes: [] as string[] });
    const dash = CanvasRenderingContext2D.prototype.setLineDash;
    CanvasRenderingContext2D.prototype.setLineDash = function (pattern: number[]) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') state.dashes.push(pattern.join(','));
      return dash.call(this, pattern);
    };
  });
});

const bar = (page: Page) => page.getByTestId('top-bar');
const building = (page: Page) => bar(page).getByRole('combobox', { name: 'Current building', exact: true });
const floor = (page: Page) => bar(page).getByRole('combobox', { name: 'Current floor', exact: true });
async function show(page: Page, buildingName: string, floorName: string) {
  await building(page).selectOption({ label: buildingName });
  await floor(page).selectOption({ label: floorName });
}

/** The plot example with a stair in the garage, a loft over the garage, and a first floor of the house at
 *  the same height whose slab reaches over the garage (so a wrong cut would show). */
async function plot() {
  const plan = JSON.parse(await readFile('tests/fixtures/plot-two-buildings.openplan.json', 'utf8'));
  const copy = (id: string) => ({ ...structuredClone(plan.floors.find((f: any) => f.id === id)), rooms: [], doors: [], windows: [], furniture: [], stairs: [] });
  plan.floors.find((f: any) => f.id === 'garage-eg').stairs = [{ id: 'garage-stair', position: { x: 1800, y: 800 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight' }];
  const walls = [[400, 400], [2400, 400], [2400, 1200], [400, 1200]].map(([x, y], i, all) => ({ id: `ho-${i}`, start: { x, y },
    end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
  plan.floors.push({ ...copy('house-eg'), id: 'house-og', name: 'First Floor', level: 1, elevation: 250, walls });
  plan.floors.push({ ...copy('garage-eg'), id: 'garage-og', name: 'Loft', level: 1, elevation: 250,
    walls: copy('garage-eg').walls.map((w: any) => ({ ...w, id: `go-${w.id}` })) });
  return plan;
}

async function importPlan(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(bar(page).getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
async function dashes(page: Page) {
  await page.evaluate(() => { (window as any).__plan.dashes = []; });
  const box = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width - 40, box.y + 80);
  await page.mouse.move(box.x + box.width - 60, box.y + 90);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return page.evaluate(() => (window as any).__plan.dashes as string[]);
}
type Scene = { meshes: { material: string; vertices: number[][]; faces: number[][] }[] };
async function scene(page: Page): Promise<Scene> {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
/** Whether a floor mesh has a face over plan point (x, z), in metres, near the active floor's surface. */
function floorAt(scene: Scene, x: number, z: number) {
  const side = (a: number[], b: number[]) => (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
  return scene.meshes.filter(mesh => mesh.material === 'floor').some(mesh => mesh.faces.some(face => {
    const [a, b, c] = face.map(i => mesh.vertices[i]);
    if (![a, b, c].every(v => v[1] >= -0.3 && v[1] <= 0.05)) return false;
    const s = [side(a, b), side(b, c), side(c, a)];
    return s.every(v => v >= 0) || s.every(v => v <= 0);
  }));
}

test('a garage stair opens the garage\'s upper floor only, on the plan and in 3D', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await importPlan(page, await plot());
  const facts = page.getByTestId('plan-facts');

  // The loft over the garage: 6 m by 6 m less the stair's 3 m², with the void drawn.
  await show(page, 'Garage', 'Loft');
  await expect(facts).toContainText('33.0 m²');
  expect(await dashes(page)).toContain('6,4');

  // The house's first floor lies over the same spot at the same height: whole, 20 m by 8 m, no void.
  await show(page, 'House', 'First Floor');
  await expect(facts).toContainText('160.0 m²');
  expect(await dashes(page)).not.toContain('6,4');

  // The floor the stair stands on keeps its whole area.
  await show(page, 'Garage', 'Garage');
  await expect(facts).toContainText('36.0 m²');

  // 3D, each floor alone: a hole over the stair in the loft, floor there in the house.
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  await show(page, 'Garage', 'Loft');
  await expect.poll(async () => { const s = await scene(page); return [floorAt(s, 18, 8), floorAt(s, 21, 8)]; }).toEqual([false, true]);
  await show(page, 'House', 'First Floor');
  await expect.poll(async () => { const s = await scene(page); return [floorAt(s, 18, 8), floorAt(s, 8, 8)]; }).toEqual([true, true]);
  expect(errors).toEqual([]);
});

test('Export 3D as PNG works with a winder stair and its opening in the floor above', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const plan = JSON.parse(await readFile('tests/fixtures/stairs-two-floors.openplan.json', 'utf8'));
  Object.assign(plan.floors[0].stairs[0], { stairType: 'winder', winders: 4, position: { x: 80, y: 120 } });
  plan.activeFloorId = 'f1';
  await importPlan(page, plan);
  await expect(page.getByTestId('plan-facts')).toContainText('17.0 m²');
  for (const stacked of [false, true]) {
    await page.getByRole('button', { name: '3D', exact: true }).click();
    await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
    if (stacked) await page.getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
    await bar(page).getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export 3D as PNG', exact: true }).click();
    const png = await readFile((await (await pending).path())!);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.length).toBeGreaterThan(5000);
    await page.getByRole('button', { name: '2D', exact: true }).click();
    await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  }
  expect(errors).toEqual([]);
});
