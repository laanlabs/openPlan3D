import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Walls can be locked like furniture, and a press inside a room no longer moves the room unless
// the pointer clearly travels: a shaky click used to shift a whole floor without anyone noticing.

type Spot = { x: number; y: number };
const geometry = (floor: any) => floor.walls.map((wall: any) => ({ id: wall.id, start: wall.start, end: wall.end, curvePoint: wall.curvePoint, thickness: wall.thickness }));
const locks = (floor: any) => floor.walls.map((wall: any) => wall.locked === true);

async function openPlan(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if ((text === 'Map A' || text === 'Map B') && this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas') {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        if (text === 'Map B') (window as any).__mapFrame = ((window as any).__mapFrame ?? 0) + 1;
        ((window as any).__map ??= {})[text] = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height, width: b.width };
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
  // A 600 × 400 cm room: qa-wall-0 top (with a door), qa-wall-1 right (with a window), qa-wall-2 bottom, qa-wall-3 left.
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8')), floor = plan.floors[0];
  floor.textAnnotations = [{ id: 'a', text: 'Map A', x: -500, y: -500, fontSize: 10, rotation: 0, color: '#555555' },
    { id: 'b', text: 'Map B', x: 500, y: -500, fontSize: 10, rotation: 0, color: '#555555' }];
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'lock.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Got it', exact: true })).toBeHidden({ timeout: 15_000 });
  return plan;
}

function tools(page: Page) {
  const save = page.getByRole('button', { name: 'Save', exact: true });
  async function exported() {
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
  }
  /** Page position of a plan point, once the canvas has drawn at its current size. */
  async function point(x: number, y: number): Promise<Spot> {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect.poll(() => page.evaluate(() => {
      const m = (window as any).__map, b = document.querySelector('[aria-label="Floor plan editor canvas"]')!.getBoundingClientRect();
      return m?.['Map A']?.width === b.width && m?.['Map B']?.width === b.width;
    })).toBe(true);
    return page.evaluate(({ x, y }) => {
      const a = (window as any).__map['Map A'], b = (window as any).__map['Map B'], zoom = (b.x - a.x) / 1000;
      return { x: a.x + (x + 500) * zoom, y: a.y + (y + 500) * zoom };
    }, { x, y });
  }
  async function fit() {
    const frame = await page.evaluate(() => (window as any).__mapFrame ?? 0);
    await page.getByTitle('Show whole plan (F)', { exact: true }).first().press('Enter');
    await expect.poll(() => page.evaluate(() => (window as any).__mapFrame ?? 0)).toBeGreaterThan(frame);
  }
  async function click(x: number, y: number) { const p = await point(x, y); await page.mouse.click(p.x, p.y); }
  async function drag(x: number, y: number, dx: number, dy: number) {
    const p = await point(x, y);
    await page.mouse.move(p.x, p.y); await page.mouse.down();
    await page.mouse.move(p.x + dx / 2, p.y + dy / 2, { steps: 3 });
    await page.mouse.move(p.x + dx, p.y + dy, { steps: 3 });
    await page.mouse.up();
  }
  async function command(name: string) {
    await save.press('ControlOrMeta+k');
    const search = page.getByRole('combobox', { name: 'Search commands', exact: true });
    await search.fill(name);
    // "Lock all…" is also part of "Unlock all…": pick the option by its command.
    const option = page.locator(`#command-result-a-${name.startsWith('Unlock') ? 'unlock' : 'lock'}-outer-walls`);
    await expect(option).toContainText(name);
    await option.click();
    await expect(search).toHaveCount(0);
  }
  return { save, exported, point, fit, click, drag, command };
}

test('a locked wall cannot be moved, stretched or deleted, takes doors, and stays put when a neighbour moves', async ({ page }) => {
  test.setTimeout(150_000);
  await openPlan(page);
  const { save, exported, fit, click, drag, command } = tools(page);
  await fit();
  const before = await exported();
  const blocked = page.locator('[data-plan-notice="blocked"]');
  const undo = page.getByRole('button', { name: 'Undo', exact: true });

  // Lock the top wall with Ctrl+L; Properties shows it and offers the way back.
  await click(100, 0);
  await expect(page.getByRole('heading', { name: 'Wall Properties' })).toBeVisible();
  await fit(); // The Properties panel narrowed the canvas.
  await save.press('ControlOrMeta+l');
  const lockButton = page.locator('[data-plan-properties]:not(.hidden) [data-wall-lock]');
  await expect(lockButton).toHaveAttribute('aria-pressed', 'true');
  await expect(lockButton).toHaveAccessibleName('Unlock wall (Ctrl+L)');
  const locked = await exported();
  expect(locks(locked)).toEqual([true, false, false, false]);
  expect(geometry(locked)).toEqual(geometry(before));

  // Its endpoint and its middle handle do nothing, and say why.
  await drag(0, 0, 40, 35);
  await expect(blocked).toContainText('This wall is locked');
  await drag(300.25, 0, 30, 45);
  expect(geometry(await exported())).toEqual(geometry(before));

  // The Length field is off, and Delete leaves the wall.
  await expect(page.locator('[data-plan-properties]:not(.hidden) input[type="text"]').first()).toBeDisabled();
  await save.press('Delete');
  await expect(blocked).toContainText('This wall is locked');
  const kept = await exported();
  expect(geometry(kept)).toEqual(geometry(before));
  expect(kept.doors).toHaveLength(1);

  // A door still goes into it.
  await save.press('d');
  await click(120, 0);
  const withDoor = await exported();
  expect(withDoor.doors).toHaveLength(2);
  expect(withDoor.doors[1].wallId).toBe('qa-wall-0');
  // It slides along the locked wall, and Delete removes the door, not the wall.
  await drag(120, 0, 50, 0);
  const slid = await exported();
  expect(slid.doors[1].position).toBeGreaterThan(withDoor.doors[1].position + 0.02);
  expect(geometry(slid)).toEqual(geometry(before));
  await save.press('Delete');
  const without = await exported();
  expect(without.doors).toHaveLength(1);
  expect(without.walls).toHaveLength(4);

  // The right wall shares the corner at 600.5, 0. Dragging that end moves the right wall only.
  await click(600.2, 320);
  await expect(page.getByRole('heading', { name: 'Wall Properties' })).toBeVisible();
  await drag(600.5, 0, 40, 35);
  const neighbour = await exported();
  expect(geometry(neighbour)[0]).toEqual(geometry(before)[0]);
  expect(neighbour.walls[1].start).not.toEqual(before.walls[1].start);
  expect(neighbour.walls[1].end).toEqual(before.walls[1].end);
  await undo.click();
  expect(geometry(await exported())).toEqual(geometry(before));

  // One command locks the whole envelope; a room made of locked walls does not move.
  await command('Lock all outer walls of this floor');
  expect(locks(await exported())).toEqual([true, true, true, true]);
  await save.press('Escape');
  await drag(400, 300, 60, 50);
  await expect(blocked).toContainText('A wall of this room is locked');
  expect(geometry(await exported())).toEqual(geometry(before));
  await undo.click();
  expect(locks(await exported())).toEqual([true, false, false, false]);
  await command('Lock all outer walls of this floor');
  await command('Unlock all outer walls of this floor');
  expect(locks(await exported())).toEqual([false, false, false, false]);
});

test('a room moves only past a clear drag, says how far, and its lock survives save and reload', async ({ page }) => {
  test.setTimeout(150_000);
  const plan = await openPlan(page);
  const { save, exported, point, fit, click, drag } = tools(page);
  await fit();
  const before = await exported();
  const moved = page.locator('[data-plan-notice="done"]');

  // A shaky click, 5 px of travel, selects the room and moves nothing.
  await drag(400, 300, 4, 3);
  await expect(page.getByRole('heading', { name: 'Room Properties' })).toBeVisible();
  await expect(moved).toHaveCount(0);
  expect(geometry(await exported())).toEqual(geometry(before));
  await fit();

  // A clear drag moves it and says how far, with a way back.
  const a = await point(0, 0), b = await point(100, 0), zoom = (b.x - a.x) / 100;
  await drag(400, 300, 60, 45);
  await expect(moved).toContainText('Room moved');
  const after = await exported();
  const dx = after.walls[0].start.x - before.walls[0].start.x, dy = after.walls[0].start.y - before.walls[0].start.y;
  expect(Math.abs(dx - 60 / zoom)).toBeLessThan(15);
  expect(Math.abs(dy - 45 / zoom)).toBeLessThan(15);
  for (const [i, wall] of after.walls.entries()) {
    expect(wall.start.x - before.walls[i].start.x).toBeCloseTo(dx, 6);
    expect(wall.end.y - before.walls[i].end.y).toBeCloseTo(dy, 6);
  }
  const distance = Math.hypot(dx, dy);
  await expect(moved).toContainText(distance >= 100 ? `${(distance / 100).toFixed(2)} m` : `${distance.toFixed(1)} cm`);
  await moved.locator('[data-plan-notice-undo]').click();
  await expect(moved).toHaveCount(0);
  expect(geometry(await exported())).toEqual(geometry(before));

  // Lock a wall from Properties, save, reload: still locked.
  await click(600.2, 320);
  const lockButton = page.locator('[data-plan-properties]:not(.hidden) [data-wall-lock]');
  await expect(lockButton).toHaveAccessibleName('Lock wall (Ctrl+L)');
  await lockButton.click();
  await expect(lockButton).toHaveAttribute('aria-pressed', 'true');
  await save.click();
  await expect(page.getByText('Saved ✓', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  const reloaded = await exported();
  expect(locks(reloaded)).toEqual([false, true, false, false]);
  expect(geometry(reloaded)).toEqual(geometry(before));
});
