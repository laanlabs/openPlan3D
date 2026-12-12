import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { elementRow, unfoldElementList } from './helpers/element-list';

// Issue #183: a stair that reaches the next floor opens that floor's slab and the ceiling below, the opening
// is drawn as a void on the upper floor and comes off the room's area, and a switch on the stair closes it.
test.describe.configure({ timeout: 240_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // What the plan canvas has drawn since the test last cleared the record: captions and dash patterns.
    const editor = (ctx: CanvasRenderingContext2D) => ctx.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    const state = ((window as any).__plan = { labels: [] as string[], dashes: [] as string[] });
    const fill = CanvasRenderingContext2D.prototype.fillText, dash = CanvasRenderingContext2D.prototype.setLineDash;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, ...rest: [number, number]) {
      if (editor(this)) state.labels.push(text);
      return fill.call(this, text, ...rest);
    };
    CanvasRenderingContext2D.prototype.setLineDash = function (pattern: number[]) {
      if (editor(this)) state.dashes.push(pattern.join(','));
      return dash.call(this, pattern);
    };
  });
});

const example = async () => JSON.parse(await readFile('tests/fixtures/stairs-two-floors.openplan.json', 'utf8'));

async function importPlan(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
async function download(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
const showFloor = (page: Page, name: string) => page.getByRole('combobox', { name: 'Current floor', exact: true }).selectOption({ label: name });

/** What the plan draws from now on, after a redraw. */
async function drawn(page: Page) {
  await page.evaluate(() => { const plan = (window as any).__plan; plan.labels = []; plan.dashes = []; });
  const box = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width - 40, box.y + 80);
  await page.mouse.move(box.x + box.width - 60, box.y + 90);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return page.evaluate(() => (window as any).__plan as { labels: string[]; dashes: string[] });
}

type Scene = { meshes: { material: string; vertices: number[][]; faces: number[][] }[] };
async function scene(page: Page): Promise<Scene> {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
/** Whether a floor mesh has an upward face over plan point (x, z), in metres, between two heights. */
function floorAt(scene: Scene, x: number, z: number, low: number, high: number) {
  const side = (a: number[], b: number[]) => (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
  return scene.meshes.filter(mesh => mesh.material === 'floor').some(mesh => mesh.faces.some(face => {
    const [a, b, c] = face.map(i => mesh.vertices[i]);
    if (![a, b, c].every(v => v[1] >= low && v[1] <= high)) return false;
    const s = [side(a, b), side(b, c), side(c, a)];
    return s.every(v => v >= 0) || s.every(v => v <= 0);
  }));
}
/** Height range of the stair parts inside the example's stair footprint (x 0.2 to 1.2 m, z 0.5 to 3.5 m). */
function stairSpan(scene: Scene) {
  const ys = scene.meshes.filter(mesh => mesh.material === 'proxy' && mesh.vertices.every(([x, , z]) => x > 0.19 && x < 1.21 && z > 0.48 && z < 3.52))
    .flatMap(mesh => mesh.vertices.map(v => v[1]));
  return ys.length ? [Math.min(...ys), Math.max(...ys)].map(v => Math.round(v * 100) / 100) : null;
}
async function open3D(page: Page) {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
}
async function open2D(page: Page) {
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
}

test('the example\'s stair opens the floor above in 3D, and the switch closes it again', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await importPlan(page, await example());

  // Ground floor alone: the stair climbs the 3 m to the first floor, on a whole floor.
  await open3D(page);
  const ground = await scene(page);
  expect(stairSpan(ground)).toEqual([0, 3]);
  expect(floorAt(ground, 0.7, 2, -0.3, 0.05)).toBe(true);

  // First floor alone: no floor over the stair, floor everywhere else, and the stair below shows in the opening.
  await page.getByRole('combobox').first().selectOption({ label: 'First Floor' });
  await expect.poll(async () => stairSpan(await scene(page))).toEqual([-3, 0]);
  const first = await scene(page);
  expect(floorAt(first, 0.7, 2, -0.3, 0.05)).toBe(false);
  for (const [x, z] of [[3, 2], [0.15, 2], [1.25, 2], [0.7, 0.45], [0.7, 3.55]]) expect(floorAt(first, x, z, -0.3, 0.05), `floor at ${x}, ${z}`).toBe(true);
  await testInfo.attach('first-floor-opening', { body: await page.screenshot(), contentType: 'image/png' });

  // Stacked: the first floor's slab, 3 m up, is open over the stair; the ground floor under it is not.
  await page.getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
  await expect.poll(async () => floorAt(await scene(page), 3, 2, 2.7, 3.05)).toBe(true);
  const stacked = await scene(page);
  expect(floorAt(stacked, 0.7, 2, 2.7, 3.05)).toBe(false);
  expect(floorAt(stacked, 0.7, 2, -0.3, 0.05)).toBe(true);
  await testInfo.attach('stacked-opening', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Active Floor Only', exact: true }).click();

  // Switch the opening off on the stair: the first floor is whole again. One undo step brings the opening back.
  await open2D(page);
  await showFloor(page, 'Ground Floor');
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  const opening = panel.getByLabel('Opening in the floor', { exact: true });
  await expect(opening).toBeChecked();
  await expect(panel.locator('#stair-opening-help')).toHaveText('The floor this stair reaches is cut open over it.');
  await opening.uncheck();
  await expect(panel.locator('#stair-opening-help')).toHaveText('The floor stays closed, as over a loft ladder under a hatch.');
  expect((await download(page)).floors[0].stairs[0].closedAbove).toBe(true);
  await open3D(page);
  await page.getByRole('combobox').first().selectOption({ label: 'First Floor' });
  await expect.poll(async () => floorAt(await scene(page), 0.7, 2, -0.3, 0.05)).toBe(true);
  expect(stairSpan(await scene(page))).toBeNull();
  await open2D(page);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await download(page)).floors[0].stairs[0]).not.toHaveProperty('closedAbove');
  await open3D(page);
  await page.getByRole('combobox').first().selectOption({ label: 'First Floor' });
  await expect.poll(async () => floorAt(await scene(page), 0.7, 2, -0.3, 0.05)).toBe(false);
  expect(stairSpan(await scene(page))).toEqual([-3, 0]);
  expect(errors).toEqual([]);
});

test('the upper floor\'s plan shows the void, takes it off the room area, and keeps the switch after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await importPlan(page, await example());
  const facts = page.getByTestId('plan-facts');

  // Ground floor: 5 m by 4 m, nothing taken off.
  await expect(facts).toContainText('20.0 m²');
  expect((await drawn(page)).dashes).not.toContain('6,4');

  // First floor: the stair below shows through a dashed void, and its 3 m² are not floor.
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('17.0 m²');
  const upper = await drawn(page);
  expect(upper.dashes).toContain('6,4');
  // Once a frame: in the void. The dim underlay of the floor below leaves out a stair that shows in its void.
  const perFrame = (labels: string[], text: string) => labels.filter(label => label === text).length / labels.filter(label => label.startsWith('Room 1 (')).length;
  expect(perFrame(upper.labels, 'UP')).toBe(1);
  expect(upper.labels.some(label => label.endsWith('(17.0 m²)'))).toBe(true);
  await page.getByRole('button', { name: 'Area Summary', exact: true }).click();
  const summary = page.getByRole('dialog', { name: 'Area Summary', exact: true });
  await expect(summary).toContainText('17.0 m²');
  await expect(summary).not.toContainText('20.0 m²');
  await page.keyboard.press('Escape');
  await expect(summary).toHaveCount(0);

  // Closed on the stair: no void, the whole room counts. It stays closed after saving and reloading.
  await showFloor(page, 'Ground Floor');
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  await panel.getByLabel('Opening in the floor', { exact: true }).uncheck();
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('20.0 m²');
  const closed = await drawn(page);
  expect(closed.dashes).not.toContain('6,4');
  expect(perFrame(closed.labels, 'UP')).toBe(1); // in the underlay only
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  await expect.poll(async () => (await download(page)).floors[0].stairs[0].closedAbove).toBe(true);
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('20.0 m²');

  // A Down stair on the first floor: it opens its own floor, and the ground floor shows it as an Up stair.
  const plan = await example();
  plan.floors[1].stairs = [{ ...plan.floors[0].stairs[0], id: 'down', direction: 'down', position: { x: 400, y: 200 } }];
  plan.name = 'Down stair'; plan.id = 'down-stair';
  await importPlan(page, plan);
  await expect(facts).toContainText('20.0 m²');
  expect(perFrame((await drawn(page)).labels, 'UP')).toBe(2); // its own stair, and the one arriving from above
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('14.0 m²'); // both stairs' openings
  const both = await drawn(page);
  expect(both.labels).toContain('DN');
  expect(both.labels).toContain('UP');
  expect(errors).toEqual([]);
});

test('a short run with automatic height opens nothing, and the panel says why', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const plan = await example();
  plan.floors[0].stairs[0].riserCount = 3; // three steps: a metre each to the floor above
  await importPlan(page, plan);
  const facts = page.getByTestId('plan-facts');
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('20.0 m²');
  expect((await drawn(page)).dashes).not.toContain('6,4');

  await showFloor(page, 'Ground Floor');
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  await expect(panel.getByLabel('Opening in the floor', { exact: true })).toBeChecked();
  await expect(panel.locator('#stair-opening-help')).toHaveText('Nothing is cut: with 3 risers of 100 cm this is not a stair to the next floor. Add risers, or set its height.');
  // With the risers of a real stair it opens the floor.
  const risers = panel.getByLabel('Risers', { exact: true });
  await risers.fill('16'); await risers.press('Tab');
  await expect(panel.locator('#stair-opening-help')).toHaveText('The floor this stair reaches is cut open over it.');
  await showFloor(page, 'First Floor');
  await expect(facts).toContainText('17.0 m²');
  expect((await drawn(page)).dashes).toContain('6,4');
  expect(errors).toEqual([]);
});
