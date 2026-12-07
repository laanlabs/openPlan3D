import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Default names follow the interface language when they are made, and are the user's text afterwards.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // German on the first visit only: the language chosen later in Settings must survive a reload.
    if (!localStorage.getItem('o3d_locale')) localStorage.setItem('o3d_locale', 'de');
    // Room labels as the plan canvas draws them: "Raum 1 (12.0 m²)".
    const fill = CanvasRenderingContext2D.prototype.fillText, clear = CanvasRenderingContext2D.prototype.clearRect;
    const plan = (canvas: HTMLCanvasElement) => ['Zeichenfläche des Grundriss-Editors', 'Floor plan editor canvas'].includes(canvas.getAttribute('aria-label') ?? '');
    (window as any).__roomLabels = [];
    CanvasRenderingContext2D.prototype.clearRect = function(...args) {
      if (plan(this.canvas)) (window as any).__roomLabels = [];
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      if (plan(this.canvas) && / \([\d.,]+ m²\)$/.test(text)) {
        const p = new DOMPoint(x, y).matrixTransform(this.getTransform()), bounds = this.canvas.getBoundingClientRect();
        (window as any).__roomLabels.push({ text: text.replace(/ \(.*$/, ''), x: bounds.x + p.x * bounds.width / this.canvas.width, y: bounds.y + p.y * bounds.height / this.canvas.height });
      }
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
  });
});

const roomLabels = (page: Page) => page.evaluate(() => ((window as any).__roomLabels as { text: string; x: number; y: number }[]).map(label => label.text).sort());
const settled = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

async function downloadedProject(page: Page, english = false) {
  await page.getByRole('button', { name: english ? 'Export' : 'Exportieren', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: english ? 'Download JSON' : 'JSON herunterladen', exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
}

async function switchToEnglish(page: Page) {
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Einstellungen', exact: true });
  await dialog.getByRole('button', { name: 'Darstellung', exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Sprache', exact: true }).selectOption('en');
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
}

async function saveAndReload(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/^Saved/).first()).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true })).toBeVisible();
}

test('a new plan, its floors and its rooms are named in German, and stay so in English and after a reload', async ({ page }) => {
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByTitle('Zum Umbenennen klicken', { exact: true })).toHaveText('Unbenanntes Projekt');
  const floors = page.getByRole('combobox', { name: 'Aktuelles Geschoss', exact: true });
  await expect(floors.locator('option')).toHaveText(['Erdgeschoss']);
  // The count beside the switcher is spelled out in the interface language (it used to read "1F").
  await expect(page.getByTitle('Geschosse: 1', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Geschoss hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Leeres Geschoss', exact: true }).click();
  await page.getByRole('button', { name: 'Geschoss hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Geschoss unten hinzufügen: Leeres Geschoss', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss']);
  await expect(page.getByTitle('Geschosse: 3', { exact: true })).toBeVisible();
  // One step back removes the floor added last, one step forward names it the same again.
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Erdgeschoss', '1. Obergeschoss']);
  await page.getByRole('button', { name: 'Wiederholen', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss']);

  // A room drawn on the ground floor is "Raum 1" until it is named.
  await floors.selectOption({ label: 'Erdgeschoss' });
  await page.getByRole('button', { name: 'Räume', exact: true }).click();
  await page.getByRole('button', { name: /Rechteck$/ }).click();
  await expect.poll(() => roomLabels(page)).toEqual(['Raum 1']);
  await settled(page);
  const label = await page.evaluate(() => (window as any).__roomLabels[0]);
  await page.mouse.click(label.x, label.y);
  await expect(page.getByRole('heading', { name: 'Raumeigenschaften' })).toBeVisible();
  const name = page.getByRole('textbox', { name: 'Raumname', exact: true });
  await expect(name).toHaveValue('Raum 1');
  // Choosing a type names the room as the menu words it; undo gives the generated name back.
  const type = page.getByRole('combobox', { name: 'Raumtyp', exact: true });
  await type.selectOption('kitchen');
  await expect(name).toHaveValue('Küche');
  await expect.poll(() => roomLabels(page)).toEqual(['Küche']);
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect.poll(() => roomLabels(page)).toEqual(['Raum 1']);
  await page.getByRole('button', { name: 'Wiederholen', exact: true }).click();
  await expect.poll(() => roomLabels(page)).toEqual(['Küche']);
  await expect(type).toHaveValue('kitchen');

  const german = await downloadedProject(page);
  const names = (project: any) => [project.name, project.floors.map((floor: any) => [floor.level, floor.name]).sort((a: any, b: any) => a[0] - b[0]),
    project.floors.flatMap((floor: any) => floor.rooms.map((room: any) => room.name))];
  const expected = ['Unbenanntes Projekt', [[-1, 'Untergeschoss'], [0, 'Erdgeschoss'], [1, '1. Obergeschoss']], ['Küche']];
  expect(names(german)).toEqual(expected);

  // English interface: nothing that exists is renamed, and the room is still a kitchen.
  await switchToEnglish(page);
  const english = page.getByRole('combobox', { name: 'Current floor', exact: true });
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText('Unbenanntes Projekt');
  await expect(english.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss']);
  await expect(page.getByTitle('Floors: 3', { exact: true })).toBeVisible();
  await expect.poll(() => roomLabels(page)).toEqual(['Küche']);
  await expect(page.getByRole('combobox', { name: 'Room Type', exact: true })).toHaveValue('kitchen');
  // Only what is made from now on is English.
  await page.getByRole('button', { name: 'Add Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Empty floor', exact: true }).click();
  await expect(english.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss', 'Floor 2']);
  expect(names(await downloadedProject(page, true))).toEqual([expected[0], [...(expected[1] as unknown[]), [2, 'Floor 2']], expected[2]]);

  await saveAndReload(page);
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText('Unbenanntes Projekt');
  await expect(english.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss', 'Floor 2']);
  await english.selectOption({ label: 'Erdgeschoss' });
  await expect.poll(() => roomLabels(page)).toEqual(['Küche']);
  expect(names(await downloadedProject(page, true))).toEqual([expected[0], [...(expected[1] as unknown[]), [2, 'Floor 2']], expected[2]]);
});

test('a plan started from a template is named in German and keeps its names in English and after a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Vorlage verwenden/ }).click();
  await page.getByRole('button', { name: /Haus mit 2 Schlafzimmern/ }).click();
  await expect(page.getByTitle('Zum Umbenennen klicken', { exact: true })).toHaveText('Haus mit 2 Schlafzimmern');
  await expect(page.getByRole('combobox', { name: 'Aktuelles Geschoss', exact: true }).locator('option')).toHaveText(['Erdgeschoss']);
  // Its rooms have no names of their own yet.
  await expect.poll(async () => (await roomLabels(page)).length).toBeGreaterThan(2);
  const count = (await roomLabels(page)).length;
  const numbered = (word: string) => Array.from({ length: count }, (_, index) => `${word} ${index + 1}`).sort();
  await expect.poll(() => roomLabels(page)).toEqual(numbered('Raum'));
  // Naming one makes it the user's room.
  await settled(page);
  const editor = page.getByRole('application').getByRole('textbox', { name: 'Raumname', exact: true });
  const second = await page.evaluate(() => (window as any).__roomLabels.find((label: any) => label.text === 'Raum 2'));
  await page.mouse.dblclick(second.x, second.y);
  await expect(editor).toHaveValue('Raum 2');
  await editor.fill('Omas Zimmer'); await editor.press('Enter');
  await expect.poll(() => roomLabels(page)).toContain('Omas Zimmer');

  await switchToEnglish(page);
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText('Haus mit 2 Schlafzimmern');
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true }).locator('option')).toHaveText(['Erdgeschoss']);
  // The named room keeps its name. Rooms nobody has named are not stored; they read in the language shown.
  const shown = ['Omas Zimmer', ...numbered('Room').filter(name => name !== 'Room 2')].sort();
  await expect.poll(() => roomLabels(page)).toEqual(shown);
  const saved = await downloadedProject(page, true);
  expect([saved.name, saved.floors[0].name]).toEqual(['Haus mit 2 Schlafzimmern', 'Erdgeschoss']);
  expect(saved.floors[0].rooms.map((room: any) => room.name)).toEqual(['Omas Zimmer']);

  await saveAndReload(page);
  await expect(page.getByTitle('Click to rename', { exact: true })).toHaveText('Haus mit 2 Schlafzimmern');
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true }).locator('option')).toHaveText(['Erdgeschoss']);
  await expect.poll(() => roomLabels(page)).toEqual(shown);
});
