import { derived, writable } from 'svelte/store';
import { en } from './locales/en';
import { isLocale, languageTag, matchLocale, type Locale } from './languages';
import { isEmbedded } from '$lib/embed/session';

export { languages, languageTag, locales, matchLocale, sentenceGap, type Locale } from './languages';
export type TranslationKey = keyof typeof en;
/** What one language needs: interface text and catalog names. English names come from the catalog itself. */
export interface LanguagePack {
  dictionary: Record<TranslationKey, string>;
  furnitureNames: Readonly<Record<string, string>>;
}

// English ships with the app; each other language is a chunk of its own, fetched when first used.
const loaders: Record<Exclude<Locale, 'en'>, () => Promise<LanguagePack>> = {
  pt: () => import('./packs/pt'),
  de: () => import('./packs/de'),
  fr: () => import('./packs/fr'),
  es: () => import('./packs/es'),
  ja: () => import('./packs/ja'),
  ko: () => import('./packs/ko'),
  zh: () => import('./packs/zh'),
  lt: () => import('./packs/lt'),
};
const packs: Partial<Record<Locale, LanguagePack>> = { en: { dictionary: en, furnitureNames: {} } };
const pending: Partial<Record<Locale, Promise<void>>> = {};
const preference = writable<Locale>('en');

/** Fetch a language once. A failed fetch (offline, or a build replaced on the server) can be retried. */
export function loadLocale(language: Locale): Promise<void> {
  if (!isLocale(language) || language === 'en' || packs[language]) return Promise.resolve();
  return pending[language] ??= loaders[language]().then(
    pack => { packs[language] = { dictionary: pack.dictionary, furnitureNames: pack.furnitureNames }; },
    error => { delete pending[language]; throw error; },
  );
}

/** Languages whose text is in memory. Text shown earlier in this session is in one of them. */
export const loadedLocales = (): Locale[] => Object.keys(packs) as Locale[];

/** Translated catalog names, or none while the language is not loaded (callers fall back to English). */
export const furnitureNamesFor = (language: Locale): Readonly<Record<string, string>> => packs[language]?.furnitureNames ?? {};

/** Synchronous for callers outside components: a language that is not loaded yet reads as English. */
export function translate(language: Locale, key: TranslationKey, variables: Record<string, string | number> = {}): string {
  // Single-pass substitution preserves literal braces in user-provided values.
  return (packs[language]?.dictionary[key] ?? en[key]).replace(/\{(\w+)\}/g, (token, name) =>
    Object.hasOwn(variables, name) ? String(variables[name]) : token);
}

let request = 0;
function show(language: Locale, remember: boolean) {
  preference.set(language);
  if (typeof document !== 'undefined') document.documentElement.lang = languageTag(language);
  // An embedded editor's language lasts for the visit (docs/embedding-v1.md).
  if (remember && !isEmbedded()) try { localStorage.setItem('o3d_locale', language); } catch { /* In-memory choice still works. */ }
}
/** The store changes only once the text is in, so `$locale` and `$t` never name a language that reads as English. */
function change(language: Locale, remember: boolean): Promise<boolean> {
  const ticket = ++request;
  if (packs[language]) { show(language, remember); return Promise.resolve(true); }
  return loadLocale(language).then(() => {
    if (ticket === request) show(language, remember); // Otherwise a later choice won.
    return true;
  }, () => false);
}

export const locale = {
  subscribe: preference.subscribe,
  /** Resolves false only when the language could not be fetched; the interface then stays as it was. */
  set(value: Locale): Promise<boolean> {
    return isLocale(value) ? change(value, true) : Promise.resolve(false);
  },
};

/** A saved choice always wins; otherwise the best match among the browser's languages, else English. */
function startingLocale(): Locale {
  let saved: unknown;
  try { saved = localStorage.getItem('o3d_locale'); } catch { /* Storage can be disabled. */ }
  if (isLocale(saved)) return saved;
  if (typeof navigator === 'undefined') return 'en';
  return matchLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

// Start the fetch while the page hydrates; nothing is shown until initializeLocale runs.
if (typeof window !== 'undefined') void loadLocale(startingLocale()).catch(() => { /* initializeLocale retries. */ });

let started: () => void;
const starting = new Promise<void>(resolve => { started = resolve; });
/**
 * Resolves once the starting language is on screen. Code that writes interface text into a new
 * project at page load (a default floor name) waits for it, but never longer than `limit`:
 * on a connection that slow the plan opens with English defaults.
 */
export const whenLocaleReady = (limit = 4000): Promise<void> =>
  Promise.race([starting, new Promise<void>(resolve => setTimeout(resolve, limit))]);

/** Run after hydration; SSR and the first client render always agree on English. Resolves false if the language could not be fetched. */
export function initializeLocale(): Promise<boolean> {
  // A detected language is not saved: it follows the browser until the user chooses one in Settings.
  return change(startingLocale(), false).finally(() => started());
}

/** Svelte's $t subscription updates labels without remounting dialogs or inputs. */
export const t = derived(preference, (language) =>
  (key: TranslationKey, variables?: Record<string, string | number>) => translate(language, key, variables));
