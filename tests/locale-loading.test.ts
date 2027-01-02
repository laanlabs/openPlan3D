import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

// A fresh copy of the module for each test: the shared test setup has every language in memory already.
type I18n = typeof import('../src/lib/i18n');
let i18n: I18n;
const storage = (saved: string | null) => {
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem: () => saved, setItem });
  return setItem;
};
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal('document', { documentElement: { lang: 'en' } });
  vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });
  i18n = await import('../src/lib/i18n');
});
afterEach(() => { vi.doUnmock('../src/lib/i18n/packs/de'); });

it('reads as English until a language is in memory, and stays synchronous', async () => {
  expect(i18n.loadedLocales()).toEqual(['en']);
  expect(i18n.translate('de', 'settings.title')).toBe('Settings');
  expect(i18n.furnitureNamesFor('de')).toEqual({});
  await i18n.loadLocale('de');
  expect(i18n.loadedLocales()).toEqual(['en', 'de']);
  expect(i18n.translate('de', 'settings.title')).toBe('Einstellungen');
  expect(i18n.furnitureNamesFor('de').fridge).toBe('Kühlschrank');
  expect(i18n.translate('fr', 'settings.title')).toBe('Settings');
});

it('changes the interface only when the text has arrived', async () => {
  const setItem = storage(null);
  const seen: string[] = [];
  const stop = i18n.t.subscribe(translate => seen.push(translate('settings.title')));
  const done = i18n.locale.set('ja');
  expect(get(i18n.locale)).toBe('en');
  expect(document.documentElement.lang).toBe('en');
  expect(await done).toBe(true);
  expect(get(i18n.locale)).toBe('ja');
  expect(seen).toEqual(['Settings', '設定']);
  expect(document.documentElement.lang).toBe('ja');
  expect(setItem).toHaveBeenCalledWith('o3d_locale', 'ja');
  // Going back to a language that is in memory is immediate.
  void i18n.locale.set('en');
  expect(get(i18n.locale)).toBe('en');
  void i18n.locale.set('ja');
  expect(get(i18n.locale)).toBe('ja');
  stop();
});

it('fetches Lithuanian on first use, with its furniture names', async () => {
  const setItem = storage(null);
  expect(i18n.translate('lt', 'settings.title')).toBe('Settings');
  expect(await i18n.locale.set('lt')).toBe(true);
  expect(i18n.loadedLocales()).toEqual(['en', 'lt']);
  expect(get(i18n.locale)).toBe('lt');
  expect(document.documentElement.lang).toBe('lt');
  expect(setItem).toHaveBeenCalledWith('o3d_locale', 'lt');
  expect(i18n.translate('lt', 'settings.title')).toBe('Nustatymai');
  expect(i18n.furnitureNamesFor('lt').fridge).toBe('Šaldytuvas');
});

it('keeps the last of two quick choices', async () => {
  const setItem = storage(null);
  const first = i18n.locale.set('ko'), second = i18n.locale.set('zh');
  // Neither fetch failed; only the later choice is shown and saved.
  expect(await first).toBe(true);
  expect(await second).toBe(true);
  expect(setItem.mock.calls).toEqual([['o3d_locale', 'zh']]);
  expect(get(i18n.locale)).toBe('zh');
  expect(document.documentElement.lang).toBe('zh-Hans');
});

it.each([
  [['pt-PT', 'en'], 'pt', 'pt'], [['zh-TW'], 'zh', 'zh-Hans'], [['de-CH', 'fr'], 'de', 'de'],
  [['nl-NL', 'es-MX'], 'es', 'es'], [['sv'], 'en', 'en'], [['lt-LT', 'en-US'], 'lt', 'lt'], [['lt'], 'lt', 'lt'],
] as const)('starts in the best match for a browser set to %j without saving it', async (languages, expected, tag) => {
  const setItem = storage(null);
  vi.stubGlobal('navigator', { languages, language: languages[0] });
  expect(await i18n.initializeLocale()).toBe(true);
  expect(get(i18n.locale)).toBe(expected);
  expect(document.documentElement.lang).toBe(tag);
  expect(setItem).not.toHaveBeenCalled();
});

it('lets a saved choice win over the browser, and ignores a saved value it does not know', async () => {
  vi.stubGlobal('navigator', { languages: ['de-DE'], language: 'de-DE' });
  storage('en');
  await i18n.initializeLocale();
  expect(get(i18n.locale)).toBe('en');
  storage('fr');
  await i18n.initializeLocale();
  expect(get(i18n.locale)).toBe('fr');
  storage('pt-BR');
  await i18n.initializeLocale();
  expect(get(i18n.locale)).toBe('de');
});

it('uses navigator.language when the list is missing, and English without a navigator', async () => {
  storage(null);
  vi.stubGlobal('navigator', { language: 'ko-KR' });
  await i18n.initializeLocale();
  expect(get(i18n.locale)).toBe('ko');
  vi.stubGlobal('navigator', undefined);
  await i18n.initializeLocale();
  expect(get(i18n.locale)).toBe('en');
});

it('stays as it was when a language cannot be fetched, and can try again', async () => {
  const setItem = storage(null);
  vi.doMock('../src/lib/i18n/packs/de', () => { throw new Error('offline'); });
  expect(await i18n.locale.set('de')).toBe(false);
  expect(get(i18n.locale)).toBe('en');
  expect(document.documentElement.lang).toBe('en');
  expect(setItem).not.toHaveBeenCalled();
  expect(i18n.translate('de', 'settings.title')).toBe('Settings');
  vi.doUnmock('../src/lib/i18n/packs/de');
  expect(await i18n.locale.set('de')).toBe(true);
  expect(get(i18n.locale)).toBe('de');
});

it('tells page code when the starting language is on screen, without waiting for ever', async () => {
  storage('fr');
  let ready = false;
  void i18n.whenLocaleReady().then(() => { ready = true; });
  await Promise.resolve();
  expect(ready).toBe(false);
  await i18n.initializeLocale();
  await Promise.resolve();
  expect(ready).toBe(true);
  expect(get(i18n.locale)).toBe('fr');
  // A fresh module that never starts (the language cannot be reached) still lets the page go on.
  vi.resetModules();
  vi.useFakeTimers();
  const stuck = await import('../src/lib/i18n');
  let released = false;
  void stuck.whenLocaleReady(50).then(() => { released = true; });
  await vi.advanceTimersByTimeAsync(60);
  expect(released).toBe(true);
  vi.useRealTimers();
});
