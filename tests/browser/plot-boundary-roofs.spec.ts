import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closeElementList, openElementList, setShown } from './helpers/element-list';

// Issue #176, the step after buildings: a project file may give the plot a boundary (`site.boundary`) and a
// floor a simple roof (`floors[].roof`). The editor reads both and shows them, without tools to change them:
// the boundary as a dash-dot outline under the 2D plan (Element List → Also show → Plot boundary) and on the
// ground in 3D, the roofs in the 3D view of all floors (a Roofs button hides them). The fixture is the example
// from the issue: a house with a gable roof, a garage with a flat roof, a covered walkway with a shed roof.

type Spot = { x: number; y: number };
const FIXTURE = 'tests/fixtures/plot-two-buildings.openplan.json';
const BOUNDARY_DASH = '14,5,2,5';
const bar = (page: Page) => page.getByTestId('top-bar');
const switcher = (page: Page) => bar(page).getByRole('combobox', { name: 'Current building', exact: true });
const plan = (page: Page) => page.getByLabel('Floor plan editor canvas');
const viewer = (page: Page) => page.getByRole('region', { name: '3D floor plan viewer', exact: true });
const alsoShow = (page: Page) => page.locator('[data-element-list]').getByRole('group', { name: 'Also show', exact: true });

/** The example with two marks on every floor, so the test can find plan positions on screen whichever floor is shown. */
async function example() {
  const file = JSON.parse(await readFile(FIXTURE, 'utf8'));
  for (const floor of file.floors) {
    floor.textAnnotations = [
      { id: `${floor.id}-a`, x: 600, y: 700, text: `${floor.id}:a`, fontSize: 16, rotation: 0, color: '#123456' },
      { id: `${floor.id}-b`, x: 1100, y: 1000, text: `${floor.id}:b`, fontSize: 16, rotation: 0, color: '#123456' },
    ];
  }
  return file;
}
/** The same file as an editor that has never heard of plots would get it: no boundary, no roofs. */
async function withoutPlotFields() {
  const file = await example();
  delete file.site.boundary;
  for (const floor of file.floors) delete floor.roof;
  return file;
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('o3d_locale', 'en');
      localStorage.setItem('o3d_theme', 'light');
      localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    } catch { /* the first assertion fails then */ }
    const onPlan = (ctx: CanvasRenderingContext2D) => ctx.canvas.getAttribute('aria-label') === 'Floor plan editor canvas';
    // Where the plan canvas draws each text note, in page coordinates, and the dash patterns it has used.
    const state = ((window as any).__plot = { labels: {} as Record<string, Spot>, dashes: [] as string[] });
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (onPlan(this)) {
        const box = this.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        state.labels[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
    const dash = CanvasRenderingContext2D.prototype.setLineDash;
    CanvasRenderingContext2D.prototype.setLineDash = function (pattern: number[]) {
      if (onPlan(this)) state.dashes.push(pattern.join(','));
      return dash.call(this, pattern);
    };
  });
}

async function importPlan(page: Page, file: { name: string }) {
  await page.goto('/editor');
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(bar(page).getByRole('button', { name: file.name, exact: true })).toBeVisible();
}
const frames = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

/** Plan centimetres → page pixels for the floor being shown, once its view has settled. `scale` is pixels per centimetre. */
async function mapping(page: Page, floorId: string) {
  const read = () => page.evaluate(id => {
    const labels = (window as any).__plot.labels, a = labels[`${id}:a`], b = labels[`${id}:b`];
    return a && b ? [a.x, a.y, b.x, b.y].map(v => Math.round(v * 10) / 10).join(',') : '';
  }, floorId);
  let last = '';
  await expect.poll(async () => {
    await frames(page);
    const now = await read(), settled = now !== '' && now === last;
    last = now;
    return settled;
  }, { timeout: 15_000 }).toBe(true);
  const [ax, ay, bx] = last.split(',').map(Number), scale = (bx - ax) / 500;
  return Object.assign((x: number, y: number): Spot => ({ x: ax + (x - 600) * scale, y: ay + (y - 700) * scale }), { scale });
}

/** Whether the plan canvas has drawn the boundary's dash pattern since the record was cleared and the plan redrawn. */
async function drawsBoundary(page: Page) {
  await page.evaluate(() => { (window as any).__plot.dashes = []; });
  const box = (await plan(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 120);
  await page.mouse.move(box.x + box.width / 2 + 9, box.y + 126);
  await frames(page);
  return page.evaluate(pattern => ((window as any).__plot.dashes as string[]).includes(pattern), BOUNDARY_DASH);
}

/**
 * The darkest pixel of each column in a band along a level stretch of the plan, 3 px above and below it:
 * the sum of red, green and blue, so paper is high and ink is low.
 */
function band(page: Page, from: Spot, to: Spot) {
  return page.evaluate(({ from, to }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Floor plan editor canvas"]')!, box = canvas.getBoundingClientRect();
    const sx = canvas.width / box.width, sy = canvas.height / box.height;
    const left = Math.round((from.x - box.x) * sx), right = Math.round((to.x - box.x) * sx), middle = Math.round((from.y - box.y) * sy), reach = Math.ceil(3 * sy);
    const { data, width } = canvas.getContext('2d')!.getImageData(left, middle - reach, right - left, 2 * reach + 1);
    return Array.from({ length: width }, (_, x) => {
      let darkest = 765;
      for (let y = 0; y <= 2 * reach; y++) { const i = (y * width + x) * 4; darkest = Math.min(darkest, data[i] + data[i + 1] + data[i + 2]); }
      return darkest;
    });
  }, { from, to });
}
/**
 * The share of columns that are clearly darker in `drawn` than in `bare`. A line 1.5 px wide is at least 290
 * darker than paper here; 60 leaves room for a renderer that draws thin lines much lighter, as CI's does.
 */
const inked = (drawn: number[], bare: number[]) => drawn.filter((value, i) => bare[i] - value > 60).length / drawn.length;

async function exported(page: Page) {
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

type Scene = { scope: string; meshes: { material: string; vertices: number[][]; faces: number[][] }[] };
async function scene(page: Page): Promise<Scene> {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Blender Scene', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
/** Metres, as the render scene has them: [min x, max x, min height, max height, min z, max z]. */
const extent = (mesh: Scene['meshes'][number]) => [0, 1, 2].flatMap(axis => { const values = mesh.vertices.map(v => v[axis]); return [Math.min(...values), Math.max(...values)]; });
/** What stands on top of the walls (250 cm high in the example): the roofs, by where they are, from left to right. */
const roofsIn = (found: Scene) => found.meshes.filter(mesh => mesh.material === 'proxy' && Math.min(...mesh.vertices.map(v => v[1])) > 2.49).map(extent)
  .sort((a, b) => a[0] - b[0]);
/** The same extents to within 2 mm. */
const sameExtents = (found: number[][], wanted: number[][]) => found.length === wanted.length && found.every((box, i) => box.every((value, j) => Math.abs(value - wanted[i][j]) <= 0.002));
const tan = (degrees: number) => Math.tan(degrees * Math.PI / 180);

async function open3D(page: Page) {
  await bar(page).getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toHaveAttribute('data-rendered', 'true', { timeout: 60_000 });
}
/** A cheap digest of the 3D picture once it has stopped changing between frames. */
async function picture(page: Page): Promise<string> {
  const canvas = page.locator('canvas[data-plan3d-canvas="true"]');
  const digest = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = 160; probe.height = 100;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0, probe.width, probe.height);
    const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
    let hash = 0;
    for (let i = 0; i < data.length; i++) hash = (hash * 31 + data[i]) | 0;
    return String(hash);
  });
  let previous = await digest();
  for (let attempt = 0; attempt < 20; attempt++) {
    await frames(page);
    const next = await digest();
    if (next === previous) return next;
    previous = next;
  }
  return previous;
}

test('the plot boundary is drawn under the plan on every floor, and its "Also show" row hides it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  const file = await example();
  await importPlan(page, file);

  // The first view holds the whole plot: both far corners of the boundary (0,0 and 26 m, 16 m) are on the canvas.
  let at = await mapping(page, 'house-eg');
  const canvas = (await plan(page).boundingBox())!;
  for (const corner of [at(0, 0), at(2600, 1600)]) {
    expect(corner.x).toBeGreaterThan(canvas.x + 30); expect(corner.x).toBeLessThan(canvas.x + canvas.width);
    expect(corner.y).toBeGreaterThan(canvas.y + 30); expect(corner.y).toBeLessThan(canvas.y + canvas.height);
  }
  const fitted = at.scale;

  // A stretch of the top edge (y = 0), four metres from the nearest wall: dashes there with the row on, none with it off.
  const stretch = () => [at(500, 0), at(2100, 0)] as const;
  const shown = await band(page, ...stretch());
  expect(await drawsBoundary(page)).toBe(true);

  await openElementList(page);
  await expect(alsoShow(page).getByRole('checkbox')).toHaveCount(4);
  const row = alsoShow(page).getByRole('checkbox', { name: 'Plot boundary', exact: true });
  await expect(row).toBeChecked();
  await row.uncheck();
  await closeElementList(page);
  const start = at(500, 0);
  at = await mapping(page, 'house-eg');
  expect(at.scale).toBeCloseTo(fitted, 4); // hiding it moves nothing
  expect(Math.abs(at(500, 0).x - start.x) + Math.abs(at(500, 0).y - start.y)).toBeLessThan(0.3);
  const hidden = await band(page, ...stretch());
  expect(await drawsBoundary(page)).toBe(false);
  // Dash, dot and gaps: well over a third of the stretch carries ink that is gone without the boundary.
  expect(inked(shown, hidden)).toBeGreaterThan(0.35);
  expect(inked(hidden, hidden)).toBe(0);

  // "Show whole plan" follows what is drawn: without the boundary it fits the buildings, closer in.
  await page.getByRole('button', { name: 'Show whole plan', exact: true }).click();
  at = await mapping(page, 'house-eg');
  expect(at.scale).toBeGreaterThan(fitted * 1.15);
  const close = at.scale;

  // Shown again it is drawn again without moving the view, and "Show whole plan" holds the plot as at first.
  await setShown(page, 'Plot boundary', true);
  at = await mapping(page, 'house-eg');
  expect(at.scale).toBeCloseTo(close, 4);
  expect(await drawsBoundary(page)).toBe(true);
  await page.getByRole('button', { name: 'Show whole plan', exact: true }).click();
  at = await mapping(page, 'house-eg');
  expect(at.scale).toBeCloseTo(fitted, 3);
  expect(Math.abs(at(500, 0).x - start.x) + Math.abs(at(500, 0).y - start.y)).toBeLessThan(1);
  expect(inked(await band(page, ...stretch()), hidden)).toBeGreaterThan(0.35);

  // It is the same outline on the garage's plan and on the plot's own floor, which has no walls of its own.
  for (const [building, floorId] of [['Garage', 'garage-eg'], ['Plot', 'plot']] as const) {
    await switcher(page).selectOption({ label: building });
    at = await mapping(page, floorId);
    expect(await drawsBoundary(page)).toBe(true);
    const drawn = await band(page, at(500, 1600), at(2100, 1600)); // the bottom edge this time
    await setShown(page, 'Plot boundary', false);
    at = await mapping(page, floorId);
    expect(inked(drawn, await band(page, at(500, 1600), at(2100, 1600)))).toBeGreaterThan(0.35);
    await setShown(page, 'Plot boundary', true);
  }
  await expect(page.getByText('Start building your floor plan')).toHaveCount(0);

  // The boundary is no element: a click on it selects nothing, Delete and a drag change nothing.
  await switcher(page).selectOption({ label: 'House' });
  at = await mapping(page, 'house-eg');
  const onLine = at(1300, 0);
  await page.mouse.click(onLine.x, onLine.y);
  await expect(page.locator('[data-plan-properties]').getByText('Wall', { exact: false })).toHaveCount(0);
  await plan(page).press('Delete');
  await page.mouse.move(onLine.x, onLine.y);
  await page.mouse.down();
  await page.mouse.move(onLine.x + 30, onLine.y + 50, { steps: 4 });
  await page.mouse.up();
  const saved = await exported(page);
  expect(saved.site).toEqual(file.site);
  expect(saved.floors.map((floor: any) => [floor.id, floor.roof, floor.walls.length])).toEqual(file.floors.map((floor: any) => [floor.id, floor.roof, floor.walls.length]));
  expect(JSON.stringify(saved)).not.toMatch(/plotBoundary/);
  expect(errors).toEqual([]);
});

test('the 3D view of all floors shows the three roofs; the Roofs button hides them; one floor alone has none', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  await importPlan(page, await example());
  await mapping(page, 'house-eg');
  await open3D(page);
  const roofsButton = viewer(page).getByRole('button', { name: 'Roofs', exact: true });
  const stack = (name: 'Show All Floors Stacked' | 'Active Floor Only') => viewer(page).getByRole('button', { name, exact: true });

  // The house's floor alone: walls and floor, no roof over the rooms and no Roofs button.
  await expect(roofsButton).toHaveCount(0);
  let found = await scene(page);
  expect(found.scope).toBe('active-floor');
  expect(roofsIn(found)).toEqual([]);

  // All floors: a roof on each of the three buildings, where its values put it.
  await stack('Show All Floors Stacked').click();
  await expect(roofsButton).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => roofsIn(found = await scene(page)).length).toBe(3);
  expect(found.scope).toBe('stacked-floors');
  const wanted = [
    // House: walls 30 thick round 4–14 m by 4–12 m, overhang 40; a gable at 35° along x: the ridge tan 35° × 4.55 m above the eaves.
    [3.45, 14.55, 2.5, 2.5 + tan(35) * 4.55, 3.45, 12.55],
    // Walkway: walls 15 thick from 14 to 17 m at 7.4 and 8.6 m, overhang 10; a shed at 10° across 1.55 m.
    [13.9, 17.1, 2.5, 2.5 + tan(10) * 1.55, 7.225, 8.775],
    // Garage: walls 24 thick round 17–23 m by 5–11 m, overhang 20; a flat slab 20 cm thick.
    [16.68, 23.32, 2.5, 2.7, 4.68, 11.32],
  ];
  expect(sameExtents(roofsIn(found), wanted), JSON.stringify(roofsIn(found))).toBe(true);
  const withRoofs = await picture(page);

  // Roofs off: the same floors without them, and a different picture; on again, they are back.
  await roofsButton.click();
  await expect(roofsButton).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => roofsIn(await scene(page)).length).toBe(0);
  await expect.poll(() => picture(page)).not.toBe(withRoofs);
  await roofsButton.click();
  await expect(roofsButton).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => roofsIn(await scene(page)).length).toBe(3);

  // Another building and the other look of the other floors: still three roofs, and the button stays.
  await switcher(page).selectOption({ label: 'Garage' });
  await viewer(page).getByRole('group', { name: 'Other floors', exact: true }).getByRole('button', { name: 'Solid', exact: true }).click();
  await expect(roofsButton).toBeVisible();
  await expect.poll(async () => roofsIn(await scene(page)).length).toBe(3);

  // On a phone it is whole, inside the picture, and clear of the controls at the bottom left and of its neighbour.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(roofsButton).toBeVisible();
  const box = (await roofsButton.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  for (const other of [viewer(page).getByRole('button', { name: 'Export Blender Scene', exact: true }), viewer(page).getByRole('button', { name: 'Lighting Controls', exact: true }),
    viewer(page).getByRole('group', { name: 'Other floors', exact: true })]) {
    const near = (await other.boundingBox())!;
    const overlap = Math.min(box.x + box.width, near.x + near.width) - Math.max(box.x, near.x) > 0 && Math.min(box.y + box.height, near.y + near.height) - Math.max(box.y, near.y) > 0;
    expect(overlap).toBe(false);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // The button belongs to the view of all floors.
  await stack('Active Floor Only').click();
  await expect(roofsButton).toHaveCount(0);
  expect(roofsIn(await scene(page))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a click in 3D passes through a roof to the furniture under it', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  // A room with a coffee table at its centre (the fixture of the 3D editing tests), under a hip roof.
  const file = JSON.parse(await readFile('tests/fixtures/viewer-editing.openplan.json', 'utf8'));
  file.floors[0].roof = { shape: 'hip', pitch: 30, overhang: 30 };
  await importPlan(page, file);
  await open3D(page);
  const canvas = page.locator('canvas[data-plan3d-canvas="true"]');
  const centre = async () => { const box = (await canvas.boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
  const heading = page.getByRole('heading', { name: /Coffee Table Properties/ });
  const moveHandle = page.getByRole('button', { name: 'Move across the floor', exact: true });

  // The floor alone has no roof: Top-Down View puts the table at the middle of the picture, and a click selects it.
  await viewer(page).getByRole('button', { name: 'Edit Mode', exact: true }).click();
  await viewer(page).getByRole('button', { name: 'Top-Down View', exact: true }).click();
  await canvas.click();
  await expect(heading).toBeVisible();

  // All floors: the roof is now over the table, which stays selected. Its Move handle stands 40 px below it.
  await viewer(page).getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
  await expect(viewer(page).getByRole('button', { name: 'Roofs', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => roofsIn(await scene(page)).length).toBe(1);
  await viewer(page).getByRole('button', { name: 'Top-Down View', exact: true }).click();
  await expect(heading).toBeVisible();
  await expect(moveHandle).toBeVisible();
  let last = '', offset = { x: 0, y: 0 };
  await expect.poll(async () => {
    await frames(page);
    const handle = (await moveHandle.boundingBox())!, middle = await centre();
    offset = { x: handle.x + handle.width / 2 - middle.x, y: handle.y + handle.height / 2 - 40 - middle.y };
    const now = `${Math.round(offset.x)},${Math.round(offset.y)}`, settled = now === last;
    last = now;
    return settled;
  }).toBe(true);

  // Nothing selected (the Properties panel closes and the picture widens; the scene keeps its size and its middle).
  await page.keyboard.press('Escape');
  await expect(heading).toHaveCount(0);
  await expect(moveHandle).toBeHidden();
  let middle = await centre();
  await expect.poll(async () => { await frames(page); const now = await centre(), settled = now.x === middle.x && now.y === middle.y; middle = now; return settled; }).toBe(true);

  // A click where the table is, on the roof that covers it, selects the table.
  await page.mouse.click(middle.x + offset.x, middle.y + offset.y);
  await expect(heading).toBeVisible();
  expect(errors).toEqual([]);
});

test('a project without a boundary and roofs has no Plot boundary row, no Roofs button and no roof', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  const file = await withoutPlotFields();
  await importPlan(page, file);
  const at = await mapping(page, 'house-eg');

  // 2D: no dash-dot outline, three rows under "Also show" as in every other project, and the view fits the buildings.
  expect(await drawsBoundary(page)).toBe(false);
  await openElementList(page);
  await expect(alsoShow(page).getByRole('checkbox')).toHaveCount(3);
  await expect(alsoShow(page).getByRole('checkbox', { name: 'Plot boundary', exact: true })).toHaveCount(0);
  await closeElementList(page);
  // The buildings (3.85 m to 23.12 m) fill the width, as before these fields were read; with the plot they would take under two thirds.
  const canvas = (await plan(page).boundingBox())!;
  expect(at(2312, 0).x - at(385, 0).x).toBeGreaterThan(canvas.width * 0.75);

  // 3D, all floors: no Roofs button and nothing on top of the walls.
  await open3D(page);
  await viewer(page).getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
  await expect(viewer(page).getByRole('group', { name: 'Other floors', exact: true })).toBeVisible();
  await expect(viewer(page).getByRole('button', { name: 'Roofs', exact: true })).toHaveCount(0);
  const found = await scene(page);
  expect(found.scope).toBe('stacked-floors');
  expect(roofsIn(found)).toEqual([]);
  expect(found.meshes.every(mesh => Math.max(...mesh.vertices.map(v => v[1])) < 2.51)).toBe(true);

  // And the file gains nothing.
  await bar(page).getByRole('button', { name: '2D', exact: true }).click();
  await expect(plan(page)).toBeVisible();
  expect(JSON.stringify(await exported(page))).not.toMatch(/"roof"|boundary/i);
  expect(errors).toEqual([]);
});
