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

// Reported from a 1280 px tablet in German: the top bar was wider than the window and Save was cut off.
// At every width, each top bar control must be whole, inside the window and not covered by another;
// what the narrow bar leaves out must be in its "More actions" menu.

type Words = Record<keyof typeof en, string>;
const dictionaries: Record<string, Words> = { en, de, pt, fr, es, ja, ko, zh, lt };
const widths = [1440, 1280, 1180, 1024, 820, 768, 390];
const cases = [
  // Japanese stands for the languages whose labels can break between any two characters. Lithuanian words are long, like German ones.
  ...['en', 'de', 'ja', 'lt'].flatMap(language => widths.map(width => ({ language, width }))),
  // The full row starts at 1280 px, where the longer languages were too wide, and its labels return at
  // 1440 and 1600 px; 1366 and 1536 px are common laptops.
  ...['pt', 'fr', 'es', 'ko', 'zh'].flatMap(language => [1280, 1440].map(width => ({ language, width }))),
  ...[1366, 1536, 1600].map(width => ({ language: 'de', width })),
];

async function openEditor(page: Page, language: string, width: number) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.addInitScript(([code]) => {
    try { localStorage.setItem('o3d_locale', code); localStorage.setItem('o3d_theme', 'light'); } catch { /* the test then fails on the language check */ }
  }, [language]);
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', language === 'zh' ? 'zh-Hans' : language);
  await expect(page.locator('canvas').first()).toBeVisible();
  // The save state settles after the new plan's first save; its width is reserved either way.
  await expect(page.getByTestId('top-bar')).toBeVisible();
}

/** Every control drawn in the bar, with what is wrong with its place (nothing, when it is fine). */
function barProblems(page: Page) {
  return page.getByTestId('top-bar').evaluate(bar => {
    const viewport = document.documentElement.clientWidth;
    const name = (el: Element) => el.getAttribute('aria-label') || el.textContent?.trim().replace(/\s+/g, ' ') || el.getAttribute('title') || el.tagName;
    const controls = [...bar.querySelectorAll('button, a, select, input')].filter(el => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    const boxes = controls.map(el => el.getBoundingClientRect());
    const problems: string[] = [];
    controls.forEach((el, i) => {
      const box = boxes[i];
      if (box.left < -0.5 || box.right > viewport + 0.5 || box.top < -0.5 || box.bottom > bar.getBoundingClientRect().bottom + 0.5) {
        problems.push(`"${name(el)}" is cut off: ${Math.round(box.left)}–${Math.round(box.right)} in a ${viewport} px window`);
        return;
      }
      const hit = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
      if (!hit || !el.contains(hit)) problems.push(`"${name(el)}" is covered by ${hit ? `<${hit.tagName.toLowerCase()}> "${name(hit)}"` : 'nothing'}`);
      controls.forEach((other, j) => {
        if (j <= i || el.contains(other) || other.contains(el)) return;
        const overlapX = Math.min(box.right, boxes[j].right) - Math.max(box.left, boxes[j].left);
        const overlapY = Math.min(box.bottom, boxes[j].bottom) - Math.max(box.top, boxes[j].top);
        if (overlapX > 1 && overlapY > 1) problems.push(`"${name(el)}" overlaps "${name(other)}"`);
      });
    });
    if (bar.scrollWidth > bar.clientWidth) problems.push(`the bar needs ${bar.scrollWidth} px but has ${bar.clientWidth}`);
    return { problems, names: controls.map(name) };
  });
}

for (const { language, width } of cases) {
  test(`top bar fits at ${width} px in ${language}`, async ({ page }) => {
    const words = dictionaries[language];
    await openEditor(page, language, width);
    const bar = page.getByTestId('top-bar');

    const { problems, names } = await barProblems(page);
    expect(problems).toEqual([]);
    // The project name is the part that gives way; it must keep room for a few letters.
    const name = bar.getByRole('button', { name: words['library.untitled'], exact: true });
    expect(await name.evaluate(el => el.scrollWidth <= el.clientWidth || el.clientWidth >= 48)).toBe(true);

    // Always in the bar itself, at every width.
    for (const key of ['projectToolbar.undo', 'projectToolbar.redo', 'fileMenu.title', 'saveControls.save'] as const) {
      await expect(bar.getByRole('button', { name: words[key], exact: true })).toBeVisible();
    }
    for (const label of ['2D', '3D']) await expect(bar.getByRole('button', { name: label, exact: true })).toBeVisible();
    await expect(bar.getByRole('link')).toBeVisible();
    // The Save button shows its whole word.
    const save = bar.getByRole('button', { name: words['saveControls.save'], exact: true });
    expect(await save.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

    // In the bar when there is room, otherwise in "More actions": [name in the bar, text in the menu].
    const movable: [string, string][] = [
      [words['floorControls.current'], words['floorControls.floors']],
      [words['floorControls.rename'], words['floorControls.rename']],
      [words['floorControls.add'], `+ ${words['floorControls.add']}`],
      [words['toolbarView.snap'], words['toolbarView.snap']],
      [words['toolbarView.panLabel'], words['toolbarView.pan']],
      [words['toolbarView.toggleFurniture'], words['toolbarView.showFurniture']],
      [words['toolbarView.elevation'], words['toolbarView.elevationView']],
      [words['versions.title'], words['versions.title']],
      [words['areaSummary.title'], words['areaSummary.title']],
      [words['settings.title'], words['settings.title']],
      [words['editorPanels.layers'], words['layers.listTitle']],
      [words['shortcuts.title'], words['shortcuts.title']],
    ];
    const missing = movable.filter(([inBar]) => !names.includes(inBar));
    const more = bar.getByRole('button', { name: words['toolbarView.moreActions'], exact: true });
    if (width >= 1280) {
      expect(missing).toEqual([]);
      await expect(more).toBeHidden();
    } else {
      expect(missing).toHaveLength(movable.length);
      await more.click();
      const menu = bar.locator('[data-popup="menu"]');
      await expect(menu).toBeVisible();
      for (const [, inMenu] of missing) {
        const item = menu.getByText(inMenu, { exact: false }).first();
        await item.scrollIntoViewIfNeeded();
        await expect(item).toBeInViewport({ ratio: 0.9 });
      }
      const box = (await menu.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
    }

    // The File menu opens inside the window too.
    await bar.getByRole('button', { name: words['fileMenu.title'], exact: true }).click();
    const exportMenu = bar.locator('[data-popup="menu"]');
    await expect(exportMenu).toBeVisible();
    const exportBox = (await exportMenu.boundingBox())!;
    expect(exportBox.x).toBeGreaterThanOrEqual(0);
    expect(exportBox.x + exportBox.width).toBeLessThanOrEqual(width);
  });
}

test('a long project name gives way before any control does (German, 1280 px)', async ({ page }) => {
  await openEditor(page, 'de', 1280);
  const bar = page.getByTestId('top-bar');
  await bar.getByRole('button', { name: 'Unbenanntes Projekt', exact: true }).click();
  const field = bar.getByRole('textbox', { name: de['projectToolbar.name'], exact: true });
  await field.fill('Einfamilienhaus Musterstraße 12 – Umbau Dachgeschoss');
  await field.press('Enter');
  await expect(field).toBeHidden();
  expect((await barProblems(page)).problems).toEqual([]);
  // The icon-only controls keep their names.
  await expect(bar.getByRole('link', { name: de['projectToolbar.projects'], exact: true })).toBeVisible();
  await expect(bar.getByRole('button', { name: de['fileMenu.title'], exact: true })).toHaveAttribute('title', de['fileMenu.title']);
  await expect(bar.getByRole('button', { name: de['toolbarView.plan'], exact: true })).toBeVisible();
  await expect(bar.getByRole('button', { name: de['toolbarView.elevation'], exact: true })).toBeVisible();
});
