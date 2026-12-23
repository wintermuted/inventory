import {
  addPseudoLocales,
  installPseudoFormats,
  setupI18n,
} from '@inventory/i18n';
import { uiMessages } from '@inventory/ui';
import { recipesMessages } from './lib/locales/en';

// Tests render the English messages, so they can find text as a reader sees
// it. The pseudo-locales let a test switch language to check catalog text,
// and format dates and numbers as they do in the app.
installPseudoFormats();
setupI18n({
  resources: addPseudoLocales({
    en: { translation: { ui: uiMessages, recipes: recipesMessages } },
  }),
});
