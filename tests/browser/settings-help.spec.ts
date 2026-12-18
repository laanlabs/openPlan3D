import { expect, test, type Locator, type Page } from '@playwright/test';
import { de } from '../../src/lib/i18n/locales/de';

// Refs #174, point 3: "each setting says what it is for". Every setting in the Settings dialog has one line of
// help. The line belongs to the control (aria-describedby) and is not part of its name, so the controls are
// still found by the names they had.

async function openSettings(page: Page, name = 'Settings') {
  await page.goto('/editor');
  await page.getByRole('button', { name, exact: true }).click();
  const dialog = page.getByRole('dialog', { name, exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}
/** The control has this description, and the line itself is on screen under it. */
async function described(dialog: Locator, control: Locator, line: string) {
  await expect(control).toHaveAccessibleDescription(line);
  const text = dialog.getByText(line, { exact: true });
  await expect(text).toBeVisible();
  const [box, help] = [(await control.boundingBox())!, (await text.boundingBox())!];
  expect(help.y, line).toBeGreaterThanOrEqual(box.y);
}

test('every setting has a line that says what it is for', async ({ page }) => {
  const dialog = await openSettings(page);

  // Project
  await described(dialog, dialog.getByRole('textbox', { name: 'Project Name', exact: true }), 'The name of this plan in your project list, on printed sheets and in exported file names.');
  await described(dialog, dialog.getByRole('textbox', { name: 'Description', exact: true }), 'A note about this plan. It is saved with the project and printed on the PDF under the name.');
  await expect(dialog.getByRole('region', { name: 'Heights', exact: true }).getByRole('spinbutton', { name: 'Floor level (cm)', exact: true })).toHaveAccessibleDescription(/How high this floor's surface is above the ground/);
  await expect(dialog.getByRole('region', { name: 'North arrow', exact: true })).toHaveAccessibleDescription('Shows on the plan which way is north.');
  await expect(dialog.getByText('Shows on the plan which way is north.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'North direction (°)', exact: true })).toHaveAccessibleDescription(/Degrees clockwise/);

  // Dimensions
  await dialog.getByRole('button', { name: 'Dimensions', exact: true }).click();
  await described(dialog, dialog.getByRole('checkbox', { name: 'Wall snapping', exact: true }), 'Furniture turns its back to a nearby wall; a dragged stair stands flush against it.');
  await described(dialog, dialog.getByRole('group', { name: 'Metrics unit', exact: true }), 'The unit for every length and area shown, and for the numbers you type.');
  await described(dialog, dialog.getByRole('group', { name: 'Measure walls', exact: true }), 'Whether a wall\'s length runs to the middle of the walls it meets (Centerline) or only to their faces (Edge to edge).');
  await described(dialog, dialog.getByRole('checkbox', { name: 'Dimensions', exact: true }), 'Shows measurements on the plan. When off, all of those below are hidden.');
  await described(dialog, dialog.getByRole('checkbox', { name: 'External Dimensions', exact: true }), 'The length of each wall, on a line beside it.');
  await described(dialog, dialog.getByRole('checkbox', { name: 'Internal Dimensions', exact: true }), 'The width and depth of each room, under its name.');
  await described(dialog, dialog.getByRole('checkbox', { name: 'Extension Lines', exact: true }), 'The thin lines from the ends of a wall to its dimension line.');
  await described(dialog, dialog.getByRole('checkbox', { name: 'Object Distance', exact: true }), 'The distances from the selected object to the walls and objects around it.');
  await described(dialog, dialog.getByRole('group', { name: 'Line Color', exact: true }), 'The color of the dimension lines and their numbers on the plan.');
  // No switch on this tab is left without one, and the switches still work by their names.
  const switches = dialog.getByRole('checkbox');
  await expect(switches).toHaveCount(6);
  for (const control of await switches.all()) expect((await control.getAttribute('aria-describedby')) ?? '').not.toBe('');
  const internal = dialog.getByLabel('Internal Dimensions');
  await expect(internal).not.toBeChecked();
  await internal.check();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings')!).showInternalDimensions)).toBe(true);
  await dialog.getByRole('group', { name: 'Metrics unit', exact: true }).getByRole('button', { name: 'ft, inch', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('o3d_settings')!).units)).toBe('imperial');

  // Appearance
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  await described(dialog, dialog.getByRole('combobox', { name: 'Language', exact: true }), 'The language of the editor. Names you typed yourself stay as they are.');
  await described(dialog, dialog.getByRole('group', { name: 'Theme', exact: true }), 'Light or dark colors for the editor. System follows your device.');
  await expect(dialog.getByRole('checkbox', { name: 'Swap the mouse buttons in 3D', exact: true })).toHaveAccessibleDescription(/Drag with the left button/);
  await expect(dialog.getByRole('checkbox', { name: 'Keep the view when changing floors', exact: true })).toHaveAccessibleDescription(/The plan keeps its pan and zoom/);

  // AI: each key and the provider already said what they are for.
  await dialog.getByRole('button', { name: 'AI', exact: true }).click();
  await expect(dialog.getByText(/Required for AI-powered photorealistic rendering/)).toBeVisible();
  await expect(dialog.getByText(/Your key stays in this browser/)).toBeVisible();
});

test('the lines are translated and fit the dialog on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByRole('button', { name: de['toolbarView.moreActions'], exact: true }).click();
  await page.getByRole('button', { name: de['settings.title'], exact: true }).click();
  const dialog = page.getByRole('dialog', { name: de['settings.title'], exact: true });
  await expect(dialog.getByRole('textbox', { name: de['settings.projectName'], exact: true })).toHaveAccessibleDescription(de['settings.projectNameHelp']);
  await dialog.getByRole('button', { name: de['settings.tabDimensions'], exact: true }).click();
  for (const key of ['settings.wallSnapHelp', 'settings.metricsUnitHelp', 'settings.measureWallsHelp', 'settings.dimensionsHelp', 'settings.externalDimensionsHelp',
    'settings.internalDimensionsHelp', 'settings.extensionLinesHelp', 'settings.objectDistanceHelp', 'settings.lineColorHelp'] as const) {
    const line = dialog.getByText(de[key], { exact: true });
    await line.scrollIntoViewIfNeeded();
    await expect(line).toBeVisible();
    // Nothing is cut off at the side of the dialog.
    expect(await line.evaluate(element => { const box = element.getBoundingClientRect(), panel = element.closest('dialog > div')!.getBoundingClientRect(); return box.left >= panel.left && box.right <= panel.right; }), key).toBe(true);
  }
  await expect(dialog.getByRole('checkbox', { name: de['settings.externalDimensions'], exact: true })).toHaveAccessibleDescription(de['settings.externalDimensionsHelp']);
});
