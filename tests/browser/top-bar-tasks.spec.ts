import { expect, test, type Page } from '@playwright/test';
import { de } from '../../src/lib/i18n/locales/de';

// The top bar sorted by task (#174): where you are, the tools, the file, Settings and Help, the save state.
// One place for zoom, for snapping and for the save state; nothing that was reachable is lost.

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('o3d_tips_seen')) localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-door']));
  });
});

const bar = (page: Page) => page.getByTestId('top-bar');
const saveState = (page: Page) => page.getByTestId('save-state');

/** Names of the bar's controls from left to right, and whether Tab order (document order) is the same. */
async function controlsInOrder(page: Page) {
  return bar(page).evaluate(element => {
    const controls = [...element.querySelectorAll('button, a, select')].filter(el => (el as HTMLElement).offsetWidth > 0 && !el.closest('[data-popup]'));
    const name = (el: Element) => el.getAttribute('aria-label') || el.textContent?.trim().replace(/\s+/g, ' ') || el.getAttribute('title') || '';
    const lefts = controls.map(el => el.getBoundingClientRect().left);
    return { names: controls.map(name), leftToRight: lefts.every((left, i) => i === 0 || left >= lefts[i - 1]) };
  });
}

async function drawWall(page: Page) {
  const box = (await page.getByLabel('Floor plan editor canvas').boundingBox())!;
  await bar(page).getByRole('button', { name: 'Save', exact: true }).press('w');
  await page.mouse.click(box.x + box.width / 2 - 120, box.y + box.height / 2);
  await page.mouse.dblclick(box.x + box.width / 2 + 120, box.y + box.height / 2);
  await page.keyboard.press('Escape');
}

test('the bar reads by task and Tab follows it', async ({ page }) => {
  await page.goto('/editor');
  const { names, leftToRight } = await controlsInOrder(page);
  expect(leftToRight).toBe(true);
  expect(names).toEqual([
    'Projects', 'Untitled Project', 'Current floor', 'Rename floor', 'Add Floor', '2D', '3D', 'Look: view only', 'Plan', 'Elevation',
    'Undo', 'Toggle Undo History', 'Redo', 'Select mode', 'Pan mode', 'Snap to Grid', 'Snap 25 cm', 'Toggle Furniture', 'Toggle Element List',
    'File', 'Save', 'Version History', 'Area Summary', 'Settings', 'Keyboard Shortcuts',
  ]);
  // The save state is the last thing in the bar and is text, not a control.
  expect(await bar(page).evaluate(element => element.lastElementChild?.getAttribute('data-testid'))).toBe('save-state');
  await expect(saveState(page).locator('button, a, [role="button"], [tabindex]')).toHaveCount(0);
  // 2D/3D stays where it is when Plan/Elevation leaves in 3D.
  const twoD = bar(page).getByRole('button', { name: '2D', exact: true });
  const before = (await twoD.boundingBox())!.x;
  await bar(page).getByRole('button', { name: '3D', exact: true }).click();
  await expect(bar(page).getByRole('button', { name: 'Plan', exact: true })).toHaveCount(0);
  expect((await twoD.boundingBox())!.x).toBe(before);
  // The round buttons that floated over the sidebar are gone; their functions are in the bar.
  await expect(page.locator('button.fixed.rounded-full:visible')).toHaveCount(0);
});

test('the save state is quiet text with the time, and warns only when a save failed', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['put', 'add'] as const) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function(...args) {
        if (this.name === 'projects' && (window as any).failSaves) throw new DOMException('Full', 'QuotaExceededError');
        return original.apply(this, args);
      };
    }
  });
  await page.goto('/editor');
  const save = bar(page).getByRole('button', { name: 'Save', exact: true });
  const colour = (locator: ReturnType<typeof saveState>) => locator.locator('span:not([aria-hidden])').first().evaluate(el => getComputedStyle(el).color);
  await drawWall(page);
  // Autosave: no click needed. The state names the time of the save.
  await expect(saveState(page)).toHaveText(/^\s*Saved ✓ \d{1,2}:\d{2}( [AP]M)?\s*$/);
  await expect(saveState(page).locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  const quiet = await colour(saveState(page));
  expect(quiet).toMatch(/0\.5\)$|\/ 0\.5\)$/); // half-transparent white: grey on the bar
  await expect(save).toHaveClass(/border-white\/30/);
  // The state keeps its place: its box is as wide while saving as when saved.
  const width = (await saveState(page).boundingBox())!.width;

  // Ctrl+S saves at once and keeps a version, as the button does.
  await save.press('ControlOrMeta+s');
  await expect(saveState(page)).toHaveText(/Saved ✓/);
  await bar(page).getByRole('button', { name: 'Version History', exact: true }).click();
  const versions = page.getByRole('dialog', { name: 'Version History', exact: true });
  await expect(versions.getByText('Manual save').first()).toBeVisible();
  await page.keyboard.press('Escape');

  // A failed save: warning colour on the state and on Save, and the message with Retry under the bar.
  await page.evaluate(() => { (window as any).failSaves = true; });
  await save.press('ControlOrMeta+a');
  await save.press('Delete');
  await expect(page.getByRole('alert')).toContainText('Changes are not saved.');
  await expect(saveState(page)).toHaveText(/^\s*Not saved\s*$/);
  // The colour fades in over 300 ms.
  await expect.poll(() => colour(saveState(page))).not.toBe(quiet);
  await expect(save).toHaveClass(/bg-amber-300/);
  await expect(save).toBeVisible();
  expect((await saveState(page).boundingBox())!.width).toBe(width);
  // Saving again once storage works clears the warning.
  await page.evaluate(() => { (window as any).failSaves = false; });
  await save.click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(saveState(page)).toHaveText(/Saved ✓/);
  await expect(save).toHaveClass(/border-white\/30/);
});

test('recent steps open under the Undo arrow and undo from there', async ({ page }) => {
  await page.goto('/editor');
  await drawWall(page);
  const undo = bar(page).getByRole('button', { name: 'Undo', exact: true });
  const toggle = bar(page).getByRole('button', { name: 'Toggle Undo History', exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const history = page.getByRole('region', { name: 'Undo History', exact: true });
  const [panel, arrow, button] = [(await history.boundingBox())!, (await toggle.boundingBox())!, (await undo.boundingBox())!];
  expect(panel.y).toBeGreaterThanOrEqual(arrow.y + arrow.height);
  expect(panel.y).toBeLessThan(arrow.y + arrow.height + 16);
  expect(panel.x).toBeLessThanOrEqual(button.x);
  expect(panel.x + panel.width).toBeGreaterThan(arrow.x + arrow.width);
  await expect(history.locator('[aria-current="step"]')).toHaveText(/Current state/);
  await history.getByRole('button').filter({ hasText: /wall/i }).first().click();
  await expect(page.getByTestId('plan-facts')).toHaveText(/0 walls/);
  await bar(page).getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.getByTestId('plan-facts')).toHaveText(/1 wall/);
  await history.getByRole('button', { name: 'Close history', exact: true }).click();
  await expect(toggle).toBeFocused();
});

test('zoom, snapping and plan facts each have one place', async ({ page }) => {
  await page.goto('/editor');
  // Plan facts in one box, view switches in another; neither repeats zoom, fit, snapping or furniture.
  const facts = page.getByTestId('plan-facts'), switches = page.getByTestId('view-switches');
  await expect(facts.getByRole('button')).toHaveCount(0);
  await expect(facts).toHaveText(/0 walls/);
  await expect(switches.getByRole('button')).toHaveText([/Grid/, /Rulers/, /Map/]);
  await expect(facts.getByTestId('element-count')).toHaveText('0 elements');
  await expect(page.getByText(/^Zoom: /)).toHaveCount(0);
  // Zoom: one control, with words.
  const whole = page.getByRole('button', { name: 'Show whole plan', exact: true });
  await expect(whole).toHaveCount(1);
  await expect(whole.locator('span:visible')).toHaveText('Show whole plan');
  await expect(whole).toHaveAttribute('title', 'Show whole plan (F)');
  const selection = page.getByRole('button', { name: 'Show selection', exact: true });
  await expect(selection).toHaveCount(0);
  await drawWall(page);
  const save = bar(page).getByRole('button', { name: 'Save', exact: true });
  await save.press('ControlOrMeta+a');
  await expect(selection.locator('span:visible')).toHaveText('Show selection');
  const zoom = page.getByRole('button', { name: 'Zoom to 100%', exact: true });
  const before = await zoom.textContent();
  await selection.click();
  await expect(zoom).not.toHaveText(before!);
  await save.press('f'); // F still shows the whole plan
  await save.press('Escape');
  await expect(selection).toHaveCount(0);
  // Snapping: the switch and its step are neighbours in the top bar, and nowhere else.
  const snap = bar(page).getByRole('button', { name: 'Snap to Grid', exact: true });
  const step = page.getByTitle('Switch snap step: 25 cm grid or 10 cm (S)', { exact: true });
  await expect(step).toHaveCount(1);
  await expect(step).toHaveText('25 cm');
  await expect(step).toHaveAccessibleName('Snap 25 cm');
  expect(await step.evaluate(el => el.previousElementSibling?.getAttribute('aria-label'))).toBe('Snap to Grid');
  await save.press('s');
  await expect(step).toHaveText('10 cm');
  await snap.click();
  await expect(page.getByRole('button', { name: 'Snap off', exact: true })).toHaveText('Off');
});

test('File holds open, back up, print and export; Help is beside Settings', async ({ page }) => {
  await page.goto('/editor');
  const file = bar(page).getByRole('button', { name: 'File', exact: true });
  await file.click();
  await expect(file).toHaveAttribute('aria-expanded', 'true');
  const menu = bar(page).locator('[data-popup="menu"]');
  expect(await menu.evaluate(element => [...element.querySelectorAll(':scope > div.uppercase, :scope > button')].map(el => el.textContent!.trim().replace(/\s+/g, ' ')))).toEqual([
    'Open', 'New Project', 'Import JSON', 'Import project package',
    'Back up', 'Download JSON', 'Download project package',
    'Print and export', 'Print Layout', 'Export 2D as PNG', 'Export 3D as PNG', 'Export as SVG', 'Export as DXF', 'Export as DWG', 'Export as PDF',
    'Open in OpenLandscape3D', 'Open in OpenKitchen3D', 'Open in OpenCatio3D', 'Download interchange JSON', 'Share with Assistant…',
  ]);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  // Help is the control after Settings and opens the shortcuts, which carry the link to the user guide.
  const { names } = await controlsInOrder(page);
  expect(names.indexOf('Keyboard Shortcuts')).toBe(names.indexOf('Settings') + 1);
  await bar(page).getByRole('button', { name: 'Keyboard Shortcuts', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Keyboard Shortcuts', exact: true });
  await expect(help.getByRole('link', { name: 'User guide', exact: true })).toBeVisible();
  await expect(help.getByText('Show whole plan', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  // The ? key still opens it.
  await bar(page).getByRole('button', { name: 'Save', exact: true }).press('?');
  await expect(help).toBeVisible();
});

test('a hint leaves when the view changes and returns when it fits again', async ({ page }) => {
  await page.goto('/editor');
  const tip = page.getByRole('region', { name: 'Getting started tip', exact: true });
  const file = bar(page).getByRole('button', { name: 'File', exact: true });
  await file.click();
  await expect(tip).toContainText('Your plan is ready!');
  await file.click();
  await expect(tip).toBeVisible();
  await bar(page).getByRole('button', { name: '3D', exact: true }).click();
  await expect(tip).toHaveCount(0);
  // It was not counted as read: it comes back with the File menu, and Got it settles it.
  await bar(page).getByRole('button', { name: '2D', exact: true }).click();
  await file.click();
  await expect(tip).toContainText('Your plan is ready!');
  await tip.getByRole('button', { name: 'Got it', exact: true }).click();
  await expect(tip).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_tips_seen')!))).toContain('first-export');
});

for (const width of [1024, 768, 390]) {
  test(`at ${width} px in German everything the bar leaves out is in the overflow menu`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/editor');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    const { names, leftToRight } = await controlsInOrder(page);
    expect(leftToRight).toBe(true);
    expect(names).toEqual([
      de['projectToolbar.projects'], de['library.untitled'], '2D', '3D', de['lookEdit.switch'],
      de['projectToolbar.undo'], ...(width >= 768 ? [de['editorPanels.history']] : []), de['projectToolbar.redo'],
      de['toolbarView.moreActions'], de['fileMenu.title'], de['saveControls.save'],
    ]);
    if (width >= 768) await expect(saveState(page)).toHaveText(/Gespeichert ✓/);
    else await expect(saveState(page)).toBeHidden();
    await bar(page).getByRole('button', { name: de['toolbarView.moreActions'], exact: true }).click();
    const menu = bar(page).locator('[data-popup="menu"]');
    const items = await menu.locator('button:visible, a:visible').allTextContents();
    for (const key of ['floorControls.rename', 'toolbarView.pan', 'toolbarView.snap', 'toolbarView.showFurniture', 'layers.listTitle', 'toolbarView.elevationView', 'versions.title', 'areaSummary.title', 'settings.title', 'shortcuts.title', 'help.userGuide'] as const) {
      expect(items.some(text => text.includes(de[key])), de[key]).toBe(true);
    }
    // The snap step sits under the snap switch; zoom is not repeated here.
    await expect(menu.getByTitle(/Rasterschritt|einrasten|Einrasten/).filter({ hasText: /25 cm/ })).toBeVisible();
    expect(items.some(text => /Zoom|Vergrößern|Verkleinern/.test(text))).toBe(false);
    expect(items.some(text => text.includes(de['undoHistory.title']))).toBe(width < 768);
    // Help opens from the menu.
    await menu.getByRole('button', { name: de['shortcuts.title'], exact: true }).click();
    await expect(page.getByRole('dialog', { name: de['shortcuts.title'], exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    // The zoom control is on the canvas at this width, with icons that keep their names.
    await expect(page.getByRole('button', { name: de['canvasZoom.fit'], exact: true })).toBeVisible();
  });
}
