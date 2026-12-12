import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #183: a dragged stair sits flush against wall faces (and columns and furniture), slides into
// corners, shows the face it snapped to, and moves freely with Alt.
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
    // The dashed blue marks the plan draws on a snapped face (6 px on, 3 px off), since the test last cleared them.
    const dash = CanvasRenderingContext2D.prototype.setLineDash;
    CanvasRenderingContext2D.prototype.setLineDash = function (pattern: number[]) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && pattern.join(',') === '6,3') (window as any).__faces = ((window as any).__faces ?? 0) + 1;
      return dash.call(this, pattern);
    };
  });
});

const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight' };
const walls = [[0, 0], [700, 0], [700, 800], [0, 800]].map(([x, y], i, all) => ({ id: `w${i}`, start: { x, y },
  end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
const plan = (stairs: object[]) => ({ id: 'stair-flush', name: 'Stair flush', activeFloorId: 'ground', createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z',
  floors: [{ id: 'ground', name: 'Ground Floor', level: 0, walls, rooms: [], doors: [], windows: [], furniture: [], stairs, columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [] }] });

async function open(page: Page, stairs: object[] = [stair]) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan(stairs))) });
  await expect(page.getByRole('button', { name: 'Stair flush', exact: true })).toBeVisible();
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


test('a dragged stair stands flush against a wall, slides into the corner, and moves freely with Alt', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const { at, saved, zoom } = await open(page);
  // Select first: opening Properties moves the plan, and a drag should start on a plan that stays put.
  const centre = await at(300, 400);
  await page.mouse.click(centre.x, centre.y);
  await expect(panel(page).getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  const faces = () => page.evaluate(() => (window as any).__faces ?? 0);
  const clearFaces = () => page.evaluate(() => { (window as any).__faces = 0; });
  /** Press the stair 100 cm below its position and carry that point to a plan position; `release` ends the drag. */
  const carry = async (from: { x: number; y: number }, to: { x: number; y: number }, release = true, modifier?: 'Alt') => {
    const start = await at(from.x, from.y + 100, from), end = await at(to.x, to.y + 100, from);
    if (modifier) await page.keyboard.down(modifier);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 });
    await page.mouse.move(end.x, end.y, { steps: 4 });
    if (release) await page.mouse.up();
    if (modifier) await page.keyboard.up(modifier);
  };

  // The room's west wall is 20 cm thick on x = 0: its inner face is at x = 10. Brought to 6 cm from it, the
  // stair (100 cm wide) closes the gap: its position is exactly 60. The snapped face is marked while dragging.
  await clearFaces();
  await carry(stair.position, { x: 66, y: 400 }, false);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await faces()).toBeGreaterThan(0);
  await page.mouse.up();
  const flush = await saved();
  expect(flush.position.x).toBe(60);
  near(flush.position.y, 400, 13); // on the snap grid along the wall
  expect([flush.rotation, flush.width, flush.depth]).toEqual([0, 100, 300]);
  // After the drag nothing is marked.
  await clearFaces();
  await page.mouse.move(centre.x + 200, centre.y + 200);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await faces()).toBe(0);

  // One undo step puts it back.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(stair);

  // Into the north-west corner: flush with both inner faces (x = 10, y = 10).
  await page.mouse.click((await at(300, 500)).x, (await at(300, 500)).y);
  await carry(stair.position, { x: 65, y: 166 });
  expect((await saved()).position).toEqual({ x: 60, y: 160 });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await saved()).toEqual(stair);

  // With Alt the stair follows the pointer: neither flush nor on the grid.
  await page.mouse.click((await at(300, 500)).x, (await at(300, 500)).y);
  await carry(stair.position, { x: 66, y: 407 }, true, 'Alt');
  const free = await saved();
  // Within two screen pixels of where it was carried (a pixel is about 1.4 cm at this zoom).
  near(free.position.x, 66, 3);
  near(free.position.y, 407, 3);
  expect(free.position.x).not.toBe(60);
  expect(free.position.y).not.toBe(400);
  expect(zoom).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});
