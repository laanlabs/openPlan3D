import { test, expect, type Page } from '@playwright/test';
import { elementRow, unfoldElementList } from './helpers/element-list';
import { resolve } from 'node:path';
import { savedProjects } from './storage';

// Issue #211: a store link in Item details (`details.link`): validated, shown as a link, edited through "Edit link".
const fixture = resolve('tests/fixtures/native-project-package.zip');
const REFUSED = 'Enter a web address that starts with http:// or https://, or clear the field.';

async function openPackage(page: Page) {
  await page.goto('/'); await page.getByRole('button', { name: 'Import a project package', exact: true }).click();
  const pending = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Choose project package', exact: true }).click();
  await (await pending).setFiles(fixture);
  await page.getByRole('button', { name: 'Import as copy', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Project imported.');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const project = Object.values(await savedProjects(page))[0];
  await page.getByRole('link', { name: project.name, exact: true }).click();
  return project;
}
async function selectFurniture(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).press('l'); await unfoldElementList(page);
  await elementRow(page, 'furniture', 'Armchair').click();
  await expect(page.getByRole('region', { name: 'Item details', exact: true })).toBeVisible();
}
const storedLink = async (page: Page, id: string) => (await savedProjects(page))[id]?.floors[0].furniture[0].details?.link;

test('a store link is validated, shown as a link that opens in a new tab, and edited in place', async ({ page, context, baseURL }) => {
  const errors: string[] = [], external: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  // the editor itself must never load the address; only the tab the user opens does
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(baseURL!).origin) external.push(request.url()); });
  await context.route('https://shop.example/**', route => route.fulfill({ contentType: 'text/html', body: '<title>Shop</title><p>Green armchair</p>' }));

  const project = await openPackage(page); await selectFurniture(page);
  const panel = page.getByRole('region', { name: 'Item details', exact: true });
  const field = panel.getByRole('textbox', { name: 'Store link', exact: true });
  const link = panel.locator('a[data-item-link]');
  const edit = panel.getByRole('button', { name: 'Edit link', exact: true });
  const undoButton = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(field).toHaveValue('');
  await expect(link).toHaveCount(0);

  // refused values leave no link behind
  for (const refused of ['javascript:alert(1)', 'https://user:secret@shop.example/chair', 'a chair']) {
    await field.fill(refused); await field.press('Enter');
    await expect(panel.getByRole('alert')).toHaveText(REFUSED);
    await expect(field).toHaveValue('');
    await expect(link).toHaveCount(0);
  }

  // typing in the field does not reach the plan's shortcuts, and Enter confirms
  await field.pressSequentially('shop.example/chair?l=1');
  await field.press('Enter');
  await expect(link).toHaveText('https://shop.example/chair?l=1');
  await expect(link).toHaveAttribute('href', 'https://shop.example/chair?l=1');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(field).toHaveCount(0);
  await expect(edit).toBeFocused();
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(elementRow(page, 'furniture', 'Armchair')).toBeVisible();

  // the link opens a new tab that has no handle on the editor
  const opening = context.waitForEvent('page');
  await link.click();
  const shop = await opening;
  await shop.waitForLoadState();
  expect(shop.url()).toBe('https://shop.example/chair?l=1');
  expect(await shop.evaluate(() => window.opener)).toBeNull();
  await shop.close();
  await page.bringToFront();

  // one confirmation is one undo step
  await undoButton.click();
  await expect(link).toHaveCount(0);
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(link).toHaveAttribute('href', 'https://shop.example/chair?l=1');

  // Edit link: a refused value keeps the previous link, Escape leaves it alone
  await edit.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('https://shop.example/chair?l=1');
  await field.fill('ftp://shop.example/chair'); await field.press('Enter');
  await expect(panel.getByRole('alert')).toHaveText(REFUSED);
  await expect(field).toHaveValue('https://shop.example/chair?l=1');
  await field.fill('https://shop.example/other'); await field.press('Escape');
  await expect(link).toHaveAttribute('href', 'https://shop.example/chair?l=1');
  await expect(panel.getByRole('alert')).toHaveCount(0);

  // a new address, confirmed by leaving the field
  await edit.click();
  await field.fill('https://shop.example/sofa'); await field.press('Tab');
  await expect(link).toHaveAttribute('href', 'https://shop.example/sofa');

  // saved with the project and still there after a reload
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => storedLink(page, project.id)).toBe('https://shop.example/sofa');
  await page.reload(); await selectFurniture(page);
  await expect(link).toHaveAttribute('href', 'https://shop.example/sofa');

  // clearing the field removes the link
  await edit.click();
  await field.fill(''); await field.press('Enter');
  await expect(link).toHaveCount(0);
  await expect(field).toHaveValue('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => storedLink(page, project.id)).toBeNull();

  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
