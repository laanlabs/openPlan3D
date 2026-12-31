import { expect, test } from '@playwright/test';

test('Pro Suite opens in a window large enough to read the tabs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Pro Suite — Renovation, Budget, Solar & IFC', exact: true }).click();
  const panel = page.locator('[data-pro-suite-dialog]');
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  // 1120 px wide at this viewport: much wider than the old 760 px window, while still fitting on screen.
  expect(box.width).toBeGreaterThanOrEqual(1000);
  expect(box.height).toBeGreaterThanOrEqual(560);
  expect(box.width).toBeLessThanOrEqual(1440 - 32);
  expect(box.height).toBeLessThanOrEqual(900 - 32);

  await page.getByRole('button', { name: 'Installations', exact: true }).click();
  await expect(page.getByText('Click an element to place it on the plan (resize linear runs freely).', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/pro-suite-large.png' });
});
