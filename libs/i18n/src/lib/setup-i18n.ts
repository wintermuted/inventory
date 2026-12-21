import i18next, { type i18n, type Resource } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { LANGUAGE_STORAGE_KEY } from './language-choice';

/** The language the app is written in. Text missing from another catalog falls back to it. */
export const SOURCE_LANGUAGE = 'en';

/** What {@link setupI18n} needs to start translating. */
export interface I18nSetup {
  /**
   * The catalogs by language code, then namespace. The language codes become
   * the languages the app supports, and the {@link SOURCE_LANGUAGE} catalog is
   * required.
   */
  resources: Resource;
}

/**
 * Starts i18next with the shared wintermuted settings and returns it.
 *
 * Picks the language from the `?lng=` query parameter, then the language the
 * reader picked, then the browser's languages, and falls back to
 * {@link SOURCE_LANGUAGE}. Nothing it detects is saved; only
 * {@link chooseLanguage} saves a language. The catalogs load synchronously, so
 * text is ready on the first render.
 *
 * @param setup - The catalogs to load.
 * @param instance - The i18next instance to start. Defaults to the global one
 * that `useTranslation` reads.
 * @returns The started instance.
 */
export function setupI18n(setup: I18nSetup, instance: i18n = i18next): i18n {
  const { resources } = setup;
  void instance
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      supportedLngs: Object.keys(resources),
      fallbackLng: SOURCE_LANGUAGE,
      // React already escapes the text it renders.
      interpolation: { escapeValue: false },
      detection: {
        order: ['querystring', 'localStorage', 'navigator'],
        lookupQuerystring: 'lng',
        lookupLocalStorage: LANGUAGE_STORAGE_KEY,
        // Only chooseLanguage saves a language, so a ?lng= link never
        // overrides the reader's browser language on later visits.
        caches: [],
      },
      initAsync: false,
    });
  return instance;
}
