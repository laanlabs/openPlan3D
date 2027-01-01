import { expect, test } from '@playwright/test';

test('the editor exposes the OpenPlan3D Pro icon and web manifest', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="icon"][href$="favicon.ico"]')).toHaveCount(1);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);

  for (const path of ['/favicon.ico', '/favicon-32x32.png', '/favicon-16x16.png', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/site.webmanifest']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
  }
  const manifest = await (await request.get('/site.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'OpenPlan3D Pro', display: 'standalone' });
  expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual(['icon-192.png', 'icon-512.png']);
});
