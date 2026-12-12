import { expect, test, type Page } from '@playwright/test';
import { escapeRegExp } from '../fixtures/escape-regexp';
import { readFile } from 'node:fs/promises';

// The five house templates open as homes with the rooms their descriptions promise (issue #172).
// The layout rules themselves (clear openings, reachable rooms, no doubled walls) are checked on
// the template data in tests/house-template-layout.test.ts; this spec checks what the editor shows.

/** Room areas as the plan canvas labels them, smallest first, and the element counts of the saved plan. */
const templates = [
  { name: 'Studio Apartment', slug: 'studio-apartment', areas: ['1.8', '4.0', '24.2'], walls: 8, doors: 3, windows: 2 },
  { name: '1-Bedroom Apartment', slug: '1-bedroom-apartment', areas: ['5.0', '12.3', '34.8'], walls: 9, doors: 3, windows: 4 },
  { name: '2-Bedroom House', slug: '2-bedroom-house', areas: ['7.5', '8.1', '20.0', '21.9', '22.5'], walls: 9, doors: 5, windows: 6 },
  { name: 'Open Concept Home', slug: 'open-concept-home', areas: ['4.0', '6.0', '12.0', '12.0', '68.0'], walls: 11, doors: 5, windows: 7 },
  { name: 'L-Shaped House', slug: 'l-shaped-house', areas: ['5.0', '5.0', '14.0', '14.0', '17.5', '21.0', '37.5'], walls: 15, doors: 8, windows: 9 },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // Past the first-visit welcome: templates are chosen from the library's Templates button.
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Room labels as the plan canvas draws them: "Room 1 (12.0 m²)".
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (canvas: HTMLCanvasElement) => canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    (window as any).__roomAreas = [];
    CanvasRenderingContext2D.prototype.clearRect = function(...args) {
      if (plan(this.canvas)) (window as any).__roomAreas = [];
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      const area = plan(this.canvas) ? /^Room \d+ \(([\d.]+) m²\)$/.exec(text) : null;
      if (area) (window as any).__roomAreas.push(area[1]);
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
});

const roomAreas = (page: Page) => page.evaluate(() => [...(window as any).__roomAreas as string[]].sort((a, b) => Number(a) - Number(b)));
const settled = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

async function openTemplate(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(escapeRegExp(name)) }).click();
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText(name);
  await expect(page.locator('canvas[aria-label="Floor plan editor canvas"]')).toBeVisible();
}

async function downloadedProject(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  await page.keyboard.press('Escape');
  return project;
}

for (const template of templates) {
  test(`${template.name} opens with its rooms and survives undo, save and reload`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await openTemplate(page, template.name);
    await expect.poll(() => roomAreas(page)).toEqual(template.areas);

    const floor = (await downloadedProject(page)).floors[0];
    expect([floor.walls.length, floor.doors.length, floor.windows.length]).toEqual([template.walls, template.doors, template.windows]);
    // Every door and window sits on a wall of the plan, inside its length.
    const wallIds = new Set(floor.walls.map((wall: any) => wall.id));
    for (const opening of [...floor.doors, ...floor.windows]) {
      expect(wallIds.has(opening.wallId)).toBe(true);
      expect(opening.position).toBeGreaterThan(0); expect(opening.position).toBeLessThan(1);
    }

    // Clearing the plan and undoing it brings the same rooms back.
    await page.locator('canvas[aria-label="Floor plan editor canvas"]').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await expect.poll(() => roomAreas(page)).toEqual([]);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect.poll(() => roomAreas(page)).toEqual(template.areas);

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/^Saved/).first()).toBeVisible();
    await page.reload();
    await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText(template.name);
    await expect.poll(() => roomAreas(page)).toEqual(template.areas);

    // The 3D view builds the same plan without an error.
    await page.getByRole('button', { name: '3D', exact: true }).click();
    await expect(page.locator('canvas').first()).toBeVisible();
    await settled(page);
    expect(errors).toEqual([]);
  });
}

// Pictures for a person to judge: TEMPLATE_SHOTS=<folder> TEMPLATE_SHOTS_SUFFIX=before|after.
test('pictures of every template in 2D and 3D, light and dark', async ({ page }) => {
  const folder = process.env.TEMPLATE_SHOTS, suffix = process.env.TEMPLATE_SHOTS_SUFFIX ?? 'after';
  test.skip(!folder, 'set TEMPLATE_SHOTS to a folder to save the pictures');
  test.setTimeout(240_000);
  for (const template of templates) {
    await page.emulateMedia({ colorScheme: 'light' });
    await openTemplate(page, template.name);
    await expect.poll(async () => (await roomAreas(page)).length).toBeGreaterThan(2);
    await settled(page); await page.waitForTimeout(500);
    await page.screenshot({ path: `${folder}/${template.slug}-${suffix}.png` });
    await page.emulateMedia({ colorScheme: 'dark' });
    await settled(page); await page.waitForTimeout(300);
    await page.screenshot({ path: `${folder}/${template.slug}-${suffix}-dark.png` });
    await page.getByRole('button', { name: '3D', exact: true }).click();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${folder}/${template.slug}-${suffix}-3d-dark.png` });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${folder}/${template.slug}-${suffix}-3d.png` });
  }
});
