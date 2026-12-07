import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Arrow keys move the 2D plan's selection by an exact step: 1 cm, 10 cm with Shift, whatever the snap settings.

type Spot = { x: number; y: number };

async function openPlan(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record where the plan canvas draws each label, in page coordinates (as tests/browser/dimension-editing.spec.ts does).
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const box = this.canvas.getBoundingClientRect();
        const point = new DOMPoint(x, y + (this.font.startsWith('bold 12px') ? 6 : 0)).matrixTransform(this.getTransform());
        ((window as any).__labels ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  // A 600 × 400 cm room: wall 0 runs right along the top, wall 1 down the right side, wall 2 left along the
  // bottom and wall 3 up the left side.
  floor.walls[0].end = { x: 600, y: 0 };
  floor.walls[1].start = { x: 600, y: 0 };
  floor.windows = [];
  floor.doors = [
    { id: 'top-door', wallId: 'qa-wall-0', position: 0.5, width: 90, height: 205, type: 'single', swingDirection: 'left', opensInward: true },
    { id: 'side-door', wallId: 'qa-wall-3', position: 0.5, width: 90, height: 205, type: 'single', swingDirection: 'left', opensInward: true },
  ];
  // None of these sits on the 25 cm grid, so a snapped move would show.
  floor.furniture = [
    { id: 'chair', catalogId: 'chair', position: { x: 103, y: 77 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
    { id: 'fixed', catalogId: 'chair', position: { x: 503, y: 77 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, locked: true },
  ];
  floor.entourage = [{ id: 'person', defId: 'person', position: { x: 487, y: 213 }, width: 60, rotation: 0 }];
  // The measurement and the dimension give two labels at known places, which fix the scale of the fitted view.
  floor.measurements = [{ id: 'measure', x1: 150, y1: 150, x2: 350, y2: 150 }];
  floor.annotations = [{ id: 'dimension', x1: 150, y1: 250, x2: 350, y2: 250, offset: 40, label: 'Span' }];
  floor.textAnnotations = [{ id: 'note', x: 300, y: 340, text: 'Pantry', fontSize: 16, rotation: 0, color: '#123456' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'nudge.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  // The plan draws once at 100% where it was imported and is fitted to the canvas a frame later; wait for the
  // fitted view (112% at this window size) to hold still.
  let last = '';
  await expect.poll(async () => {
    const seen = await page.evaluate(() => {
      const labels = (window as any).__labels ?? {}, measure = labels['2 m'], span = labels['Span'];
      if (!measure || !span || !labels['Pantry']) return '';
      return Math.abs((span.y - measure.y) / 140 - 1) < 0.02 ? '' : JSON.stringify([measure, span]);
    });
    const settled = seen !== '' && seen === last;
    last = seen;
    return settled;
  }).toBe(true);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

  // Where plan centimetres are on the page now: the view shifts when the Properties panel opens or closes. The
  // measurement's label marks (250, 150) and the dimension's (250, 290); neither is moved before the last click.
  async function at(x: number, y: number): Promise<Spot> {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const { measure, span } = await page.evaluate(() => ({ measure: (window as any).__labels['2 m'] as Spot, span: (window as any).__labels['Span'] as Spot }));
    const scale = (span.y - measure.y) / 140;
    return { x: measure.x + (x - 250) * scale, y: measure.y + (y - 150) * scale };
  }

  async function exported() {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
  }
  const click = async (x: number, y: number) => { const spot = await at(x, y); await page.mouse.click(spot.x, spot.y); };
  const place = async (id: string) => (await exported()).furniture.find((item: { id: string }) => item.id === id).position;
  const spoken = page.locator('[data-spoken-notice]');
  return { exported, click, place, spoken };
}

test('arrow keys move selected furniture by exact steps that ignore snapping, one Undo step per press', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, place, exported, spoken } = await openPlan(page);
  // Snap to Grid is on (the default), so a drag would land on the 25 cm grid.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings') ?? '{}').snapToGrid ?? true)).toBe(true);

  // With nothing selected the arrows do nothing.
  await click(300, 200);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowRight');
  const untouched = await exported();
  expect(untouched.furniture[0].position).toEqual({ x: 103, y: 77 });
  expect(untouched.walls[0].end).toEqual({ x: 600, y: 0 });

  await click(103, 77);
  await page.keyboard.press('ArrowRight');
  await expect(spoken).toHaveText(/Moved 1 cm right/);
  expect(await place('chair')).toEqual({ x: 104, y: 77 });

  // The Export menu took focus; the selection is still there and the keys still reach it.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await place('chair')).toEqual({ x: 104, y: 79 });
  await click(104, 79);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(spoken).toHaveText(/Moved 10 cm left/);
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await place('chair')).toEqual({ x: 94, y: 68 });

  // Ctrl, Cmd and Alt with an arrow are not a nudge.
  await click(94, 68);
  for (const chord of ['Control+ArrowRight', 'Alt+ArrowRight', 'Meta+ArrowDown']) await page.keyboard.press(chord);
  expect(await place('chair')).toEqual({ x: 94, y: 68 });

  // Each press was one step: six presses, six Undos, back to the start.
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await undo.click();
  expect(await place('chair')).toEqual({ x: 94, y: 69 });
  await undo.click();
  expect(await place('chair')).toEqual({ x: 94, y: 79 });
  await undo.click();
  expect(await place('chair')).toEqual({ x: 104, y: 79 });
  for (let i = 0; i < 3; i++) await undo.click();
  expect(await place('chair')).toEqual({ x: 103, y: 77 });
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await place('chair')).toEqual({ x: 104, y: 77 });
});

test('a held key repeats and is one Undo step', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, place } = await openPlan(page);
  await click(103, 77);
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowRight');   // auto-repeat
  await page.keyboard.up('ArrowRight');
  expect(await place('chair')).toEqual({ x: 108, y: 77 });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await place('chair')).toEqual({ x: 103, y: 77 });
});

test('a door slides along its wall for the keys along it and stays for the other two', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, exported, spoken } = await openPlan(page);
  const doors = async () => Object.fromEntries((await exported()).doors.map((door: { id: string; position: number }) => [door.id, door.position]));

  // The top wall runs left to right and is 600 cm long.
  await click(300, 0);
  await page.keyboard.press('ArrowRight');
  await expect(spoken).toHaveText(/Moved 1 cm right/);
  let now = await doors();
  expect(now['top-door']).toBeCloseTo(0.5 + 1 / 600, 9);
  await click(301, 0);
  await page.keyboard.press('ArrowUp');
  await expect(spoken).toHaveText(/Nothing moved/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowLeft');
  now = await doors();
  expect(now['top-door']).toBeCloseTo(0.5 - 9 / 600, 9);
  expect(now['side-door']).toBe(0.5);

  // The left wall was drawn from the bottom up and is 400 cm long: Down moves the door toward the wall's start.
  await click(0, 200);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  now = await doors();
  expect(now['side-door']).toBeCloseTo(0.5 - 1 / 400, 9);
  await click(0, 201);
  await page.keyboard.press('Shift+ArrowUp');
  now = await doors();
  expect(now['side-door']).toBeCloseTo(0.5 + 9 / 400, 9);

  // It stops where a drag stops, a tenth of the wall from its end.
  await click(0, 191);
  for (let i = 0; i < 18; i++) await page.keyboard.press('Shift+ArrowUp');
  now = await doors();
  expect(now['side-door']).toBe(0.9);
  const walls = (await exported()).walls;
  expect(walls[3].start).toEqual({ x: 0, y: 400 });
  expect(walls[3].end).toEqual({ x: 0, y: 0 });
});

test('locked items stay put, alone or in a selection that moves together', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, exported, spoken } = await openPlan(page);

  // One step for the free chair first, so the Undo below shows the locked one added none.
  await click(103, 77);
  await page.keyboard.press('ArrowRight');
  await click(503, 77);
  await page.keyboard.press('ArrowLeft');
  await expect(spoken).toHaveText(/Nothing moved/);
  await page.keyboard.press('Shift+ArrowDown');
  let floor = await exported();
  expect(floor.furniture.map((item: { position: Spot }) => item.position)).toEqual([{ x: 104, y: 77 }, { x: 503, y: 77 }]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  floor = await exported();
  expect(floor.furniture.map((item: { position: Spot }) => item.position)).toEqual([{ x: 103, y: 77 }, { x: 503, y: 77 }]);

  // Chair, locked chair and the person symbol together: the two free ones move as one.
  await click(103, 77);
  await page.keyboard.down('Shift');
  await click(503, 77);
  await click(487, 213);
  await page.keyboard.up('Shift');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('ArrowRight');
  floor = await exported();
  expect(floor.furniture.map((item: { position: Spot }) => item.position)).toEqual([{ x: 104, y: 87 }, { x: 503, y: 77 }]);
  expect(floor.entourage[0].position).toEqual({ x: 488, y: 223 });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  floor = await exported();
  expect(floor.furniture[0].position).toEqual({ x: 103, y: 87 });
  expect(floor.entourage[0].position).toEqual({ x: 487, y: 223 });
});

test('a wall takes its joined corners along, and everything selected moves together', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, exported } = await openPlan(page);

  // The top wall, away from its door.
  await click(100, 0);
  await page.keyboard.press('Shift+ArrowUp');
  let floor = await exported();
  expect(floor.walls[0]).toMatchObject({ start: { x: 0, y: -10 }, end: { x: 600, y: -10 } });
  expect(floor.walls[1]).toMatchObject({ start: { x: 600, y: -10 }, end: { x: 600, y: 400 } });
  expect(floor.walls[3]).toMatchObject({ start: { x: 0, y: 400 }, end: { x: 0, y: -10 } });
  expect(floor.doors[0].position).toBe(0.5);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  floor = await exported();
  expect(floor.walls[0]).toMatchObject({ start: { x: 0, y: 0 }, end: { x: 600, y: 0 } });
  expect(floor.walls[3].end).toEqual({ x: 0, y: 0 });

  // Select All, then one press moves the whole plan one centimetre.
  await click(103, 77);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ArrowRight');
  floor = await exported();
  expect(floor.walls.map((wall: { start: Spot }) => wall.start)).toEqual([{ x: 1, y: 0 }, { x: 601, y: 0 }, { x: 601, y: 400 }, { x: 1, y: 400 }]);
  expect(floor.doors.map((door: { position: number }) => door.position)).toEqual([0.5, 0.5]);
  expect(floor.furniture.map((item: { position: Spot }) => item.position)).toEqual([{ x: 104, y: 77 }, { x: 503, y: 77 }]);
  expect(floor.entourage[0].position).toEqual({ x: 488, y: 213 });
  expect(floor.textAnnotations[0]).toMatchObject({ x: 301, y: 340 });
  expect(floor.measurements[0]).toMatchObject({ x1: 151, y1: 150, x2: 351, y2: 150 });
  expect(floor.annotations[0]).toMatchObject({ x1: 151, y1: 250, x2: 351, y2: 250, offset: 40 });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  floor = await exported();
  expect(floor.walls[0].start).toEqual({ x: 0, y: 0 });
  expect(floor.textAnnotations[0]).toMatchObject({ x: 300, y: 340 });

  // A selected room moves as its walls.
  await page.keyboard.press('Escape');
  await click(400, 200);
  await expect(page.getByText('Room Properties')).toBeVisible();
  await page.keyboard.press('Shift+ArrowDown');
  floor = await exported();
  expect(floor.walls.map((wall: { start: Spot }) => wall.start)).toEqual([{ x: 0, y: 10 }, { x: 600, y: 10 }, { x: 600, y: 410 }, { x: 0, y: 410 }]);
  expect(floor.furniture[0].position).toEqual({ x: 103, y: 77 });
});

test('arrows in a text field, the Objects search and a dialog belong to that place, not to the selection', async ({ page }) => {
  test.setTimeout(120_000);
  const { click, place } = await openPlan(page);
  await click(103, 77);

  // A properties field of the selected chair.
  const notes = page.getByRole('textbox', { name: 'Item notes' });
  await notes.fill('oak');
  for (const key of ['ArrowLeft', 'ArrowRight', 'Shift+ArrowLeft', 'ArrowUp', 'ArrowDown']) await notes.press(key);
  await notes.press('Tab');
  expect(await place('chair')).toEqual({ x: 103, y: 77 });

  // The Objects search: the arrows walk the box and its results.
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  const search = page.getByRole('textbox', { name: 'Search furniture...' });
  await search.fill('sofa');
  await search.press('ArrowLeft');
  await search.press('ArrowDown');
  await expect(page.locator('[data-object-card]').first()).toBeFocused();
  for (const key of ['ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowDown']) await page.keyboard.press(key);
  expect(await place('chair')).toEqual({ x: 103, y: 77 });

  // The keyboard shortcuts dialog lists the nudge and keeps the keys while it is open.
  await click(103, 77);
  await page.keyboard.press('?');
  const help = page.getByRole('dialog');
  await expect(help.getByText('Move selection 1 cm')).toBeVisible();
  await expect(help.getByText('Move selection 10 cm')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  expect(await place('chair')).toEqual({ x: 103, y: 77 });

  // Back on the plan the same key moves the chair.
  await click(103, 77);
  await page.keyboard.press('ArrowRight');
  expect(await place('chair')).toEqual({ x: 104, y: 77 });
});
