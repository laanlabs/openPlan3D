import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unfoldElementList } from './helpers/element-list';

// Issue #216 was in the store's duplicateWall(), which left the curve point behind (tests/duplicate-curved-wall.test.ts).
// The Duplicate button over a selected wall takes another path, duplicateSelection(), and always kept the curve: this
// spec passed before that fix too. It is here so the button a person clicks keeps doing so.
test('the Duplicate button over a selected curved wall copies it with its curve', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_locale', 'en');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'groups']) floor[key] = [];
  floor.walls = [{ id: 'arc', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, curvePoint: { x: 200, y: 100 }, thickness: 15, height: 250, color: '#eeeeee' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'arc.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  async function walls() {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls;
  }

  // Select the one wall from the Element List: its toolbar appears over the canvas.
  if (!(await page.locator('[data-element-list]').count())) await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);
  await page.locator('[data-element-row="arc"]').click();
  await page.getByTitle('Duplicate', { exact: true }).click();
  const copied = await walls();
  expect(copied).toHaveLength(2);
  expect(copied[0]).toMatchObject({ id: 'arc', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, curvePoint: { x: 200, y: 100 } });
  expect(copied[1]).toMatchObject({ start: { x: 30, y: 30 }, end: { x: 430, y: 30 }, curvePoint: { x: 230, y: 130 } });

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await walls()).toHaveLength(1);
});
