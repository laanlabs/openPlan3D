import { expect, test, type Page } from '@playwright/test';
import { en } from '../../src/lib/i18n/locales/en';
import { de } from '../../src/lib/i18n/locales/de';
import { pt } from '../../src/lib/i18n/locales/pt';
import { fr } from '../../src/lib/i18n/locales/fr';
import { es } from '../../src/lib/i18n/locales/es';
import { ja } from '../../src/lib/i18n/locales/ja';
import { ko } from '../../src/lib/i18n/locales/ko';
import { zh } from '../../src/lib/i18n/locales/zh';
import { lt } from '../../src/lib/i18n/locales/lt';

// Refs #174, point 3: "the gear and the area summary were icons only". On a tablet there is no hover, so
// both say what they are in a word under the icon, readable at 1280 px in every language. That the bar still
// fits is checked by top-bar-fit.spec.ts, which measures every control of the bar, these two included.

type Words = Record<keyof typeof en, string>;
const dictionaries: Record<string, Words> = { en, de, pt, fr, es, ja, ko, zh, lt };

async function openEditor(page: Page, language: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(([code]) => { localStorage.setItem('o3d_locale', code); localStorage.setItem('o3d_theme', 'light'); }, [language]);
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', language === 'zh' ? 'zh-Hans' : language);
  await expect(page.locator('canvas').first()).toBeVisible();
}

/** What a sighted user gets from the button: its word, whether all of it shows, and where it stands. */
function shownWord(page: Page, name: string) {
  return page.getByTestId('top-bar').getByRole('button', { name, exact: true }).evaluate(button => {
    const word = button.querySelector('span')!, icon = button.querySelector('svg')!;
    const box = button.getBoundingClientRect(), text = word.getBoundingClientRect(), picture = icon.getBoundingClientRect();
    const style = getComputedStyle(word);
    return {
      text: word.textContent,
      visible: style.visibility === 'visible' && style.display !== 'none' && Number(style.opacity) > 0 && text.width > 0,
      whole: word.scrollWidth <= word.clientWidth + 1 && text.left >= box.left - 0.5 && text.right <= box.right + 0.5 && text.bottom <= box.bottom + 0.5,
      oneLine: text.height < 2 * parseFloat(style.fontSize),
      underIcon: text.top >= picture.bottom - 0.5,
      size: parseFloat(style.fontSize),
      inBar: box.top >= 0 && box.bottom <= document.querySelector('[data-testid="top-bar"]')!.getBoundingClientRect().bottom,
    };
  });
}

for (const [language, words] of Object.entries(dictionaries)) {
  test(`Settings and Area Summary are named with a word at 1280 px in ${language}`, async ({ page }) => {
    await openEditor(page, language, 1280);
    const bar = page.getByTestId('top-bar');
    for (const [name, word] of [[words['settings.title'], words['settings.title']], [words['areaSummary.title'], words['areaSummary.short']]]) {
      expect(await shownWord(page, name), name).toEqual({ text: word, visible: true, whole: true, oneLine: true, underIcon: true, size: 10, inBar: true });
      // What is seen is part of what is said, so the button can be asked for by the word on it.
      expect(name.toLowerCase()).toContain(word.toLowerCase());
      await expect(bar.getByRole('button', { name, exact: true })).toHaveAttribute('title', name);
    }
    // They still do what they did.
    await bar.getByRole('button', { name: words['areaSummary.title'], exact: true }).click();
    const areas = page.getByRole('dialog', { name: words['areaSummary.title'], exact: true });
    await expect(areas).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(areas).toBeHidden();
    await bar.getByRole('button', { name: words['settings.title'], exact: true }).click();
    await expect(page.getByRole('dialog', { name: words['settings.title'], exact: true })).toBeVisible();
  });
}

test('the words stay at wider windows, and below 1280 px both are in More actions in words', async ({ page }) => {
  await openEditor(page, 'de', 1600);
  for (const [name, word] of [[de['settings.title'], de['settings.title']], [de['areaSummary.title'], de['areaSummary.short']]]) {
    expect(await shownWord(page, name)).toMatchObject({ text: word, visible: true, whole: true, underIcon: true });
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  const bar = page.getByTestId('top-bar');
  await expect(bar.getByRole('button', { name: de['settings.title'], exact: true })).toBeHidden();
  await bar.getByRole('button', { name: de['toolbarView.moreActions'], exact: true }).click();
  const menu = bar.locator('[data-popup="menu"]');
  await expect(menu.getByRole('button', { name: de['settings.title'], exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: de['areaSummary.title'], exact: true })).toBeVisible();
});
