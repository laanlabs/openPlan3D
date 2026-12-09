import { expect, test, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { readFile } from 'node:fs/promises';

// Issue #163: a stair's height can be set (and returned to automatic).
// Issue #161: an L stair can be flipped to turn the other way.
test.describe.configure({ timeout: 180_000 });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
});

const floor = (id: string, level: number, elevation: number, more: object = {}) => ({ id, name: level ? 'Upper Floor' : 'Ground Floor', level, elevation,
  walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [], ...more });
const project = (name: string, floors: object[]) => ({ id: name.toLowerCase().replaceAll(' ', '-'), name, activeFloorId: 'ground',
  createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z', floors });

async function importPlan(page: Page, plan: { name: string }) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
}
async function download(page: Page, button: string) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
const savedStairs = async (page: Page) => JSON.parse(await download(page, 'Download JSON')).floors[0].stairs;

/** The extent, in cm relative to a plan position, of the 3D objects that lie wholly within `reach` of it
 *  (the stair there; the export's support slab is a 'floor' mesh). A trip to 3D and back clears the selection. */
async function stairIn3D(page: Page, position: { x: number; y: number }, reach = 400) {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  const scene = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  const vertices: number[][] = scene.meshes.filter((mesh: any) => mesh.material === 'proxy').map((mesh: any) => mesh.vertices.map(([x, y, z]: number[]) => [x * 100 - position.x, y * 100, z * 100 - position.y]))
    .filter((mesh: number[][]) => mesh.every(([x, , z]) => Math.abs(x) < reach && Math.abs(z) < reach)).flat();
  expect(vertices.length).toBeGreaterThan(0);
  const column = (k: number) => vertices.map(v => v[k]);
  return { top: Math.max(...column(1)), bottom: Math.min(...column(1)), minX: Math.min(...column(0)), maxX: Math.max(...column(0)) };
}

test('a stair height can be set, drives 3D and the saved file, and returns to automatic', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 15, direction: 'up', stairType: 'straight' };
  await page.goto('/editor');
  await importPlan(page, project('Stair height', [floor('ground', 0, 0, { stairs: [stair] }), floor('upper', 1, 300)]));
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  // A trip to 3D and back clears the selection; the Layers list stays open.
  const select = async (direction = 'up') => {
    await elementRow(page, 'stairs', `Stair 1 (${direction})`).click();
    await expect(panel.getByRole('heading', { name: 'Stair Properties' })).toBeVisible();
  };
  await select();
  const height = panel.getByLabel('Height (cm)', { exact: true }), automatic = panel.getByLabel('Automatic', { exact: true });
  const riser = panel.locator('[data-stair-riser-height]'), hint = panel.locator('[data-stair-height-automatic]');

  // Unset: the field shows the floor-to-floor distance it will use.
  await expect(height).toHaveValue('300');
  await expect(automatic).toBeChecked();
  await expect(hint).toHaveText('Automatic height reaches the floor above: 300 cm.');
  await expect(riser).toHaveText('Riser height: 20 cm (15 risers)');
  // A straight stair has nothing to flip.
  await expect(panel.getByRole('button', { name: 'Flip stair' })).toHaveCount(0);
  expect(await savedStairs(page)).toEqual([stair]);
  expect((await stairIn3D(page, stair.position)).top).toBeCloseTo(300, 3);

  // A custom height.
  await select();
  await height.fill('180');
  await expect(automatic).not.toBeChecked();
  await expect(riser).toHaveText('Riser height: 12 cm (15 risers)');
  await expect(hint).toHaveText('Automatic height reaches the floor above: 300 cm.');
  expect(await savedStairs(page)).toEqual([{ ...stair, height: 180 }]);
  const custom = await stairIn3D(page, stair.position);
  expect(custom.top).toBeCloseTo(180, 3);
  expect(custom.bottom).toBeGreaterThanOrEqual(-0.001);

  // Out of range: refused, explained, and the stair keeps its height.
  await select();
  await height.fill('5');
  await expect(panel.getByRole('alert')).toHaveText('Enter a height from 10 cm to 2000 cm.');
  await height.blur();
  await expect(height).toHaveValue('180');
  await expect(panel.getByRole('alert')).toHaveCount(0);

  // A down stair of that height hangs below its own floor.
  await panel.getByRole('button', { name: 'Down ↓', exact: true }).click();
  await expect(height).toHaveValue('180');
  await expect(hint).toHaveText('There is no floor below, so the automatic height is 260 cm.');
  const down = await stairIn3D(page, stair.position);
  expect(down.top).toBeCloseTo(0, 3);
  expect(down.bottom).toBeCloseTo(-180, 3);
  await select('down');
  await panel.getByRole('button', { name: 'Up ↑', exact: true }).click();

  // Back to automatic, as one undo step.
  await automatic.check();
  await expect(height).toHaveValue('300');
  await expect(riser).toHaveText('Riser height: 20 cm (15 risers)');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(height).toHaveValue('180');
  await expect(automatic).not.toBeChecked();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(automatic).toBeChecked();
  expect(await savedStairs(page)).toEqual([stair]);
  expect((await stairIn3D(page, stair.position)).top).toBeCloseTo(300, 3);

  // Unticking Automatic pins the current height, ready to edit.
  await select();
  await automatic.uncheck();
  await expect(height).toHaveValue('300');
  expect(await savedStairs(page)).toEqual([{ ...stair, height: 300 }]);
  expect(errors).toEqual([]);
});

test('a custom stair height opens from a file and shows in inches', async ({ page }) => {
  const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'u-shaped', height: 254 };
  await page.addInitScript(() => localStorage.setItem('o3d_settings', JSON.stringify({ units: 'imperial' })));
  await page.goto('/editor');
  await importPlan(page, project('Imperial stair', [floor('ground', 0, 0, { stairs: [stair] })]));
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  await expect(panel.getByLabel('Height (in)', { exact: true })).toHaveValue('100');
  await expect(panel.getByLabel('Automatic', { exact: true })).not.toBeChecked();
  await expect(panel.locator('[data-stair-riser-height]')).toHaveText('Riser height: 7.1 in (14 risers)');
  await expect(panel.locator('[data-stair-height-automatic]')).toHaveText('There is no floor above, so the automatic height is 102.4 in.');
});

test('an L stair flips on the plan, in 3D and in exports, and stays flipped in the saved file', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Where the plan canvas draws its captions and filled rectangles, in page coordinates, for the latest frame.
    const editor = (ctx: CanvasRenderingContext2D) => ctx.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    const onPage = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
      const box = ctx.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(ctx.getTransform());
      return { x: box.x + point.x * box.width / ctx.canvas.width, y: box.y + point.y * box.height / ctx.canvas.height };
    };
    const state = ((window as any).__plan = { labels: {} as Record<string, { x: number; y: number }>, rects: [] as { x: number; y: number }[] });
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (editor(this)) { state.labels = {}; state.rects = []; }
      return clear.call(this, x, y, w, h);
    };
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, maxWidth) {
      if (editor(this)) state.labels[value] = onPage(this, x, y);
      return maxWidth === undefined ? text.call(this, value, x, y) : text.call(this, value, x, y, maxWidth);
    };
    const rect = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (editor(this)) state.rects.push(onPage(this, x + w / 2, y + h / 2));
      return rect.call(this, x, y, w, h);
    };
  });
  // The second run of this L is 150 × 100 cm, centred 125 cm to the right of the stair's position (to the left once flipped).
  const stair = { id: 'stair', position: { x: 300, y: 400 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'l-shaped' };
  const notes = [{ id: 'p', x: 100, y: 800, text: 'P', fontSize: 16, rotation: 0, color: '#123456' }, { id: 'q', x: 500, y: 800, text: 'Q', fontSize: 16, rotation: 0, color: '#123456' }];
  const plan = project('Flipped stair', [floor('ground', 0, 0, { stairs: [stair], textAnnotations: notes })]);
  await page.goto('/editor');
  await importPlan(page, plan);

  // The plan is fitted to the canvas a frame after it is imported, and moves over when the properties panel
  // opens or closes: read the captions once they stop moving, every time a position is needed.
  type Spot = { x: number; y: number };
  const captions = () => page.evaluate(() => new Promise<string>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
    const { labels } = (window as any).__plan;
    resolve(labels['P'] && labels['Q'] && labels['UP (l-shaped)'] ? JSON.stringify([labels['P'], labels['Q'], labels['UP (l-shaped)']]) : '');
  }))));
  async function settled() {
    let last = '';
    await expect.poll(async () => { const now = await captions(), same = now !== '' && now === last; last = now; return same; }, { intervals: [250] }).toBe(true);
    const [p, q, origin] = JSON.parse(last) as Spot[];
    return { origin, scale: (q.x - p.x) / 400, captionOffset: { x: origin.x - p.x, y: origin.y - p.y } };
  }
  /** The page position `cm` to the right of the stair's own position (its caption). */
  const side = async (cm: number): Promise<Spot> => { const { origin, scale } = await settled(); return { x: origin.x + cm * scale, y: origin.y }; };
  const drawnAt = async (cm: number) => {
    const spot = await side(cm);
    return page.evaluate(({ x, y }) => (window as any).__plan.rects.some((r: Spot) => Math.abs(r.x - x) < 1.5 && Math.abs(r.y - y) < 1.5), spot);
  };
  const clickAt = async (cm: number) => { const spot = await side(cm); await page.mouse.click(spot.x, spot.y); };
  const first = await settled();
  expect(first.scale).toBeGreaterThan(0.2);

  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  const heading = panel.getByRole('heading', { name: 'Stair Properties' });
  // As drawn today: the second run is on the right, and that is where a click picks the stair.
  expect(await drawnAt(125)).toBe(true);
  expect(await drawnAt(-125)).toBe(false);
  await clickAt(-125);
  await expect(heading).toBeHidden();
  await clickAt(125);
  await expect(heading).toBeVisible();

  // Flip from the properties panel.
  const flip = panel.getByRole('button', { name: 'Flip stair' });
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await expect(panel.locator('[data-stair-flip]')).toContainText('Mirrors the stair so it turns the other way.');
  await flip.click();
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => drawnAt(-125)).toBe(true);
  expect(await drawnAt(125)).toBe(false);
  // The caption is still where it was, the right way round.
  const after = await settled();
  expect(after.captionOffset.x).toBeCloseTo(first.captionOffset.x, 2);
  expect(after.captionOffset.y).toBeCloseTo(first.captionOffset.y, 2);

  // Selection follows the new shape.
  await clickAt(125);
  await expect(heading).toBeHidden();
  await clickAt(-125);
  await expect(heading).toBeVisible();

  // Saved file, and every vector export.
  expect(await savedStairs(page)).toEqual([{ ...stair, flipped: true }]);
  const svg = await download(page, 'Export as SVG');
  expect(svg).toContain('<rect x="-200" y="-50" width="150" height="100"');
  expect(svg).not.toContain('<rect x="50" y="-50" width="150" height="100"');
  expect(svg).toContain('>UP (l-shaped)</text>');
  const dxf = await download(page, 'Export as DXF');
  // DXF y points up and the plan is not moved: the stair's lines span x 100…350 flipped, 250…500 unflipped.
  const xs = [...dxf.matchAll(/\nLINE\n(?:.*\n)*?10\n(-?[\d.]+)\n(?:.*\n)*?11\n(-?[\d.]+)\n/g)].flatMap(m => [Number(m[1]), Number(m[2])]);
  expect(xs.length).toBeGreaterThan(20);
  expect([Math.min(...xs), Math.max(...xs)]).toEqual([100, 350]);

  // 3D: the upper run now leaves to the left.
  const solid = await stairIn3D(page, stair.position);
  expect(solid.minX).toBeCloseTo(-200, 3);
  expect(solid.maxX).toBeCloseTo(50, 3);
  expect(solid.top).toBeCloseTo(260, 3);

  // The toolbar over the selected stair flips it back, as one undo step.
  await clickAt(-125);
  await expect(heading).toBeVisible();
  await page.getByRole('button', { name: 'Flip stair', exact: true }).click();
  await expect(flip).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => drawnAt(125)).toBe(true);
  expect(await savedStairs(page)).toEqual([stair]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(() => drawnAt(-125)).toBe(true);
  const saved = await download(page, 'Download JSON');
  expect(JSON.parse(saved).floors[0].stairs).toEqual([{ ...stair, flipped: true }]);

  // Reopen the saved file in a fresh editor: still flipped.
  await page.goto('/editor');
  await importPlan(page, { ...JSON.parse(saved), id: 'reopened', name: 'Reopened stair' });
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'stairs', 'Stair 1 (up)').click();
  await expect(flip).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('PNG and PDF exports draw a flipped stair without error, and U and spiral stairs flip too', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const stairs = (['l-shaped', 'u-shaped', 'spiral'] as const).map((stairType, i) => ({ id: stairType, position: { x: 300 + i * 600, y: 400 }, rotation: 0,
    width: 100, depth: 300, riserCount: 14, direction: 'up', stairType, flipped: true }));
  await page.goto('/editor');
  await importPlan(page, project('Flipped stairs', [floor('ground', 0, 0, { stairs })]));
  for (const button of ['Export 2D as PNG', 'Export as PDF']) {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: button, exact: true }).click();
    expect((await readFile((await (await pending).path())!)).length).toBeGreaterThan(1000);
  }
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  for (const [index, help] of ['Mirrors the stair so it turns the other way.', 'Mirrors the stair so the return flight is on the other side.', 'Mirrors the stair so it winds the other way.'].entries()) {
    await elementRow(page, 'stairs', `Stair ${index + 1} (up)`).click();
    await expect(panel.getByRole('button', { name: 'Flip stair' })).toHaveAttribute('aria-pressed', 'true');
    await expect(panel.locator('[data-stair-flip]')).toContainText(help);
  }
  // In 3D the U's first flight is now on the right and the spiral's first tread is on the other side of its post.
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  const scene = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  /** The mean local x of a stair's lowest tread: the mesh whose top is one riser up. */
  const firstTreadX = (stair: (typeof stairs)[number]) => {
    const meshes = scene.meshes.map((mesh: any) => mesh.vertices.map(([x, y, z]: number[]) => [x * 100 - stair.position.x, y * 100, z * 100 - stair.position.y]))
      .filter((vertices: number[][]) => vertices.every(([x, , z]) => Math.abs(x) < 280 && Math.abs(z) < 280));
    const first = meshes.filter((vertices: number[][]) => Math.abs(Math.max(...vertices.map(v => v[1])) - 260 / 14) < 0.01 && Math.max(...vertices.map(v => v[1])) - Math.min(...vertices.map(v => v[1])) < 5);
    expect(first.length, stair.stairType).toBeGreaterThan(0);
    const xs = first.flatMap((vertices: number[][]) => vertices.map(v => v[0]));
    return xs.reduce((sum: number, x: number) => sum + x, 0) / xs.length;
  };
  // Unflipped, the U climbs its left flight first (x < 0) and the spiral's first tread sweeps towards +x.
  expect(firstTreadX(stairs[1])).toBeGreaterThan(10);
  expect(firstTreadX(stairs[2])).toBeLessThan(-5);
  expect(errors).toEqual([]);
});

test('an imported (scanned) stair says where its height is, and 3D follows it', async ({ page }) => {
  const scanned = { id: 'scan', catalogId: 'stairs', position: { x: 300, y: 400 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, width: 90, depth: 300, height: 200 };
  await page.goto('/editor');
  await importPlan(page, project('Scanned stair', [floor('ground', 0, 0, { furniture: [scanned] })]));
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  const select = () => page.getByRole('button', { name: /Imported stairs/ }).first().click();
  await select();
  const panel = page.locator('[data-plan-properties]:not(.hidden)');
  await expect(panel).toContainText('Imported stair preview. Set its size with Width, Depth and Height below.');
  const height = panel.getByLabel('Height (cm)', { exact: true });
  await expect(height).toHaveValue('200');
  // The preview model stands a little proud of its nominal height.
  const before = (await stairIn3D(page, scanned.position)).top;
  expect(Math.abs(before - 200)).toBeLessThan(3);
  await select();
  await height.fill('150');
  expect((await stairIn3D(page, scanned.position)).top).toBeCloseTo(before - 50, 2);
});
