import { test, expect, type Page } from '@playwright/test';
import { resolve } from 'node:path';

// Issue #161: Settings > Appearance > Navigation > "Swap the mouse buttons in 3D" makes a left-drag
// pan and a right-drag orbit. The four magenta corner columns of the framing fixture show which
// happened: seen from above, a pan moves them with the pointer without changing their outline, and
// an orbit turns the square they form, which widens it.
test('the 3D mouse buttons orbit and pan as configured, live and after a reload', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Runs after the viewer's own handler on the canvas: a right-drag must not open the browser's menu.
    window.addEventListener('contextmenu', event => ((window as any).__menus ??= []).push(event.defaultPrevented));
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles(resolve('tests/fixtures/top-down-framing.openplan.json'));
  await expect(page.getByRole('button', { name: 'QA Top-Down Framing', exact: true })).toBeVisible();

  const canvas = page.getByRole('region', { name: '3D floor plan viewer', exact: true }).locator('canvas').last();
  /** Magenta pixels: how many, their middle and their bounds, in CSS pixels of the canvas. */
  const columns = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, probe.width, probe.height);
    let count = 0, sumX = 0, sumY = 0, minX = width, maxX = -1, minY = height, maxY = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 140 && b > 110 && r > g * 1.6 && b > g * 1.6) {
        count++; sumX += x; sumY += y; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
    const scale = node.clientWidth / width;
    return { count, x: sumX / count * scale, y: sumY / count * scale, width: (maxX - minX) * scale, height: (maxY - minY) * scale };
  });
  /** Wait until the view has stopped moving (damping carries an orbit on for some frames). */
  async function settle() {
    let last = '';
    await expect.poll(async () => {
      await page.evaluate(() => new Promise<void>(resolve => { let remaining = 4; const frame = () => --remaining ? requestAnimationFrame(frame) : resolve(); requestAnimationFrame(frame); }));
      const now = JSON.stringify(await columns()), same = now === last;
      last = now;
      return same;
    }, { timeout: 30_000 }).toBe(true);
  }
  async function open3D() {
    await page.getByRole('button', { name: '3D', exact: true }).click();
    await expect(canvas).toBeVisible({ timeout: 60_000 });
    await page.waitForLoadState('networkidle');
  }
  /** From the top-down view, drag 120 px to the right with one button and report how the columns moved. */
  async function drag(button: 'left' | 'right') {
    await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
    await expect.poll(async () => (await columns()).count).toBeGreaterThan(100);
    await settle();
    const before = await columns(), box = (await canvas.boundingBox())!;
    const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 + 40 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down({ button });
    await page.mouse.move(from.x + 60, from.y, { steps: 6 });
    await page.mouse.move(from.x + 120, from.y, { steps: 6 });
    await page.mouse.up({ button });
    await settle();
    const after = await columns();
    return { shift: after.x - before.x, drop: after.y - before.y, grew: after.width - before.width };
  }
  const expectPan = (moved: Awaited<ReturnType<typeof drag>>) => {
    expect(moved.shift).toBeGreaterThan(90); expect(moved.shift).toBeLessThan(170);
    expect(Math.abs(moved.drop)).toBeLessThan(10);
    expect(Math.abs(moved.grew)).toBeLessThan(10);
  };
  const expectOrbit = (moved: Awaited<ReturnType<typeof drag>>) => {
    // The square of columns turns about the middle of the view, which widens its outline.
    expect(moved.grew).toBeGreaterThan(40);
  };
  async function swapButtons(on: boolean) {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
    const option = dialog.getByRole('checkbox', { name: 'Swap the mouse buttons in 3D', exact: true });
    await expect(option).toBeChecked({ checked: !on });
    await expect(option).toHaveAccessibleDescription('Drag with the left button to pan and with the right button to orbit.');
    await option.setChecked(on);
    await dialog.getByRole('button', { name: 'Close settings', exact: true }).click();
  }

  // As before by default: left orbits, right pans.
  await open3D();
  expectOrbit(await drag('left'));
  expectPan(await drag('right'));

  // Swapped in the open viewer, without leaving 3D.
  await swapButtons(true);
  expectPan(await drag('left'));
  expectOrbit(await drag('right'));
  const menus = await page.evaluate(() => (window as any).__menus as boolean[] | undefined);
  expect(menus?.length).toBeGreaterThan(0);
  expect(menus).not.toContain(false);

  // A left double-click still sets the orbit point (#150): the clicked column glides to the middle.
  await page.getByRole('button', { name: 'Top-Down View', exact: true }).click();
  await settle();
  const corner = await canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, probe.width, probe.height);
    let count = 0, sumX = 0, sumY = 0;
    for (let y = 0; y < height / 2; y++) for (let x = 0; x < width / 2; x++) {
      const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
      if (r > 140 && b > 110 && r > g * 1.6 && b > g * 1.6) { count++; sumX += x; sumY += y; }
    }
    return { x: sumX / count / width, y: sumY / count / height };
  });
  const centreIsMagenta = () => canvas.evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = node.width; probe.height = node.height;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0);
    const [r, g, b] = ctx.getImageData(Math.round(node.width / 2), Math.round(node.height / 2), 1, 1).data;
    return r > 140 && b > 110 && r > g * 1.6 && b > g * 1.6;
  });
  expect(await centreIsMagenta()).toBe(false);
  const box = (await canvas.boundingBox())!;
  await page.mouse.dblclick(box.x + corner.x * box.width, box.y + corner.y * box.height);
  await expect.poll(centreIsMagenta, { timeout: 15_000 }).toBe(true);

  // Remembered in this browser with the other settings, and applied when the viewer opens again.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings')!).swap3dMouseButtons)).toBe(true);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await open3D();
  expectPan(await drag('left'));

  // And off again.
  await swapButtons(false);
  expectOrbit(await drag('left'));
  expectPan(await drag('right'));
  expect(errors).toEqual([]);
});
