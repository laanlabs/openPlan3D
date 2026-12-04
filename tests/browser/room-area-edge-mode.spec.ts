import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #166: with Settings > Dimensions > Measure walls > Edge to edge the walls
// and room dimensions gave the clear size, but the room's area was still measured
// between the wall centre lines.
test('a room\'s area follows Measure walls', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && String(text).includes('m²')) (window as any).__roomLabel = String(text);
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  // 15 cm walls around a clear 2 m x 2 m floor, as in the report.
  const corners = [{ x: 0, y: 0 }, { x: 215, y: 0 }, { x: 215, y: 215 }, { x: 0, y: 215 }];
  floor.walls = corners.map((start, i) => ({ id: `w${i}`, start, end: corners[(i + 1) % 4], thickness: 15, height: 250, color: '#eeeeee' }));

  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  const label = () => page.evaluate(() => (window as any).__roomLabel);
  await expect.poll(label).toBe('Room 1 (4.6 m²)');
  await page.getByTitle('Settings', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await dialog.getByRole('button', { name: 'Edge to edge', exact: true }).click();
  await expect.poll(label).toBe('Room 1 (4.0 m²)');
  // The total under the plan agrees with the label.
  await expect(page.getByText('4.0 m²', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Centerline', exact: true }).click();
  await expect.poll(label).toBe('Room 1 (4.6 m²)');
  await expect(page.getByText('4.6 m²', { exact: true })).toBeVisible();
});
