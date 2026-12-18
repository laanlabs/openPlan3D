import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { roomRow, unfoldElementList } from './helpers/element-list';

// Refs #174, point 3: "the room colour only coloured the floor". A room has a wall colour of its own: set in
// Room Properties, stored on the room, and in 3D it paints the wall faces that look into the room.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, startHeight: 250, endHeight: 250, color: '#444444' });
/** Two rooms side by side. "Study" is stored with a name; the room right of the partition is only detected. */
const plan = {
  id: 'room-wall-colour-plan', name: 'Wall colour plan', activeFloorId: 'ground',
  floors: [{
    id: 'ground', name: 'Ground Floor', level: 0,
    walls: [wall('top', 0, 0, 800, 0), wall('right', 800, 0, 800, 300), wall('bottom', 800, 300, 0, 300), wall('left', 0, 300, 0, 0), wall('p', 400, 0, 400, 300)],
    rooms: [{ id: 'study', name: 'Study', walls: ['top', 'p', 'bottom', 'left'], floorTexture: 'light-oak', area: 12 }],
  }],
};

async function exportedRooms(page: Page): Promise<any[]> {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0].rooms;
}

async function selectRoom(page: Page, name: string | RegExp) {
  if (!(await page.locator('[data-element-list]').count())) await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);
  await roomRow(page, name).click();
}

/** How many pixels of the 3D view are magenta, the colour no part of a plan has by itself. */
function magentaPixels(page: Page): Promise<number> {
  return page.locator('canvas[data-plan3d-canvas="true"]').evaluate((node: HTMLCanvasElement) => {
    const probe = document.createElement('canvas'); probe.width = 320; probe.height = 200;
    const ctx = probe.getContext('2d')!; ctx.drawImage(node, 0, 0, probe.width, probe.height);
    const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 90 && data[i + 2] > 90 && data[i] > data[i + 1] * 2 && data[i + 2] > data[i + 1] * 2) count++;
    return count;
  });
}

test('a room wall colour is set in Room Properties, stored, undone and painted in 3D', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addInitScript(() => localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door'])));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();

  await selectRoom(page, 'Select room Study');
  const group = page.getByRole('group', { name: 'Wall Color', exact: true });
  const none = group.getByRole('button', { name: 'None', exact: true }), sage = group.getByRole('button', { name: 'Sage Green', exact: true });
  const custom = group.getByLabel('Custom:', { exact: true });
  // It stands after the room colour, says what it does, and starts at None.
  await expect(group).toHaveAccessibleDescription('Paints, in 3D, the sides of this room\'s walls that face the room. A wall with its own color or material keeps it.');
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  expect(await group.evaluate(element => !!(element.previousElementSibling?.querySelector('input[type="color"]')))).toBe(true);
  // None on a room without a wall colour changes nothing and records nothing.
  const undo = page.getByRole('button', { name: 'Undo', exact: true }), redo = page.getByRole('button', { name: 'Redo', exact: true });
  await none.click();
  expect((await exportedRooms(page)).map(room => room.wallColor)).toEqual([undefined]);

  // A preset: stored on the room; the room colour is a different field and stays as it was.
  await sage.click();
  await expect(sage).toHaveAttribute('aria-pressed', 'true');
  await expect(none).toHaveAttribute('aria-pressed', 'false');
  expect(await exportedRooms(page)).toMatchObject([{ id: 'study', name: 'Study', wallColor: '#d4e2d4' }]);
  expect((await exportedRooms(page))[0].color).toBeUndefined();
  await undo.click();
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  expect((await exportedRooms(page))[0].wallColor).toBeUndefined();
  await redo.click();
  await expect(sage).toHaveAttribute('aria-pressed', 'true');

  // A custom colour, then None takes it away again. (Undo and Redo end a run of quick edits, which share one step.)
  await custom.fill('#ff00ff');
  await expect(sage).toHaveAttribute('aria-pressed', 'false');
  expect((await exportedRooms(page))[0].wallColor).toBe('#ff00ff');
  await undo.click();
  await expect(sage).toHaveAttribute('aria-pressed', 'true');
  await redo.click();
  await expect(custom).toHaveValue('#ff00ff');
  await none.click();
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  expect((await exportedRooms(page))[0].wallColor).toBeUndefined();
  await undo.click();
  await expect(custom).toHaveValue('#ff00ff');

  // A room the editor has only detected is stored with its colour, and Undo takes both away again.
  await selectRoom(page, /^Select room Room \d+$/);
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  await group.getByRole('button', { name: 'Terracotta', exact: true }).click();
  const both = await exportedRooms(page);
  expect(both.map(room => room.wallColor).sort()).toEqual(['#d2691e', '#ff00ff']);
  await undo.click();
  expect((await exportedRooms(page)).map(room => room.wallColor)).toEqual(['#ff00ff']);

  // It survives saving and a reload.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('save-state')).toHaveText(/Saved ✓/);
  await page.reload();
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  expect((await exportedRooms(page)).map(room => room.wallColor)).toEqual(['#ff00ff']);
  await selectRoom(page, 'Select room Study');
  await expect(custom).toHaveValue('#ff00ff');
  await expect(none).toHaveAttribute('aria-pressed', 'false');

  // 3D: the walls of the Study that face it are magenta; Undo takes the paint off and Redo puts it back.
  await sage.click();
  await undo.click();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('canvas[data-plan3d-canvas="true"]')).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => magentaPixels(page), { timeout: 60_000 }).toBeGreaterThan(300);
  await redo.click(); // sage green again
  await expect.poll(() => magentaPixels(page), { timeout: 30_000 }).toBe(0);
  await undo.click();
  await expect.poll(() => magentaPixels(page), { timeout: 30_000 }).toBeGreaterThan(300);
  expect(errors).toEqual([]);
});
