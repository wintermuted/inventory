import 'i18next';
import type { uiMessages } from './lib/locales/en';

// Types this library's t() keys against its English messages, so a key that's
// missing from them fails typecheck. The app declares the full catalog.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: { ui: typeof uiMessages } };
  }
}
