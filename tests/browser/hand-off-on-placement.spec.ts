import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #173: with "move the view" (the hand) on, picking something to place looked ready, but the
// click on the plan only moved the view. Choosing anything to draw or place now switches the hand off.

async function openEditor(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  });
  await page.goto('/editor');
  await expect(canvas(page)).toBeVisible();
}

const canvas = (page: Page) => page.getByLabel('Floor plan editor canvas', { exact: true });
const hand = (page: Page) => page.getByRole('button', { name: 'Pan mode', exact: true });
const pointer = (page: Page) => page.getByRole('button', { name: 'Select mode', exact: true });
// The lit half of the Select / Pan switch has the white background.
const handOn = (page: Page) => hand(page).evaluate(button => button.classList.contains('bg-white'));

async function switchHandOn(page: Page) {
  await hand(page).click();
  await expect.poll(() => handOn(page)).toBe(true);
}

async function floor(page: Page) {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8')).floors[0];
}

async function clickPlan(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + x, box.y + box.height / 2 + y);
}

test('a sofa picked from the Objects panel is placed although the hand was on, and undo removes it', async ({ page }) => {
  await openEditor(page);
  await switchHandOn(page);
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sofa');
  await page.getByRole('button', { name: /^Sofa(?: Sofa)? 200×90cm$/ }).click();
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toMatchObject([{ catalogId: 'sofa' }]);

  await page.keyboard.press('ControlOrMeta+z');
  expect((await floor(page)).furniture).toEqual([]);
});

test('stairs, a column, the drawing tools and a symbol switch the hand off too', async ({ page }) => {
  await openEditor(page);

  await switchHandOn(page);
  await page.getByRole('button', { name: /^Add Stairs/ }).click();
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, -200, -100);

  await switchHandOn(page);
  await page.getByRole('button', { name: 'Round Column', exact: true }).click();
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, 0, -100);

  await switchHandOn(page);
  await page.getByRole('button', { name: /^Draw Wall/ }).click();
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, -200, 100);
  await clickPlan(page, 100, 100);
  await page.keyboard.press('Escape');

  for (const tool of [/^Text Label/, /^Dimension/, /^Measure/, /^Single/, /^Standard/]) {
    await switchHandOn(page);
    await page.getByRole('button', { name: tool }).click();
    await expect.poll(() => handOn(page)).toBe(false);
  }

  await switchHandOn(page);
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sedan');
  await page.getByRole('button', { name: 'Sedan', exact: true }).click();
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, 200, -100);

  const placed = await floor(page);
  expect(placed.stairs).toHaveLength(1);
  expect(placed.columns).toHaveLength(1);
  expect(placed.walls).toHaveLength(1);
  expect(placed.entourage).toMatchObject([{ defId: 'car-sedan' }]);
});

test('the command palette and the Select tool switch the hand off', async ({ page }) => {
  await openEditor(page);
  await switchHandOn(page);
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: 'Search commands', exact: true }).fill('sofa');
  await page.keyboard.press('Enter');
  await expect.poll(() => handOn(page)).toBe(false);
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toHaveLength(1);

  await switchHandOn(page);
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  await page.getByRole('button', { name: /^Select V/ }).click();
  await expect.poll(() => handOn(page)).toBe(false);
});

test('the hand switched on after a pick pauses the placement, and the pointer takes it up again', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search furniture...', exact: true }).fill('sofa');
  await page.getByRole('button', { name: /^Sofa(?: Sofa)? 200×90cm$/ }).click();
  await switchHandOn(page);
  await expect(canvas(page)).toHaveCSS('cursor', 'grab');
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toEqual([]);

  await pointer(page).click();
  await clickPlan(page, 0, 0);
  expect((await floor(page)).furniture).toMatchObject([{ catalogId: 'sofa' }]);
});
