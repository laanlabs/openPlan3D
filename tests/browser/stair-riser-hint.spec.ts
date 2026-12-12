import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { elementRow, unfoldElementList } from './helpers/element-list';

// Issue #183: the stair panel says when a riser is below 14 cm or above 21 cm, and offers a riser count
// near 18 cm that is applied with one click and undone with one Undo.
test.describe.configure({ timeout: 120_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

const floor = (id: string, name: string, level: number, more: object = {}) => ({ id, name, level, elevation: level * 300,
  walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...more });
const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 12, direction: 'up', stairType: 'straight' };

async function open(page: Page, riserCount = 12) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  const plan = { id: 'riser-hint', name: 'Riser hint', activeFloorId: 'ground', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
    floors: [floor('ground', 'Ground Floor', 0, { stairs: [{ ...stair, riserCount }] }), floor('upper', 'Upper Floor', 1)] };
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: 'Riser hint', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  await expect(panel.getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  return panel;
}
async function savedRisers(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].stairs[0].riserCount;
}

test('steep risers are named and the offered count is applied with one click and undone with one Undo', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const panel = await open(page);
  const hint = panel.locator('[data-stair-riser-hint]'), risers = panel.getByLabel('Risers', { exact: true });
  // 3 m in 12 risers is 25 cm a riser.
  await expect(panel.locator('[data-stair-riser-height]')).toHaveText('Riser height: 25 cm (12 risers)');
  await expect(hint).toContainText('Steep steps: a riser is usually 14 cm to 21 cm high.');
  const offer = hint.getByRole('button', { name: 'Use 17 risers (17.6 cm each)', exact: true });
  await offer.focus();
  await page.keyboard.press('Enter');
  await expect(risers).toHaveValue('17');
  await expect(panel.locator('[data-stair-riser-height]')).toHaveText('Riser height: 17.6 cm (17 risers)');
  await expect(hint).toBeEmpty();
  expect(await savedRisers(page)).toBe(17);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(risers).toHaveValue('12');
  await expect(offer).toBeVisible();
  expect(await savedRisers(page)).toBe(12);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(risers).toHaveValue('17');

  // A custom height changes what is usual for this stair: 2 m in 17 risers is under 14 cm.
  await panel.getByLabel('Height (cm)', { exact: true }).fill('200');
  await expect(hint).toContainText('Low steps: a riser is usually 14 cm to 21 cm high.');
  await expect(hint.getByRole('button', { name: 'Use 11 risers (18.2 cm each)', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('low risers are named, in inches when the project is imperial', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_settings', JSON.stringify({ units: 'imperial' })));
  const panel = await open(page, 30);
  const hint = panel.locator('[data-stair-riser-hint]');
  await expect(hint).toContainText('Low steps: a riser is usually 5.5 in to 8.3 in high.');
  await hint.getByRole('button', { name: 'Use 17 risers (6.9 in each)', exact: true }).click();
  await expect(hint).toBeEmpty();
  expect(await savedRisers(page)).toBe(17);
});
