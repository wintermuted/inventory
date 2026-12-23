import {
  addPseudoLocales,
  installPseudoFormats,
  setupI18n,
  SOURCE_LANGUAGE,
  syncDocumentLanguage,
} from '@inventory/i18n';
import en from './locales/en';
import {
  manifestFileName,
  pageMetadata,
  showPageMetadata,
} from './page-metadata';

/**
 * The catalogs for every language the app ships, keyed by BCP 47 language
 * tag. To add a language, add its catalog here.
 */
export const resources = {
  en: { translation: en },
};

const pseudo = import.meta.env.MODE !== 'production';

// The pseudo-locales format dates and numbers unlike en-US, so the page check
// can tell a value formatted for the active locale from a hard-coded one.
if (pseudo) installPseudoFormats();

/**
 * The app's i18next instance. Development, test and `--mode e2e` builds also
 * get the `en-XA` and `en-Arab` pseudo-locales, generated from English, which
 * `?lng=` selects; production builds leave them out.
 */
const i18n = setupI18n({
  resources: pseudo ? addPseudoLocales(resources, SOURCE_LANGUAGE) : resources,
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

/**
 * Shows the page's description, link-preview text and installed-app manifest
 * in the language the app shows, so a browser that installs the app or shares
 * the page uses that language. The build writes the source language's into
 * `index.html`, and a manifest for each other language it loads.
 */
function syncPageMetadata(): void {
  const language = i18n.resolvedLanguage ?? i18n.language;
  showPageMetadata(
    document,
    pageMetadata((key) => i18n.t(key)),
    language === SOURCE_LANGUAGE ? undefined : manifestFileName(language)
  );
}

syncPageMetadata();
i18n.on('languageChanged', syncPageMetadata);

export default i18n;
