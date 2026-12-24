import {
  addPseudoLocales,
  installPseudoFormats,
  setupI18n,
} from '@inventory/i18n';
import { vi } from 'vitest';
import { uiMessages } from './lib/locales/en';

// jsdom has no layout, so it has no ResizeObserver. The app shell measures its
// footer with one.
globalThis.ResizeObserver ??= class {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
};

// Tests render the English messages, so they can find text as a reader sees
// it. The pseudo-locales let a test switch language to check catalog text,
// and format dates and numbers as they do in the app.
installPseudoFormats();
setupI18n({
  resources: addPseudoLocales({ en: { translation: { ui: uiMessages } } }),
});
