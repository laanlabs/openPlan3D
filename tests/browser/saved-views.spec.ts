import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { savedProjects } from './storage';

// Issue #182: save where the 3D camera is under a name, and jump back to it from a list. The views are part
// of the project (Undo, save, JSON), each with an id that never changes.

const FIXTURE = resolve('tests/fixtures/top-down-framing.openplan.json'); // Basement, Ground, Upper; opens on Upper
const TIPS = ['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'];

async function prepare(page: Page, locale = 'en', pointerLock = false) {
  await page.addInitScript(({ tips, locale, pointerLock }) => {
    if (!localStorage.getItem('o3d_tips_seen')) localStorage.setItem('o3d_tips_seen', JSON.stringify(tips));
    if (!localStorage.getItem('o3d_locale')) localStorage.setItem('o3d_locale', locale);
    // The pose is read where the GPU gets it: the view and projection matrices of the last frame drawn.
    // No camera references, application internals or production debug hooks.
    const audit: any = { view: null, projection: null };
    (window as any).__viewAudit = audit;
    const seen = new WeakSet(), getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: any[]) {
      const gl = (getContext as any).apply(this, args);
      if (!gl || !String(args[0]).startsWith('webgl') || seen.has(gl)) return gl;
      seen.add(gl);
      const uniforms = new Map(), locate = gl.getUniformLocation.bind(gl), matrix = gl.uniformMatrix4fv.bind(gl);
      let projection: number[] | null = null;
      gl.getUniformLocation = (program: WebGLProgram, name: string) => {
        const location = locate(program, name); if (location) uniforms.set(location, name); return location;
      };
      gl.uniformMatrix4fv = (location: WebGLUniformLocation, transpose: boolean, values: Float32Array, ...rest: any[]) => {
        const name = uniforms.get(location);
        if (name === 'projectionMatrix') projection = Array.from(values);
        // The shadow pass sets no view matrix, so this projection is the main camera's.
        if (name === 'viewMatrix') { audit.view = Array.from(values); audit.projection = projection; }
        return matrix(location, transpose, values, ...rest);
      };
      return gl;
    } as typeof getContext;
    if (pointerLock) {
      // Mouse capture granted, as tests/browser/walkthrough.spec.ts simulates it: the real Three controls see the lock change.
      let locked: HTMLCanvasElement | null = null;
      Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
      HTMLCanvasElement.prototype.requestPointerLock = function () {
        locked = this; document.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve();
      };
      document.exitPointerLock = () => { locked = null; document.dispatchEvent(new Event('pointerlockchange')); };
    // Otherwise refused, as in an embedded page: headless browsers differ on pointer lock.
    } else HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  }, { tips: TIPS, locale, pointerLock });
}

async function importPlan(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer } = FIXTURE) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(file as string);
}

async function open3d(page: Page) {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('canvas[data-plan3d-canvas="true"][data-rendered="true"]')).toBeVisible({ timeout: 60_000 });
}

type Pose = { view: number[]; projection: number[] };
const frames = (page: Page) => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
/** The pose once the camera has come to rest (orbit damping, a walk coasting to a stop). */
async function pose(page: Page): Promise<Pose> {
  let last = '';
  await expect.poll(async () => {
    await frames(page);
    const now = await page.evaluate(() => JSON.stringify((window as any).__viewAudit));
    const settled = now === last && !now.includes('null');
    last = now;
    return settled;
  }, { timeout: 20_000 }).toBe(true);
  return JSON.parse(last);
}
function expectSamePose(actual: Pose, expected: Pose) {
  expect(actual.view).toHaveLength(16);
  // Rotation to a hundred-thousandth; the translation column (cm) to a twentieth of a millimetre: a walk's
  // last coasting step is up to 0.001 cm, and the matrix reaches the GPU as 32-bit floats.
  actual.view.forEach((value, i) => expect(value, `view[${i}]`).toBeCloseTo(expected.view[i], i >= 12 && i < 15 ? 2 : 5));
  actual.projection.forEach((value, i) => expect(value, `projection[${i}]`).toBeCloseTo(expected.projection[i], 5));
}
const differs = (a: Pose, b: Pose) => a.view.some((value, i) => Math.abs(value - b.view[i]) > 0.01);

const toggle = (page: Page) => page.getByRole('button', { name: 'Saved views', exact: true });
const panel = (page: Page) => page.getByRole('group', { name: 'Saved views', exact: true });
const row = (page: Page, name: string) => panel(page).locator('[data-view-open]').filter({ has: page.getByText(name, { exact: true }) });
const names = (page: Page) => panel(page).locator('[data-view-open] > span:first-child').allTextContents();
async function openList(page: Page) {
  if (await panel(page).count() === 0) await toggle(page).click();
  await expect(panel(page)).toBeVisible();
}
async function saveView(page: Page, name: string) {
  await openList(page);
  await panel(page).getByRole('textbox', { name: 'Name for the new view', exact: true }).fill(name);
  await panel(page).getByRole('button', { name: 'Save view', exact: true }).click();
  await expect(row(page, name)).toBeVisible();
}
async function walk(page: Page, keys: string[], ms = 350) {
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  for (const key of keys) await page.keyboard.up(key);
}
async function downloadedProject(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}
const walking = (page: Page) => page.getByText('Walkthrough Controls', { exact: true });

test('a walking view is saved, shown again, renamed, undone, kept through a reload and through JSON', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  await page.goto('/editor');
  await importPlan(page);
  await open3d(page);

  // Walk somewhere and save the spot.
  await page.getByRole('button', { name: 'Enter Walkthrough Mode', exact: true }).click();
  await expect(walking(page)).toBeVisible();
  const start = await pose(page);
  await walk(page, ['ArrowUp', 'a']);
  await walk(page, ['w'], 150);
  const kitchen = await pose(page);
  expect(differs(kitchen, start)).toBe(true);
  await openList(page);
  await expect(panel(page).getByText('No saved views yet. Go to a spot you like and save it here.', { exact: true })).toBeVisible();
  await saveView(page, 'Kitchen');
  await expect(row(page, 'Kitchen')).toContainText('Upper · Walkthrough');
  await expect(page.locator('[data-live-announcer]')).toContainText('Saved view “Kitchen”');
  const id = await panel(page).locator('li').getAttribute('data-view-id');
  expect(id).toMatch(/^view-[0-9a-z]{8}$/);
  // Saving does not move the camera.
  expectSamePose(await pose(page), kitchen);

  // Move away, jump back.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await walk(page, ['ArrowDown', 'd'], 500);
  expect(differs(await pose(page), kitchen)).toBe(true);
  await row(page, 'Kitchen').click();
  expectSamePose(await pose(page), kitchen);
  await expect(page.locator('[data-live-announcer]')).toContainText('Showing “Kitchen”');
  await expect(panel(page)).toBeVisible(); // the list stays open for the next view

  // From the outside view: the walkthrough comes back with the pose.
  await page.getByRole('button', { name: 'Exit Walkthrough Mode', exact: true }).click();
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  await expect(walking(page)).toBeHidden();
  expect(differs(await pose(page), kitchen)).toBe(true);
  await row(page, 'Kitchen').click();
  await expect(walking(page)).toBeVisible();
  expectSamePose(await pose(page), kitchen);
  // A view opened from the list does not ask for the mouse; a click in the picture does (and is refused here).
  const refused = page.getByText('Mouse look is unavailable in this browser. Use WASD to look and arrow keys to move.', { exact: true });
  await expect(refused).toBeHidden();
  await page.locator('canvas[data-plan3d-canvas="true"]').click({ position: { x: 300, y: 500 } });
  await expect(refused).toBeVisible();
  expectSamePose(await pose(page), kitchen);

  // Rename by keyboard: Enter keeps the name and focus returns to the row's Rename button.
  await panel(page).getByRole('button', { name: 'Rename “Kitchen”', exact: true }).click();
  const field = panel(page).getByRole('textbox', { name: 'Name of the view', exact: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Kitchen');
  await field.fill('Kitchen from the door');
  await field.press('Enter');
  await expect(row(page, 'Kitchen from the door')).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Rename “Kitchen from the door”', exact: true })).toBeFocused();
  // Typing a name with W, A, S, D in it did not walk the camera away.
  expectSamePose(await pose(page), kitchen);
  expect(await panel(page).locator('li').getAttribute('data-view-id')).toBe(id);

  // Escape while renaming keeps the old name and the list open.
  await panel(page).getByRole('button', { name: 'Rename “Kitchen from the door”', exact: true }).click();
  await field.fill('Nope');
  await field.press('Escape');
  await expect(row(page, 'Kitchen from the door')).toBeVisible();
  await expect(walking(page)).toBeVisible(); // and Escape did not leave the walkthrough

  // Undo and Redo: the rename, then the view itself.
  const undo = page.getByRole('button', { name: 'Undo', exact: true }), redo = page.getByRole('button', { name: 'Redo', exact: true });
  await undo.click();
  expect(await names(page)).toEqual(['Kitchen']);
  await undo.click();
  await expect(panel(page).locator('[data-view-open]')).toHaveCount(0);
  await redo.click();
  await redo.click();
  expect(await names(page)).toEqual(['Kitchen from the door']);
  expect(await panel(page).locator('li').getAttribute('data-view-id')).toBe(id);

  // Save and reload.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => Object.values(await savedProjects(page)).flatMap((p: any) => (p.savedViews ?? []).map((view: any) => [view.id, view.name])))
    .toEqual([[id, 'Kitchen from the door']]);
  await page.reload();
  await open3d(page);
  await openList(page);
  expect(await names(page)).toEqual(['Kitchen from the door']);
  await row(page, 'Kitchen from the door').click();
  await expect(walking(page)).toBeVisible();
  expectSamePose(await pose(page), kitchen);

  // JSON out and in again: the same view with the same id, and it shows the same picture.
  const file = await downloadedProject(page);
  expect(file.savedViews).toHaveLength(1);
  expect(file.savedViews[0]).toMatchObject({ id, name: 'Kitchen from the door', floorId: 'framing-1', mode: 'walk', fov: 50 });
  expect(Object.keys(file.savedViews[0]).sort()).toEqual(['floorId', 'fov', 'id', 'mode', 'name', 'position', 'target']);
  await panel(page).getByRole('button', { name: 'Delete “Kitchen from the door”', exact: true }).click();
  await expect(panel(page).locator('[data-view-open]')).toHaveCount(0);
  await expect(panel(page)).toBeFocused();
  expect((await downloadedProject(page)).savedViews).toBeUndefined();
  await importPlan(page, { name: 'views.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await open3d(page);
  await openList(page);
  await expect(row(page, 'Kitchen from the door')).toBeVisible();
  expect(await panel(page).locator('li').getAttribute('data-view-id')).toBe(id);
  await row(page, 'Kitchen from the door').click();
  await expect(walking(page)).toBeVisible();
  expectSamePose(await pose(page), kitchen);
  expect(errors).toEqual([]);
});

test('an outside view brings back its floor and settings, can be updated, and goes with its floor', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await prepare(page);
  await page.goto('/editor');
  await importPlan(page);
  await open3d(page);
  const floor = page.getByRole('combobox', { name: 'Current floor', exact: true });
  await expect(floor).toHaveValue('framing-1');

  // All floors stacked, see-through walls, seen from above.
  await page.getByRole('button', { name: 'Show All Floors Stacked', exact: true }).click();
  await page.getByRole('button', { name: 'Make Walls Transparent', exact: true }).click();
  await page.getByRole('group', { name: 'Other floors', exact: true }).getByRole('button', { name: 'Solid', exact: true }).click();
  const stacked = await pose(page);
  await saveView(page, 'Whole house');
  await expect(row(page, 'Whole house')).toContainText('Upper · Overview');

  // Another floor, one floor only, solid walls, another camera.
  await floor.selectOption('framing-0');
  await page.getByRole('button', { name: 'Active Floor Only', exact: true }).click();
  await page.getByRole('button', { name: 'Show Solid Walls', exact: true }).click();
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  const ground = await pose(page);
  expect(differs(ground, stacked)).toBe(true);
  await saveView(page, 'Ground from above');
  await expect(row(page, 'Ground from above')).toContainText('Ground · Overview');

  await row(page, 'Whole house').click();
  await expect(floor).toHaveValue('framing-1');
  await expect(page.getByRole('button', { name: 'Active Floor Only', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show Solid Walls', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Other floors', exact: true }).getByRole('button', { name: 'Solid', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expectSamePose(await pose(page), stacked);

  await row(page, 'Ground from above').click();
  await expect(floor).toHaveValue('framing-0');
  await expect(page.getByRole('button', { name: 'Show All Floors Stacked', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make Walls Transparent', exact: true })).toBeVisible();
  expectSamePose(await pose(page), ground);

  // The same view is opened from the 2D plan's side of the editor too: leave 3D, come back, ask again.
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await open3d(page);
  await openList(page);
  await row(page, 'Whole house').click();
  expectSamePose(await pose(page), stacked);

  // Update "Whole house" to where the camera is now: the ground floor from above.
  await row(page, 'Ground from above').click();
  expectSamePose(await pose(page), ground);
  const before = (await downloadedProject(page)).savedViews;
  await panel(page).getByRole('button', { name: 'Update “Whole house” to the current view', exact: true }).click();
  await expect(panel(page).getByTestId('saved-views-status')).toHaveText('“Whole house” now shows the current view');
  await expect(row(page, 'Whole house')).toContainText('Ground · Overview');
  const after = (await downloadedProject(page)).savedViews;
  expect(after.map((view: any) => [view.id, view.name])).toEqual(before.map((view: any) => [view.id, view.name]));
  expect(after[0]).toEqual({ ...after[1], id: before[0].id, name: 'Whole house' });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await downloadedProject(page)).savedViews).toEqual(before);
  await row(page, 'Whole house').click();
  await expect(floor).toHaveValue('framing-1');
  expectSamePose(await pose(page), stacked);

  // Removing the Upper floor removes its view in the same step; Undo brings both back.
  await page.getByRole('button', { name: 'Add Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Remove current floor', exact: true }).click();
  await expect.poll(() => names(page)).toEqual(['Ground from above']);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(() => names(page)).toEqual(['Whole house', 'Ground from above']);
  expect((await downloadedProject(page)).savedViews).toEqual(before);
  expect(errors).toEqual([]);
});

test('V saves the view from a walkthrough that holds the mouse, without leaving it', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page, 'en', true);
  await page.goto('/editor');
  await importPlan(page);
  await open3d(page);
  const captured = () => page.evaluate(() => document.pointerLockElement !== null);
  await page.getByRole('button', { name: 'Enter Walkthrough Mode', exact: true }).click();
  await expect(walking(page)).toBeVisible();
  expect(await captured()).toBe(true);
  await walk(page, ['ArrowUp', 'd']);
  const spot = await pose(page);

  await page.keyboard.press('v');
  const name = panel(page).getByRole('textbox', { name: 'Name for the new view', exact: true });
  await expect(name).toBeFocused();
  expect(await captured()).toBe(false);
  await expect(walking(page)).toBeVisible();
  await name.fill('Sofa and window'); // W, A, S, D and V are letters here
  await name.press('Enter');
  await expect(row(page, 'Sofa and window')).toContainText('Upper · Walkthrough');
  expectSamePose(await pose(page), spot);

  // A click in the picture takes the mouse again; the walkthrough never stopped.
  await page.locator('canvas[data-plan3d-canvas="true"]').click({ position: { x: 300, y: 500 } });
  expect(await captured()).toBe(true);
  await expect(walking(page)).toBeVisible();
  expectSamePose(await pose(page), spot);
  // Showing a view lets go of nothing it did not take: the mouse stays captured and the pose returns.
  await page.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 200, movementY: 30 })));
  expect(differs(await pose(page), spot)).toBe(true);
  await row(page, 'Sofa and window').press('Enter');
  expectSamePose(await pose(page), spot);
  await expect(walking(page)).toBeVisible();

  // The button of the Walkthrough Controls does the same as V. In Look there is neither.
  await panel(page).press('Escape');
  await expect(panel(page)).toBeHidden();
  await page.getByRole('button', { name: 'Save this view (V)', exact: true }).press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('placeholder', 'View 2');
  await page.getByTestId('look-edit').press('Enter');
  await expect(page.getByTestId('look-edit')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Save this view (V)', exact: true })).toHaveCount(0);
  await panel(page).press('Escape');
  await row(page, 'Sofa and window').waitFor({ state: 'detached' });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('v');
  await expect(page.getByText('Look is on, so nothing was changed.', { exact: true })).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await expect(walking(page)).toBeVisible();
});

test('a view from a file does not leave its eye height or field of view behind', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page);
  await page.goto('/editor');
  const plan = JSON.parse(await readFile(FIXTURE, 'utf8'));
  plan.savedViews = [{ id: 'view-crane001', name: ' From a\ncrane ', floorId: 'framing-1', mode: 'walk',
    position: { x: 100, y: 100, z: 5000 }, target: { x: 200, y: 100, z: 5000 }, fov: 120 }];
  await importPlan(page, { name: 'crane.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await open3d(page);
  const own = await pose(page);
  const eye = page.getByRole('slider', { name: /Eye Height/ });
  const height = (view: number[]) => { // the camera's height: the translation undone by the rotation
    const [x, y, z] = [view[12], view[13], view[14]];
    return -(view[1] * x + view[5] * y + view[9] * z);
  };

  await openList(page);
  await row(page, 'From a crane').click(); // the name is shown on one line, trimmed
  await expect(walking(page)).toBeVisible();
  await expect(eye).toHaveValue('220');
  await expect(page.getByText('220cm', { exact: true })).toBeVisible();
  const shown = await pose(page);
  expect(height(shown.view)).toBeCloseTo(220, 1);
  expect(shown.projection[5]).toBeCloseTo(1 / Math.tan(Math.PI / 3), 4); // 120°

  // Leaving the walkthrough gives the user's own field of view back; walking again, their own eye height.
  await page.getByRole('button', { name: 'Exit Walkthrough Mode', exact: true }).click();
  expect((await pose(page)).projection[5]).toBeCloseTo(own.projection[5], 5);
  await page.getByRole('button', { name: 'Enter Walkthrough Mode', exact: true }).click();
  await expect(eye).toHaveValue('160');
  const walkingAgain = await pose(page);
  expect(height(walkingAgain.view)).toBeCloseTo(160, 1);
  expect(walkingAgain.projection[5]).toBeCloseTo(own.projection[5], 5);

  // The view again, then Top-Down View: the field of view is the user's own again.
  await row(page, 'From a crane').click();
  expect((await pose(page)).projection[5]).toBeCloseTo(1 / Math.tan(Math.PI / 3), 4);
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  expect((await pose(page)).projection[5]).toBeCloseTo(own.projection[5], 5);
  // An eye height chosen while the view is shown is the user's choice and stays.
  await row(page, 'From a crane').click();
  await eye.fill('200');
  await page.getByRole('button', { name: 'Exit Walkthrough Mode', exact: true }).click();
  await page.getByRole('button', { name: 'Enter Walkthrough Mode', exact: true }).click();
  await expect(eye).toHaveValue('200');
});

test('Look shows saved views and refuses to change them', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page);
  await page.goto('/editor');
  await importPlan(page);
  await open3d(page);
  const first = await pose(page);
  await saveView(page, 'Arrival');
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  expect(differs(await pose(page), first)).toBe(true);

  // A name being typed when Look is switched on was kept on leaving the field, while still in Edit: that is one
  // Undo step, not a change made in Look.
  await panel(page).getByRole('button', { name: 'Rename “Arrival”', exact: true }).click();
  await panel(page).getByRole('textbox', { name: 'Name of the view', exact: true }).fill('Front door');
  const look = page.getByTestId('top-bar').getByRole('switch', { name: 'Look: view only', exact: true });
  await look.click();
  await expect(look).toHaveAttribute('aria-checked', 'true');
  await expect(row(page, 'Front door')).toBeVisible();
  const before = (await downloadedProject(page)).savedViews;
  expect(before.map((view: any) => view.name)).toEqual(['Front door']);

  // In Look the list only shows: no name field, no Save, Rename, Update or Delete.
  await expect(panel(page).getByRole('textbox')).toHaveCount(0);
  await expect(panel(page).getByRole('button')).toHaveCount(2); // Close and the one view
  await row(page, 'Front door').click();
  expectSamePose(await pose(page), first);
  await expect(page.getByText('Look is on, so nothing was changed.', { exact: true })).toHaveCount(0);
  expect((await downloadedProject(page)).savedViews).toEqual(before);

  // Back in Edit the controls return.
  await look.click();
  await expect(panel(page).getByRole('button', { name: 'Delete “Front door”', exact: true })).toBeVisible();
  await expect(panel(page).getByRole('button', { name: 'Save view', exact: true })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the list fits, works by touch and by keyboard, and speaks the chosen language', async ({ page }) => {
    test.setTimeout(180_000);
    await prepare(page, 'de');
    await page.goto('/editor');
    const plan = JSON.parse(await readFile(FIXTURE, 'utf8'));
    plan.savedViews = [{ id: 'view-door0001', name: 'Küche von der Tür', floorId: 'framing-0', mode: 'walk',
      position: { x: 120, y: 90, z: 150 }, target: { x: 200, y: 150, z: 140 }, fov: 50 }];
    await page.getByRole('button', { name: 'Datei', exact: true }).tap();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'JSON importieren', exact: true }).tap();
    await (await chooser).setFiles({ name: 'views.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
    await page.getByRole('button', { name: '3D', exact: true }).tap();
    await expect(page.locator('canvas[data-plan3d-canvas="true"][data-rendered="true"]')).toBeVisible({ timeout: 60_000 });

    const button = page.getByRole('button', { name: 'Gespeicherte Ansichten', exact: true });
    const list = page.getByRole('group', { name: 'Gespeicherte Ansichten', exact: true });
    const inside = async (locator: Locator) => {
      const box = (await locator.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    };
    await inside(button);
    await button.tap();
    await expect(list).toBeVisible();
    await inside(list);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const control of await list.getByRole('button').all()) {
      const box = (await control.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(32);
    }

    // Touch: the saved view opens in the walkthrough on its floor.
    const before = await pose(page);
    await list.getByRole('button', { name: /^Küche von der Tür/ }).tap();
    await expect(page.getByText('Rundgang-Steuerung', { exact: true })).toBeVisible();
    await expect(list.getByText('Ground · Rundgang', { exact: true })).toBeVisible();
    expect(differs(await pose(page), before)).toBe(true);

    // Keyboard: Escape closes the list and gives focus back to its button; Enter opens it again, a name and Enter save.
    await list.getByRole('button', { name: /^Küche von der Tür/ }).press('Escape');
    await expect(list).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Rundgang-Steuerung', { exact: true })).toBeVisible();
    await button.press('Enter');
    await expect(list).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    // A touch-first device starts in Look, where the list has nothing to type into; saving needs Edit.
    const look = page.getByTestId('look-edit');
    if (await look.getAttribute('aria-checked') === 'true') {
      await expect(list.getByRole('textbox')).toHaveCount(0);
      await look.tap();
    }
    await expect(look).toHaveAttribute('aria-checked', 'false');
    const name = list.getByRole('textbox', { name: 'Name der neuen Ansicht', exact: true });
    await expect(name).toHaveAttribute('placeholder', 'Ansicht 2');
    await name.press('Enter'); // no name typed: the suggested one is used
    await expect(list.locator('[data-view-open] > span:first-child')).toHaveText(['Küche von der Tür', 'Ansicht 2']);
    await inside(list);
    // Delete by keyboard: focus moves to the view that is left.
    await list.getByRole('button', { name: '„Ansicht 2“ löschen', exact: true }).press('Enter');
    await expect(list.locator('[data-view-open] > span:first-child')).toHaveText(['Küche von der Tür']);
    await expect(list.getByRole('button', { name: /^Küche von der Tür/ })).toBeFocused();
  });
});
