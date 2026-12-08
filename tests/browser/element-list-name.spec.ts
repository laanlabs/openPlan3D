import { expect, test, type Page } from '@playwright/test';

// Issue #173: two panels were both called "Layers". The list of everything on the floor (L) is now
// the "Element List"; the status bar's show/hide popover keeps the name "Layers".

const names = {
  en: { list: 'Element List', toggle: 'Toggle Element List', tip: 'Element List (L)', layers: 'Layers', visibility: 'Layer Visibility', shortcuts: 'Keyboard Shortcuts', walls: 'Walls', more: 'More actions' },
  de: { list: 'Elementliste', toggle: 'Elementliste ein-/ausblenden', tip: 'Elementliste (L)', layers: 'Ebenen', visibility: 'Sichtbarkeit der Ebenen', shortcuts: 'Tastenkürzel', walls: 'Wände', more: 'Weitere Aktionen' },
} as const;

async function openEditor(page: Page, locale: keyof typeof names, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(locale => {
    localStorage.setItem('hasSeenWelcome', 'true');
    localStorage.setItem('o3d_locale', locale);
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
  }, locale);
  await page.goto('/editor');
  await expect(page.locator('canvas[aria-label]').first()).toBeVisible();
}

for (const locale of ['en', 'de'] as const) {
  const name = names[locale];

  test(`the list of elements and the Layers popover have different names (${locale})`, async ({ page }) => {
    await openEditor(page, locale);

    // The round button and the L key open the list, under its own name.
    const toggle = page.getByRole('button', { name: name.toggle, exact: true });
    await expect(toggle).toHaveAttribute('title', name.tip);
    await toggle.click();
    const heading = page.getByText(`🗂 ${name.list}`, { exact: true });
    await expect(heading).toBeVisible();
    await page.keyboard.press('l');
    await expect(heading).toBeHidden();
    await page.keyboard.press('l');
    await expect(heading).toBeVisible();

    // The status bar's popover is the only thing called Layers.
    const layers = page.getByRole('button', { name: `🗂 ${name.layers}`, exact: true });
    await expect(layers).toHaveAttribute('title', name.visibility);
    await layers.click();
    await expect(page.getByRole('checkbox', { name: name.walls, exact: true })).toBeVisible();
    await expect(page.getByText(name.layers, { exact: true })).toHaveCount(1);
    await expect(page.getByText(`🗂 ${name.layers}`, { exact: true })).toHaveCount(1);
    await layers.click();

    // The shortcut help names what L opens.
    await page.keyboard.press('?');
    const help = page.getByRole('dialog', { name: name.shortcuts });
    await expect(help.getByText(name.toggle.replace('ein-/ausblenden', 'ein/aus'), { exact: true })).toBeVisible();
  });

  test(`the More menu on a narrow window offers the list by its name (${locale})`, async ({ page }) => {
    await openEditor(page, locale, 700);
    await page.getByRole('button', { name: name.more, exact: true }).click();
    await expect(page.getByRole('button', { name: name.layers, exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: name.list, exact: true }).click();
    await expect(page.getByText(`🗂 ${name.list}`, { exact: true })).toBeVisible();
  });
}
