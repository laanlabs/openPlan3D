import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// What a reader of each language sees; written out so a wrong or missing dictionary cannot pass.
const languages = [
  { code: 'pt', tag: 'pt', name: 'Português', settings: 'Configurações', language: 'Idioma', save: 'Salvar', objects: 'Objetos', coffeeTable: 'Mesa de centro' },
  { code: 'de', tag: 'de', name: 'Deutsch', settings: 'Einstellungen', language: 'Sprache', save: 'Speichern', objects: 'Objekte', coffeeTable: 'Couchtisch' },
  { code: 'fr', tag: 'fr', name: 'Français', settings: 'Paramètres', language: 'Langue', save: 'Enregistrer', objects: 'Objets', coffeeTable: 'Table basse' },
  { code: 'es', tag: 'es', name: 'Español', settings: 'Configuración', language: 'Idioma', save: 'Guardar', objects: 'Objetos', coffeeTable: 'Mesa de centro' },
  { code: 'ja', tag: 'ja', name: '日本語', settings: '設定', language: '言語', save: '保存', objects: 'オブジェクト', coffeeTable: 'ローテーブル' },
  { code: 'ko', tag: 'ko', name: '한국어', settings: '설정', language: '언어', save: '저장', objects: '개체', coffeeTable: '커피 테이블' },
  { code: 'zh', tag: 'zh-Hans', name: '简体中文', settings: '设置', language: '语言', save: '保存', objects: '物品', coffeeTable: '茶几' },
  { code: 'lt', tag: 'lt', name: 'Lietuvių', settings: 'Nustatymai', language: 'Kalba', save: 'Išsaugoti', objects: 'Objektai', coffeeTable: 'Kavos staliukas' },
  { code: 'en', tag: 'en', name: 'English', settings: 'Settings', language: 'Language', save: 'Save', objects: 'Objects', coffeeTable: 'Coffee Table' },
] as const;
const byCode = Object.fromEntries(languages.map(language => [language.code, language]));
// Sentences only the German and Japanese dictionaries contain: they mark which script files hold a dictionary.
const marker = { de: 'Einstellungen schließen', ja: '設定を閉じる' };

/** Every script the page has fetched so far that contains `text`. */
const bodies = new Map<string, string>();
async function scriptsContaining(page: Page, urls: Set<string>, text: string) {
  const found: string[] = [];
  for (const url of urls) {
    if (!bodies.has(url)) bodies.set(url, await (await page.request.get(url)).text());
    if (bodies.get(url)!.includes(text)) found.push(url);
  }
  return found;
}

test('Settings switches through all nine languages, fetching each on first use, and the choice survives a reload', async ({ page }) => {
  test.setTimeout(120_000);
  const scripts = new Set<string>();
  page.on('response', response => { if (/\/_app\/immutable\/.*\.js$/.test(new URL(response.url()).pathname)) scripts.add(response.url()); });
  await page.goto('/editor');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  const picker = dialog.getByRole('combobox', { name: 'Language', exact: true });
  // Each language is named in its own language, and marked as such for fonts and screen readers.
  await expect(picker.locator('option')).toHaveText(['English', 'Português', 'Deutsch', 'Français', 'Español', '日本語', '한국어', '简体中文', 'Lietuvių']);
  expect(await picker.locator('option').evaluateAll(options => (options as HTMLOptionElement[]).map(option => `${option.value}:${option.lang}`)))
    .toEqual(['en:en', 'pt:pt', 'de:de', 'fr:fr', 'es:es', 'ja:ja', 'ko:ko', 'zh:zh-Hans', 'lt:lt']);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  // An English session has downloaded no other language.
  await page.waitForLoadState('networkidle');
  expect(await scriptsContaining(page, scripts, marker.de)).toEqual([]);
  expect(await scriptsContaining(page, scripts, marker.ja)).toEqual([]);
  expect(await scriptsContaining(page, scripts, 'Close settings')).toHaveLength(1);

  await dialog.evaluate(element => element.setAttribute('data-survivor', 'yes'));
  for (const expected of languages) {
    await page.getByRole('combobox').filter({ has: page.locator('option[value="zh"]') }).selectOption(expected.code);
    dialog = page.getByRole('dialog', { name: expected.settings, exact: true });
    // The dialog is translated in place: it is not closed and reopened.
    await expect(dialog).toHaveAttribute('data-survivor', 'yes');
    await expect(dialog.getByRole('combobox', { name: expected.language, exact: true })).toHaveValue(expected.code);
    await expect(page.locator('html')).toHaveAttribute('lang', expected.tag);
    await expect(page.getByRole('button', { name: expected.save, exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('o3d_locale'))).toBe(expected.code);
    if (expected.code === 'de') {
      // German arrived as one file of its own, and Japanese is still not downloaded.
      const german = await scriptsContaining(page, scripts, marker.de);
      expect(german).toHaveLength(1);
      expect(await scriptsContaining(page, scripts, 'Kühlschrank')).toEqual(german); // furniture names travel with it
      expect(await scriptsContaining(page, scripts, marker.ja)).toEqual([]);
    }
  }

  // Back in English; choose Chinese, close the dialog and reload.
  await dialog.getByRole('combobox', { name: 'Language', exact: true }).selectOption('zh');
  await expect(page.getByRole('dialog', { name: '设置', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans');
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeVisible();
  // Catalog names come with the language.
  await page.getByRole('button', { name: '物品', exact: true }).click();
  await expect(page.getByText('茶几', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByRole('dialog', { name: '设置', exact: true }).getByRole('button', { name: '外观', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '设置', exact: true }).getByRole('combobox', { name: '语言', exact: true })).toHaveValue('zh');
});

for (const expected of languages) test(`the ${expected.name} interface loads with its furniture names`, async ({ page }) => {
  await page.addInitScript(code => localStorage.setItem('o3d_locale', code), expected.code);
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', expected.tag);
  await page.getByRole('button', { name: expected.objects, exact: true }).click();
  await expect(page.getByText(expected.coffeeTable, { exact: true }).first()).toBeVisible();
});

const detected = [
  ['de-DE', 'de'], ['de-AT', 'de'], ['fr-CA', 'fr'], ['es-MX', 'es'], ['ja-JP', 'ja'], ['ko-KR', 'ko'],
  ['zh-CN', 'zh'], ['zh-TW', 'zh'], ['pt-PT', 'pt'], ['pt-BR', 'pt'], ['en-GB', 'en'], ['it-IT', 'en'], ['lt-LT', 'lt'],
] as const;
for (const [locale, code] of detected) test(`a first visit from a ${locale} browser starts in ${byCode[code].name}`, async ({ browser }) => {
  const context = await browser.newContext({ locale });
  const page = await context.newPage();
  await page.goto('/editor');
  const expected = byCode[code];
  await expect(page.getByRole('button', { name: expected.save, exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', expected.tag);
  // Detection is not a choice: nothing is saved, so the interface keeps following the browser.
  expect(await page.evaluate(() => localStorage.getItem('o3d_locale'))).toBeNull();
  await page.getByRole('button', { name: expected.settings, exact: true }).click();
  await expect(page.getByRole('dialog', { name: expected.settings, exact: true })).toBeVisible();
  await context.close();
});

test('a saved language wins over the browser language, in both directions', async ({ browser }) => {
  const german = await browser.newContext({ locale: 'de-DE' });
  await german.addInitScript(() => localStorage.setItem('o3d_locale', 'en'));
  let page = await german.newPage();
  await page.goto('/editor');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Speichern', exact: true })).toHaveCount(0);
  await german.close();

  const english = await browser.newContext({ locale: 'en-US' });
  await english.addInitScript(() => localStorage.setItem('o3d_locale', 'ja'));
  page = await english.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { name: '間取り図エディター' }).first()).toBeVisible();
  await english.close();
});

test('a new floor is named in the interface language when it is created and keeps that name', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.goto('/editor');
  // A new project opens on its ground floor, named in German.
  const floors = page.locator('select').filter({ has: page.locator('option', { hasText: 'Erdgeschoss' }) });
  await expect(page.getByRole('combobox', { name: 'Aktuelles Geschoss', exact: true }).locator('option')).toHaveText(['Erdgeschoss']);
  await page.getByRole('button', { name: 'Geschoss hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Geschoss unten hinzufügen: Leeres Geschoss', exact: true }).click();
  await page.getByRole('button', { name: 'Geschoss hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Leeres Geschoss', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss']);

  // In English the three floors keep their names; only the floor added now is named in English.
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Einstellungen', exact: true });
  await dialog.getByRole('button', { name: 'Darstellung', exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Sprache', exact: true }).selectOption('en');
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('combobox', { name: 'Current floor', exact: true }).locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss']);
  await page.getByRole('button', { name: 'Add Floor', exact: true }).click();
  await page.getByRole('button', { name: 'Empty floor', exact: true }).click();
  await expect(floors.locator('option')).toHaveText(['Untergeschoss', 'Erdgeschoss', '1. Obergeschoss', 'Floor 2']);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON', exact: true }).click();
  const saved = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(saved.floors.map((floor: { name: string; level: number }) => [floor.level, floor.name]).sort())
    .toEqual([[-1, 'Untergeschoss'], [0, 'Erdgeschoss'], [1, '1. Obergeschoss'], [2, 'Floor 2']]);
});

test('the screens and error messages added since the first translation are in German too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('o3d_locale', 'de'));
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  // The Objects tab's three views and its empty search.
  await page.getByRole('button', { name: 'Objekte', exact: true }).click();
  await expect(page.getByRole('tablist', { name: 'Objekte durchsuchen', exact: true }).getByRole('tab')).toHaveText(['Nach Art', 'Nach Raum', 'Meine Objekte']);
  await page.getByLabel('Möbel suchen …', { exact: true }).fill('zzqx');
  await expect(page.getByText('Kein Objekt entspricht Ihrer Suche.', { exact: true })).toBeVisible();
  // An error the app writes in English internally reaches the screen in German.
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Einstellungen', exact: true });
  await dialog.getByRole('button', { name: 'Darstellung', exact: true }).click();
  await expect(dialog.getByText('Maustasten in der 3D-Ansicht tauschen', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'KI', exact: true }).click();
  await dialog.getByLabel('Basis-URL des Anbieters', { exact: true }).fill('https://user:password@example.com');
  await dialog.getByRole('button', { name: 'OpenAI-Einstellungen speichern', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Die Anbieter-URL darf keine Anmeldedaten, keine Abfrageparameter und kein Fragment enthalten. Geben Sie den Schlüssel separat ein.');
});

/** Page content streams of a jsPDF file: uncompressed drawing operators, without the image data. */
function contentStreams(pdf: Buffer): string[] {
  const text = pdf.toString('latin1'), streams: string[] = [];
  for (const match of text.matchAll(/<<([^>]*(?:>(?!>)[^>]*)*)>>\s*stream\r?\n/g)) {
    if (/\/Subtype\s*\/Image|\/Filter|\/Type\s*\/XObject/.test(match[1])) continue;
    const start = match.index! + match[0].length;
    streams.push(text.slice(start, text.indexOf('endstream', start)));
  }
  return streams;
}

test('a PDF exported from the Japanese interface with Japanese names carries them as drawn text, placed like vector text', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem('o3d_locale', 'ja');
    localStorage.setItem('o3d_tips_seen', JSON.stringify(['first-wall', 'first-furniture', 'first-3d', 'first-export', 'first-door']));
    // Record every canvas that is turned into an image after exactly one line of text was drawn on it:
    // that is the PDF text fallback. The plan drawing has many texts and other marks.
    const fill = CanvasRenderingContext2D.prototype.fillText, encode = HTMLCanvasElement.prototype.toDataURL;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
      ((this.canvas as any).__texts ??= []).push({ text, x, y, font: this.font, color: String(this.fillStyle) });
      return maxWidth === undefined ? fill.call(this, text, x, y) : fill.call(this, text, x, y, maxWidth);
    };
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      const texts = (this as any).__texts as { text: string; x: number; y: number; font: string; color: string }[] | undefined;
      if (texts?.length === 1) {
        const pixels = this.getContext('2d')!.getImageData(0, 0, this.width, this.height).data;
        let ink = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 64) ink++;
        ((window as any).__lines ??= []).push({ ...texts[0], width: this.width, height: this.height, ink });
      }
      return encode.apply(this, args);
    };
  });
  await page.goto('/editor');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  const plan = JSON.parse(await readFile('tests/fixtures/connected-dimensions.openplan.json', 'utf8'));
  plan.name = '山田邸 リフォーム';
  plan.floors[0].name = '1階';
  plan.floors[0].rooms[0].name = '居間とダイニング';
  await page.getByRole('button', { name: 'ファイル', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'JSONを読み込む', exact: true }).click();
  await (await chooser).setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  await expect(page.getByRole('button', { name: '山田邸 リフォーム', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'ファイル', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDFで書き出す', exact: true }).click();
  const download = await pending;
  // WebKit on Linux reports the space in a suggested name as an underscore.
  expect(download.suggestedFilename().replaceAll('_', ' ')).toBe('山田邸 リフォーム.pdf');
  const pdf = await readFile((await download.path())!);
  await testInfo.attach('japanese-plan.pdf', { body: pdf, contentType: 'application/pdf' });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

  type Line = { text: string; x: number; y: number; font: string; color: string; width: number; height: number; ink: number };
  // Other canvases (thumbnails, textures) may also hold one text; the PDF lines use the sheet's font stack.
  const lines: Line[] = (await page.evaluate(() => (window as any).__lines ?? []) as Line[]).filter(line => /Helvetica, Arial, sans-serif$/.test(line.font));
  const drawn = lines.map(line => line.text);
  // The decision: names and Japanese labels went through the canvas; text the built-in font covers did not.
  for (const text of ['山田邸 リフォーム', '1階', '居間とダイニング', '部屋一覧表', '部屋名', '合計', 'OpenPlan3Dで作成']) expect(drawn, text).toContain(text);
  for (const text of drawn) expect(/^[\x20-\x7e\xa0-\xff]*$/.test(text), `"${text}" should be vector text`).toBe(false);
  for (const line of lines) {
    expect(line.ink, `"${line.text}" has ink`).toBeGreaterThan(20);
    expect(line.font).toMatch(/^(bold )?\d+px Helvetica, Arial, sans-serif$/);
  }

  const streams = contentStreams(pdf);
  expect(streams.length).toBeGreaterThanOrEqual(2); // the plan page and the room schedule
  const shown = streams.flatMap(stream => [...stream.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(match => match[1]));
  // Vector text is still there for what the font can write, and nothing was written as two-byte codes.
  expect(shown).toContain('openplan3d.com');
  expect(shown.some(text => /m\xB2$/.test(text))).toBe(true); // the room's area, e.g. "24.0 m²"
  for (const text of shown) expect(/^[\x20-\x7e\xa0-\xff]*$/.test(text), `text operator ${JSON.stringify(text)}`).toBe(true);
  for (const stream of streams) expect(stream).not.toMatch(/<feff|\xFE\xFF/i);

  // Each drawn line is in the file as an image, at four canvas pixels per point (jsPDF writes "w 0 0 h x y cm").
  const placed = streams.map(stream => [...stream.matchAll(/([\d.]+) 0 0 ([\d.]+) ([\d.-]+) ([\d.-]+) cm\s+\/I\d+ Do/g)].map(match => match.slice(1, 5).map(Number)));
  const pageHeight = 595.28, mm = 72 / 25.4;
  for (const line of lines) {
    const where = placed.flat().filter(([w, h]) => Math.abs(w - line.width / 4) < .02 && Math.abs(h - line.height / 4) < .02);
    expect(where.length, `"${line.text}" is placed`).toBeGreaterThan(0);
  }
  // The project name: 12 pt bold, starting 14 mm from the left with its baseline 187 mm from the top,
  // exactly where pdf.text() puts the English name. It repeats in the title block of every page.
  const name = lines.find(line => line.text === '山田邸 リフォーム')!;
  expect(name.font).toBe('bold 48px Helvetica, Arial, sans-serif');
  const namePlaced = placed.flat().filter(([w, h]) => Math.abs(w - name.width / 4) < .02 && Math.abs(h - name.height / 4) < .02);
  expect(namePlaced).toHaveLength(streams.length);
  for (const [, h, x, y] of namePlaced) {
    expect(x + name.x / 4).toBeCloseTo(14 * mm, 1);                    // text origin, inside the image's margin
    expect(pageHeight - (y + h) + name.y / 4).toBeCloseTo(187 * mm, 1); // baseline, measured from the top of the page
  }

  // The system has real glyphs for these characters: each draws differently from the others and from
  // a character no font has. (A browser that draws a numbered box for a missing glyph would also pass.)
  const glyphs = await page.evaluate(() => {
    const draw = (character: string) => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d')!; ctx.font = '48px Helvetica, Arial, sans-serif'; ctx.fillText(character, 4, 52);
      return canvas.toDataURL();
    };
    return [...'山田邸居間', '\u{10FFFF}'].map(draw);
  });
  expect(new Set(glyphs).size).toBe(glyphs.length);
});
