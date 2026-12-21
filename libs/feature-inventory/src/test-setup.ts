import { setupI18n } from '@inventory/i18n';
import { uiMessages } from '@inventory/ui';
import { inventoryMessages } from './lib/locales/en';

// Tests render the English messages, so they can find text as a reader sees it.
setupI18n({
  resources: {
    en: { translation: { ui: uiMessages, inventory: inventoryMessages } },
  },
});
