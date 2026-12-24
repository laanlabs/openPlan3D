import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';

test('the raw RoomPlan dialog offers light straightening with squaring off', async ({ page }) => {
  await page.goto('/editor');
  await expect(page.getByRole('application')).toContainText('0 walls');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import RoomPlan iOS LiDAR scan/ }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/soft-angles/soft-corners-100-120-135.json'));
  const dialog = page.getByRole('dialog', { name: 'Import RoomPlan', exact: true });
  await expect(dialog.getByRole('checkbox', { name: /Straighten walls/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /Enforce orthogonal/ })).not.toBeChecked();
  await expect(dialog.getByRole('spinbutton')).toHaveValue('15');
  await dialog.getByRole('radio', { name: /Add to this plan/ }).check();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('application')).toContainText('5 walls');
});
