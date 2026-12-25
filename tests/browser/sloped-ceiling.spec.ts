import { expect, test, type Page } from '@playwright/test';

// Issue #207: a room whose wall tops lie in one sloped plane has a ceiling in 3D. Three rooms side by side
// (level walls, one slope, a ridge), each with a saved walkthrough view that stands in the room and looks
// up: the first two show a ceiling, the ridge room stays open to the sky.
test.describe.configure({ timeout: 240_000 });

type Corner = [x: number, y: number, height: number];
const loop = (id: string, corners: Corner[]) => corners.map(([x, y, h], i) => {
  const [nx, ny, nh] = corners[(i + 1) % corners.length];
  return { id: `${id}-${i}`, start: { x, y }, end: { x: nx, y: ny }, thickness: 20, height: Math.max(h, nh), startHeight: h, endHeight: nh, color: '#cccccc' };
});
/** Standing at (x, 200), 160 cm up, looking 60° upwards along the plan's x axis. */
const lookUp = (id: string, name: string, x: number) => ({ id, name, floorId: 'f0', mode: 'walk',
  position: { x, y: 200, z: 160 }, target: { x: x + 50, y: 200, z: 160 + 86.6 }, fov: 50 });
function plan(slope: Corner[]) {
  return {
    id: 'sloped-ceiling', name: 'Sloped ceiling', activeFloorId: 'f0', createdAt: '2026-12-25T00:00:00.000Z', updatedAt: '2026-12-25T00:00:00.000Z',
    floors: [{ id: 'f0', name: 'Ground Floor', level: 0, rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [],
      measurements: [], annotations: [], textAnnotations: [], groups: [],
      walls: [
        ...loop('level', [[0, 0, 250], [400, 0, 250], [400, 400, 250], [0, 400, 250]]),
        ...loop('slope', slope),
        ...loop('ridge', [[1400, 0, 160], [1700, 0, 340], [2000, 0, 160], [2000, 400, 160], [1700, 400, 340], [1400, 400, 160]]),
      ] }],
    savedViews: [lookUp('view-level001', 'Level room', 150), lookUp('view-slope001', 'Sloped room', 800), lookUp('view-ridge001', 'Ridge room', 1500)],
  };
}
const SLOPE: Corner[] = [[600, 0, 160], [1200, 0, 340], [1200, 400, 340], [600, 400, 160]];
// The same room with one corner 40 cm too high: its wall tops share no plane.
const TWISTED: Corner[] = [[600, 0, 160], [1200, 0, 380], [1200, 400, 340], [600, 400, 160]];

async function open(page: Page, project: ReturnType<typeof plan>) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Mouse capture refused, as in an embedded page: the walkthrough then works without it in every browser.
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'sloped.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByRole('button', { name: project.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"][data-rendered="true"]')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Saved views', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Saved views', exact: true })).toBeVisible();
}

/** What is straight ahead in a saved view: the ceiling's off-white, or the sky's colour. */
async function ahead(page: Page, view: string): Promise<'ceiling' | 'sky' | 'other'> {
  await page.getByRole('group', { name: 'Saved views', exact: true }).locator('[data-view-open]').filter({ has: page.getByText(view, { exact: true }) }).click();
  await expect(page.getByText('Walkthrough Controls', { exact: true })).toBeVisible();
  const canvas = page.locator('canvas[data-plan3d-canvas="true"]');
  const sample = () => canvas.evaluate((node: HTMLCanvasElement) => new Promise<number[]>(resolve => requestAnimationFrame(() => {
    // The middle of the picture, read in the frame's own task so the drawing buffer is still there.
    const probe = document.createElement('canvas'); probe.width = 9; probe.height = 9;
    const ctx = probe.getContext('2d')!;
    ctx.drawImage(node, Math.floor(node.width / 2) - 4, Math.floor(node.height * 0.45) - 4, 9, 9, 0, 0, 9, 9);
    const { data } = ctx.getImageData(0, 0, 9, 9);
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 4; c++) sum[c] += data[i + c];
    resolve(sum.map(value => Math.round(value / 81)));
  })));
  // The camera glides to the view; wait until two readings a moment apart agree.
  let last = '', colour: number[] = [];
  await expect.poll(async () => {
    colour = await sample();
    const now = colour.join(','), settled = now === last && colour[3] > 0;
    last = now;
    return settled;
  }, { timeout: 30_000, intervals: [400] }).toBe(true);
  const [r, g, b] = colour;
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  if (spread <= 30 && Math.min(r, g, b) >= 40) return 'ceiling';
  return b - r >= 40 ? 'sky' : 'other';
}

test('a room under one slope has a ceiling in 3D; level rooms keep theirs and a ridge room stays open', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await open(page, plan(SLOPE));
  expect(await ahead(page, 'Level room')).toBe('ceiling');
  expect(await ahead(page, 'Sloped room')).toBe('ceiling');
  expect(await ahead(page, 'Ridge room')).toBe('sky');
  expect(errors).toEqual([]);
});

test('a room whose wall tops share no plane stays open', async ({ page }) => {
  await open(page, plan(TWISTED));
  expect(await ahead(page, 'Level room')).toBe('ceiling');
  expect(await ahead(page, 'Sloped room')).toBe('sky');
});
