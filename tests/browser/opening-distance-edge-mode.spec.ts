import { expect, test, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { readFile } from 'node:fs/promises';

// Door and window distances as a tape measure reads them. With Settings > Dimensions > Measure
// walls > Edge to edge, "Distance from A/B" and the blue labels on the plan still went from the
// opening's centre to the wall's end points, and a partition meeting the wall in a T was not seen.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness: number) =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' });

async function measureWalls(page: Page, mode: 'Centerline' | 'Edge to edge') {
  await page.getByTitle('Settings', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await dialog.getByRole('button', { name: mode, exact: true }).click();
  await page.getByRole('button', { name: 'Close settings', exact: true }).click();
}
async function exportedFloor(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}

test('door and window distances are clear distances in Edge to edge mode', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record the white-on-blue distance labels of each drawing of the plan canvas.
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (context: CanvasRenderingContext2D) => context.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (plan(this) && x === 0 && y === 0) (window as any).__pills = [];
      return clear.call(this, x, y, w, h);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (plan(this) && this.fillStyle === '#ffffff' && /^[\d.]+px sans-serif$/.test(this.font)) ((window as any).__pills ??= []).push(String(text));
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['rooms', 'furniture', 'stairs', 'columns', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  // A 5 m wall that runs on past a room: a 30 cm wall at its start (A) and a 10 cm partition meeting
  // it in a T at 3.08 m leave 2.88 m clear between their faces.
  floor.walls = [wall('host', 0, 0, 500, 0, 15), wall('left', 0, 300, 0, 0, 30), wall('partition', 308, 0, 308, 300, 10),
    wall('right', 500, 0, 500, 300, 15), wall('bottom', 500, 300, 0, 300, 15)];
  floor.doors = [{ id: 'door', wallId: 'host', position: 188 / 500, width: 92, height: 210, type: 'single', swingDirection: 'left', opensInward: true }];
  floor.windows = [{ id: 'window', wallId: 'host', position: 400 / 500, width: 100, height: 120, sillHeight: 90, type: 'standard' }];

  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'door.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  const field = (name: string) => page.getByRole('spinbutton', { name, exact: true });
  const pills = () => page.evaluate(() => [...((window as any).__pills ?? [])].sort());
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'doors', 0).click();

  // Centerline: from the door's centre to the wall's end points, as before.
  await expect(field('Distance from A (cm)')).toHaveValue('188');
  await expect(field('Distance from B (cm)')).toHaveValue('312');
  await expect.poll(pills).toEqual(['1.88 m', '3.12 m']);

  // Edge to edge: from the door's edges to the wall faces, the partition included.
  await measureWalls(page, 'Edge to edge');
  const fromA = field('Distance from A, edge to edge (cm)'), fromB = field('Distance from B, edge to edge (cm)');
  await expect(fromA).toHaveValue('127');
  await expect(fromB).toHaveValue('69');
  await expect(field('Distance from A (cm)')).toHaveCount(0);
  await expect(page.getByText('From the edge of the door or window to the face of the nearest wall', { exact: false })).toBeVisible();
  await expect.poll(pills).toEqual(['1.27 m', '69 cm']);

  // Typing 1.00 m puts the door's edge 1.00 m from the wall face; the other side and the plan follow.
  await fromA.fill('100');
  await fromA.press('Tab');
  await expect(fromA).toHaveValue('100');
  await expect(fromB).toHaveValue('96');
  await expect.poll(pills).toEqual(['1 m', '96 cm']);
  expect((await exportedFloor(page)).doors[0].position).toBeCloseTo(161 / 500, 9);

  // More than fits between the two walls is not taken.
  await fromB.fill('500');
  await fromB.press('Tab');
  await expect(fromB).toHaveValue('96');

  // One undo step, and redo.
  await undo.click();
  await expect(fromA).toHaveValue('127');
  await expect(fromB).toHaveValue('69');
  await expect.poll(pills).toEqual(['1.27 m', '69 cm']);
  expect((await exportedFloor(page)).doors[0].position).toBeCloseTo(188 / 500, 9);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(fromA).toHaveValue('100');

  // From the other side: 50 cm clear of the partition's face.
  await fromB.fill('50');
  await fromB.press('Tab');
  await expect(fromA).toHaveValue('146');
  await expect.poll(pills).toEqual(['1.46 m', '50 cm']);
  await undo.click();
  await expect(fromA).toHaveValue('100');

  // A window beyond the partition measures back to the partition's other face.
  await elementRow(page, 'windows', 0).click();
  await expect(fromA).toHaveValue('37');
  await expect(fromB).toHaveValue('42.5');
  await expect.poll(pills).toEqual(['37 cm', '43 cm']);

  // Centerline shows the old numbers for the moved door.
  await elementRow(page, 'doors', 0).click();
  await measureWalls(page, 'Centerline');
  await expect(field('Distance from A (cm)')).toHaveValue('161');
  await expect(field('Distance from B (cm)')).toHaveValue('339');
  await expect(fromA).toHaveCount(0);
  await expect.poll(pills).toEqual(['1.61 m', '3.39 m']);
  expect(errors).toEqual([]);
});
