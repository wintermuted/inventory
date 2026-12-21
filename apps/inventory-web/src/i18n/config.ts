import {
  addPseudoLocales,
  setupI18n,
  SOURCE_LANGUAGE,
  syncDocumentLanguage,
} from '@inventory/i18n';
import en from './locales/en';

/**
 * The catalogs for every language the app ships, keyed by BCP 47 language
 * tag. To add a language, add its catalog here.
 */
export const resources = {
  en: { translation: en },
};

/**
 * The app's i18next instance. Development, test and `--mode e2e` builds also
 * get the `en-XA` and `en-Arab` pseudo-locales, generated from English, which
 * `?lng=` selects; production builds leave them out.
 */
const i18n = setupI18n({
  resources:
    import.meta.env.MODE === 'production'
      ? resources
      : addPseudoLocales(resources, SOURCE_LANGUAGE),
});

syncDocumentLanguage(i18n);

/**
 * Sets the document title in the language the app shows.
 */
function syncDocumentTitle(): void {
  document.title = i18n.t('app.documentTitle');
}

syncDocumentTitle();
i18n.on('languageChanged', syncDocumentTitle);

export default i18n;
