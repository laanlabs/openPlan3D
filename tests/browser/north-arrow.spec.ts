import { expect, test, type Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { savedProjects } from './storage';

// A north arrow for the plan: one north direction for the project, shown as a symbol that is placed on
// the plan, turned by its handle or by typed degrees, and carried into the exports.

type Spot = { x: number; y: number };
const CANVAS = 'canvas[aria-label="Floor plan editor canvas"]';
// utils/northArrow.ts: circle radius 30 cm, letter 46.5 cm from the centre, symbol extent 60 cm, 40 cm clear of the plan.
const LETTER = 46.5, EXTENT = 60, GAP = 40;

async function openPlan(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record where the plan canvas draws each label, in page coordinates.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const box = this.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        ((window as any).__labels ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  // The fixture's room spans 0…600 × 0…400 cm with 20 cm walls. Two notes give the plan's place and scale on screen.
  floor.textAnnotations = [
    { id: 'hall', x: 150, y: 130, text: 'Hall', fontSize: 16, rotation: 0, color: '#123456' },
    { id: 'pantry', x: 450, y: 330, text: 'Pantry', fontSize: 16, rotation: 0, color: '#123456' },
  ];
  expect(plan.north).toBeUndefined();
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'north.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  /** The plan as the canvas shows it after its next frames: where a plan point is on the page, the zoom, and where "N" was drawn. */
  async function view() {
    await page.evaluate(() => new Promise<void>(resolve => { (window as any).__labels = {}; requestAnimationFrame(() => requestAnimationFrame(() => resolve())); }));
    // Anything that redraws the plan: the pointer moving over it.
    const box = (await page.locator(CANVAS).boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height - 60);
    await page.mouse.move(box.x + 44, box.y + box.height - 64);
    await expect.poll(() => page.evaluate(() => { const l = (window as any).__labels ?? {}; return !!l.Hall && !!l.Pantry; })).toBe(true);
    const labels = await page.evaluate(() => (window as any).__labels as Record<string, Spot>);
    const hall = labels.Hall, zoom = (labels.Pantry.x - hall.x) / 300;
    const at = (x: number, y: number): Spot => ({ x: hall.x + (x - 150) * zoom, y: hall.y + (y - 130) * zoom });
    const plan = (spot: Spot): Spot => ({ x: 150 + (spot.x - hall.x) / zoom, y: 130 + (spot.y - hall.y) / zoom });
    return { at, zoom, box, letter: labels.N ? plan(labels.N) : null };
  }
  // The plan draws once where it was imported and is fitted to the canvas a frame later: wait for the room in the middle.
  await expect.poll(async () => {
    const { at, box } = await view(), middle = at(300, 200);
    return Math.abs(middle.x - (box.x + box.width / 2)) < 60 && Math.abs(middle.y - (box.y + box.height / 2)) < 60;
  }).toBe(true);

  /** Centre of the arrow in plan centimetres, from where its letter is drawn; null when no arrow is drawn. */
  async function arrow(angle: number) {
    const { letter } = await view();
    if (!letter) return null;
    const a = angle * Math.PI / 180;
    return { x: letter.x - Math.sin(a) * LETTER, y: letter.y + Math.cos(a) * LETTER };
  }
  async function download(name: string) {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name, exact: true }).click();
    return readFile((await (await pending).path())!, 'utf8');
  }
  const north = async () => JSON.parse(await download('Download JSON')).north;
  return { view, arrow, download, north };
}

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings.getByRole('heading', { name: 'North arrow', exact: true })).toBeVisible();
  return settings;
}

const near = (actual: Spot | null | undefined, expected: Spot, tolerance = 3) => {
  expect(actual, 'a position').toBeTruthy();
  expect(Math.abs(actual!.x - expected.x), `x = ${actual!.x}, expected ${expected.x}`).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual!.y - expected.y), `y = ${actual!.y}, expected ${expected.y}`).toBeLessThanOrEqual(tolerance);
};

test('north is set in Settings, shown on the plan, moved and turned by dragging, undone, saved and exported', async ({ page, browserName }) => {
  test.setTimeout(180_000);
  const { view, arrow, download, north } = await openPlan(page);
  const undo = page.getByRole('button', { name: 'Undo', exact: true }), redo = page.getByRole('button', { name: 'Redo', exact: true });
  const properties = page.locator('[data-plan-properties]');

  // A project without north draws no arrow and exports none.
  expect(await arrow(0)).toBeNull();
  expect(await download('Export as SVG')).not.toContain('north-arrow');

  // Settings → Project: turn the arrow on, then type 30 degrees. Both controls are reached and worked from the keyboard.
  let settings = await openSettings(page);
  const show = settings.getByRole('checkbox', { name: 'Show north arrow on the plan', exact: true });
  await expect(show).not.toBeChecked();
  await show.focus();
  await page.keyboard.press('Space');
  await expect(show).toBeChecked();
  const degrees = settings.getByRole('textbox', { name: 'North direction (°)', exact: true });
  await expect(degrees).toHaveValue('0');
  await degrees.fill('north');
  await degrees.press('Enter');
  await expect(settings.getByRole('alert')).toHaveText('Enter the degrees as a number, such as 30.');
  await degrees.fill('30');
  await degrees.press('Enter');
  await expect(settings.getByRole('alert')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  expect(await north()).toEqual({ angle: 30 });

  // On the plan: beside the top right corner of the room (outer face of the walls at x = 610, y = −10), pointing 30° right of up.
  const automatic = { x: 610 + GAP + EXTENT, y: -10 + EXTENT };
  near(await arrow(30), automatic);

  // Undo and Redo: the angle and the switch are one step each.
  await undo.click();
  expect(await north()).toEqual({ angle: 0 });
  near(await arrow(0), automatic);
  await undo.click();
  expect(await north()).toBeUndefined();
  expect(await arrow(0)).toBeNull();
  await redo.click();
  await redo.click();
  expect(await north()).toEqual({ angle: 30 });
  near(await arrow(30), automatic);

  // Drag the symbol into the room: it is selected, moves by as far as the pointer travels (one Undo step) and keeps its place.
  let shown = await view();
  const from = shown.at(automatic.x, automatic.y), to = shown.at(automatic.x - 260, automatic.y + 150);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await expect(properties.getByRole('heading', { name: 'North arrow', exact: true })).toBeVisible();
  const moved = await north();
  expect(moved.angle).toBe(30);
  near(moved.position, { x: automatic.x - 260, y: automatic.y + 150 }, 12); // the grid may round it
  near(await arrow(30), moved.position);
  await undo.click();
  expect(await north()).toEqual({ angle: 30 });
  await redo.click();
  expect(await north()).toEqual(moved);

  // Properties has the same controls as Settings: typed degrees and 15° steps.
  shown = await view();
  await page.mouse.click(shown.at(moved.position.x, moved.position.y).x, shown.at(moved.position.x, moved.position.y).y);
  await expect(properties.getByRole('heading', { name: 'North arrow', exact: true })).toBeVisible();
  expect(await north()).toEqual(moved); // a click does not move it
  const typed = properties.getByRole('textbox', { name: 'North direction (°)', exact: true });
  await expect(typed).toHaveValue('30');
  if (process.env.NORTH_SCREENSHOT_DIR && browserName === 'chromium') await page.screenshot({ path: `${process.env.NORTH_SCREENSHOT_DIR}/north-arrow-selected.png` });
  await typed.fill('-45°');
  await typed.press('Enter');
  await expect(typed).toHaveValue('315');
  expect(await north()).toEqual({ ...moved, angle: 315 });
  for (let i = 0; i < 3; i++) await properties.getByRole('button', { name: 'Turn 15° clockwise', exact: true }).click();
  await expect(typed).toHaveValue('0');
  await properties.getByRole('button', { name: 'Turn 15° anticlockwise', exact: true }).click();
  expect(await north()).toEqual({ ...moved, angle: 345 });
  await typed.fill('30');
  await typed.press('Enter');
  expect(await north()).toEqual(moved);

  // Drag the round handle: north follows the pointer in whole degrees, and in 15° steps while Shift is held.
  await page.mouse.click(shown.at(moved.position.x, moved.position.y).x, shown.at(moved.position.x, moved.position.y).y);
  shown = await view();
  const a = 30 * Math.PI / 180, reach = EXTENT + 16 / shown.zoom;
  const handle = shown.at(moved.position.x + Math.sin(a) * reach, moved.position.y - Math.cos(a) * reach);
  const towards = (angle: number) => shown.at(moved.position.x + Math.sin(angle * Math.PI / 180) * 150, moved.position.y - Math.cos(angle * Math.PI / 180) * 150);
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(towards(70).x, towards(70).y, { steps: 5 });
  await page.mouse.move(towards(100).x, towards(100).y, { steps: 5 });
  await expect(typed).toHaveValue('100');
  await page.keyboard.down('Shift');
  await page.mouse.move(towards(101).x, towards(101).y);
  await expect(typed).toHaveValue('105');
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await north()).toEqual({ ...moved, angle: 105 });
  near(await arrow(105), moved.position);
  await undo.click();
  expect(await north()).toEqual(moved);
  await redo.click();
  expect(await north()).toEqual({ ...moved, angle: 105 });

  // Save and reload: the same north comes back and is drawn.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => Object.values(await savedProjects(page)).filter((p: any) => p.name === 'QA Connected Dimensions').map((p: any) => p.north)).toEqual([{ ...moved, angle: 105 }]);
  await page.reload();
  expect(await north()).toEqual({ ...moved, angle: 105 });
  near(await arrow(105), moved.position);

  // SVG: the arrow is in the file with its angle; hidden with the Text notes layer; back with it.
  let svg = await download('Export as SVG');
  expect(svg).toContain('<g id="north-arrow" data-north-angle="105"');
  expect(svg).toMatch(/<text [^>]*>N<\/text>/);
  const layers = page.getByTitle('Layer Visibility', { exact: true });
  await layers.press('Enter');
  await page.getByRole('checkbox', { name: 'Text notes', exact: true }).uncheck();
  await layers.press('Enter');
  expect(await page.evaluate(() => new Promise(resolve => { (window as any).__labels = {}; requestAnimationFrame(() => requestAnimationFrame(() => resolve((window as any).__labels.N ?? null))); }))).toBeNull();
  svg = await download('Export as SVG');
  expect(svg).not.toContain('north-arrow');
  await layers.press('Enter');
  await page.getByRole('checkbox', { name: 'Text notes', exact: true }).check();
  await layers.press('Enter');
  near(await arrow(105), moved.position);

  // Return to the automatic place; Delete on the selected arrow hides it and keeps the direction.
  shown = await view();
  await page.mouse.click(shown.at(moved.position.x, moved.position.y).x, shown.at(moved.position.x, moved.position.y).y);
  await properties.getByRole('button', { name: 'Return to automatic position', exact: true }).click();
  expect(await north()).toEqual({ angle: 105 });
  near(await arrow(105), automatic);
  await page.getByRole('button', { name: 'Save', exact: true }).press('Escape'); // deselect: Properties closes and the canvas is full width again
  await expect(properties).toBeHidden();
  shown = await view();
  await page.mouse.click(shown.at(automatic.x, automatic.y).x, shown.at(automatic.x, automatic.y).y);
  await expect(properties.getByRole('heading', { name: 'North arrow', exact: true })).toBeVisible();
  await page.keyboard.press('Delete');
  expect(await north()).toEqual({ angle: 105, showArrow: false });
  expect(await arrow(105)).toBeNull();
  await expect(properties).toBeHidden();

  // Settings still has the direction; removing it returns the project to how it was.
  settings = await openSettings(page);
  await expect(settings.getByRole('textbox', { name: 'North direction (°)', exact: true })).toHaveValue('105');
  await expect(settings.getByRole('checkbox', { name: 'Show north arrow on the plan', exact: true })).not.toBeChecked();
  await settings.getByRole('button', { name: 'Remove north direction', exact: true }).click();
  await page.keyboard.press('Escape');
  expect(await north()).toBeUndefined();
});

test('the arrow follows the theme on screen and is in the PNG, the print sheet and the DXF', async ({ page, browserName }) => {
  test.setTimeout(120_000);
  const { view, arrow, download, north } = await openPlan(page);
  const settings = await openSettings(page);
  const degrees = settings.getByRole('textbox', { name: 'North direction (°)', exact: true });
  await degrees.fill('30');
  await degrees.press('Enter');
  await page.keyboard.press('Escape');
  expect(await north()).toEqual({ angle: 30 });
  const automatic = { x: 610 + GAP + EXTENT, y: -10 + EXTENT };
  near(await arrow(30), automatic);

  // Light and dark: the symbol is drawn in the canvas ink of the theme.
  const brightest = async () => {
    const shown = await view(), spot = shown.at(automatic.x - 6, automatic.y + 4); // inside the filled half of the needle
    return page.locator(CANVAS).evaluate((canvas: HTMLCanvasElement, at) => {
      const box = canvas.getBoundingClientRect(), x = Math.round((at.x - box.x) * canvas.width / box.width), y = Math.round((at.y - box.y) * canvas.height / box.height);
      const [r, g, b] = canvas.getContext('2d')!.getImageData(x, y, 1, 1).data;
      return (r + g + b) / 3;
    }, spot);
  };
  const shots = process.env.NORTH_SCREENSHOT_DIR;
  if (shots) await mkdir(shots, { recursive: true });
  expect(await brightest()).toBeLessThan(110);
  if (shots && browserName === 'chromium') await page.screenshot({ path: `${shots}/north-arrow-light.png` });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect.poll(brightest).toBeGreaterThan(150);
  if (shots && browserName === 'chromium') await page.screenshot({ path: `${shots}/north-arrow-dark.png` });

  // Exports do not follow the theme. DXF: its own layer, with the letter.
  const dxf = await download('Export as DXF');
  expect(dxf).toMatch(/\nCIRCLE\n[\s\S]{0,80}?\n8\nNORTH\n10\n710(\.\d+)?\n20\n-50(\.\d+)?\n/);
  expect(dxf).toMatch(/\n8\nNORTH\n[\s\S]{0,60}?\n1\nN\n/);

  // PNG and the print sheet draw the letter on their own canvases.
  await page.evaluate(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest: [number, number, number?]) {
      if (this.canvas.getAttribute('aria-label') !== 'Floor plan editor canvas') ((window as any).__sheetText ??= []).push(`${text}|${this.font}|${this.fillStyle}`);
      return (fill as any).call(this, text, ...rest.filter(value => value !== undefined));
    };
  });
  const sheetLetters = () => page.evaluate(() => ((window as any).__sheetText ?? []).filter((entry: string) => entry.startsWith('N|')));
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export 2D as PNG', exact: true }).click();
  await png;
  expect(await sheetLetters()).toEqual(['N|bold 21px sans-serif|#1e293b']);
  await page.evaluate(() => { (window as any).__sheetText = []; });
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: 'Print Layout', exact: true }).click();
  const print = page.getByRole('dialog', { name: 'Print Preview', exact: true });
  await expect(print.locator('canvas')).toBeVisible();
  await expect.poll(async () => (await sheetLetters()).length).toBeGreaterThan(0);
  expect((await sheetLetters()).every((entry: string) => entry.endsWith('|#1e293b'))).toBe(true);
  await expect(print.getByRole('alert')).toHaveCount(0); // the sheet with the arrow fits the page
  await print.getByRole('button', { name: 'Close', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });

});

test('one finger drags the arrow', async ({ page }) => {
  // Desktop Firefox and WebKit cannot build touch events in a page; the canvas turns touches into the same mouse path tested above.
  await page.goto('/editor');
  test.skip(!(await page.evaluate(() => { try { new Touch({ identifier: 1, target: document.body }); return typeof TouchEvent === 'function'; } catch { return false; } })), 'no synthetic touch events in this engine');
  const { view, arrow, north } = await openPlan(page);
  const settings = await openSettings(page);
  const degrees = settings.getByRole('textbox', { name: 'North direction (°)', exact: true });
  await degrees.fill('30');
  await degrees.press('Enter');
  await page.keyboard.press('Escape');
  const automatic = { x: 610 + GAP + EXTENT, y: -10 + EXTENT };
  near(await arrow(30), automatic);
  const shown = await view(), from = shown.at(automatic.x, automatic.y), to = shown.at(automatic.x - 40, automatic.y + 180);
  const touch = (type: string, spot: Spot) => page.locator(CANVAS).evaluate((canvas, [type, x, y]) => {
    const point = new Touch({ identifier: 1, target: canvas, clientX: x as number, clientY: y as number });
    const lifted = type === 'touchend';
    canvas.dispatchEvent(new TouchEvent(type as string, { bubbles: true, cancelable: true, touches: lifted ? [] : [point], targetTouches: lifted ? [] : [point], changedTouches: [point] }));
  }, [type, spot.x, spot.y] as const);
  await touch('touchstart', from);
  for (const step of [0.25, 0.5, 0.75, 1]) await touch('touchmove', { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step });
  await touch('touchend', to);
  const moved = await north();
  near(moved.position, { x: automatic.x - 40, y: automatic.y + 180 }, 12);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await north()).toEqual({ angle: 30 });
});
