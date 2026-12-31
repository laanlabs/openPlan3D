import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';

// Gemini's Free Tier refuses the Pro image model with HTTP 429 RESOURCE_EXHAUSTED (limit 0).
// The panel must say so in one short sentence, with the code visible and the provider's long
// response only behind "Show technical details".
test('a Gemini quota refusal is a short message with a code, not the provider payload', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    localStorage.setItem('o3d_gemini_key', 'test-gemini-key');
  });
  const freeTier = JSON.stringify({
    error: {
      code: 429,
      status: 'RESOURCE_EXHAUSTED',
      message: 'Quota exceeded for gemini-3-pro-image, limit: 0, FreeTier',
      details: [{ retryDelay: '49770s' }],
    },
  });
  const requests: string[] = [];
  await page.route('https://generativelanguage.googleapis.com/**', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type',
      } });
      return;
    }
    requests.push(route.request().url());
    await route.fulfill({ status: 429, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: freeTier });
  });

  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/connected-dimensions.openplan.json'));
  await expect(page.getByRole('application')).toContainText('1 room');

  await page.getByRole('button', { name: '3D', exact: true }).click();
  const viewer = page.getByRole('region', { name: '3D floor plan viewer' });
  const canvas = viewer.locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Place Interior Camera', exact: true }).click();
  const bounds = await canvas.boundingBox();
  await canvas.click({ position: { x: bounds!.width * 0.45, y: bounds!.height * 0.5 } });
  await page.getByRole('button', { name: '✨ AI Render', exact: true }).click();
  await page.locator('select:has(option[value="gemini-3-pro-image-preview"])').selectOption('gemini-3-pro-image-preview');
  await page.getByRole('button', { name: '✨ Generate Photorealistic Render', exact: true }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('HTTP 429');
  await expect(alert).toContainText('Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either.');
  // The provider's payload is not part of the message; it waits behind the disclosure.
  await expect(alert.locator('details')).not.toHaveAttribute('open', '');
  await expect(alert.locator('pre')).toBeHidden();
  await page.screenshot({ path: 'test-results/gemini-quota-error.png' });
  expect(requests[0]).toContain('/gemini-3-pro-image-preview:generateContent');
  expect(requests[1]).toContain('/gemini-2.5-flash-image:generateContent');
  await alert.getByText('Show technical details', { exact: true }).click();
  await expect(alert.locator('pre')).toBeVisible();
  await expect(alert).toContainText('Google status: RESOURCE_EXHAUSTED');
  await expect(alert).toContainText('Quota exceeded for gemini-3-pro-image, limit: 0, FreeTier');
  expect(errors).toEqual([]);
});

test('the presentation dialog shows the same short Gemini refusal', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    localStorage.setItem('o3d_gemini_key', 'test-gemini-key');
  });
  const freeTier = JSON.stringify({
    error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for gemini-3-pro-image, limit: 0, FreeTier', details: [{ retryDelay: '49770s' }] },
  });
  const requests: string[] = [];
  await page.route('https://generativelanguage.googleapis.com/**', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type',
      } });
      return;
    }
    requests.push(route.request().url());
    await route.fulfill({ status: 429, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: freeTier });
  });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/connected-dimensions.openplan.json'));
  await expect(page.getByRole('application')).toContainText('1 room');
  await page.getByRole('button', { name: 'Presentation & Render 2D', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('select:has(option[value="gemini-3-pro-image-preview"])').selectOption('gemini-3-pro-image-preview');
  await dialog.getByRole('button', { name: 'Generate AI render', exact: true }).click();
  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText('HTTP 429');
  await expect(alert).toContainText('Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either.');
  await expect(alert.locator('pre')).toBeHidden();
  await alert.getByText('Show technical details', { exact: true }).click();
  await expect(alert).toContainText('Google status: RESOURCE_EXHAUSTED');
  expect(requests).toHaveLength(2);
});
