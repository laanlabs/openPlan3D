// The app fetches a language when it is first used. Unit tests call translate() directly,
// so every language is in memory before a test runs; tests/locale-loading.test.ts covers the fetch.
import { loadLocale, locales } from '$lib/i18n';

await Promise.all(locales.map(loadLocale));
