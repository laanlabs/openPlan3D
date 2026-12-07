import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { savedProjects } from './storage';

// Issue #170: an imported image sat centred on the origin and could not be moved, so its lower
// left corner could not be put at 0,0 on the rulers. The fixture image is 200 x 100 px.

type Spot = { x: number; y: number };
type Background = { position: Spot; scale: number; rotation: number; locked: boolean; opacity: number; dataUrl: string };

async function importImage(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record where the plan canvas draws the image: its centre on the page and its drawn width.
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args: any[]) {
      if (this.canvas.getAttribute('aria-label') === 'Floor plan editor canvas' && args[0] instanceof HTMLImageElement && args.length === 5) {
        const p = new DOMPoint(0, 0).matrixTransform(this.getTransform()), b = this.canvas.getBoundingClientRect();
        (window as any).__image = { x: b.x + p.x * b.width / this.canvas.width, y: b.y + p.y * b.height / this.canvas.height, width: args[3] };
      }
      return (draw as any).apply(this, args);
    };
  });
  await page.goto('/editor');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import Image/ }).click();
  await (await chooser).setFiles({ name: 'plan.png', mimeType: 'image/png', buffer: await readFile('tests/fixtures/underlay-orientation.png') });
  const panel = page.locator('[data-plan-properties]');
  await expect(panel.getByRole('heading', { name: /Background Image/ })).toBeVisible();
  // The view is fitted to the image a frame after it loads; then use one screen pixel per cm.
  const zoom = page.getByRole('button', { name: 'Zoom to 100%', exact: true });
  await expect(zoom).not.toHaveText('100%');
  await zoom.click();
  await expect(zoom).toHaveText('100%');

  async function background(): Promise<Background> {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
    const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
    return project.floors[0].backgroundImage;
  }
  /** Page position of a plan point, from where the image is drawn right now. */
  async function at(x: number, y: number): Promise<Spot> {
    const bg = await background();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const drawn = await page.evaluate(() => (window as any).__image as Spot & { width: number });
    const zoomed = drawn.width / (200 * bg.scale);
    return { x: drawn.x + (x - bg.position.x) * zoomed, y: drawn.y + (y - bg.position.y) * zoomed };
  }
  async function drag(from: Spot, to: Spot) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  }
  const click = async (spot: Spot) => page.mouse.click(spot.x, spot.y);
  return { panel, background, at, drag, click };
}

/** Where the image's lower left corner is on the plan; y grows downwards as on the rulers. */
function lowerLeft(bg: Background): Spot {
  const a = bg.rotation * Math.PI / 180, x = -100 * bg.scale, y = 50 * bg.scale;
  return { x: bg.position.x + x * Math.cos(a) - y * Math.sin(a), y: bg.position.y + x * Math.sin(a) + y * Math.cos(a) };
}

test('an unlocked background image is dragged, a locked one stays, and a drag is one Undo step', async ({ page }) => {
  const { panel, background, at, drag } = await importImage(page);
  const imported = await background();
  expect(imported).toMatchObject({ position: { x: 0, y: 0 }, scale: 1, rotation: 0, locked: false });
  await expect(panel.getByText('Unlocked: drag the image on the plan to move it. Lock it once it fits.')).toBeVisible();

  const start = await at(20, 10);
  await drag(start, { x: start.x + 120, y: start.y - 60 });
  const moved = await background();
  expect(moved.position.x).toBeCloseTo(120, 0);
  expect(moved.position.y).toBeCloseTo(-60, 0);
  expect({ ...moved, position: imported.position }).toEqual(imported);
  // The position fields follow: the lower left corner is 100 cm left of and 50 cm below the centre.
  await expect(panel.locator('[data-background-coordinate="x"]')).toHaveValue(String(moved.position.x - 100));
  await expect(panel.locator('[data-background-coordinate="y"]')).toHaveValue(String(moved.position.y + 50));

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await background()).toEqual(imported);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await background()).toEqual(moved);

  // A press off the image does not move it.
  const outside = await at(moved.position.x + 150, moved.position.y);
  await drag(outside, { x: outside.x + 80, y: outside.y + 40 });
  expect(await background()).toEqual(moved);

  await panel.getByRole('button', { name: '🔓 Unlocked', exact: true }).click();
  await expect(panel.getByText('Locked: the image stays where it is. Unlock it to drag it.')).toBeVisible();
  const locked = await background();
  expect(locked).toEqual({ ...moved, locked: true });
  const again = await at(moved.position.x, moved.position.y);
  await drag(again, { x: again.x - 90, y: again.y + 70 });
  expect(await background()).toEqual(locked);

  // A wall drawn over the unlocked image is what a press on it moves, not the image.
  await panel.getByRole('button', { name: '🔒 Locked', exact: true }).click();
  const a = await at(moved.position.x - 60, moved.position.y), b = await at(moved.position.x + 60, moved.position.y);
  await page.getByRole('button', { name: /Draw Wall/ }).click();
  // Drawing over the unlocked image, drags included, never moves it.
  await drag(a, b);
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Select/ }).first().click();
  await expect(page.getByText('1 wall', { exact: true })).toBeVisible();
  expect(await background()).toEqual(moved);
  // The wall's ends snapped to the 25 cm grid.
  const onWall = await at(moved.position.x, Math.round(moved.position.y / 25) * 25);
  await drag(onWall, { x: onWall.x + 50, y: onWall.y + 50 });
  expect(await background()).toEqual(moved);
});

test('typed X and Y put the lower left corner or the centre at exact coordinates and survive a reload', async ({ page }) => {
  const { panel, background } = await importImage(page);
  const x = panel.locator('[data-background-coordinate="x"]'), y = panel.locator('[data-background-coordinate="y"]');
  const reference = panel.getByRole('combobox', { name: 'Reference point', exact: true });
  await expect(reference).toHaveValue('lowerLeft');
  await expect(x).toHaveValue('-100');
  await expect(y).toHaveValue('50');

  await x.fill('0'); await x.press('Enter');
  await y.fill('0'); await y.press('Tab');
  const cornered = await background();
  expect(cornered.position).toEqual({ x: 100, y: -50 });
  expect(lowerLeft(cornered)).toEqual({ x: 0, y: 0 });
  // Two fields, two steps: Undo takes back Y only.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await background()).position).toEqual({ x: 100, y: 0 });
  await page.getByRole('button', { name: 'Redo', exact: true }).click();

  // An empty field changes nothing and shows the saved value again.
  await x.fill(''); await x.press('Tab');
  await expect(x).toHaveValue('0');
  expect(await background()).toEqual(cornered);

  // A turned image keeps its turned corner where it was typed.
  const rotation = panel.getByRole('spinbutton', { name: 'Rotation', exact: true });
  await rotation.fill('90'); await rotation.press('Tab');
  await x.fill('25'); await x.press('Tab');
  await y.fill('-40'); await y.press('Tab');
  const turned = await background();
  expect(turned.rotation).toBe(90);
  expect(lowerLeft(turned).x).toBeCloseTo(25, 6);
  expect(lowerLeft(turned).y).toBeCloseTo(-40, 6);

  await reference.selectOption('center');
  await expect(x).toHaveValue(String(turned.position.x));
  await x.fill('300'); await x.press('Tab');
  await y.fill('-12.5'); await y.press('Tab');
  const centred = await background();
  expect(centred.position).toEqual({ x: 300, y: -12.5 });

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => Object.values(await savedProjects(page)).map((p: any) => p.floors[0].backgroundImage?.position)).toEqual([{ x: 300, y: -12.5 }]);
  await page.reload();
  expect(await background()).toEqual(centred);
});

test('Fit to plan places two image points on two plan points in one Undo step', async ({ page }) => {
  const { panel, background, at, click } = await importImage(page);
  const imported = await background();
  const fit = panel.getByRole('button', { name: '📏 Fit to Plan', exact: true });
  const bar = page.locator('[data-background-fit]'), step = bar.getByRole('status');
  await expect(bar).toHaveCount(0);

  // Escape ends it at any stage and changes nothing.
  await fit.click();
  await expect(step).toHaveText('Step 1 of 4: click the first point on the image.');
  await expect(fit).toHaveAttribute('aria-pressed', 'true');
  await click(await at(-50, 0));
  await expect(step).toHaveText('Step 2 of 4: click the second point on the image.');
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await fit.click();
  await click(await at(-50, 0));
  await click(await at(50, 0));
  await expect(step).toHaveText('Step 3 of 4: click where point 1 belongs on the plan, or type the real distance between the two points.');
  await click(await at(0, 0));
  await expect(step).toHaveText('Step 4 of 4: click where point 2 belongs on the plan.');
  await bar.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(bar).toHaveCount(0);
  expect(await background()).toEqual(imported);

  // Image points 100 px apart on the image's middle line go to (0, 0) and (0, 200), which the
  // clicks snap to: twice the size, a quarter turn, and the centre halfway between the targets.
  await fit.click();
  await click(await at(-50, 0));
  await click(await at(50, 0));
  await click(await at(0, 0));
  await click(await at(0, 200));
  await expect(bar).toHaveCount(0);
  const fitted = await background();
  expect(Math.abs(fitted.scale - 2)).toBeLessThan(0.05);
  expect(Math.abs(fitted.rotation - 90)).toBeLessThan(1.5);
  expect(Math.abs(fitted.position.x)).toBeLessThan(4);
  expect(Math.abs(fitted.position.y - 100)).toBeLessThan(4);
  expect({ ...fitted, position: imported.position, scale: 1, rotation: 0 }).toEqual(imported);

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await background()).toEqual(imported);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect(await background()).toEqual(fitted);

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => Object.values(await savedProjects(page)).map((p: any) => p.floors[0].backgroundImage?.rotation)).toEqual([fitted.rotation]);
  await page.reload();
  expect(await background()).toEqual(fitted);
});

test('Fit to plan sets only the scale from a typed distance', async ({ page }) => {
  const { panel, background, at, click } = await importImage(page);
  const x = panel.locator('[data-background-coordinate="x"]');
  await x.fill('0'); await x.press('Tab');
  const before = await background();
  const bar = page.locator('[data-background-fit]');
  await panel.getByRole('button', { name: '📏 Fit to Plan', exact: true }).click();
  // 100 px of the image, which are 100 cm now, are 4 m in reality.
  await click(await at(before.position.x - 50, 20));
  await click(await at(before.position.x + 50, 20));
  const distance = bar.getByRole('textbox', { name: 'Distance (cm)', exact: true });
  for (const refused of ['0', '-5', 'Infinity', 'abc', '']) {
    await distance.fill(refused);
    await bar.getByRole('button', { name: 'Set scale', exact: true }).click();
    await expect(bar.getByRole('alert')).toHaveText('Enter a distance greater than 0, such as 400 or 4 m.');
    await expect(distance).toHaveAttribute('aria-invalid', 'true');
  }
  expect(await background()).toEqual(before);
  await distance.fill('4 m');
  await distance.press('Enter');
  await expect(bar).toHaveCount(0);
  const scaled = await background();
  expect(Math.abs(scaled.scale - 4)).toBeLessThan(0.1);
  expect({ ...scaled, scale: 1 }).toEqual(before);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect(await background()).toEqual(before);

  // Escape inside the distance field cancels too.
  await panel.getByRole('button', { name: '📏 Fit to Plan', exact: true }).click();
  await click(await at(before.position.x - 50, 20));
  await click(await at(before.position.x + 50, 20));
  await distance.fill('250');
  await distance.press('Escape');
  await expect(bar).toHaveCount(0);
  expect(await background()).toEqual(before);
});

test('a finger drags the unlocked image', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Touch events are built in the page; only Chromium constructs them on desktop.');
  const { background, at } = await importImage(page);
  const from = await at(0, 0);
  await page.evaluate(({ from }) => {
    const canvas = document.querySelector('canvas[aria-label="Floor plan editor canvas"]')!;
    const send = (type: string, x: number, y: number) => {
      const touch = new Touch({ identifier: 1, target: canvas, clientX: x, clientY: y });
      const active = type === 'touchend' ? [] : [touch];
      canvas.dispatchEvent(new TouchEvent(type, { touches: active, targetTouches: active, changedTouches: [touch], bubbles: true, cancelable: true }));
    };
    send('touchstart', from.x, from.y);
    for (const step of [20, 40, 70]) send('touchmove', from.x + step, from.y + step / 2);
    send('touchend', from.x + 70, from.y + 35);
  }, { from });
  const moved = await background();
  expect(moved.position.x).toBeCloseTo(70, 0);
  expect(moved.position.y).toBeCloseTo(35, 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await background()).position).toEqual({ x: 0, y: 0 });
});
