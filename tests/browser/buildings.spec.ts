import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { en } from '../../src/lib/i18n/locales/en';
import { de } from '../../src/lib/i18n/locales/de';
import { ja } from '../../src/lib/i18n/locales/ja';

// Issue #176, first step: a project file may hold several buildings on one plot. The editor reads
// `buildings`, `floors[].buildingId` and `activeBuildingId` and shows them: a building switcher beside
// the floor selector, the floor list of the building being shown, the other buildings grey underneath.
// The fixture is the example from the issue: a plot, a house, a garage and a covered walkway.

type Spot = { x: number; y: number };
const FIXTURE = 'tests/fixtures/plot-two-buildings.openplan.json';
const bar = (page: Page) => page.getByTestId('top-bar');
const switcher = (page: Page) => bar(page).getByRole('combobox', { name: 'Current building', exact: true });
const floors = (page: Page) => bar(page).getByRole('combobox', { name: 'Current floor', exact: true });
const options = (select: ReturnType<typeof switcher>) => select.locator('option').allTextContents();
const shown = (select: ReturnType<typeof switcher>) => select.evaluate((el: HTMLSelectElement) => el.selectedOptions[0]?.textContent);

/** The example with two marks on every floor, so the test can find plan positions on screen whichever floor is shown. */
async function example() {
  const plan = JSON.parse(await readFile(FIXTURE, 'utf8'));
  for (const floor of plan.floors) {
    floor.textAnnotations = [
      { id: `${floor.id}-a`, x: 600, y: 700, text: `${floor.id}:a`, fontSize: 16, rotation: 0, color: '#123456' },
      { id: `${floor.id}-b`, x: 1100, y: 1000, text: `${floor.id}:b`, fontSize: 16, rotation: 0, color: '#123456' },
    ];
  }
  return plan;
}

async function prepare(page: Page, language = 'en') {
  await page.addInitScript(([code]) => {
    try {
      if (!localStorage.getItem('o3d_locale')) localStorage.setItem('o3d_locale', code);
      localStorage.setItem('o3d_theme', 'light');
      localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    } catch { /* the language check fails then */ }
    // Record where the plan canvas draws each text note, in page coordinates.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label')) {
        const box = this.canvas.getBoundingClientRect();
        const point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        ((window as any).__labels ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  }, [language]);
}

async function importPlan(page: Page, plan: unknown, words = { file: 'File', importJson: 'Import JSON' }) {
  await page.goto('/editor');
  await bar(page).getByRole('button', { name: words.file, exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: words.importJson, exact: true }).click();
  await (await chooser).setFiles({ name: 'plot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(bar(page).getByRole('button', { name: (plan as any).name, exact: true })).toBeVisible();
}

/** Plan centimetres → page pixels for the floor being shown, once its view has settled. */
async function mapping(page: Page, floorId: string) {
  const read = () => page.evaluate(id => {
    const labels = (window as any).__labels ?? {}, a = labels[`${id}:a`], b = labels[`${id}:b`];
    return a && b ? [a.x, a.y, b.x, b.y].map(v => Math.round(v * 10) / 10).join(',') : '';
  }, floorId);
  let last = '';
  await expect.poll(async () => {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const now = await read(), settled = now !== '' && now === last;
    last = now;
    return settled;
  }, { timeout: 15_000 }).toBe(true);
  const [ax, ay, bx] = last.split(',').map(Number), scale = (bx - ax) / 500;
  return (x: number, y: number): Spot => ({ x: ax + (x - 600) * scale, y: ay + (y - 700) * scale });
}

/** The plan canvas's colour at a page position. */
function pixel(page: Page, spot: Spot) {
  return page.evaluate(({ x, y }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Floor plan editor canvas"]')!, box = canvas.getBoundingClientRect();
    const data = canvas.getContext('2d')!.getImageData(Math.round((x - box.x) * canvas.width / box.width), Math.round((y - box.y) * canvas.height / box.height), 1, 1).data;
    return [data[0], data[1], data[2]];
  }, spot);
}
const light = (rgb: number[]) => rgb[0] + rgb[1] + rgb[2];
/** Same colour, give or take the grid line or wall corner that may lie under a translucent pixel. */
const near = (a: number[], b: number[]) => a.every((value, i) => Math.abs(value - b[i]) <= 28);

async function exported(page: Page) {
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
/** Where every wall and door of every floor is. */
const geometry = (plan: any) => plan.floors.map((floor: any) => [floor.id, floor.walls.map((wall: any) => [wall.id, wall.start, wall.end]), floor.doors.map((door: any) => [door.id, door.wallId, door.position])]);

/** Every control drawn in the bar that is cut off, covered or overlapping (as tests/browser/top-bar-fit.spec.ts checks). */
function barProblems(page: Page) {
  return bar(page).evaluate(element => {
    const viewport = document.documentElement.clientWidth;
    const name = (el: Element) => el.getAttribute('aria-label') || el.textContent?.trim().replace(/\s+/g, ' ') || el.getAttribute('title') || el.tagName;
    const controls = [...element.querySelectorAll('button, a, select, input')].filter(el => { const box = el.getBoundingClientRect(); return box.width > 0 && box.height > 0; });
    const boxes = controls.map(el => el.getBoundingClientRect());
    const problems: string[] = [];
    controls.forEach((el, i) => {
      const box = boxes[i];
      if (box.left < -0.5 || box.right > viewport + 0.5 || box.top < -0.5 || box.bottom > element.getBoundingClientRect().bottom + 0.5) { problems.push(`"${name(el)}" is cut off`); return; }
      const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
      if (!hit || !el.contains(hit)) problems.push(`"${name(el)}" is covered`);
      controls.forEach((other, j) => {
        if (j <= i || el.contains(other) || other.contains(el)) return;
        if (Math.min(box.right, boxes[j].right) - Math.max(box.left, boxes[j].left) > 1 && Math.min(box.bottom, boxes[j].bottom) - Math.max(box.top, boxes[j].top) > 1) problems.push(`"${name(el)}" overlaps "${name(other)}"`);
      });
    });
    if (element.scrollWidth > element.clientWidth) problems.push(`the bar needs ${element.scrollWidth} px but has ${element.clientWidth}`);
    return problems;
  });
}

test('a plot file shows a building switcher, each building\'s own floors and the other buildings in grey', async ({ page }) => {
  await prepare(page);
  await importPlan(page, await example());

  expect(await options(switcher(page))).toEqual(['Plot', 'House', 'Garage', 'Covered walkway']);
  expect(await shown(switcher(page))).toBe('House');
  expect(await options(floors(page))).toEqual(['Ground Floor']);
  // The switcher stands just before the floor selector.
  expect((await switcher(page).boundingBox())!.x).toBeLessThan((await floors(page).boundingBox())!.x);
  expect(await barProblems(page)).toEqual([]);

  // House shown: its walls in full, the garage and the walkway grey (lighter than a wall, darker than the paper).
  let at = await mapping(page, 'house-eg');
  const paper = await pixel(page, at(900, 200));
  const houseWall = await pixel(page, at(900, 400)), garageGrey = await pixel(page, at(2000, 500)), walkGrey = await pixel(page, at(1550, 740));
  expect(light(houseWall)).toBeLessThan(light(garageGrey) - 60);
  expect(light(garageGrey)).toBeLessThan(light(paper) - 40);
  expect(light(walkGrey)).toBeGreaterThan(light(houseWall) + 60); // a thin wall, so its edge may blend with the grid
  expect(light(walkGrey)).toBeLessThan(light(paper) - 20); // thin: CI's renderer blends it more than a Mac does
  expect(Math.max(...garageGrey) - Math.min(...garageGrey)).toBeLessThan(40); // grey, not a colour

  // The garage: its own floor list, its walls in full, the house grey. The view covers the whole plot either way.
  await switcher(page).selectOption({ label: 'Garage' });
  expect(await options(floors(page))).toEqual(['Garage']);
  at = await mapping(page, 'garage-eg');
  expect(near(await pixel(page, at(2000, 500)), houseWall)).toBe(true);
  expect(near(await pixel(page, at(900, 400)), garageGrey)).toBe(true);

  // The plot's own floor: everything on it is grey, and the empty-plan hint does not cover the plot.
  await switcher(page).selectOption({ label: 'Plot' });
  expect(await options(floors(page))).toEqual(['Plot']);
  at = await mapping(page, 'plot');
  expect(near(await pixel(page, at(900, 400)), garageGrey)).toBe(true);
  expect(near(await pixel(page, at(2000, 500)), garageGrey)).toBe(true);
  await expect(page.getByText('Start building your floor plan')).toHaveCount(0);

  // Screen readers hear the building with the floor.
  await switcher(page).selectOption({ label: 'Covered walkway' });
  await expect(page.locator('[aria-live]').filter({ hasText: 'Floor: Covered walkway · Walkway' })).toHaveCount(1);
});

test('nothing in another building can be selected, moved or deleted', async ({ page }) => {
  await prepare(page);
  const plan = await example();
  await importPlan(page, plan);
  const at = await mapping(page, 'house-eg');
  const canvas = page.getByLabel('Floor plan editor canvas');

  // A click on a garage wall selects nothing; Delete and a drag change nothing.
  const garageWall = at(2000, 500);
  await page.mouse.click(garageWall.x, garageWall.y);
  await expect(page.locator('[data-plan-properties]').getByText('Wall', { exact: false })).toHaveCount(0);
  await canvas.press('Delete');
  await page.mouse.move(garageWall.x, garageWall.y);
  await page.mouse.down();
  await page.mouse.move(garageWall.x + 40, garageWall.y + 60, { steps: 5 });
  await page.mouse.up();
  // A box drawn around the whole garage selects nothing either.
  const from = at(1650, 450), to = at(2350, 1150);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await canvas.press('Delete');
  let file = await exported(page);
  expect(geometry(file)).toEqual(geometry(plan));

  // The same click on a wall of the house being shown does select it, and Delete removes it: the positions are right.
  const houseWall = at(900, 400);
  await page.mouse.click(houseWall.x, houseWall.y);
  await canvas.press('Delete');
  file = await exported(page);
  expect(file.floors[1].walls.map((wall: any) => wall.id)).toEqual(['house-e', 'house-s', 'house-w']);
  expect(file.floors[2].walls).toHaveLength(4);
  await canvas.press('ControlOrMeta+z');
  expect((await exported(page)).floors[1].walls).toHaveLength(4);
});

test('a new floor joins the building being shown; undo, Look, save and reload, and the file keeps site and roofs', async ({ page }) => {
  await prepare(page);
  const plan = await example();
  await importPlan(page, plan);
  await mapping(page, 'house-eg');

  await switcher(page).selectOption({ label: 'Garage' });
  await bar(page).getByRole('button', { name: 'Add Floor', exact: true }).click();
  await bar(page).getByRole('button', { name: 'Empty floor', exact: true }).first().click();
  expect(await options(floors(page))).toEqual(['Garage', 'Floor 1']);
  expect(await shown(floors(page))).toBe('Floor 1');
  expect(await shown(switcher(page))).toBe('Garage');
  let file = await exported(page);
  expect(file.floors).toHaveLength(5);
  expect(file.floors[4]).toMatchObject({ name: 'Floor 1', level: 1, buildingId: 'garage' });
  expect('roof' in file.floors[4]).toBe(false);
  expect([file.activeBuildingId, file.activeFloorId]).toEqual(['garage', file.floors[4].id]);
  // The house still has one floor; the garage's upper floor has nothing of the house under it.
  await switcher(page).selectOption({ label: 'House' });
  expect(await options(floors(page))).toEqual(['Ground Floor']);
  // Coming back, the garage shows the floor it was left on.
  await switcher(page).selectOption({ label: 'Garage' });
  expect(await shown(floors(page))).toBe('Floor 1');
  // "Remove current floor" stays inside the building, and a building's only floor cannot be removed.
  await floors(page).selectOption({ label: 'Garage' });
  await page.getByLabel('Floor plan editor canvas').press('ControlOrMeta+z');
  expect(await options(floors(page))).toEqual(['Garage']);
  expect(await shown(switcher(page))).toBe('Garage');
  await bar(page).getByRole('button', { name: 'Add Floor', exact: true }).click();
  await expect(bar(page).getByRole('button', { name: 'Remove current floor', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByLabel('Floor plan editor canvas').press('ControlOrMeta+Shift+z');
  expect(await options(floors(page))).toEqual(['Garage', 'Floor 1']);

  // 3D shows the floor of the building being shown, as it does for any floor; the switcher works there too.
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await bar(page).getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas').first()).toBeVisible();
  await switcher(page).selectOption({ label: 'House' });
  expect(await options(floors(page))).toEqual(['Ground Floor']);
  await switcher(page).selectOption({ label: 'Garage' });
  await bar(page).getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByLabel('Floor plan editor canvas')).toBeVisible();
  expect(errors).toEqual([]);

  // Look: nothing can be changed, but another building can be shown.
  const look = bar(page).getByRole('switch', { name: 'Look: view only', exact: true });
  await look.click();
  await expect(look).toHaveAttribute('aria-checked', 'true');
  await expect(switcher(page)).toBeEnabled();
  await switcher(page).selectOption({ label: 'Covered walkway' });
  expect(await options(floors(page))).toEqual(['Walkway']);
  await look.click();
  await expect(look).toHaveAttribute('aria-checked', 'false');

  // Save, reload: the same building and floor, the same lists.
  await bar(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved ✓/);
  await page.reload();
  await expect(bar(page).getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  expect(await options(switcher(page))).toEqual(['Plot', 'House', 'Garage', 'Covered walkway']);
  expect(await shown(switcher(page))).toBe('Covered walkway');
  expect(await options(floors(page))).toEqual(['Walkway']);
  await switcher(page).selectOption({ label: 'Garage' });
  expect(await options(floors(page))).toEqual(['Garage', 'Floor 1']);

  // The file: what the editor reads and what it only keeps are all as they came, plus the new floor.
  file = await exported(page);
  expect(file.buildings).toEqual(plan.buildings);
  expect(file.site).toEqual(plan.site);
  expect(file.floors.slice(0, 4).map((floor: any) => [floor.id, floor.buildingId, floor.roof])).toEqual(plan.floors.map((floor: any) => [floor.id, floor.buildingId, floor.roof]));
  expect(file.activeBuildingId).toBe('garage');
});

test('a project without buildings has no switcher and its file gains nothing', async ({ page }) => {
  await prepare(page);
  await page.goto('/editor');
  await expect(floors(page)).toBeVisible();
  await expect(page.getByTestId('building-switcher')).toHaveCount(0);
  await expect(bar(page).getByRole('combobox')).toHaveCount(1);
  await bar(page).getByRole('button', { name: 'Add Floor', exact: true }).click();
  await bar(page).getByRole('button', { name: 'Empty floor', exact: true }).first().click();
  expect(await options(floors(page))).toEqual(['Ground Floor', 'Floor 1']);
  await floors(page).selectOption({ label: 'Ground Floor' });
  expect(JSON.stringify(await exported(page))).not.toMatch(/building/i);
  // One building that holds every floor is the same to the user: no switcher, and the file keeps its list.
  const plan = await example();
  plan.buildings = [plan.buildings[0]]; plan.floors = [plan.floors[1]]; delete plan.site;
  await importPlan(page, plan);
  await expect(floors(page)).toBeVisible();
  await expect(page.getByTestId('building-switcher')).toHaveCount(0);
  expect((await exported(page)).buildings).toEqual(plan.buildings);
});

// German is the widest language in the bar; 1366 and 1536 px are common laptops, at 1600 px the full labels return,
// and from 1760 px the two lists have their full width and the floor count is back.
for (const { language, width } of ([...[1280, 1366, 1440, 1536, 1600, 1680, 1760, 1920].map(width => ({ language: 'de', width })), { language: 'en', width: 1280 }, { language: 'ja', width: 1280 }] as { language: 'en' | 'de' | 'ja'; width: number }[])) {
  test(`the top bar still fits with the switcher at ${width} px in ${language}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await prepare(page, language);
    const plan = await example();
    plan.name = 'Einfamilienhaus Musterstraße 12 – Garage und Carport';
    plan.buildings[2].name = 'Überdachter Verbindungsgang zwischen Haus und Garage';
    const words = { en, de, ja }[language]!;
    await importPlan(page, plan, { file: words['fileMenu.title'], importJson: words['exportMenu.import'] });
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.getByTestId('building-switcher')).toBeVisible();
    await page.getByTestId('building-switcher').selectOption({ index: 3 });
    expect(await barProblems(page)).toEqual([]);
    // The project name still gives way first and keeps room for a few letters.
    const name = bar(page).getByRole('button', { name: plan.name, exact: true });
    expect(await name.evaluate(el => el.clientWidth)).toBeGreaterThanOrEqual(48);
  });
}

test('on a phone the buildings are at the top of the More actions menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepare(page);
  await importPlan(page, await example());
  await expect(page.getByTestId('building-switcher')).toBeHidden();
  expect(await barProblems(page)).toEqual([]);
  const more = bar(page).getByRole('button', { name: 'More actions', exact: true });
  await more.click();
  const menu = bar(page).locator('[data-popup="menu"]');
  const buildings = menu.getByRole('group', { name: 'Buildings', exact: true });
  await expect(buildings.getByRole('button')).toHaveText(['Plot', 'House ✓', 'Garage', 'Covered walkway']);
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await buildings.getByRole('button', { name: 'Garage', exact: true }).click();
  await expect(menu).toBeHidden();
  await more.click();
  await expect(buildings.getByRole('button', { name: 'Garage ✓', exact: true })).toHaveAttribute('aria-current', 'true');
  // The floors listed under it are the garage's.
  await expect(menu.getByRole('button', { name: 'Garage ✓', exact: true })).toHaveCount(2);
  await expect(menu.getByRole('button', { name: 'Ground Floor', exact: false })).toHaveCount(0);
});
