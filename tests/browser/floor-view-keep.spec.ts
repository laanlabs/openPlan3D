import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #161: Settings > Appearance > Navigation > "Keep the view when changing floors". Off (the
// default), another floor shows its own view: the plan fits an unseen floor and restores a seen
// one, the 3D view fits the scene again. On, the plan keeps its pan and zoom and the 3D view keeps
// its viewpoint, following the height of the floor.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

async function importPlan(page: Page, plan: { name: string }) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'floors.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
async function keepView(page: Page, on: boolean) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  const option = dialog.getByRole('checkbox', { name: 'Keep the view when changing floors', exact: true });
  await expect(option).toBeChecked({ checked: !on });
  await expect(option).toHaveAccessibleDescription('The plan keeps its pan and zoom. The 3D view keeps its position and direction and follows the height of the floor.');
  await option.setChecked(on);
  await dialog.getByRole('button', { name: 'Close settings', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings')!).keepViewOnFloorChange)).toBe(on);
}
const selectFloor = (page: Page, id: string) => page.getByRole('combobox', { name: 'Current floor', exact: true }).selectOption(id);

test('the plan keeps its pan and zoom across floors only with the option on', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    // Where the plan canvas drew each "QA floor" note in its latest frame.
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (context: CanvasRenderingContext2D) => context.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (plan(this)) (window as any).__notes = {};
      return clear.call(this, x, y, w, h);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (String(text).startsWith('QA floor ') && plan(this)) {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        ((window as any).__notes ??= {})[String(text)] = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const base = plan.floors[0];
  for (const key of ['walls', 'doors', 'windows', 'rooms', 'furniture', 'stairs', 'columns', 'entourage', 'guides', 'measurements', 'annotations']) base[key] = [];
  // Both floors hold the same two notes at the same places, so a fitted floor and a kept view are
  // told apart by where the "QA floor" one is drawn.
  plan.floors = [0, 1].map(index => ({ ...structuredClone(base), id: `floor-${index}`, name: `Level ${index + 1}`, level: index,
    textAnnotations: [{ id: `note-${index}`, x: 4000, y: -3000, text: `QA floor ${index + 1}`, fontSize: 30, rotation: 0, color: '#123456' },
      { id: `other-${index}`, x: 4300, y: -2850, text: `Other ${index + 1}`, fontSize: 30, rotation: 0, color: '#123456' }] }));
  plan.activeFloorId = 'floor-0';
  await importPlan(page, plan);

  type Spot = { x: number; y: number };
  /** Where the note of the floor on screen is drawn: `floor` 1 or 2, and only that one. */
  const note = (floor = 0) => page.evaluate(floor => {
    const notes = ((window as any).__notes ?? {}) as Record<string, Spot>, texts = Object.keys(notes);
    if (!floor) return texts.length === 1 ? notes[texts[0]] : undefined;
    return notes[`QA floor ${floor}`];
  }, floor);
  const noteAt = async (floor: number, where: Spot, precision = 1) => {
    await expect.poll(async () => (await note(floor))?.x).toBeCloseTo(where.x, precision);
    expect((await note(floor))!.y).toBeCloseTo(where.y, precision);
  };
  const shown = async (floor: number) => {
    await expect.poll(() => page.evaluate(() => Object.keys((window as any).__notes ?? {}))).toEqual([`QA floor ${floor}`]);
  };
  const zoom = () => page.getByRole('button', { name: 'Zoom to 100%', exact: true }).textContent();
  async function pan(dx: number, dy: number) {
    const before = (await note())!;
    await page.mouse.move(720, 300); await page.mouse.down({ button: 'middle' });
    await page.mouse.move(720 + dx, 300 + dy, { steps: 3 }); await page.mouse.up({ button: 'middle' });
    await expect.poll(async () => ((await note())?.x ?? NaN) - before.x).toBeCloseTo(dx, 0);
  }

  // The note is fitted into view on the first visit.
  await expect.poll(async () => { const p = await note(1); return !!p && p.x > 20 && p.x < 1420 && p.y > 80 && p.y < 850; }).toBe(true);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const fitted = (await note())!, fittedZoom = await zoom();
  await pan(70, 30);
  const panned = (await note())!;

  // Off: the unseen floor is fitted, and the first floor comes back as it was left.
  await selectFloor(page, 'floor-1');
  await shown(2);
  // (Its own fit: the notes differ by a character, so within a few pixels of the first floor's.)
  await expect.poll(async () => { const p = await note(); return p ? Math.hypot(p.x - fitted.x, p.y - fitted.y) : Infinity; }).toBeLessThan(15);
  await selectFloor(page, 'floor-0');
  await shown(1);
  await noteAt(1, panned);

  // On: zoom in, and the other floor shows the same place at the same zoom.
  await keepView(page, true);
  await page.mouse.move(panned.x - 200, panned.y + 150);
  await page.mouse.wheel(0, -300);
  await expect.poll(zoom).not.toBe(fittedZoom);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const zoomed = (await note())!, zoomedIn = await zoom();
  expect(Math.hypot(zoomed.x - panned.x, zoomed.y - panned.y)).toBeGreaterThan(5);
  await selectFloor(page, 'floor-1');
  await shown(2);
  await noteAt(2, zoomed);
  expect(await zoom()).toBe(zoomedIn);
  // …in both directions: the first floor follows the view, not the one it was left with.
  await pan(-45, 20);
  const moved = (await note())!;
  await selectFloor(page, 'floor-0');
  await shown(1);
  await noteAt(1, moved);

  // Adding a floor keeps the view as well (an empty floor has nothing to show it, so come back).
  await page.getByRole('button', { name: 'Add Floor', exact: true }).click();
  await page.getByRole('button', { name: /^Empty floor/ }).click();
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true })).not.toHaveValue('floor-0');
  expect(await zoom()).toBe(zoomedIn);
  await selectFloor(page, 'floor-0');
  await shown(1);
  await noteAt(1, moved);
  expect(await zoom()).toBe(zoomedIn);

  // Move to floor takes the notes to the other floor and the view with them.
  await page.mouse.click(moved.x, moved.y);
  await page.keyboard.press('ControlOrMeta+a');
  await page.getByRole('button', { name: 'Move to floor', exact: true }).click();
  await page.getByRole('menu', { name: 'Move to floor', exact: true }).getByRole('menuitem', { name: 'Move to Level 2' }).click();
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true })).toHaveValue('floor-1');
  await noteAt(1, moved);
  await noteAt(2, moved);
  expect(await zoom()).toBe(zoomedIn);
  // Undo returns to the first floor, still without moving the view.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true })).toHaveValue('floor-0');
  // (Undo selects the notes again, which opens Properties and narrows the canvas; compare like with like.)
  await page.getByLabel('Floor plan editor canvas').press('Escape');
  await expect(page.getByRole('heading', { name: 'Text Annotation' })).toBeHidden();
  await shown(1);
  await noteAt(1, moved);

  // Off again: each floor has its own view once more.
  await keepView(page, false);
  await pan(60, -25);
  const last = (await note())!;
  await selectFloor(page, 'floor-1');
  await shown(2);
  // Its own view, which is where the view was when this floor was left: not where the first floor is now.
  await noteAt(2, moved);
  await selectFloor(page, 'floor-0');
  await shown(1);
  await noteAt(1, last);
});

test('the 3D view keeps its viewpoint across floors only with the option on', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // Three floors with the same four magenta corner columns, at −350, 0 and 425.5 cm; Upper is active.
  const plan = JSON.parse(await readFile('tests/fixtures/top-down-framing.openplan.json', 'utf8'));
  await importPlan(page, plan);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  const canvas = page.getByRole('region', { name: '3D floor plan viewer', exact: true }).locator('canvas').last();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState('networkidle');

  const edges = ['minX', 'minY', 'maxX', 'maxY'] as const;
  type Bounds = Record<typeof edges[number], number> & { count: number };
  const columns = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, probe.width, probe.height);
    let count = 0, minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4, r = data[index], g = data[index + 1], b = data[index + 2];
      if (r > 140 && b > 110 && r > g * 1.6 && b > g * 1.6) {
        count++; minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
    return { count, minX, minY, maxX, maxY };
  }) as Promise<Bounds>;
  /** The view once it has stopped changing. */
  async function settled() {
    let last = '';
    await expect.poll(async () => {
      await page.evaluate(() => new Promise<void>(resolve => { let remaining = 4; const frame = () => --remaining ? requestAnimationFrame(frame) : resolve(); requestAnimationFrame(frame); }));
      const now = JSON.stringify(await columns()), same = now === last;
      last = now;
      return same;
    }, { timeout: 30_000 }).toBe(true);
    return JSON.parse(last) as Bounds;
  }
  const difference = (a: Bounds, b: Bounds) => Math.max(...edges.map(edge => Math.abs(a[edge] - b[edge])));
  const width = (bounds: Bounds) => bounds.maxX - bounds.minX;
  /** A view no fit produces: straight down, then panned off-centre with a right-drag. */
  async function ownView() {
    await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
    await expect.poll(async () => (await columns()).count).toBeGreaterThan(100);
    await settled();
    const box = (await canvas.boundingBox())!, from = { x: box.x + box.width / 2, y: box.y + box.height / 2 + 40 };
    await page.mouse.move(from.x, from.y); await page.mouse.down({ button: 'right' });
    await page.mouse.move(from.x + 90, from.y + 30, { steps: 6 }); await page.mouse.up({ button: 'right' });
    return settled();
  }
  const switchFloor = async (id: string) => { await selectFloor(page, id); await page.waitForLoadState('networkidle'); return settled(); };

  // Off: another floor is fitted again, in the default perspective.
  const mine = await ownView();
  expect(difference(await switchFloor('framing-0'), mine)).toBeGreaterThan(20);

  // On, showing one floor: the floors are identical and each is drawn at height 0, so the picture stays.
  await keepView(page, true);
  const kept = await ownView();
  expect(difference(await switchFloor('framing-1'), kept)).toBeLessThanOrEqual(2);
  expect(difference(await switchFloor('framing--1'), kept)).toBeLessThanOrEqual(2);
  expect(difference(await switchFloor('framing-0'), kept)).toBeLessThanOrEqual(2);

  // On, all floors stacked and solid: the camera rises and falls with the active floor, so from
  // straight above the stack shrinks and grows around the same point and comes back exactly.
  await page.getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
  await page.getByRole('group', { name: 'Other floors', exact: true }).getByRole('button', { name: 'Solid', exact: true }).click();
  const fittedStack = await settled();
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  const ground = await settled();
  expect(difference(ground, fittedStack)).toBeGreaterThan(20);
  const upper = await switchFloor('framing-1');
  expect(width(upper)).toBeLessThan(width(ground) - 4);
  const basement = await switchFloor('framing--1');
  expect(width(basement)).toBeGreaterThan(width(ground) + 4);
  const height = (bounds: Bounds) => bounds.maxY - bounds.minY;
  for (const view of [upper, basement]) {
    // Still straight down on the same spot: the square of columns is scaled evenly, about a point
    // near its middle (the view's centre, which the floor labels put a little to one side).
    expect(Math.abs(width(view) / width(ground) - height(view) / height(ground))).toBeLessThan(0.03);
    expect(Math.abs((view.minX + view.maxX) / 2 - (ground.minX + ground.maxX) / 2)).toBeLessThan(width(ground) * 0.04);
    expect(Math.abs((view.minY + view.maxY) / 2 - (ground.minY + ground.maxY) / 2)).toBeLessThan(height(ground) * 0.04);
  }
  expect(difference(await switchFloor('framing-0'), ground)).toBeLessThanOrEqual(2);

  // Off again: a floor change fits the stack as it was first fitted.
  await keepView(page, false);
  expect(difference(await switchFloor('framing-1'), fittedStack)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});
