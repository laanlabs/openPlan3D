import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #183: a selected stair has the rotation handle furniture has, and a straight stair has resize
// handles that keep the opposite edge where it is. Nothing can be grabbed in Look.
test.describe.configure({ timeout: 180_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Where the plan canvas last drew the stair's caption, in page coordinates: a straight stair's own position.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number, ...rest: []) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && /^(UP|DN)\b/.test(text)) {
        const box = this.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        (window as any).__stair = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return fill.call(this, text, x, y, ...rest);
    };
  });
});

const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight' };
const walls = [[0, 0], [700, 0], [700, 800], [0, 800]].map(([x, y], i, all) => ({ id: `w${i}`, start: { x, y },
  end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
const plan = (stairs: object[]) => ({ id: 'stair-handles', name: 'Stair handles', activeFloorId: 'ground', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
  floors: [{ id: 'ground', name: 'Ground Floor', level: 0, walls, rooms: [], doors: [], windows: [], furniture: [], stairs, columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [] }] });

async function open(page: Page, stairs: object[] = [stair]) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan(stairs))) });
  await expect(page.getByRole('button', { name: 'Stair handles', exact: true })).toBeVisible();
  // The plan is fitted to the canvas a frame after it opens: wait until the caption stops moving.
  let last = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await page.evaluate(() => (window as any).__stair ?? null)), settled = now !== 'null' && now === last;
    last = now;
    return settled;
  }, { intervals: [300] }).toBe(true);
  const zoom = parseFloat((await page.getByRole('button', { name: 'Zoom to 100%', exact: true }).textContent())!) / 100;
  /** A plan point (cm) on the page, now: opening Properties moves the plan. `caption` is the plan point the caption is drawn at. */
  const at = async (x: number, y: number, caption = { x: 300, y: 400 }) => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const drawn = await page.evaluate(() => (window as any).__stair as { x: number; y: number });
    return { x: drawn.x + (x - caption.x) * zoom, y: drawn.y + (y - caption.y) * zoom };
  };
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  };
  const saved = async () => {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].stairs[0];
  };
  return { at, drag, saved, zoom };
}
const panel = (page: Page) => page.locator('[data-plan-properties]:not(.hidden)');
const near = (value: number, expected: number, tolerance = 2) => expect(Math.abs(value - expected), `${value} for ${expected}`).toBeLessThanOrEqual(tolerance);

test('a straight stair resizes from a handle with the opposite edge fixed, and turns by its rotation handle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const { at, drag, saved, zoom } = await open(page);
  const click = async (spot: { x: number; y: number }) => page.mouse.click(spot.x, spot.y);
  await click(await at(300, 400));
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();

  // The bottom edge handle, pulled 100 cm down: 4 m deep, and the top edge stays at y = 250.
  await drag(await at(300, 550), await at(300, 650));
  const longer = await saved();
  near(longer.depth, 400);
  near(longer.position.y - longer.depth / 2, 250, 0.5);
  expect(longer.width).toBe(100);
  expect(longer.position.x).toBeCloseTo(300, 5);
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible(); // still selected

  // The left edge handle, pushed 40 cm in: 60 cm wide, and the right edge stays at x = 350.
  const middle = longer.position;
  await drag(await at(250, middle.y, middle), await at(290, middle.y, middle));
  const narrower = await saved();
  near(narrower.width, 60);
  near(narrower.position.x + narrower.width / 2, 350, 0.5);
  near(narrower.depth, 400);

  // Each drag is one undo step.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(longer);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(stair);

  // The rotation handle, 18 px above the top edge, carried round to the right of the stair: a quarter turn.
  await click(await at(300, 400));
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  const handle = await at(300, 250);
  await drag({ x: handle.x, y: handle.y - 18 }, await at(520, 400));
  const turned = await saved();
  near(turned.rotation, 90, 1);
  expect(turned.position).toEqual(stair.position);
  expect([turned.width, turned.depth]).toEqual([100, 300]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(stair);
  expect(zoom).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

test('a winder stair turns by its handle without jumping, and Look offers nothing to grab', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const winder = { ...stair, stairType: 'winder' };
  const { at, drag, saved, zoom } = await open(page, [winder]);
  // The caption of a winder stair is in the middle of its first run, 100 cm below its position.
  const local = (x: number, y: number) => at(300 + x, 400 + y, { x: 300, y: 500 });
  const click = async (spot: { x: number; y: number }) => page.mouse.click(spot.x, spot.y);
  await click(await local(0, 100));
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();

  // Its outline spans -50…150 cm, so the handle is over x = 50, above y = -50. A press without a drag changes nothing.
  const top = await local(50, -50), centre = await local(0, 0), handle = { x: top.x, y: top.y - 18 };
  await click(handle);
  expect(await saved()).toEqual(winder);
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  // Carried a quarter turn round the stair's position.
  const offset = { x: handle.x - centre.x, y: handle.y - centre.y };
  await drag(handle, { x: centre.x - offset.y, y: centre.y + offset.x });
  const turned = await saved();
  near(turned.rotation, 90, 1.5);
  expect(turned.position).toEqual(winder.position);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(winder);

  // Look: the stair can be selected to read it, but the same drag moves the view, not the stair.
  await page.getByRole('switch', { name: 'Look: view only', exact: true }).click();
  await click(await local(0, 100));
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  const inLook = await local(50, -50);
  await drag({ x: inLook.x, y: inLook.y - 18 }, { x: inLook.x + 80, y: inLook.y + 60 });
  await page.getByRole('switch', { name: 'Look: view only', exact: true }).click();
  expect(await saved()).toEqual(winder);
  expect(zoom).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});
