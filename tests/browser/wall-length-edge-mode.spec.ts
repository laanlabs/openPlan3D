import { expect, test, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { readFile } from 'node:fs/promises';

// Issue #121: with Settings > Dimensions > Measure walls > Edge to edge, a wall's dimension line
// showed its clear span while the Length field, the readout while drawing and a typed length still
// meant the centreline, so one wall showed two numbers and a taped measurement could not be typed.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // The texts in the plan canvas's latest frame, by font: wall dimension lines use a plain
    // sans-serif font, the readout on a wall being drawn a bold 11px one.
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') (window as any).__texts = [];
      return clear.call(this, x, y, w, h);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') ((window as any).__texts ??= []).push({ text: String(text), font: this.font });
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
});

function drawnTexts(page: Page, kind: 'dimension' | 'readout') {
  return page.evaluate(kind => {
    const texts = ((window as any).__texts ?? []) as { text: string; font: string }[];
    return [...new Set(texts.filter(t => kind === 'readout' ? t.font.startsWith('bold 11px') : /^[\d.]+px sans-serif$/.test(t.font)).map(t => t.text))];
  }, kind);
}

async function exportedWalls(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].walls as { start: { x: number; y: number }; end: { x: number; y: number } }[];
}
const centreline = (wall: { start: { x: number; y: number }; end: { x: number; y: number } }) => Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);

async function measureWalls(page: Page, mode: 'Edge to edge' | 'Centerline') {
  await page.getByTitle('Settings', { exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await dialog.getByRole('button', { name: mode, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

test('the Length field shows and sets the clear span in Edge to edge mode', async ({ page }) => {
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  for (const key of ['doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'textAnnotations', 'measurements', 'annotations']) floor[key] = [];
  const corners = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  floor.walls = corners.map((start, i) => ({ id: `w${i}`, start, end: corners[(i + 1) % 4], thickness: 15, height: 250, color: '#eeeeee' }));

  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'room.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'walls', 0).click();

  // Centreline, the default: nothing changes.
  const centre = page.getByRole('textbox', { name: 'Length (cm)', exact: true });
  const edge = page.getByRole('textbox', { name: 'Length, edge to edge (cm)', exact: true });
  await expect(centre).toHaveValue('400');
  await expect(edge).toHaveCount(0);
  await expect.poll(() => drawnTexts(page, 'dimension')).toEqual(expect.arrayContaining(['4 m', '3 m']));

  // Edge to edge: the field shows the number on the wall's dimension line, and says which length it is.
  await measureWalls(page, 'Edge to edge');
  await expect(edge).toHaveValue('385');
  await expect(centre).toHaveCount(0);
  await expect(page.getByText('The clear span between the faces of the walls this wall meets', { exact: false })).toBeVisible();
  await expect.poll(() => drawnTexts(page, 'dimension')).toEqual(expect.arrayContaining(['3.85 m', '2.85 m']));
  expect(await drawnTexts(page, 'dimension')).not.toContain('4 m');

  // Typing a taped measurement makes it the clear span: the centreline grows by the two half walls.
  await edge.fill('4 m'); await edge.press('Enter');
  await expect(edge).toHaveValue('400');
  await expect.poll(() => drawnTexts(page, 'dimension')).toEqual(expect.arrayContaining(['4 m', '2.85 m']));
  let walls = await exportedWalls(page);
  expect(walls[0].start).toEqual({ x: 0, y: 0 });
  expect(walls[0].end.x).toBeCloseTo(415, 6);
  expect(walls[0].end.y).toBe(0);
  expect(walls[1].start).toEqual(walls[0].end); // the joined corner followed
  const resized = walls[0].end;

  // Leaving the unchanged value alone does not move anything.
  await edge.focus(); await edge.press('Enter');
  expect((await exportedWalls(page))[0].end).toEqual(resized);

  // The elevation of the wall states the same length.
  await page.getByRole('button', { name: 'Elevation', exact: true }).last().click();
  await expect(page.getByLabel('Wall elevation editor canvas', { exact: true })).toBeVisible();
  await expect(page.getByText('4 m × 2.5 m', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  // One Undo step, and the centreline field is back to the centreline length.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(edge).toHaveValue('385');
  await measureWalls(page, 'Centerline');
  await expect(centre).toHaveValue('400');
  await centre.fill('450'); await centre.press('Enter');
  walls = await exportedWalls(page);
  expect(walls[0].end.x).toBeCloseTo(450, 6);
});

test('the readout and a typed length while drawing mean the clear span in Edge to edge mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_settings', JSON.stringify({ wallMeasureMode: 'edge' })));
  await page.goto('/editor');
  const start = (await exportedWalls(page)).length;
  const box = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  const at = (dx: number, dy: number) => ({ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy });
  const a = at(-150, -100), b = at(150, -100), c = at(150, 60);

  await page.getByRole('button', { name: 'Save', exact: true }).press('w');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  // The second wall turns the corner: its readout already leaves out half of the first wall.
  await page.mouse.move(c.x, c.y, { steps: 4 });
  await expect.poll(() => drawnTexts(page, 'readout')).toHaveLength(2); // length and angle
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const [readout] = await drawnTexts(page, 'readout');
  await page.mouse.click(c.x, c.y);
  // A typed length is the clear span as well.
  await page.mouse.move(c.x - 200, c.y, { steps: 4 });
  await page.keyboard.type('250');
  await expect.poll(async () => (await drawnTexts(page, 'readout'))[0]).toBe('2.5 m ⏎');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');

  const walls = (await exportedWalls(page)).slice(start);
  expect(walls).toHaveLength(3);
  const turned = centreline(walls[1]);
  expect(turned).toBeGreaterThan(50);
  // 15 cm walls: the readout was the centreline less the 7.5 cm inside the first wall…
  const metres = (cm: number) => cm >= 100 ? `${parseFloat((cm / 100).toFixed(2))} m` : `${Math.round(cm)} cm`;
  expect(readout).toBe(metres(turned - 7.5));
  // …and the typed 250 cm starts at the face of the second wall.
  expect(centreline(walls[2])).toBeCloseTo(257.5, 6);
  expect(walls[2].start).toEqual(walls[1].end);

  // The wall drawn last shows the typed number on its dimension line and in its Length field.
  await expect.poll(() => drawnTexts(page, 'dimension')).toContain('2.5 m');
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'walls', start + 2).click();
  await expect(page.getByRole('textbox', { name: 'Length, edge to edge (cm)', exact: true })).toHaveValue('250');
});

test('typed lengths while drawing still mean the centreline by default', async ({ page }) => {
  await page.goto('/editor');
  const start = (await exportedWalls(page)).length;
  const box = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  const at = (dx: number, dy: number) => ({ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy });
  const a = at(-150, -100), b = at(150, -100);
  await page.getByRole('button', { name: 'Save', exact: true }).press('w');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.mouse.move(b.x, b.y + 160, { steps: 4 });
  await page.keyboard.type('250');
  await expect.poll(async () => (await drawnTexts(page, 'readout'))[0]).toBe('2.5 m ⏎');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  const walls = (await exportedWalls(page)).slice(start);
  expect(walls).toHaveLength(2);
  expect(centreline(walls[1])).toBeCloseTo(250, 6);
});
