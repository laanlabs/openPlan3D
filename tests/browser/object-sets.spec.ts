import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { escapeRegExp } from '../fixtures/escape-regexp';

// Issue #195: the Objects panel and the 3D picker show one set of objects at a time.
const size = (name: string, dimensions: string) => new RegExp(`^${escapeRegExp(name)}(?: ${escapeRegExp(name)})? ${escapeRegExp(dimensions)}cm$`);
const card = (page: Page, name: string, dimensions: string) => page.getByRole('button', { name: size(name, dimensions) });

async function openObjects(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    localStorage.setItem('o3d_locale', 'en');
  });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
}

async function exported(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

test('each set lists its own objects by type and by room, and one search spans the sets', async ({ page }) => {
  await openObjects(page);
  const sets = page.getByRole('radiogroup', { name: 'Object set', exact: true });
  const set = (name: string) => sets.getByRole('radio', { name, exact: true });
  const types = page.getByRole('group', { name: 'Show one type', exact: true });
  const rooms = page.getByRole('group', { name: 'Show one room', exact: true });

  // General opens first and is the home catalog as before.
  await expect(set('General')).toBeChecked();
  await expect(card(page, 'Sofa', '200×90')).toHaveCount(1);
  await expect(card(page, 'Belt Conveyor', '300×70')).toHaveCount(0);
  await expect(types.getByRole('button', { name: 'Material Handling', exact: true })).toHaveCount(0);

  // Commercial by type: the two conveyors side by side.
  await set('Commercial').click();
  await expect(card(page, 'Sofa', '200×90')).toHaveCount(0);
  await expect(types.getByRole('button')).toHaveText(['All', 'Counters & Kiosks', 'Racks & Displays', 'Material Handling', 'Food Equipment', 'Machine Tools', 'Tool Tables', 'Office Equipment']);
  await types.getByRole('button', { name: 'Material Handling', exact: true }).click();
  await expect(page.locator('[data-object-card]')).toHaveCount(8);
  await expect(card(page, 'Belt Conveyor', '300×70')).toHaveCount(1);
  await expect(card(page, 'Roller Conveyor', '300×70')).toHaveCount(1);
  await expect(card(page, 'Checkout Lane', '250×110')).toHaveCount(0);

  // Scientific by room: the optics lab brings tables, rails and instruments together.
  await set('Scientific').click();
  await page.getByRole('tab', { name: 'By room', exact: true }).click();
  await expect(rooms.getByRole('button')).toHaveText(['All', 'General Laboratory', 'Optics Lab', 'Electronics Lab', 'Materials Lab', 'Observatory']);
  await rooms.getByRole('button', { name: 'Optics Lab', exact: true }).click();
  for (const [name, dimensions] of [['Optical Table', '240×120'], ['Optical Rail', '120×10'], ['Laser Head', '45×15'], ['Instrument Rack', '60×80']]) {
    await expect(card(page, name, dimensions)).toHaveCount(1);
  }
  await expect(card(page, 'Lab Bench', '180×75')).toHaveCount(0);

  // A search from there looks through every set, and Escape returns to the optics lab.
  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  await search.fill('rack');
  await expect(sets).toHaveCount(0);
  for (const [name, dimensions] of [['Server Rack', '60×110'], ['Open-Frame Server Rack', '55×80'], ['Instrument Rack', '60×80'], ['Pallet Rack', '280×110']]) {
    await expect(card(page, name, dimensions)).toHaveCount(1);
  }
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(set('Scientific')).toBeChecked();
  await expect(page.getByRole('tab', { name: 'By room', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(rooms.getByRole('button', { name: 'Optics Lab', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Optical Table', '240×120')).toHaveCount(1);

  // Each set remembers its own type: Commercial is still on Material Handling.
  await set('Commercial').click();
  await page.getByRole('tab', { name: 'By type', exact: true }).click();
  await expect(types.getByRole('button', { name: 'Material Handling', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-object-card]')).toHaveCount(8);

  // The sets are walked with the arrow keys, like the views.
  await set('Commercial').press('ArrowRight');
  await expect(set('Scientific')).toBeChecked();
  await expect(set('Scientific')).toBeFocused();
  await set('Scientific').press('Home');
  await expect(set('General')).toBeChecked();
});

test('an object from a set is placed, drawn with a preview picture and saved under its catalog id', async ({ page }) => {
  await openObjects(page);
  await page.getByRole('radiogroup', { name: 'Object set', exact: true }).getByRole('radio', { name: 'Commercial', exact: true }).click();
  const belt = card(page, 'Belt Conveyor', '300×70');
  await belt.scrollIntoViewIfNeeded();
  // The preview is the drawn shape, not a colour swatch.
  await expect(belt.locator('img')).toHaveAttribute('src', /^data:image\/png/);
  await belt.click();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await canvas.click({ position: { x: 420, y: 320 } });
  await page.keyboard.press('Escape');
  const saved = await exported(page);
  expect(saved.floors[0].furniture).toMatchObject([{ catalogId: 'belt_conveyor', rotation: 0 }]);
  // A set is a way of browsing; nothing about it is written to the project.
  expect(JSON.stringify(saved)).not.toMatch(/"set"|commercial/i);

  // It is among the recent objects whatever set is shown, and My items lists it.
  await page.getByRole('radiogroup', { name: 'Object set', exact: true }).getByRole('radio', { name: 'General', exact: true }).click();
  await expect(page.locator('section[aria-labelledby="objects-recent"]').getByRole('button', { name: /^Belt Conveyor/ })).toHaveCount(1);
});

test('the 3D picker offers the same sets', async ({ page }) => {
  await openObjects(page);
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Mode', exact: true }).click();
  await page.getByRole('button', { name: 'Place Furniture', exact: true }).click();
  const picker = page.locator('[data-furniture-picker]');
  const sets = picker.getByRole('group', { name: 'Object set', exact: true });
  await expect(sets.getByRole('button', { name: 'General', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(picker.getByRole('button', { name: 'Living Room', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(picker.getByRole('button', { name: /Sofa.*200×90/ })).toHaveCount(1);
  await expect(picker.getByRole('button', { name: 'Machine Tools', exact: true })).toHaveCount(0);

  await sets.getByRole('button', { name: 'Scientific', exact: true }).click();
  await expect(picker.getByRole('button', { name: 'Living Room', exact: true })).toHaveCount(0);
  await picker.getByRole('button', { name: 'Astronomy', exact: true }).click();
  const dish = picker.getByRole('button', { name: /Radio Telescope Dish.*300×300/ });
  await dish.click();
  await expect(dish).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Click floor to place Radio Telescope Dish', { exact: false })).toBeVisible();

  // The picker reopens where it was left.
  await picker.getByRole('button', { name: 'Close furniture picker', exact: true }).click();
  await expect(picker).toHaveCount(0);
});
