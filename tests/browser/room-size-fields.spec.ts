import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// A rectangular room's Properties show Width and Depth fields, so its size can be typed
// instead of dragged. They follow Settings > Dimensions > Measure walls.

type Corner = [number, number];
const RECTANGLE: Corner[] = [[0, 0], [400, 0], [400, 300], [0, 300]];
const L_SHAPE: Corner[] = [[0, 0], [400, 0], [400, 150], [200, 150], [200, 300], [0, 300]];

async function openRoom(page: Page, corners: Corner[], locale?: string) {
  await page.addInitScript(language => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    if (language) localStorage.setItem('o3d_locale', language);
    // Record the room label's text and where the plan canvas draws it, in page coordinates.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') && String(text).includes('m²)')) {
        const box = this.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        (window as any).__room = { text: String(text), x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  }, locale);
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  floor.walls = corners.map(([x, y], i) => {
    const [x2, y2] = corners[(i + 1) % corners.length];
    return { id: `w${i}`, start: { x, y }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#eeeeee' };
  });
  await page.goto('/editor');
  const names = locale === 'de' ? { export: 'Exportieren', importJson: 'JSON importieren' } : { export: 'Export', importJson: 'Import JSON' };
  await page.getByRole('button', { name: names.export, exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: names.importJson, exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  const room = () => page.evaluate(() => (window as any).__room as { text: string; x: number; y: number } | undefined);
  // The plan draws once where it was imported and is fitted to the canvas a frame later: wait
  // until the label has stopped moving before clicking it.
  let last = '';
  await expect.poll(async () => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const now = JSON.stringify(await room()), settled = now === last && now !== undefined;
    last = now;
    return settled;
  }).toBe(true);
  const label = (await room())!;
  await page.mouse.click(label.x, label.y);

  async function walls(): Promise<Record<string, number[]>> {
    await page.getByRole('button', { name: names.export, exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: locale === 'de' ? 'JSON herunterladen' : 'Download JSON', exact: true }).click();
    const saved = JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
    return Object.fromEntries(saved.walls.map((w: any) => [w.id, [w.start.x, w.start.y, w.end.x, w.end.y]]));
  }
  const areaLabel = async () => (await room())?.text;
  return { walls, areaLabel };
}

async function type(page: Page, name: string, value: string) {
  const field = page.getByRole('textbox', { name, exact: true });
  await field.fill(value);
  await field.press('Enter');
}

test('typing a rectangular room\'s width and depth moves the far walls, in one Undo step each', async ({ page }) => {
  const { walls, areaLabel } = await openRoom(page, RECTANGLE);
  const panel = page.locator('[data-plan-properties]');
  await expect(panel.getByRole('heading', { name: 'Room Properties' })).toBeVisible();
  const size = panel.getByRole('group', { name: 'Room size', exact: true });
  const width = size.getByRole('textbox', { name: 'Width, centerline (cm)', exact: true });
  const depth = size.getByRole('textbox', { name: 'Depth, centerline (cm)', exact: true });
  await expect(width).toHaveValue('400');
  await expect(depth).toHaveValue('300');
  await expect.poll(areaLabel).toBe('Room 1 (12.0 m²)');

  // Width with a unit: the right wall moves, the left wall stays, top and bottom stretch.
  await type(page, 'Width, centerline (cm)', '4.2 m');
  await expect(width).toHaveValue('420');
  await expect(size.getByRole('status')).toHaveText('Room is now 4.2 m × 3 m.');
  expect(await walls()).toEqual({ w0: [0, 0, 420, 0], w1: [420, 0, 420, 300], w2: [420, 300, 0, 300], w3: [0, 300, 0, 0] });
  await expect.poll(areaLabel).toBe('Room 1 (12.6 m²)');

  // Depth in the panel's unit: the bottom wall moves.
  await type(page, 'Depth, centerline (cm)', '310');
  await expect(depth).toHaveValue('310');
  await expect(size.getByRole('status')).toHaveText('Room is now 4.2 m × 3.1 m.');
  expect(await walls()).toEqual({ w0: [0, 0, 420, 0], w1: [420, 0, 420, 310], w2: [420, 310, 0, 310], w3: [0, 310, 0, 0] });
  await expect.poll(areaLabel).toBe('Room 1 (13.0 m²)');

  // Each change is one Undo step, and the room stays selected.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(depth).toHaveValue('300');
  await expect(width).toHaveValue('420');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(width).toHaveValue('400');
  expect(await walls()).toEqual({ w0: [0, 0, 400, 0], w1: [400, 0, 400, 300], w2: [400, 300, 0, 300], w3: [0, 300, 0, 0] });
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(width).toHaveValue('420');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(width).toHaveValue('400');

  // Keeping the bottom right corner fixed moves the left wall instead.
  await size.getByRole('combobox', { name: 'Fixed corner', exact: true }).selectOption({ label: 'Bottom right' });
  await type(page, 'Width, centerline (cm)', '350');
  expect(await walls()).toEqual({ w0: [50, 0, 400, 0], w1: [400, 0, 400, 300], w2: [400, 300, 50, 300], w3: [50, 300, 50, 0] });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(width).toHaveValue('400');
  await size.getByRole('combobox', { name: 'Fixed corner', exact: true }).selectOption({ label: 'Top left' });

  // Impossible and unreadable values change nothing and say why.
  for (const bad of ['0', '-50', 'wide']) {
    await type(page, 'Width, centerline (cm)', bad);
    await expect(size.getByRole('alert')).toHaveText('Enter a size of at least 1 cm.');
    await expect(width).toHaveValue('400');
  }
  await type(page, 'Width, centerline (cm)', '400');
  await expect(size.getByRole('alert')).toHaveCount(0);
  expect(await walls()).toEqual({ w0: [0, 0, 400, 0], w1: [400, 0, 400, 300], w2: [400, 300, 0, 300], w3: [0, 300, 0, 0] });

  // Edge to edge: the fields give and take the clear size between the wall faces.
  await page.getByTitle('Settings', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await dialog.getByRole('button', { name: 'Edge to edge', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const clearWidth = size.getByRole('textbox', { name: 'Width, edge to edge (cm)', exact: true });
  const clearDepth = size.getByRole('textbox', { name: 'Depth, edge to edge (cm)', exact: true });
  await expect(clearWidth).toHaveValue('385');
  await expect(clearDepth).toHaveValue('285');
  await expect(width).toHaveCount(0);
  await expect.poll(areaLabel).toBe('Room 1 (11.0 m²)');
  await type(page, 'Width, edge to edge (cm)', '400');
  await expect(clearWidth).toHaveValue('400');
  await type(page, 'Depth, edge to edge (cm)', '3 m');
  await expect(clearDepth).toHaveValue('300');
  await expect(size.getByRole('status')).toHaveText('Room is now 4 m × 3 m.');
  expect(await walls()).toEqual({ w0: [0, 0, 415, 0], w1: [415, 0, 415, 315], w2: [415, 315, 0, 315], w3: [0, 315, 0, 0] });
  await expect.poll(areaLabel).toBe('Room 1 (12.0 m²)');
});

test('a German session reads a decimal comma', async ({ page }) => {
  const { walls } = await openRoom(page, RECTANGLE, 'de');
  const size = page.locator('[data-plan-properties]').getByRole('group', { name: 'Raumgröße', exact: true });
  const width = size.getByRole('textbox', { name: 'Breite, Achsmaß (cm)', exact: true });
  await expect(width).toHaveValue('400');
  await type(page, 'Breite, Achsmaß (cm)', '4,2 m');
  await expect(width).toHaveValue('420');
  await type(page, 'Tiefe, Achsmaß (cm)', '310,5');
  await expect(size.getByRole('status')).toHaveText('Der Raum misst jetzt 4.2 m × 3.1 m.');
  expect(await walls()).toEqual({ w0: [0, 0, 420, 0], w1: [420, 0, 420, 310.5], w2: [420, 310.5, 0, 310.5], w3: [0, 310.5, 0, 0] });
  // A comma that could also group thousands is refused, not guessed.
  await type(page, 'Breite, Achsmaß (cm)', '1,200');
  await expect(size.getByRole('alert')).toHaveText('Geben Sie ein Maß von mindestens 1 cm ein.');
  await expect(width).toHaveValue('420');
});

test('an L-shaped room shows no size fields', async ({ page }) => {
  await openRoom(page, L_SHAPE);
  const panel = page.locator('[data-plan-properties]');
  await expect(panel.getByRole('heading', { name: 'Room Properties' })).toBeVisible();
  await expect(panel.getByText('Area', { exact: true })).toBeVisible();
  await expect(panel.getByRole('group', { name: 'Room size' })).toHaveCount(0);
  await expect(panel.getByRole('textbox', { name: /Width|Depth/ })).toHaveCount(0);
});
