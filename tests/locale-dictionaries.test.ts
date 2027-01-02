import { describe, expect, it } from 'vitest';
import { en } from '../src/lib/i18n/locales/en';
import { pt } from '../src/lib/i18n/locales/pt';
import { de } from '../src/lib/i18n/locales/de';
import { fr } from '../src/lib/i18n/locales/fr';
import { es } from '../src/lib/i18n/locales/es';
import { ja } from '../src/lib/i18n/locales/ja';
import { ko } from '../src/lib/i18n/locales/ko';
import { zh } from '../src/lib/i18n/locales/zh';
import { lt } from '../src/lib/i18n/locales/lt';
import { languages, locales } from '../src/lib/i18n';

const dictionaries: Record<string, Record<string, string>> = { pt, de, fr, es, ja, ko, zh, lt };
const keys = Object.keys(en) as (keyof typeof en)[];
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

it('has a dictionary for every language in the picker', () => {
  expect(Object.keys(dictionaries).sort()).toEqual(locales.filter(code => code !== 'en').sort());
  expect(languages.map(language => language.name)).toEqual(['English', 'Português', 'Deutsch', 'Français', 'Español', '日本語', '한국어', '简体中文', 'Lietuvių']);
});

describe.each(Object.entries(dictionaries))('%s dictionary', (code, dictionary) => {
  it('has the keys of English, in the same order', () => {
    expect(Object.keys(dictionary)).toEqual(keys);
  });
  it('keeps every placeholder and never leaves a string empty', () => {
    const problems: string[] = [];
    for (const key of keys) {
      const source = en[key], text = dictionary[key] ?? '';
      if (!text.trim() && source.trim()) problems.push(`empty: ${key}`);
      if (placeholders(text).join() !== placeholders(source).join()) problems.push(`placeholders: ${key}`);
      // Strings joined to a neighbour in the page keep the space the English has.
      if (source.startsWith(' ') !== text.startsWith(' ') || source.endsWith(' ') !== text.endsWith(' ')) problems.push(`edge space: ${key}`);
    }
    expect(problems, code).toEqual([]);
  });
});
