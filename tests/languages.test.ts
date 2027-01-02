import { expect, it } from 'vitest';
import { isLocale, languageTag, languages, locales, matchLocale, type Locale } from '../src/lib/i18n/languages';

it('gives every language one valid BCP 47 tag, with the script or region the text is written for', () => {
  expect(locales).toEqual(['en', 'pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh', 'lt']);
  expect(Object.fromEntries(locales.map(code => [code, languageTag(code)]))).toEqual({
    en: 'en', pt: 'pt', de: 'de', fr: 'fr', es: 'es', ja: 'ja', ko: 'ko', zh: 'zh-Hans', lt: 'lt',
  });
  for (const { code, tag } of languages) {
    expect(Intl.getCanonicalLocales(tag)).toEqual([tag]);
    expect(new Intl.Locale(tag).language).toBe(code);
    // The same tag formats dates and numbers.
    expect(Intl.DateTimeFormat.supportedLocalesOf(tag)).toEqual([tag]);
  }
  expect(languageTag('tlh' as Locale)).toBe('en');
});

it('formats a date the way each language writes it', () => {
  const date = new Date(2026, 10, 29);
  const long = (code: Locale) => date.toLocaleDateString(languageTag(code), { year: 'numeric', month: 'long', day: 'numeric' });
  expect(long('en')).toBe('November 29, 2026');
  expect(long('pt')).toBe('29 de novembro de 2026');
  expect(long('de')).toBe('29. November 2026');
  expect(long('fr')).toBe('29 novembre 2026');
  expect(long('es')).toBe('29 de noviembre de 2026');
  expect(long('ja')).toBe('2026年11月29日');
  expect(long('ko')).toBe('2026년 11월 29일');
  expect(long('zh')).toBe('2026年11月29日');
  expect(long('lt')).toBe('2026 m. lapkričio 29 d.');
});

it.each([
  [['pt-PT', 'en'], 'pt'], [['pt-BR'], 'pt'], [['zh-TW', 'en-US'], 'zh'], [['zh-Hans-CN'], 'zh'], [['zh'], 'zh'],
  [['de-AT', 'de', 'en'], 'de'], [['fr-CA'], 'fr'], [['es-419', 'es'], 'es'], [['ja-JP'], 'ja'], [['ko-KR'], 'ko'],
  [['en-GB', 'de'], 'en'], [['nl', 'de', 'en'], 'de'], [['it-IT', 'sv'], 'en'], [['DE-de'], 'de'], [['pt_BR'], 'pt'],
  [[], 'en'], [undefined, 'en'], [[null, 7, '', 'ko'], 'ko'], [['english'], 'en'], [['zhx', 'en'], 'en'],
  [['lt'], 'lt'], [['lt-LT', 'en'], 'lt'], [['LT_lt'], 'lt'], [['lv-LV', 'lt-LT', 'en'], 'lt'], [['en-US', 'lt'], 'en'], [['ltg', 'lt-LT'], 'lt'], [['lit'], 'en'],
] as [unknown[] | undefined, Locale][])('matches browser languages %j to %s', (preferred, expected) => {
  expect(matchLocale(preferred)).toBe(expected);
});

it('recognises only the nine codes', () => {
  expect(locales.every(isLocale)).toBe(true);
  for (const value of ['pt-BR', 'lt-LT', 'LT', 'EN', '', null, undefined, 'constructor', 'toString']) expect(isLocale(value)).toBe(false);
});
