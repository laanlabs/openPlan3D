import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #161: paste a copied item's properties onto other items, paste doors and windows onto
// another wall, and paste a selection onto another floor.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Two notes mark known plan coordinates; record where the canvas draws them, in page coordinates.
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && (text === 'MarkA' || text === 'MarkB')) {
        const box = this.canvas.getBoundingClientRect(), point = new DOMPoint(x, y).matrixTransform(this.getTransform());
        ((window as any).__marks ??= {})[text] = { x: box.x + point.x * box.width / this.canvas.width, y: box.y + point.y * box.height / this.canvas.height };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
});

type Spot = { x: number; y: number };
const marks = () => [{ id: 'mark-a', text: 'MarkA', x: 100, y: 100, fontSize: 12, rotation: 0, color: '#123456' },
  { id: 'mark-b', text: 'MarkB', x: 400, y: 300, fontSize: 12, rotation: 0, color: '#123456' }];
function ring(prefix: string) {
  const points = [[0, 0], [500, 0], [500, 400], [0, 400]];
  return points.map(([x, y], i) => ({ id: `${prefix}-${i}`, start: { x, y }, end: { x: points[(i + 1) % 4][0], y: points[(i + 1) % 4][1] },
    thickness: 15, height: 250, startHeight: 250, endHeight: 250, color: '#94a3b8' }));
}
/** Ground: a 500 × 400 cm room, a door in its top wall (g-0) and a window in each of the others. Upstairs: only the top and right walls. */
function plan() {
  const empty = { rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], groups: [] };
  return { id: 'paste', name: 'Paste', activeFloorId: 'ground', createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
    floors: [
      { ...empty, id: 'ground', name: 'Ground Floor', level: 0, walls: ring('g'), textAnnotations: marks(),
        rooms: [{ id: 'room', name: 'Studio', walls: ['g-0', 'g-1', 'g-2', 'g-3'], floorTexture: 'carpet-beige', area: 20 }],
        doors: [{ id: 'door', wallId: 'g-0', position: .5, width: 90, height: 210, type: 'single', swingDirection: 'left', flipSide: false }],
        windows: [
          { id: 'big', wallId: 'g-2', position: .5, width: 180, height: 150, sillHeight: 60, type: 'casement' },
          { id: 'right', wallId: 'g-1', position: .25, width: 100, height: 120, sillHeight: 90, type: 'standard' },
          { id: 'left', wallId: 'g-3', position: .5, width: 60, height: 60, sillHeight: 150, type: 'fixed' }],
        furniture: [{ id: 'chair', catalogId: 'chair', position: { x: 250, y: 200 }, rotation: 15, scale: { x: 1, y: 1, z: 1 }, color: '#cc22cc' }],
        columns: [{ id: 'column', position: { x: 420, y: 80 }, rotation: 0, shape: 'square', diameter: 40, height: 250, color: '#777777' }] },
      { ...empty, id: 'upper', name: 'Upstairs', level: 1, walls: ring('u').slice(0, 2), textAnnotations: marks() },
    ] };
}

async function openPlan(page: Page) {
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'paste.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan())) });
  await expect(page.getByRole('button', { name: 'Paste', exact: true })).toBeVisible();
}
async function exported(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors as any[];
}
/**
 * Page position of a plan coordinate. The plan is fitted a frame after it opens and shifts when
 * the properties panel opens or closes, so the marks are read again each time, once two frames agree.
 */
async function spot(page: Page, x: number, y: number): Promise<Spot> {
  const read = async () => {
    await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    return page.evaluate(() => (window as any).__marks as Record<string, Spot> | undefined);
  };
  let previous = await read();
  for (let attempt = 0; attempt < 40; attempt++) {
    const current = await read();
    // An unfitted plan draws at 1 px per cm; the fitted one is larger.
    if (current?.MarkA && current.MarkB && JSON.stringify(current) === JSON.stringify(previous) && current.MarkB.x - current.MarkA.x > 310) {
      const scale = (current.MarkB.x - current.MarkA.x) / 300;
      return { x: current.MarkA.x + (x - 100) * scale, y: current.MarkA.y + (y - 100) * scale };
    }
    previous = current;
  }
  throw new Error(`the plan view did not settle: ${JSON.stringify(previous)}`);
}
async function click(page: Page, x: number, y: number, options: { button?: 'right'; modifiers?: ['Shift'] } = {}) {
  const at = await spot(page, x, y);
  if (options.modifiers) await page.keyboard.down('Shift');
  await page.mouse.click(at.x, at.y, { button: options.button });
  if (options.modifiers) await page.keyboard.up('Shift');
}
const notice = (page: Page) => page.locator('[data-clipboard-notice]');
const windowsOf = (floor: any) => Object.fromEntries(floor.windows.map((w: any) => [w.id, w]));
const original = plan().floors[0];

test('Ctrl+Shift+V gives the selected windows the copied window’s properties in one Undo step; Ctrl+V still pastes a copy', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openPlan(page);
  await click(page, 250, 400);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Window Properties');
  await page.keyboard.press('ControlOrMeta+c');
  await click(page, 500, 100);
  await click(page, 0, 200, { modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+Shift+v');
  await expect(notice(page)).toHaveText('Properties pasted to 2 items.');

  let [ground] = await exported(page);
  const copied = { type: 'casement', width: 180, height: 150, sillHeight: 60 };
  expect(ground.windows).toHaveLength(3);
  expect(windowsOf(ground)).toEqual({ big: original.windows[0],
    right: { ...original.windows[1], ...copied }, left: { ...original.windows[2], ...copied } });
  expect(ground.doors).toEqual(original.doors);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await exported(page))[0].windows).toEqual(original.windows);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(windowsOf((await exported(page))[0]).left).toEqual({ ...original.windows[2], ...copied });

  // A door is a different kind: nothing changes and the editor says why.
  await page.keyboard.press('Escape');
  await click(page, 250, 0);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Door Properties');
  await page.keyboard.press('ControlOrMeta+Shift+v');
  await expect(notice(page)).toContainText('Nothing changed.');
  await notice(page).getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect(notice(page)).toHaveCount(0);
  expect((await exported(page))[0].doors).toEqual(original.doors);

  // Plain paste is unchanged: a second window on the same wall, a tenth of the wall along.
  await page.keyboard.press('ControlOrMeta+v');
  [ground] = await exported(page);
  expect(ground.windows).toHaveLength(4);
  expect(ground.windows[3]).toEqual({ ...original.windows[0], id: ground.windows[3].id, position: .6 });
  expect(errors).toEqual([]);
});

test('Paste Properties is in the item’s context menu, the command palette and the shortcuts list', async ({ page }) => {
  await openPlan(page);
  const menu = page.getByRole('menu');
  // Nothing copied yet: no entry.
  await click(page, 500, 100, { button: 'right' });
  await expect(menu.getByRole('menuitem', { name: '⚙️ Properties', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Paste Properties' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await click(page, 250, 400);
  await page.keyboard.press('ControlOrMeta+c');
  // Offered on another window, disabled on a door.
  await click(page, 250, 0, { button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Paste Properties' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await click(page, 500, 100, { button: 'right' });
  await menu.getByRole('menuitem', { name: 'Paste Properties' }).click();
  await expect(notice(page)).toHaveText('Properties pasted to 1 item.');
  let [ground] = await exported(page);
  expect(windowsOf(ground).right).toEqual({ ...original.windows[1], type: 'casement', width: 180, height: 150, sillHeight: 60 });
  expect(windowsOf(ground).left).toEqual(original.windows[2]);

  // Command palette: listed while the selection can take the copied properties.
  await click(page, 0, 200);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Window Properties');
  await page.keyboard.press('ControlOrMeta+k');
  const palette = page.getByRole('dialog', { name: 'Command Palette', exact: true });
  await palette.getByRole('combobox').fill('paste prop');
  await expect(palette.getByRole('option')).toHaveText([/Paste Properties/]);
  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
  await expect(notice(page)).toHaveText('Properties pasted to 1 item.');
  [ground] = await exported(page);
  expect(windowsOf(ground).left).toEqual({ ...original.windows[2], type: 'casement', width: 180, height: 150, sillHeight: 60 });
  await click(page, 250, 0);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Door Properties');
  await page.keyboard.press('ControlOrMeta+k');
  await palette.getByRole('combobox').fill('paste prop');
  await expect(palette.getByRole('option')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard Shortcuts', exact: true });
  await expect(help.getByText('Paste properties', { exact: true }).locator('..')).toContainText('Ctrl+⇧+V');
});

test('a copied door pastes onto the selected wall, under the pointer or at the same relative position', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openPlan(page);
  await click(page, 250, 0);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Door Properties');
  await page.keyboard.press('ControlOrMeta+c');

  // Click the right wall 300 cm down it: the wall is selected and the pointer rests there.
  await click(page, 500, 300);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Wall Properties');
  await page.keyboard.press('ControlOrMeta+v');
  let [ground] = await exported(page);
  expect(ground.doors).toHaveLength(2);
  expect(ground.doors[1]).toEqual({ ...original.doors[0], id: ground.doors[1].id, wallId: 'g-1', position: expect.closeTo(.75, 2) });
  await expect(notice(page)).toHaveCount(0);

  // Select the left wall, then move the pointer 2.5 m away from it: the door keeps its relative position (the middle).
  await click(page, 0, 320);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Wall Properties');
  const away = await spot(page, 250, 320);
  await page.mouse.move(away.x, away.y);
  await page.keyboard.press('ControlOrMeta+v');
  [ground] = await exported(page);
  expect(ground.doors).toHaveLength(3);
  expect(ground.doors[2]).toEqual({ ...original.doors[0], id: ground.doors[2].id, wallId: 'g-3', position: .5 });

  // One Undo removes that door only.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await exported(page))[0].doors.map((d: any) => d.wallId)).toEqual(['g-0', 'g-1']);

  // The wall's own menu pastes at the place that was right-clicked: 100 cm from the bottom wall's far end.
  await click(page, 100, 400, { button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: 'Paste onto Wall' }).click();
  [ground] = await exported(page);
  expect(ground.doors).toHaveLength(3);
  expect(ground.doors[2]).toMatchObject({ wallId: 'g-2', position: expect.closeTo(.8, 2), width: 90 });

  // With no wall selected the copy stays on the door's own wall, further along, as before.
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+v');
  [ground] = await exported(page);
  expect(ground.doors).toHaveLength(4);
  expect(ground.doors[3].wallId).toBe('g-0');
  expect(ground.doors[3].position).toBeGreaterThan(.5);
  expect(ground.windows).toEqual(original.windows);
  expect(errors).toEqual([]);
});

test('a selection copied on one floor pastes onto another in place, then steps; the empty-canvas menu pastes too', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openPlan(page);
  const floorSwitch = page.getByRole('combobox', { name: 'Current floor', exact: true });
  await click(page, 250, 200);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  await floorSwitch.selectOption('upper');
  await expect(page.getByRole('application')).toContainText('2 walls');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.getByRole('application')).toContainText('6 walls');

  let [ground, upper] = await exported(page);
  expect(ground).toEqual((await exported(page))[0]);
  const pastedWalls = upper.walls.slice(2);
  expect(pastedWalls.map((w: any) => ({ ...w, id: '' }))).toEqual(original.walls.map(w => ({ ...w, id: '' })));
  expect(upper.doors).toEqual([{ ...original.doors[0], id: upper.doors[0].id, wallId: pastedWalls[0].id }]);
  expect(upper.windows.map((w: any) => [w.wallId, w.position, w.width])).toEqual([[pastedWalls[2].id, .5, 180], [pastedWalls[1].id, .25, 100], [pastedWalls[3].id, .5, 60]]);
  expect(upper.furniture).toEqual([{ ...original.furniture[0], id: upper.furniture[0].id }]);
  expect(upper.columns).toEqual([{ ...original.columns[0], id: upper.columns[0].id }]);
  // The marks were copied too, onto the marks already there.
  expect(upper.textAnnotations.map((t: any) => [t.text, t.x, t.y])).toEqual([['MarkA', 100, 100], ['MarkB', 400, 300], ['MarkA', 100, 100], ['MarkB', 400, 300]]);
  expect(upper.rooms).toEqual([{ ...original.rooms[0], id: upper.rooms[0].id, walls: pastedWalls.map((w: any) => w.id) }]);

  // A second paste upstairs steps 30 cm away; one Undo takes it back.
  await page.keyboard.press('ControlOrMeta+v');
  [, upper] = await exported(page);
  expect(upper.walls).toHaveLength(10);
  expect(upper.furniture.map((f: any) => f.position)).toEqual([{ x: 250, y: 200 }, { x: 280, y: 230 }]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  [, upper] = await exported(page);
  expect(upper.walls).toHaveLength(6);
  expect(upper.furniture).toHaveLength(1);

  // Back on the floor copied from, paste keeps its 30 cm offset; the empty-canvas menu's Paste works as well.
  await floorSwitch.selectOption('ground');
  await expect(page.getByRole('application')).toContainText('4 walls');
  await page.keyboard.press('Escape');
  await click(page, -60, 200, { button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: '📋 Paste', exact: true }).click();
  await expect(page.getByRole('application')).toContainText('8 walls');
  [ground] = await exported(page);
  expect(ground.furniture.map((f: any) => f.position)).toEqual([{ x: 250, y: 200 }, { x: 280, y: 230 }]);
  expect(ground.walls[4].start).toEqual({ x: 30, y: 30 });
  expect(errors).toEqual([]);
});

test('doors and windows copied without their walls go to the wall above them, or ask for a wall to be selected', async ({ page }) => {
  await openPlan(page);
  const floorSwitch = page.getByRole('combobox', { name: 'Current floor', exact: true });
  // The door (top wall) and the big window (bottom wall); upstairs has a top wall but no bottom wall.
  await click(page, 250, 0);
  await click(page, 250, 400, { modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+c');
  await floorSwitch.selectOption('upper');
  await expect(page.getByRole('application')).toContainText('2 walls');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(notice(page)).toContainText('1 door or window was not pasted');
  await expect(notice(page)).toContainText('Select a wall, then paste again.');
  let [ground, upper] = await exported(page);
  expect(upper.doors).toEqual([{ ...original.doors[0], id: upper.doors[0].id, wallId: 'u-0' }]);
  expect(upper.windows).toEqual([]);
  expect(ground.doors).toEqual(original.doors);

  // Select the right wall upstairs (pointer 300 cm down it) and paste: both land there and the notice goes.
  await click(page, 500, 300);
  await expect(page.locator('[data-plan-properties]:not(.hidden)')).toContainText('Wall Properties');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(notice(page)).toHaveCount(0);
  [, upper] = await exported(page);
  expect(upper.doors).toHaveLength(2);
  expect(upper.doors[1]).toMatchObject({ wallId: 'u-1', position: expect.closeTo(.75, 2) });
  expect(upper.windows).toEqual([{ ...original.windows[0], id: upper.windows[0].id, wallId: 'u-1', position: expect.closeTo(.75, 2) }]);
});
