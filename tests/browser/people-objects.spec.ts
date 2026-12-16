import { expect, test } from '@playwright/test';

// Refs #190: people are a category of their own in the Objects panel, each with a preview picture.
for (const [locale, heading, man] of [['en', 'People', 'Man'], ['de', 'Personen', 'Mann']] as const) {
  test(`${locale}: the Objects panel lists people, each with a preview picture`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(language => {
      localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
      localStorage.setItem('o3d_locale', language);
    }, locale);
    await page.goto('/editor');
    await page.getByRole('button', { name: locale === 'de' ? 'Objekte' : 'Objects', exact: true }).click();
    await page.getByRole('button', { name: heading, exact: true }).click();
    const tiles = page.locator('button', { has: page.locator('img') }).filter({ hasText: /\d+×\d+\s*cm/ });
    await expect(tiles).toHaveCount(7);
    const tile = tiles.filter({ hasText: new RegExp(`^\\s*${man}\\s*52×30`) });
    await expect(tile.locator('img')).toHaveAttribute('src', /^data:image\/png/);
    // The preview is a drawn body, not an empty picture.
    const painted = await tile.locator('img').evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0; for (let index = 3; index < data.length; index += 4) if (data[index] > 0) count++;
      return count;
    });
    expect(painted).toBeGreaterThan(300);
  });
}
