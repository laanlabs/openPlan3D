import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Issue #174, point 4: elements and layers are one list. The Element List (L) lists every element
// by kind, named by what and where it is; each kind has the checkbox that shows or hides it on the
// plan and in the exports; the status bar counts the elements and has no Layers popover.

/** Kitchen (left) and Hall (right) with a door between them, a front door, a window, and furniture. */
async function plan() {
  const project = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  const floor = project.floors[0];
  const wall = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ ...floor.walls[0], id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 } });
  floor.walls = [wall('top-k', 0, 0, 300, 0), wall('top-h', 300, 0, 600, 0), wall('right', 600, 0, 600, 400), wall('bottom-h', 600, 400, 300, 400),
    wall('bottom-k', 300, 400, 0, 400), wall('left', 0, 400, 0, 0), wall('mid', 300, 0, 300, 400)];
  const room = (id: string, name: string, walls: string[]) => ({ ...floor.rooms[0], id, name, walls, labelOffset: undefined });
  floor.rooms = [room('kitchen', 'Kitchen', ['top-k', 'mid', 'bottom-k', 'left']), room('hall', 'Hall', ['top-h', 'right', 'bottom-h', 'mid'])];
  const door = (id: string, wallId: string) => ({ ...floor.doors[0], id, wallId, type: 'single', position: 0.5 });
  floor.doors = [door('inner', 'mid'), door('front', 'left')];
  floor.windows = [{ ...floor.windows[0], id: 'window', wallId: 'top-k', position: 0.5 }];
  const item = (id: string, catalogId: string, x: number, y: number) => ({ id, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
  floor.furniture = [item('sofa', 'sofa', 450, 300), item('chair-a', 'chair', 80, 300), item('chair-b', 'chair', 200, 300), item('garden', 'chair', 900, 300)];
  floor.textAnnotations = [{ id: 'note', x: 450, y: 100, text: 'Coats', fontSize: 20, rotation: 0, color: '#123456' }];
  return project;
}

async function open(page: Page, locale = 'en', width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(locale => {
    if (sessionStorage.getItem('one-list-started')) return;
    sessionStorage.setItem('one-list-started', '1');
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_locale', locale);
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  }, locale);
  await page.goto('/editor');
  const file = { en: 'File', de: 'Datei' }[locale]!, importJson = { en: 'Import JSON', de: 'JSON importieren' }[locale]!;
  await page.getByRole('button', { name: file, exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: importJson, exact: true }).click();
  await (await chooser).setFiles({ name: 'one-list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(await plan())) });
  await expect(page.getByTestId('element-count')).toContainText('15');
}

async function svg(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export as SVG', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}

const rows = (page: Page, group: string) => page.locator(`[data-element-list] [data-element-group="${group}"] [data-element-row]`);

test('one list: folded groups, names by what and where, selection, undo', async ({ page }) => {
  await open(page);
  // The status bar counts the elements; its view switches are Grid, Rulers and Map, without Layers.
  await expect(page.getByTestId('element-count')).toHaveText('15 elements');
  await expect(page.getByTestId('view-switches').getByRole('button')).toHaveText([/Grid/, /Rulers/, /Map/]);

  const toggle = page.getByRole('button', { name: 'Toggle Element List', exact: true });
  await toggle.click();
  const list = page.getByRole('complementary', { name: 'Element List', exact: true });
  await expect(list).toBeVisible();
  // Every group is there with its count, folded.
  const header = (name: RegExp) => list.getByRole('button', { name });
  await expect(header(/Walls\s*7$/)).toHaveAttribute('aria-expanded', 'false');
  await expect(header(/Stairs\s*0$/)).toHaveAttribute('aria-expanded', 'false');
  await expect(list.locator('[data-element-row]')).toHaveCount(0);

  // Keyboard: a header is a disclosure button.
  const doors = header(/Doors\s*2$/);
  await doors.focus();
  await page.keyboard.press('Enter');
  await expect(doors).toHaveAttribute('aria-expanded', 'true');
  await expect(rows(page, 'doors')).toHaveText([/Door, Kitchen – Hall$/, /Door, Kitchen – outside$/]);
  await page.keyboard.press('Space');
  await expect(doors).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Space');

  await list.getByRole('button', { name: 'Expand all', exact: true }).click();
  await expect(rows(page, 'windows')).toHaveText([/Window, Kitchen$/]);
  // Two armchairs in one room are numbered; one outside every room keeps its plain name.
  await expect(rows(page, 'furniture')).toHaveText([/Sofa, Hall$/, /Armchair 1, Kitchen$/, /Armchair 2, Kitchen$/, /Armchair$/]);
  // A wall between two rooms is named by them, a wall of one room by its length too.
  await expect(rows(page, 'walls').filter({ hasText: 'Wall, Kitchen – Hall' })).toHaveCount(1);
  await expect(rows(page, 'walls').filter({ hasText: 'Wall, Kitchen, 4 m' })).toHaveCount(1);
  await expect(rows(page, 'walls').filter({ hasText: /Wall [12], Kitchen, 3 m$/ })).toHaveCount(2);
  await expect(rows(page, 'textAnnotations')).toHaveText([/Note 1 \(Coats\)$/]);
  await expect(list.getByRole('button', { name: 'Collapse all', exact: true })).toBeVisible();

  // A row selects the element on the plan; the announcer uses the same name.
  await rows(page, 'doors').first().click();
  await expect(rows(page, 'doors').first()).toHaveClass(/bg-blue-100/);
  await expect(page.getByRole('heading', { name: 'Door Properties' })).toBeVisible();
  await expect(page.locator('[aria-live]').filter({ hasText: 'Door, Kitchen – Hall selected' })).toHaveCount(1);

  // The names follow the plan: delete the door, undo.
  await page.getByLabel('Floor plan editor canvas', { exact: true }).press('Delete');
  await expect(rows(page, 'doors')).toHaveText([/Door, Kitchen – outside$/]);
  await expect(page.getByTestId('element-count')).toHaveText('14 elements');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(rows(page, 'doors')).toHaveText([/Door, Kitchen – Hall$/, /Door, Kitchen – outside$/]);
  await expect(page.getByTestId('element-count')).toHaveText('15 elements');

  // Closing returns to the button; what was unfolded is remembered while the editor is open.
  await list.getByRole('button', { name: 'Close Element List', exact: true }).click();
  await expect(list).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('l');
  await expect(rows(page, 'doors')).toHaveCount(2);
  await list.getByRole('button', { name: 'Collapse all', exact: true }).click();
  await expect(list.locator('[data-element-row]')).toHaveCount(0);
});

test('a group checkbox hides the group on the plan and in exports, in step with Toggle Furniture', async ({ page }) => {
  await open(page);
  await page.keyboard.press('l');
  const list = page.getByRole('complementary', { name: 'Element List', exact: true });
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  const furniture = list.getByRole('checkbox', { name: 'Furniture', exact: true });
  const topBar = page.getByRole('button', { name: 'Toggle Furniture', exact: true });
  await expect(furniture).toBeChecked();
  await expect(topBar).toHaveAttribute('title', 'Toggle Furniture (Visible)');
  expect(await svg(page)).toContain('data-furniture="sofa"');
  const drawn = await canvas.screenshot();

  // Keyboard: Space on the checkbox, which is named after its group.
  await furniture.focus();
  await page.keyboard.press('Space');
  await expect(furniture).not.toBeChecked();
  await expect(furniture).toHaveAttribute('title', 'Show Furniture');
  const group = list.locator('[data-element-group="furniture"]');
  await expect(group).toHaveAttribute('data-hidden', '');
  await expect(group).toContainText('hidden');
  await expect(topBar).toHaveAttribute('title', 'Toggle Furniture (Hidden)');
  await expect.poll(async () => (await canvas.screenshot()).equals(drawn)).toBe(false);
  const without = await svg(page);
  expect(without).not.toContain('data-furniture=');
  expect(without).toContain('Kitchen');

  // L still closes the list right after a checkbox was used, and the hidden mark is there on return.
  await page.keyboard.press('l');
  await expect(list).toHaveCount(0);
  await page.keyboard.press('l');
  await expect(group).toContainText('hidden');

  // The top bar button and the More menu change the same state.
  await topBar.click();
  await expect(furniture).toBeChecked();
  await expect(group).not.toHaveAttribute('data-hidden', '');
  await expect.poll(async () => (await canvas.screenshot()).equals(drawn)).toBe(true);
  expect(await svg(page)).toContain('data-furniture="sofa"');
  await topBar.click();
  await expect(furniture).not.toBeChecked();
  // Selecting an element of a hidden group shows the group again.
  await list.getByRole('button', { name: /Furniture/ }).click();
  await rows(page, 'furniture').first().click();
  await expect(furniture).toBeChecked();

  // "Also show": what is not a group of elements.
  const also = list.getByRole('group', { name: 'Also show', exact: true });
  await expect(also.getByRole('checkbox')).toHaveCount(3);
  await expect(also.getByRole('checkbox', { name: 'Floor Below', exact: true })).toBeDisabled();
  await also.getByRole('checkbox', { name: 'Room Labels', exact: true }).uncheck();
  expect(await svg(page)).not.toContain('Kitchen');
  await also.getByRole('checkbox', { name: 'Automatic dimensions', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await expect(settings.getByRole('checkbox', { name: 'Dimensions', exact: true })).not.toBeChecked();
  await settings.getByRole('button', { name: 'Close settings', exact: true }).click();

  // Show and hide is a view setting, as it was in the Layers popover: a reload shows everything
  // again, and the saved plan and its names are unchanged.
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.reload();
  await expect(page.getByTestId('element-count')).toHaveText('15 elements');
  await page.keyboard.press('l');
  await expect(list.getByRole('checkbox', { name: 'Furniture', exact: true })).toBeChecked();
  await expect(list.getByRole('checkbox', { name: 'Room Labels', exact: true })).toBeChecked();
  await expect(list.locator('[data-element-row]')).toHaveCount(0);
  await list.getByRole('button', { name: /Doors\s*2$/ }).click();
  await expect(rows(page, 'doors')).toHaveText([/Door, Kitchen – Hall$/, /Door, Kitchen – outside$/]);
});

test('the element count fits a phone in German, and the list works there', async ({ page }) => {
  await open(page, 'de', 390);
  const facts = page.getByTestId('plan-facts');
  await expect(page.getByTestId('element-count')).toHaveText('15 Elemente');
  await expect(facts.getByText('7 Wände', { exact: true })).toBeHidden();
  const box = (await facts.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(await facts.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.getByRole('button', { name: 'Weitere Aktionen', exact: true }).click();
  await page.getByRole('button', { name: 'Elementliste', exact: true }).click();
  const list = page.getByRole('complementary', { name: 'Elementliste', exact: true });
  await list.getByRole('checkbox', { name: 'Möbel', exact: true }).uncheck();
  await expect(list.locator('[data-element-group="furniture"]')).toContainText('ausgeblendet');
  await list.getByRole('button', { name: /Türen\s*2$/ }).click();
  await expect(rows(page, 'doors')).toHaveText([/Tür, Kitchen – Hall$/, /Tür, Kitchen – außen$/]);
  await list.getByRole('button', { name: 'Elementliste schließen', exact: true }).click();
  await expect(list).toHaveCount(0);
});
