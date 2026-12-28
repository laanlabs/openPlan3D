import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { scannedCapture, scannedRoom } from '../fixtures/scannedRoom';

// A raw RoomPlan capture keeps its scanned angles by default (the angle part of issue #203).
// Synthetic five-wall room: square corners with one cut off at 45°, scanned 42.74° off the room's walls, every
// corner left open. The import turns it so the square walls lie on the axes and keeps the cut corner.
const CORNERS = [90, 90, 135, 135, 90];
const capture = Buffer.from(JSON.stringify(scannedCapture(scannedRoom(42.74, CORNERS, [500, 300, 350], [3, -2, 4, 2, -3]).walls)));

async function openDialog(page: Page) {
  await page.goto('/editor');
  await expect(page.getByRole('application')).toContainText('0 walls');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Import RoomPlan iOS LiDAR scan/ }).click();
  await (await chooser).setFiles({ name: 'Angled room.json', mimeType: 'application/json', buffer: capture });
  return page.getByRole('dialog', { name: 'Import RoomPlan', exact: true });
}

async function importedWalls(page: Page) {
  await expect(page.getByRole('application')).toContainText('5 walls');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const project = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  return project.floors[0].walls as { start: { x: number; y: number }; end: { x: number; y: number } }[];
}

const heading = (wall: { start: { x: number; y: number }; end: { x: number; y: number } }) =>
  Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x) * 180 / Math.PI;

test('a raw scan opens with Straighten on and Enforce orthogonal off, and imports turned onto the axes with its scanned corners', async ({ page }) => {
  const dialog = await openDialog(page);
  await expect(dialog.getByRole('checkbox', { name: /Straighten walls/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /Enforce orthogonal/ })).not.toBeChecked();
  await expect(dialog.getByRole('spinbutton')).toHaveValue('15');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const walls = await importedWalls(page);
  expect(walls).toHaveLength(5);
  walls.forEach((wall, i) => {
    const next = walls[(i + 1) % 5];
    const turn = (((heading(next) - heading(wall)) % 360) + 360) % 360;
    expect(Math.abs(180 - turn - CORNERS[i])).toBeLessThan(0.2);
    expect(Math.hypot(wall.end.x - next.start.x, wall.end.y - next.start.y)).toBeLessThan(1e-6);
  });
  // Scanned 42.74° off, yet four walls are horizontal or vertical and the cut corner is at 45°.
  const offAxis = walls.map(wall => { const h = ((heading(wall) % 90) + 90) % 90; return +Math.min(h, 90 - h).toFixed(3); });
  expect(offAxis.sort((a, b) => a - b)).toEqual([0, 0, 0, 0, 45]);
});

test('checking Enforce orthogonal still squares the same scan', async ({ page }) => {
  const dialog = await openDialog(page);
  await dialog.getByRole('checkbox', { name: /Enforce orthogonal/ }).check();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const walls = await importedWalls(page);
  expect(walls).toHaveLength(5);
  for (const wall of walls) expect(wall.start.x === wall.end.x || wall.start.y === wall.end.y).toBe(true);
});
