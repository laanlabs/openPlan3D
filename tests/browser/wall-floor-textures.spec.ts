import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { elementRow, roomRow, unfoldElementList } from './helpers/element-list';

async function exportPlan(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

test('the new wall and floor photo textures are offered by the pickers and saved', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'textures.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);

  await elementRow(page, 'walls', 0).click();
  const panel = page.locator('[data-plan-properties]');
  // Texture choices carry their visible label; plain colour swatches only have the same name as a title.
  await panel.getByRole('button', { name: 'White Brick', exact: true }).filter({ hasText: 'White Brick' }).click();
  await page.screenshot({ path: 'test-results/textures-wall.png' });
  await roomRow(page, /Kitchen/).click();
  const herringbone = panel.getByRole('button', { name: 'Herringbone Oak', exact: true });
  await herringbone.click();
  await expect(herringbone).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'test-results/textures-floor.png' });

  const floor = (await exportPlan(page)).floors[0];
  expect(floor.walls[0]).toMatchObject({ interiorTexture: 'white-brick', interiorColor: '#e8e4dc' });
  expect(floor.rooms[0].floorTexture).toBe('herringbone-oak');
  expect(errors).toEqual([]);
});
