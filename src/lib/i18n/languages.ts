/** Interface languages, in the order the picker lists them. Each is named in its own language. */
export const languages = [
  { code: 'en', tag: 'en', name: 'English' },
  { code: 'pt', tag: 'pt', name: 'Português' },
  { code: 'de', tag: 'de', name: 'Deutsch' },
  { code: 'fr', tag: 'fr', name: 'Français' },
  { code: 'es', tag: 'es', name: 'Español' },
  { code: 'ja', tag: 'ja', name: '日本語' },
  { code: 'ko', tag: 'ko', name: '한국어' },
  { code: 'zh', tag: 'zh-Hans', name: '简体中文' },
  { code: 'lt', tag: 'lt', name: 'Lietuvių' },
] as const;

export type Locale = (typeof languages)[number]['code'];
export const locales: readonly Locale[] = languages.map(language => language.code);
export const isLocale = (value: unknown): value is Locale => locales.includes(value as Locale);

const tags = Object.fromEntries(languages.map(language => [language.code, language.tag])) as Record<Locale, string>;

/**
 * The BCP 47 tag for `<html lang>` and for date and number formatting. A bare `zh` lets browsers
 * pick Japanese or Traditional glyph shapes for shared characters, so Chinese names its script.
 * Portuguese stays `pt` as it shipped (the text is Brazilian; dates format the same either way).
 */
export const languageTag = (language: Locale): string => tags[language] ?? 'en';

/** First interface language among the browser's preferences (any `pt-*` is pt, any `zh-*` is zh). */
export function matchLocale(preferred: readonly unknown[] | undefined | null): Locale {
  for (const tag of preferred ?? []) {
    const primary = typeof tag === 'string' ? tag.trim().toLowerCase().split(/[-_]/)[0] : '';
    if (isLocale(primary)) return primary;
  }
  return 'en';
}

/** What joins two sentences, or a label ending in a colon and its text: nothing in Japanese and Chinese, whose punctuation carries its own space. */
export const sentenceGap = (language: Locale): string => language === 'ja' || language === 'zh' ? '' : ' ';
