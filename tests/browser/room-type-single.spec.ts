import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unfoldElementList } from './helpers/element-list';

// Refs #174, point 3: a room has one type. The Type menu stores it, and only renames a room the user has not named.
test('one Room Type menu stores the type, keeps a custom name and undoes in one step', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await page.getByRole('button', { name: 'Select room Kitchen & Dining', exact: true }).click();

  const type = page.getByRole('combobox', { name: 'Room Type', exact: true }), name = page.getByRole('textbox', { name: 'Room Name', exact: true });
  await expect(type).toHaveValue('custom');
  await expect(type.locator('option')).toHaveCount(13);
  await expect(page.getByRole('combobox', { name: 'Room use', exact: true })).toHaveCount(0);
  await expect(type).toHaveAccessibleDescription(/tint and floor pattern/);

  // A name the user wrote stays; the type is stored beside it.
  await type.selectOption('kitchen');
  await expect(type).toHaveValue('kitchen');
  await expect(name).toHaveValue('Kitchen & Dining');
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await undo.click();
  await expect(type).toHaveValue('custom');
  await expect(name).toHaveValue('Kitchen & Dining');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(type).toHaveValue('kitchen');

  // A room named after a type takes the new type's name, in the same undo step.
  await name.fill('Bedroom');
  await expect(type).toHaveValue('kitchen');
  await type.selectOption('entryway');
  await expect(name).toHaveValue('Entryway');
  await undo.click();
  await expect(name).toHaveValue('Bedroom');
  await expect(type).toHaveValue('kitchen');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(name).toHaveValue('Entryway');

  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const saved = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].rooms[0];
  expect(saved).toMatchObject({ name: 'Entryway', details: { roomType: 'entryway' } });

  // Custom clears the stored type; the name alone then tells the type, as before.
  await type.selectOption('custom');
  await expect(name).toHaveValue('Entryway');
  await expect(type).toHaveValue('entryway');
  await name.fill('Front door');
  await expect(type).toHaveValue('custom');
});
