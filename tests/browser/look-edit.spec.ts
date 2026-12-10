import { expect, test, devices, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { savedProjects } from './storage';

// Issue #174: on a hallway tablet and a phone, looking around a plan moved a wall by accident.
// Look / Edit in the top bar: in Look a drag moves the view, a tap selects, and nothing on the plan changes.

type Spot = { x: number; y: number };
const TIPS = ['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'];

const bar = (page: Page) => page.getByTestId('top-bar');
/** The one switch: on is Look, off is Edit. */
const mode = (page: Page) => bar(page).getByRole('switch', { name: 'Look: view only', exact: true });
const inLook = (page: Page) => expect(mode(page)).toHaveAttribute('aria-checked', 'true');
const inEdit = (page: Page) => expect(mode(page)).toHaveAttribute('aria-checked', 'false');
async function goLook(page: Page) { await inEdit(page); await mode(page).click(); await inLook(page); }
async function goEdit(page: Page) { await inLook(page); await mode(page).click(); await inEdit(page); }
const planCanvas = (page: Page) => page.getByLabel('Floor plan editor canvas');
const properties = (page: Page) => page.locator('[data-plan-properties]');
const hint = (page: Page) => page.locator('[data-look-hint]');
const spoken = (page: Page) => page.locator('[data-live-announcer]');
const frames = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function openEditor(page: Page) {
  await page.addInitScript(tips => { if (!localStorage.getItem('o3d_tips_seen')) localStorage.setItem('o3d_tips_seen', JSON.stringify(tips)); }, TIPS);
  await page.goto('/editor');
  await expect(planCanvas(page)).toBeVisible();
}

/** A point on the plan canvas, `dx`/`dy` px from its middle. The plan keeps its place relative to the middle when a panel opens or closes. */
async function fromMiddle(page: Page, dx = 0, dy = 0): Promise<Spot> {
  await frames(page);
  const box = (await planCanvas(page).boundingBox())!;
  return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy };
}

async function exportedFloor(page: Page) {
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}
const walls = async (page: Page) => (await exportedFloor(page)).walls.map((wall: any) => ({ start: wall.start, end: wall.end }));
/** The walls autosave has written: a reload shows these. */
const savedWalls = async (page: Page) => Object.values(await savedProjects(page)).flatMap((project: any) => project.floors[0].walls.map((wall: any) => ({ start: wall.start, end: wall.end })));

async function mouseDrag(page: Page, from: Spot, to: Spot) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) await page.mouse.move(from.x + (to.x - from.x) * step / 8, from.y + (to.y - from.y) * step / 8);
  await page.mouse.up();
}

/** One wall, 240 px long, through the middle of the canvas. */
async function drawWall(page: Page) {
  await mode(page).press('w');
  const a = await fromMiddle(page, -120), b = await fromMiddle(page, 120);
  await page.mouse.click(a.x, a.y);
  await page.mouse.dblclick(b.x, b.y);
  await page.keyboard.press('Escape');
}

test('a desktop opens in Edit; in Look a drag moves the view and nothing on the plan can change', async ({ page }) => {
  test.slow();
  await openEditor(page);
  // Desktop: Edit, as before, and no hint.
  await inEdit(page);
  await expect(mode(page)).toHaveAttribute('title', /^Editing is on\. Click to only look/);
  await expect(hint(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('o3d_editor_mode'))).toBeNull();

  await drawWall(page);
  const drawn = await walls(page);
  expect(drawn).toHaveLength(1);

  // Look: said to screen readers; the tools to build with and Undo/Redo are out of reach.
  const switchLeft = (await mode(page).boundingBox())!.x;
  await goLook(page);
  await expect(spoken(page)).toHaveText(/Look: the plan cannot be changed/);
  await expect(page.getByRole('button', { name: 'Draw Wall', exact: false })).toHaveCount(0);
  await expect(bar(page).getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
  await expect(bar(page).getByRole('button', { name: 'Redo', exact: true })).toBeDisabled();
  await expect(bar(page).getByRole('button', { name: 'Select mode', exact: true })).toBeDisabled();
  expect((await mode(page).boundingBox())!.x).toBe(switchLeft);

  // A click selects the wall so its details can be read; every field is off.
  let spot = await fromMiddle(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();
  await expect(properties(page).locator('[data-look-note]')).toHaveText('Look is on: these details can be read, not changed.');
  const fields = properties(page).locator('input, select, button');
  expect(await fields.count()).toBeGreaterThan(3);
  expect(await fields.evaluateAll(all => all.filter(el => !(el as HTMLInputElement).matches(':disabled')).length)).toBe(0);
  // No toolbar of actions over the selection.
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  // A drag that starts on the selected wall's middle handle moves the view, not the wall.
  spot = await fromMiddle(page);
  await mouseDrag(page, spot, { x: spot.x, y: spot.y + 80 });
  expect(await walls(page)).toEqual(drawn);
  // The view did move: the wall is now 80 px lower, and where it was is empty.
  spot = await fromMiddle(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(properties(page)).toBeHidden();
  spot = await fromMiddle(page, 0, 80);
  await page.mouse.click(spot.x, spot.y);
  await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();

  // The keys that edit do nothing: Delete, the arrows, a tool letter and two clicks, paste, Undo.
  await mode(page).focus();
  for (const key of ['Delete', 'Backspace', 'ArrowRight', 'Shift+ArrowDown', 'r', 'ControlOrMeta+z', 'ControlOrMeta+v', 'w']) await page.keyboard.press(key);
  const a = await fromMiddle(page, -100, -120), b = await fromMiddle(page, 100, -120);
  await page.mouse.click(a.x, a.y);
  await page.mouse.dblclick(b.x, b.y);
  // A right-click opens no menu of edits, and a double-click no editor.
  spot = await fromMiddle(page, 0, 80);
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  await expect(page.locator('[role="menu"]')).toHaveCount(0);
  // The wheel still zooms.
  await page.mouse.wheel(0, -200);
  await page.mouse.wheel(0, 200);
  expect(await walls(page)).toEqual(drawn);

  // Looking at a wall's elevation is looking: Elevation, then a click on the wall, opens it; Esc returns to the plan.
  await page.keyboard.press('Escape');
  await bar(page).getByRole('button', { name: 'Elevation', exact: true }).click();
  spot = await fromMiddle(page, 0, 80);
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByLabel('Wall elevation editor canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Wall elevation editor canvas')).toHaveCount(0);
  expect(await walls(page)).toEqual(drawn);

  // The choice is remembered, and so is the plan.
  expect(await page.evaluate(() => localStorage.getItem('o3d_editor_mode'))).toBe('look');
  await expect.poll(() => savedWalls(page)).toEqual(drawn);
  await page.reload();
  await expect(planCanvas(page)).toBeVisible();
  await inLook(page);
  await expect(hint(page)).toHaveCount(0);
  expect(await walls(page)).toEqual(drawn);
});

test('switching to Edit lets the wall move again, with Undo, and Edit is remembered', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => { if (!localStorage.getItem('o3d_editor_mode')) localStorage.setItem('o3d_editor_mode', 'look'); });
  await openEditor(page);
  await inLook(page);
  // Nothing to draw with in Look.
  await mode(page).press('w');
  let a = await fromMiddle(page, -120), b = await fromMiddle(page, 120);
  await page.mouse.click(a.x, a.y);
  await page.mouse.dblclick(b.x, b.y);
  expect(await walls(page)).toHaveLength(0);

  await goEdit(page);
  await inEdit(page);
  await expect(spoken(page)).toHaveText(/Edit: the plan can be changed/);
  await expect(page.getByRole('button', { name: 'Draw Wall', exact: false }).first()).toBeVisible();
  await drawWall(page);
  const drawn = await walls(page);
  expect(drawn).toHaveLength(1);

  // Select the wall, then drag its middle handle: the wall moves.
  let spot = await fromMiddle(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();
  spot = await fromMiddle(page);
  await mouseDrag(page, spot, { x: spot.x, y: spot.y + 75 });
  const moved = await walls(page);
  expect(moved[0].start.y - drawn[0].start.y).toBeGreaterThan(40);
  expect(moved[0].end.y).toBe(moved[0].start.y);

  // Back in Look with the wall still selected: the same drag on the same handle only moves the view.
  await goLook(page);
  spot = await fromMiddle(page, 0, 75);
  await mouseDrag(page, spot, { x: spot.x, y: spot.y - 60 });
  expect(await walls(page)).toEqual(moved);

  // Edit again: Undo takes the move back in one step.
  await goEdit(page);
  await bar(page).getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await walls(page)).toEqual(drawn);
  expect(await page.evaluate(() => localStorage.getItem('o3d_editor_mode'))).toBe('edit');
  await expect.poll(() => savedWalls(page)).toEqual(drawn);
  await page.reload();
  await expect(planCanvas(page)).toBeVisible();
  await inEdit(page);
  expect(await walls(page)).toEqual(drawn);
});

test('an edit that gets past the interface is refused and says how to start editing', async ({ page }) => {
  await openEditor(page);
  await drawWall(page);
  const drawn = await walls(page);
  await goLook(page);
  // The command palette still lists Undo; in Look it changes nothing and the notice offers the way in.
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog').last();
  await palette.getByRole('combobox').or(palette.getByRole('textbox')).first().fill('Undo');
  await page.keyboard.press('Enter');
  const notice = page.locator('[data-plan-notice="blocked"]');
  await expect(notice).toContainText('Look is on, so nothing was changed.');
  expect(await walls(page)).toEqual(drawn);
  await notice.getByRole('button', { name: 'Enable editing', exact: true }).click();
  await inEdit(page);
  await expect(notice).toHaveCount(0);
});

test('in Look a refused edit saves nothing, versions are read-only and the plan settings are off', async ({ page }) => {
  test.slow();
  // Count writes of the project and every text the save state shows.
  await page.addInitScript(() => {
    (window as any).__projectWrites = 0;
    for (const method of ['put', 'add'] as const) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function(...args) {
        if (this.name === 'projects') (window as any).__projectWrites++;
        return original.apply(this, args);
      };
    }
  });
  await openEditor(page);
  await drawWall(page);
  const drawn = await walls(page);
  const saveState = page.getByTestId('save-state');
  // A manual save keeps a version to look at.
  await bar(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(saveState).toHaveText(/Saved ✓/);
  await expect.poll(() => savedWalls(page)).toEqual(drawn);
  await goLook(page);
  await frames(page);
  const writes = await page.evaluate(() => (window as any).__projectWrites as number);
  await page.evaluate(() => {
    const state = document.querySelector('[data-testid="save-state"]')!;
    (window as any).__saveTexts = [];
    new MutationObserver(() => (window as any).__saveTexts.push(state.textContent)).observe(state, { subtree: true, childList: true, characterData: true });
  });

  // Edits that get past the interface: Undo and Redo from the palette.
  const notice = page.locator('[data-plan-notice="blocked"]');
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog').last();
  await palette.getByRole('combobox').or(palette.getByRole('textbox')).first().fill('Undo');
  await page.keyboard.press('Enter');
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Dismiss', exact: false }).click().catch(() => {});
  // A second one, from the keyboard through the palette again.
  await page.keyboard.press('ControlOrMeta+k');
  await palette.getByRole('combobox').or(palette.getByRole('textbox')).first().fill('Redo');
  await page.keyboard.press('Enter');
  await expect(notice).toBeVisible();

  // Settings: the plan's own fields are off; the settings of the editor are not.
  await bar(page).getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings.locator('[data-look-note]')).toBeVisible();
  const planFields = settings.locator('fieldset input, fieldset textarea, fieldset button, fieldset select');
  expect(await planFields.count()).toBeGreaterThan(3);
  expect(await planFields.evaluateAll(all => all.filter(el => !el.matches(':disabled')).length)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  // Version History: the list is there; Restore and Delete all are off.
  await bar(page).getByRole('button', { name: 'Version History', exact: true }).click();
  const versions = page.getByRole('dialog', { name: 'Version History', exact: true });
  await expect(versions.getByText('Manual save').first()).toBeVisible();
  await expect(versions.locator('[data-look-note]')).toHaveText('Look is on: versions can be viewed, not restored or deleted.');
  const restore = versions.getByRole('button', { name: 'Restore', exact: true });
  expect(await restore.count()).toBeGreaterThan(0);
  for (const button of await restore.all()) await expect(button).toBeDisabled();
  await expect(versions.getByRole('button', { name: /^Clear all versions$/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(versions).toBeHidden();

  // Longer than autosave waits: nothing was written and the save state never left "Saved".
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => (window as any).__projectWrites as number)).toBe(writes);
  expect((await page.evaluate(() => (window as any).__saveTexts as string[])).filter(text => !/Saved ✓/.test(text))).toEqual([]);
  await expect(saveState).toHaveText(/Saved ✓/);
  expect(await walls(page)).toEqual(drawn);

  // Edit: the versions can be restored again.
  await goEdit(page);
  await bar(page).getByRole('button', { name: 'Version History', exact: true }).click();
  await expect(versions.getByRole('button', { name: 'Restore', exact: true }).first()).toBeEnabled();
  await expect(versions.locator('[data-look-note]')).toHaveCount(0);
});

test('the 3D view has no Edit Mode and no edit handles in Look', async ({ page }) => {
  test.slow();
  await openEditor(page);
  await bar(page).getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/viewer-editing.openplan.json'));
  await expect(bar(page).getByRole('button', { name: 'QA 3D Editing', exact: true })).toBeVisible();
  await bar(page).getByRole('button', { name: '3D', exact: true }).click();
  const canvas = page.getByRole('region', { name: '3D floor plan viewer', exact: true }).locator('canvas').last();
  await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 60_000 });
  await page.waitForLoadState('networkidle');
  const editMode = page.getByRole('button', { name: 'Edit Mode', exact: true });
  const handles = page.locator('[data-edit-handle]:visible');

  // Edit: the item at the centre is selected and shows its handles.
  await editMode.click();
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  await canvas.click();
  await expect(page.getByRole('heading', { name: /Coffee Table Properties/ })).toBeVisible();
  await expect(handles.first()).toBeVisible();
  const before = (await exportedFloor(page)).furniture[0];

  // Look: Edit Mode ends, its button and the handles are gone; a click selects nothing to move and Delete does nothing.
  await goLook(page);
  await expect(handles).toHaveCount(0);
  await expect(editMode).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exit Edit Mode', exact: true })).toHaveCount(0);
  await canvas.click();
  await expect(handles).toHaveCount(0);
  await page.keyboard.press('Delete');
  // Orbit, walkthrough and the rest of the viewer are still there, the interior camera too: placing it changes nothing on the plan.
  await expect(page.getByRole('button', { name: 'Top-Down View', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Place Interior Camera', exact: true }).click();
  await canvas.click({ position: { x: 200, y: 200 } });
  await expect(page.getByText('📷 Interior Camera')).toBeVisible();
  // The second click says where the camera looks and ends the placement.
  await canvas.click({ position: { x: 320, y: 260 } });
  await expect(handles).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Exit Edit Mode', exact: true })).toHaveCount(0);
  const box = (await canvas.boundingBox())!;
  await mouseDrag(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, { x: box.x + box.width / 2 + 120, y: box.y + box.height / 2 + 40 });
  expect((await exportedFloor(page)).furniture[0]).toEqual(before);

  // Edit brings the button back.
  await goEdit(page);
  await expect(editMode).toBeVisible();
});

test.describe('on a phone', () => {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
  test.use(phone);
  test.skip(({ browserName }) => browserName !== 'chromium', 'Touch input and mobile emulation use Chromium.');

  /** One thick wall, 400 cm long; opening it fits it to the canvas, its middle in the middle. */
  const plan = {
    id: 'look-phone', name: 'Hallway', activeFloorId: 'f1', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
    floors: [{
      id: 'f1', name: 'Ground Floor', level: 0, rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [],
      measurements: [], annotations: [], textAnnotations: [], groups: [],
      walls: [{ id: 'w1', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 40, height: 280, startHeight: 280, endHeight: 280, color: '#444444' }],
    }],
  };

  async function openPlan(page: Page) {
    await bar(page).getByRole('button', { name: 'File', exact: true }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
    await (await chooser).setFiles({ name: 'hallway.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
    await expect(bar(page).getByRole('button', { name: 'Hallway', exact: true })).toBeVisible();
    await frames(page);
    await frames(page);
    // On a phone the zoom control sits over the middle of the plan once Properties opens, so the wall is
    // touched right of it: on its body (`body`) and on the handle at its end (`end`, 200 cm from the middle).
    const zoom = parseInt((await page.getByText(/^\d+%$/).first().textContent())!, 10) / 100;
    const middle = await fromMiddle(page);
    return { middle, body: { x: middle.x + 170 * zoom, y: middle.y }, end: { x: middle.x + 200 * zoom, y: middle.y } };
  }

  async function fingers(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    return {
      async tap(spot: Spot) { await touch('touchStart', [[spot.x, spot.y]]); await touch('touchEnd', []); },
      async drag(from: Spot, dx: number, dy: number) {
        await touch('touchStart', [[from.x, from.y]]);
        for (let step = 1; step <= 8; step++) await touch('touchMove', [[from.x + dx * step / 8, from.y + dy * step / 8]]);
        await touch('touchEnd', []);
      },
      async pinch(at: Spot) {
        await touch('touchStart', [[at.x - 40, at.y], [at.x + 40, at.y]]);
        for (let step = 1; step <= 6; step++) await touch('touchMove', [[at.x - 40 - step * 5, at.y], [at.x + 40 + step * 5, at.y]]);
        await touch('touchEnd', []);
      },
    };
  }

  test('opens in Look with one way into editing; a finger dragged over a wall moves the view, not the wall', async ({ page }) => {
    test.slow();
    await openEditor(page);
    // Touch-first: Look, with the hint, and the switch is in the bar itself (not only in More).
    await inLook(page);
    await expect(mode(page)).toBeInViewport({ ratio: 1 });
    await expect(mode(page)).toHaveAttribute('title', /^Look is on: nothing can be changed/);
    await expect(hint(page)).toContainText('Look is on: drag to move around, tap for details.');
    await expect(hint(page).getByRole('button', { name: 'Enable editing', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open tools', exact: false })).toHaveCount(0);
    // A default is not a choice: nothing is stored until the user picks.
    expect(await page.evaluate(() => localStorage.getItem('o3d_editor_mode'))).toBeNull();

    const { middle, body, end } = await openPlan(page);
    const finger = await fingers(page);
    const original = await walls(page);
    expect(original).toEqual([{ start: { x: 0, y: 0 }, end: { x: 400, y: 0 } }]);

    // A tap on the wall selects it: its details open, read-only.
    await finger.tap(body);
    await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();
    await expect(properties(page).locator('[data-look-note]')).toBeVisible();

    // One finger dragged from the handle at the selected wall's end: the view moves, the wall stays.
    await finger.drag(end, 0, -120);
    expect(await walls(page)).toEqual(original);
    // Where the wall was is empty now; the wall is 120 px higher.
    await finger.tap(body);
    await expect(properties(page)).toBeHidden();
    await finger.tap({ x: body.x, y: body.y - 120 });
    await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();
    // A pinch zooms, and two taps in a row open no editor.
    await finger.pinch({ x: middle.x, y: middle.y - 200 });
    await finger.tap({ x: middle.x, y: middle.y - 200 });
    await finger.tap({ x: middle.x, y: middle.y - 200 });
    expect(await walls(page)).toEqual(original);

    // "Keep looking" is a choice: the hint goes and does not return.
    await hint(page).getByRole('button', { name: 'Keep looking', exact: true }).click();
    await expect(hint(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('o3d_editor_mode'))).toBe('look');
    await expect.poll(() => savedWalls(page)).toEqual(original);
    await page.reload();
    await expect(planCanvas(page)).toBeVisible();
    await inLook(page);
    await expect(hint(page)).toHaveCount(0);
    expect(await walls(page)).toEqual(original);
  });

  test('Enable editing switches to Edit, where the same finger drag moves the wall; the tablet is not asked again', async ({ page }) => {
    test.slow();
    await openEditor(page);
    const { body, end } = await openPlan(page);
    const finger = await fingers(page);
    const original = await walls(page);
    await hint(page).getByRole('button', { name: 'Enable editing', exact: true }).click();
    await inEdit(page);
    await expect(hint(page)).toHaveCount(0);

    await finger.tap(body);
    await expect(properties(page).getByRole('heading', { name: /Wall/ }).first()).toBeVisible();
    await finger.drag(end, 0, -120);
    const moved = await walls(page);
    expect(moved[0].start).toEqual(original[0].start);
    expect(moved[0].end.y).toBeLessThan(original[0].end.y - 40);

    await expect.poll(() => savedWalls(page)).toEqual(moved);
    await page.reload();
    await expect(planCanvas(page)).toBeVisible();
    await inEdit(page);
    await expect(hint(page)).toHaveCount(0);
    expect(await walls(page)).toEqual(moved);
  });
});
