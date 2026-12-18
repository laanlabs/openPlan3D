import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { closeElementList, elementRow, unfoldElementList } from './helpers/element-list';

// Refs #174, point 3: "it was not clear what Floor plan and Wall view are for". Each of the two 2D views says
// in one line what it is for, without hover: a tip under the Plan / Elevation switch the first time the user
// changes to that view. It uses the editor's one hint mechanism: it closes by itself, with Got it, or when the
// view changes, and once read it does not come back.

const planTip = 'Plan: the floor from above. Draw walls and place doors, windows and furniture here.';
const elevationTip = 'Elevation: one wall seen from the front. Set the heights of its doors and windows here.';
const tip = (page: Page) => page.getByRole('region', { name: 'Getting started tip', exact: true });
const seen = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('o3d_tips_seen') ?? '[]') as string[]);

async function openPlan(page: Page) {
  // The other tips are not this spec's subject.
  await page.addInitScript(() => {
    if (!localStorage.getItem('o3d_tips_seen')) localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  });
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  await page.goto('/editor');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import JSON', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: plan.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).press('l');
  await unfoldElementList(page);
  await elementRow(page, 'walls', 0).click();
  await closeElementList(page);
}

test('Plan and Elevation each say once what they are for, under their switch', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPlan(page);
  const bar = page.getByTestId('top-bar');
  const plan = bar.getByRole('button', { name: 'Plan', exact: true }), elevation = bar.getByRole('button', { name: 'Elevation', exact: true });
  // Opening the editor and choosing a wall says nothing yet.
  await expect(tip(page)).toHaveCount(0);

  await elevation.click();
  await expect(page.getByLabel('Wall elevation editor canvas', { exact: true })).toBeVisible();
  await expect(tip(page)).toContainText(elevationTip);
  await expect(tip(page).getByRole('button', { name: 'Got it', exact: true })).toBeVisible();
  // It hangs under the switch and leaves the wall's own controls free.
  const [box, pair] = [(await tip(page).boundingBox())!, (await page.locator('[data-view-switch]').boundingBox())!];
  expect(Math.abs(box.x - pair.x)).toBeLessThanOrEqual(1);
  expect(box.y).toBeGreaterThan(pair.y + pair.height);
  for (const name of ['Previous wall', 'Next wall']) {
    const button = page.getByRole('button', { name, exact: true });
    expect(await button.evaluate(element => { const b = element.getBoundingClientRect(); return element.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); }), name).toBe(true);
  }
  await page.getByRole('button', { name: 'Next wall', exact: true }).click();

  // Back in the plan the other line shows. The first was taken away by the change of view, not read.
  await plan.click();
  await expect(tip(page)).toContainText(planTip);
  expect(await seen(page)).not.toContain('elevation-view');
  const planBox = (await tip(page).boundingBox())!;
  expect(Math.abs(planBox.x - pair.x)).toBeLessThanOrEqual(1);
  expect(planBox.y).toBeGreaterThanOrEqual(pair.y + pair.height);
  await tip(page).getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(tip(page)).toHaveCount(0);
  expect(await seen(page)).toContain('plan-view');

  // The elevation line returns, because it was not read, and Got it settles it too.
  await elevation.click();
  await expect(tip(page)).toContainText(elevationTip);
  await tip(page).getByRole('button', { name: 'Got it', exact: true }).click();
  expect(await seen(page)).toEqual(expect.arrayContaining(['plan-view', 'elevation-view']));
  // From then on changing views is quiet.
  await plan.click();
  await expect(page.getByLabel('Wall elevation editor canvas', { exact: true })).toHaveCount(0);
  await expect(tip(page)).toHaveCount(0);
  await elevation.click();
  await expect(page.getByLabel('Wall elevation editor canvas', { exact: true })).toBeVisible();
  await expect(tip(page)).toHaveCount(0);
});

test('the line closes by itself, and counts as read then', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install({ time: new Date('2026-12-17T12:00:00Z') });
  await openPlan(page);
  await page.clock.pauseAt(new Date('2026-12-17T12:01:00Z'));
  await page.getByTestId('top-bar').getByRole('button', { name: 'Elevation', exact: true }).click();
  await page.clock.runFor(400);
  await expect(tip(page)).toContainText(elevationTip);
  await page.clock.runFor(7000);
  await expect(tip(page)).toContainText(elevationTip);
  await page.clock.runFor(1500);
  await expect(tip(page)).toHaveCount(0);
  expect(await seen(page)).toContain('elevation-view');
});

test('on a phone the line stays inside the window, and in Look there is none', async ({ page }) => {
  // A phone: the switch is in More actions; the tip still shows, inside the window.
  await page.setViewportSize({ width: 390, height: 844 });
  await openPlan(page);
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: 'Elevation View', exact: true }).click();
  await expect(tip(page)).toContainText(elevationTip);
  const box = (await tip(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await tip(page).getByRole('button', { name: 'Got it', exact: true }).click();

  // Look: nothing is drawn or set, so the line about drawing in the plan stays away when the plan comes back.
  const canvas = page.getByLabel('Wall elevation editor canvas', { exact: true });
  await expect(canvas).toBeVisible();
  await page.getByRole('switch', { name: 'Look: view only', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Look: view only', exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: /Elevation View/ }).click();
  await expect(canvas).toHaveCount(0);
  await expect(tip(page)).toHaveCount(0);
  expect(await seen(page)).not.toContain('plan-view');
});
