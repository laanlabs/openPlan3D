import { expect, test, type Page } from '@playwright/test';
import { escapeRegExp } from '../fixtures/escape-regexp';
import { readFile } from 'node:fs/promises';

const size = (name: string, dimensions: string) => new RegExp(`^${escapeRegExp(name)}(?: ${escapeRegExp(name)})? ${escapeRegExp(dimensions)}cm$`);
const card = (page: Page, name: string, dimensions: string) => page.getByRole('button', { name: size(name, dimensions) });

async function openObjects(page: Page, locale: 'en' | 'pt' = 'en') {
  await page.addInitScript(locale => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_locale', locale);
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  }, locale);
  await page.goto('/editor');
  await page.getByRole('button', { name: locale === 'pt' ? 'Objetos' : 'Objects', exact: true }).click();
}

async function exported(page: Page) {
  await page.getByRole('button', { name: /^(?:File|Arquivo)$/ }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: /^(?:Download JSON|Baixar JSON)$/ }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

test('one search finds furniture and symbols by their local or English name, without accents', async ({ page }) => {
  await openObjects(page, 'pt');
  const search = page.getByRole('textbox', { name: 'Pesquisar móveis...', exact: true });
  const views = page.getByRole('tablist', { name: 'Explorar objetos', exact: true });
  const results = page.getByRole('region', { name: 'Resultados da pesquisa', exact: true });
  await expect(views).toBeVisible();

  // A word start without its accent finds the catalog trees and the tree symbol; the browsing views step aside.
  await search.fill('arvore');
  await expect(views).toHaveCount(0);
  await expect(card(page, 'Carvalho', '300×300')).toHaveCount(1);
  await expect(results.getByRole('heading', { name: 'Elementos de entorno', exact: true })).toBeVisible();
  await expect(results.getByRole('button', { name: 'Árvore caducifólia', exact: true })).toHaveCount(1);
  await expect(results.getByRole('button', { name: 'Pessoa', exact: true })).toHaveCount(0);

  // The English name works in a Portuguese interface, and any word of the name may start the match.
  await search.fill('queen bed');
  await expect(page.getByText('1 resultado para "queen bed"', { exact: true })).toBeVisible();
  await expect(card(page, 'Cama queen', '200×150')).toHaveCount(1);
  await search.fill('jant cad');
  await expect(card(page, 'Cadeira de jantar', '45×45')).toHaveCount(1);
  await expect(card(page, 'Mesa de jantar', '120×80')).toHaveCount(0);

  // A symbol is armed from the results like any other object.
  await search.fill('sedan');
  const sedan = results.getByRole('button', { name: 'Sedã', exact: true });
  await sedan.click();
  await expect(sedan).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.getByLabel('Área de edição da planta baixa', { exact: true });
  await canvas.click({ position: { x: 300, y: 250 } });
  expect((await exported(page)).floors[0].entourage).toMatchObject([{ defId: 'car-sedan' }]);

  // Nothing found is said plainly, with a way back.
  await search.fill('zzzz');
  await expect(page.getByRole('status').filter({ hasText: '0 resultados para "zzzz"' })).toBeVisible();
  await expect(results.getByText('Nenhum objeto corresponde à pesquisa.', { exact: true })).toBeVisible();
  await expect(results.locator('[data-object-card]')).toHaveCount(0);
  await results.getByRole('button', { name: 'Limpar pesquisa', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(views).toBeVisible();
});

test('search finds and places the project\'s own 3D model and uploaded symbol', async ({ page }) => {
  test.setTimeout(240_000);
  await openObjects(page);
  await page.getByRole('tab', { name: 'My items', exact: true }).click();
  await page.getByRole('region', { name: 'My 3D models', exact: true }).locator('input[type=file]').setInputFiles('tests/fixtures/local-model-textured-box.glb');
  const dialog = page.getByRole('dialog', { name: 'Import GLB model', exact: true });
  await expect(dialog.locator('canvas')).toBeVisible({ timeout: 60_000 });
  await dialog.getByLabel('Model name', { exact: true }).fill('Garden gnome');
  await dialog.getByRole('button', { name: 'Add to project', exact: true }).click();
  await expect(dialog).toBeHidden();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '+ Upload symbol (PNG, JPEG, WebP)', exact: true }).click();
  await (await chooser).setFiles({ name: 'North arrow.png', mimeType: 'image/png', buffer: await readFile('tests/fixtures/item-photo.png') });
  const own = page.getByRole('region', { name: 'My symbols', exact: true });
  await expect(own.getByRole('button', { name: /North arrow/ })).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await canvas.press('Escape');

  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  const results = page.getByRole('region', { name: 'Search results', exact: true });
  await search.fill('north');
  await expect(page.getByText('1 result for "north"', { exact: true })).toBeVisible();
  await expect(results.getByRole('button', { name: /North arrow/ })).toHaveAttribute('aria-pressed', 'false');

  // Enter in the search box picks the first result; a model goes to the view center, as from its own list.
  await search.fill('gnome');
  await expect(results.getByRole('heading', { name: 'My 3D models', exact: true })).toBeVisible();
  await expect(results.getByRole('button', { name: /^Garden gnome .* Place at view center$/ })).toHaveCount(1);
  await search.press('Enter');
  await expect(results.getByRole('status').filter({ hasText: 'Placed at the view center.' })).toBeVisible();
  const project = await exported(page);
  expect(project.floors[0].furniture).toHaveLength(1);
  expect(project.floors[0].furniture[0]).toMatchObject({ catalogId: 'custom-model', customModelId: project.customModels[0].id });
});

test('browsing by type and by room shows each object under every heading it belongs to', async ({ page }) => {
  await openObjects(page);
  const kinds = page.getByRole('group', { name: 'Show one type', exact: true });
  const panel = page.getByRole('tabpanel');
  await expect(page.getByRole('tab', { name: 'By type', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(kinds.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // All: every heading is listed with something under it, and the last one is still the entourage symbols.
  const sections = panel.locator('section');
  expect(await sections.count()).toBe(await kinds.getByRole('button').count() - 1);
  for (const section of await sections.all()) expect(await section.locator('[data-object-card]').count()).toBeGreaterThan(0);
  await expect(sections.last().getByRole('button', { name: 'Person', exact: true })).toBeVisible();

  // One type at a time; the same chip again returns to all.
  const lighting = kinds.getByRole('button', { name: 'Lighting', exact: true });
  await lighting.click();
  await expect(lighting).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('heading', { level: 3 })).toHaveText(['Lighting']);
  await expect(card(page, 'Floor Lamp', '40×40')).toHaveCount(1);
  await expect(card(page, 'Lamp Post', '30×30')).toHaveCount(1);
  await expect(card(page, 'Sofa', '200×90')).toHaveCount(0);
  await lighting.click();
  await expect(kinds.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'Sofa', '200×90')).toHaveCount(1);

  // By room: a floor lamp belongs to the living room and the office, a stove only to the kitchen.
  await page.getByRole('tab', { name: 'By room', exact: true }).click();
  const rooms = page.getByRole('group', { name: 'Show one room', exact: true });
  for (const section of await sections.all()) expect(await section.locator('[data-object-card]').count()).toBeGreaterThan(0);
  await expect(card(page, 'Floor Lamp', '40×40')).toHaveCount(2);
  await rooms.getByRole('button', { name: 'Office', exact: true }).click();
  await expect(card(page, 'Floor Lamp', '40×40')).toHaveCount(1);
  await expect(card(page, 'Desk', '140×70')).toHaveCount(1);
  await expect(card(page, 'Stove', '60×60')).toHaveCount(0);
  await rooms.getByRole('button', { name: 'Kitchen', exact: true }).click();
  await expect(card(page, 'Desk', '140×70')).toHaveCount(0);

  // Placing from a room works as from the old list: armed by a click, created by the next click on the plan.
  await card(page, 'Stove', '60×60').click();
  await expect(card(page, 'Stove', '60×60')).toHaveAttribute('aria-current', 'true');
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await expect(canvas).toHaveCSS('cursor', 'copy');
  await canvas.click({ position: { x: 320, y: 260 } });
  await canvas.press('Escape');
  // Dragging a card onto the plan creates the object as before, and now counts as recently used.
  await card(page, 'Fridge', '70×70').dragTo(canvas, { targetPosition: { x: 520, y: 380 } });
  expect((await exported(page)).floors[0].furniture).toMatchObject([{ catalogId: 'stove' }, { catalogId: 'fridge' }]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_recent_furniture')!))).toEqual(['fridge', 'stove']);

  // The view and its filter are kept while another sidebar tab is open.
  await page.getByRole('button', { name: 'Build', exact: true }).click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'By room', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(rooms.getByRole('button', { name: 'Kitchen', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('My items keeps saved favorites and recent objects, and new ones survive a reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hasSeenWelcome', 'true'));
  await page.goto('/editor');
  // What an earlier build left in this browser, including an id this catalog does not have.
  await page.evaluate(() => {
    localStorage.setItem('o3d_favorite_furniture', JSON.stringify(['bed_queen', 'retired_item']));
    localStorage.setItem('o3d_recent_furniture', JSON.stringify(['stove', 'retired_item', 'desk']));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  const mine = page.getByRole('tab', { name: 'My items', exact: true });
  const favorites = page.getByRole('region', { name: 'Favorites', exact: true });
  const recent = page.getByRole('region', { name: 'Recent', exact: true });
  const cards = '[data-object-card]';

  // The newest recent objects also lead the catalog, one row of them.
  await expect(recent.locator(cards)).toHaveText(['Stove 60×60cm', 'Desk 140×70cm']);
  await mine.click();
  await expect(favorites.locator(cards)).toHaveText(['Queen Bed 200×150cm']);
  await expect(recent.locator(cards)).toHaveText(['Stove 60×60cm', 'Desk 140×70cm']);
  for (const name of ['My 3D models', 'My symbols']) await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'My 3D models', exact: true }).getByRole('button', { name: 'Import GLB model', exact: true })).toBeVisible();

  // Favorite a sofa from the catalog and place it.
  await page.getByRole('tab', { name: 'By type', exact: true }).click();
  await page.getByRole('group', { name: 'Show one type', exact: true }).getByRole('button', { name: 'Seating', exact: true }).click();
  await page.getByRole('button', { name: 'Add Sofa to favorites', exact: true }).click();
  await card(page, 'Sofa', '200×90').click();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await canvas.click({ position: { x: 320, y: 260 } });
  await canvas.press('Escape');
  expect(await page.evaluate(() => [localStorage.getItem('o3d_favorite_furniture'), localStorage.getItem('o3d_recent_furniture')].map(value => JSON.parse(value!))))
    .toEqual([['bed_queen', 'retired_item', 'sofa'], ['sofa', 'stove', 'retired_item', 'desk']]);

  await page.reload();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await mine.click();
  await expect(favorites.locator(cards)).toHaveText(['Queen Bed 200×150cm', 'Sofa 200×90cm']);
  await expect(recent.locator(cards)).toHaveText(['Sofa 200×90cm', 'Stove 60×60cm', 'Desk 140×70cm']);
  // A favorite is placed from here, and removing it empties its place in the list.
  // By keyboard, focus moves to the next favorite, then to the view's tab, instead of being lost with the card.
  await favorites.getByRole('button', { name: 'Remove Queen Bed from favorites', exact: true }).press('Enter');
  await expect(favorites.locator(cards)).toHaveText(['Sofa 200×90cm']);
  await expect(favorites.getByRole('button', { name: 'Remove Sofa from favorites', exact: true })).toBeFocused();
  await favorites.locator(cards).click();
  await expect(canvas).toHaveCSS('cursor', 'copy');
  await favorites.getByRole('button', { name: 'Remove Sofa from favorites', exact: true }).press('Enter');
  await expect(favorites.getByText('Nothing here yet. Use the heart on any object to keep it at hand.', { exact: true })).toBeVisible();
  await expect(mine).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_favorite_furniture')!))).toEqual(['retired_item']);
});

test('the keyboard reaches a result from the search box, places it, and clears the search', async ({ page }) => {
  await openObjects(page);
  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  const lampPost = card(page, 'Lamp Post', '30×30'), floorLamp = card(page, 'Floor Lamp', '40×40');
  const tableLamp = card(page, 'Table Lamp', '25×25'), doublePost = card(page, 'Double Lamp Post', '60×30');

  await search.fill('lamp');
  await expect(search).toHaveAccessibleDescription('Enter: first result · ↓: list · Esc: clear');
  // The name that begins with the query comes first, then the others in catalog order.
  await expect(page.getByRole('region', { name: 'Search results', exact: true }).locator('[data-object-card]'))
    .toHaveText(['Lamp Post 30×30cm', 'Floor Lamp 40×40cm', 'Table Lamp 25×25cm', 'Double Lamp Post 60×30cm']);
  await search.press('ArrowDown');
  await expect(lampPost).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(floorLamp).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(doublePost).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(tableLamp).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(lampPost).toBeFocused();
  // The favorite button beside a card belongs to the same cell.
  await page.getByRole('button', { name: 'Add Lamp Post to favorites', exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(tableLamp).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(canvas).toHaveCSS('cursor', 'copy');
  await expect(tableLamp).toHaveAttribute('aria-current', 'true');

  // Escape on a result clears the search and returns to the box; it is not also the canvas's Escape.
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(canvas).toHaveCSS('cursor', 'copy');
  await expect(page.getByRole('tab', { name: 'By type', exact: true })).toBeVisible();

  // Above the first row is the search box again; Enter there picks the first result.
  await search.fill('lamp');
  await search.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(search).toBeFocused();
  await search.fill('armchair');
  await search.press('Enter');
  await expect(card(page, 'Armchair', '80×80')).toHaveAttribute('aria-current', 'true');
  await canvas.click({ position: { x: 500, y: 400 } });
  await canvas.press('Escape');
  expect((await exported(page)).floors[0].furniture.map((item: { catalogId: string }) => item.catalogId)).toEqual(['chair']);

  // The three views are a tab list: arrows move and select.
  await search.press('Escape');
  const byType = page.getByRole('tab', { name: 'By type', exact: true });
  await byType.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'By room', exact: true })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'By room', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'By room', exact: true })).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'My items', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(byType).toBeFocused();
  await expect(byType).toHaveAttribute('aria-selected', 'true');
});

test('the panel fits a 360 px phone and gets out of the way once something is armed', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => localStorage.setItem('hasSeenWelcome', 'true'));
  await page.goto('/editor');
  const tools = page.getByRole('button', { name: 'Toggle tools panel', exact: true });
  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  await tools.click();
  await page.getByRole('button', { name: 'Objects', exact: true }).click();
  await expect(search).toBeInViewport();

  // Nothing is cut off or scrolls sideways in any view, and the search stays put while the list scrolls.
  const scroller = page.locator('div.overflow-y-auto').filter({ has: search });
  for (const view of ['By type', 'By room', 'My items']) {
    await page.getByRole('tab', { name: view, exact: true }).click();
    expect(await scroller.evaluate(element => element.scrollWidth - element.clientWidth), view).toBe(0);
    const edges = await scroller.evaluate(element => [...element.querySelectorAll('button, input[type=text]')]
      .map(control => control.getBoundingClientRect()).filter(box => box.width > 0)
      .reduce((edges, box) => [Math.min(edges[0], box.left), Math.max(edges[1], box.right)], [Infinity, -Infinity]));
    expect(edges[0], view).toBeGreaterThanOrEqual(0);
    expect(edges[1], view).toBeLessThanOrEqual(256);
  }
  await page.getByRole('tab', { name: 'By type', exact: true }).click();
  await scroller.evaluate(element => element.scrollTo(0, 2000));
  await expect(search).toBeInViewport();
  await expect(page.getByRole('tab', { name: 'By room', exact: true })).toBeInViewport();

  // Arming furniture or a symbol slides the drawer away so the plan can be tapped.
  await search.fill('sofa');
  await card(page, 'Sofa', '200×90').click();
  await expect(search).not.toBeInViewport();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await canvas.click({ position: { x: 180, y: 300 } });
  await canvas.press('Escape');
  await tools.click();
  await expect(search).toHaveValue('sofa');
  await search.fill('person');
  await page.getByRole('button', { name: 'Person', exact: true }).click();
  await expect(search).not.toBeInViewport();
  await canvas.click({ position: { x: 200, y: 420 } });
  const floor = (await exported(page)).floors[0];
  expect(floor.furniture).toMatchObject([{ catalogId: 'sofa' }]);
  expect(floor.entourage).toMatchObject([{ defId: 'person' }]);
});

test('nursery, entry and climate objects are offered and can be placed', async ({ page }) => {
  await openObjects(page);
  const kinds = page.getByRole('group', { name: 'Show one type', exact: true });
  await kinds.getByRole('button', { name: 'Nursery', exact: true }).click();
  await expect(card(page, 'Crib', '125×70')).toHaveCount(1);
  await expect(card(page, 'Changing Table', '90×55')).toHaveCount(1);
  await kinds.getByRole('button', { name: 'Entry', exact: true }).click();
  await expect(card(page, 'Coat Rack', '40×40')).toHaveCount(1);
  await expect(card(page, 'Shoe Rack', '80×35')).toHaveCount(1);
  await kinds.getByRole('button', { name: 'Laundry', exact: true }).click();
  await expect(card(page, 'Dryer', '60×60')).toHaveCount(1);
  await expect(card(page, 'Drying Rack', '120×50')).toHaveCount(1);
  await kinds.getByRole('button', { name: 'Pets', exact: true }).click();
  await expect(card(page, 'Pet Bed', '80×60')).toHaveCount(1);
  await expect(card(page, 'Cat Tree', '60×60')).toHaveCount(1);
  await kinds.getByRole('button', { name: 'Safety & accessibility', exact: true }).click();
  await expect(card(page, 'Fire Extinguisher', '15×15')).toHaveCount(1);
  await expect(card(page, 'Grab Bar', '60×8')).toHaveCount(1);

  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  await search.fill('air conditioner');
  await expect(card(page, 'Air Conditioner (Indoor)', '90×22')).toHaveCount(1);
  await card(page, 'Air Conditioner (Indoor)', '90×22').click();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await canvas.click({ position: { x: 320, y: 260 } });
  await canvas.press('Escape');
  expect((await exported(page)).floors[0].furniture[0]).toMatchObject({ catalogId: 'air_conditioner_indoor' });
});

test('wall radiators are offered as home objects and can be placed on the plan', async ({ page }) => {
  await openObjects(page);
  const search = page.getByRole('textbox', { name: 'Search furniture...', exact: true });
  await search.fill('radiator');
  await expect(card(page, 'Wall Radiator', '90×12')).toHaveCount(1);
  await expect(card(page, 'Towel Radiator', '50×10')).toHaveCount(1);

  await card(page, 'Wall Radiator', '90×12').click();
  const canvas = page.getByLabel('Floor plan editor canvas', { exact: true });
  await expect(canvas).toHaveCSS('cursor', 'copy');
  await canvas.click({ position: { x: 320, y: 260 } });
  await canvas.press('Escape');
  const radiator = (await exported(page)).floors[0].furniture[0];
  expect(radiator).toMatchObject({ catalogId: 'radiator_wall' });
  // Its size remains the catalog default (90 × 12 × 60 cm) and its bottom above the floor is the
  // wall default (furnitureElevation.ts); neither is stored on the item.
  expect(radiator).not.toHaveProperty('width');
  expect(radiator).not.toHaveProperty('elevation');
  await page.screenshot({ path: 'test-results/wall-radiator-2d.png' });

  // The same object builds in the 3D viewer, where its default wall elevation lifts it off the floor.
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByRole('region', { name: '3D floor plan viewer', exact: true }).locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: 'test-results/wall-radiator-3d.png' });
});
