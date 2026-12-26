import {
  addPseudoLocales,
  setupI18n,
  SOURCE_LANGUAGE,
  syncDocumentLanguage,
} from '@inventory/i18n';
import { appMessages } from './i18n/locales/app';

// The page needs only the app's own messages. The full catalog would also
// load the UI libraries that own the rest of it.
const resources = { en: { translation: { app: appMessages } } };

// Picks the language the way the app does, from ?lng=, the reader's saved
// choice or the browser, with the same pseudo-locales outside production.
const i18n = setupI18n({
  resources:
    import.meta.env.MODE === 'production'
      ? resources
      : addPseudoLocales(resources, SOURCE_LANGUAGE),
});

syncDocumentLanguage(i18n);

/**
 * Shows the page's title, description and link back to the app in the
 * language the page shows. The statement itself stays in English, marked
 * `lang="en"` in the page.
 */
function showPageText(): void {
  document.title = i18n.t('app.statement.documentTitle');
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute('content', i18n.t('app.statement.description'));
  const back = document.getElementById('statement-back');
  if (back) back.textContent = i18n.t('app.statement.backLink');
}

showPageText();
i18n.on('languageChanged', showPageText);
