import type { Preview } from '@storybook/react-vite';
import { useEffect, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
// The theme styles load before the libraries' CSS modules, which override them.
import './preview.css';
import {
  addPseudoLocales,
  installPseudoFormats,
  setupI18n,
  SOURCE_LANGUAGE,
  syncDocumentLanguage,
} from '@inventory/i18n';
import { inventoryMessages } from '@inventory/feature-inventory';
import { recipesMessages } from '@inventory/feature-recipes';
import { uiMessages } from '@inventory/ui';
import { localizeArgs } from '../src/story-text';

// The catalog also has the en-XA and en-Arab pseudo-locales, so stories can be
// checked for unlocalized text, wrong direction, overflow and dates or numbers
// formatted for en-US. `?lng=` on the preview iframe picks the starting
// locale, as in the app.
installPseudoFormats();
const i18n = setupI18n({
  resources: addPseudoLocales(
    {
      en: {
        translation: {
          ui: uiMessages,
          inventory: inventoryMessages,
          recipes: recipesMessages,
        },
      },
    },
    SOURCE_LANGUAGE
  ),
});
syncDocumentLanguage(i18n);

function ProductTheme({
  theme,
  flavor,
  children,
}: {
  theme: string;
  flavor: string;
  children: ReactNode;
}) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.flavor = flavor;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.flavor;
    };
  }, [theme, flavor]);

  return children;
}

const preview: Preview = {
  tags: ['autodocs'],
  initialGlobals: {
    theme: 'light',
    flavor: 'neutral',
    locale: i18n.resolvedLanguage ?? SOURCE_LANGUAGE,
  },
  globalTypes: {
    locale: {
      description: 'Language, including the pseudo-locales',
      toolbar: {
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'en-XA', title: 'Pseudo (en-XA)' },
          { value: 'en-Arab', title: 'Pseudo right to left (en-Arab)' },
        ],
        dynamicTitle: true,
      },
    },
    theme: {
      description: 'Product color scheme',
      toolbar: {
        icon: 'circlehollow',
        items: ['light', 'dark'],
        dynamicTitle: true,
      },
    },
    flavor: {
      description: 'Product theme flavor',
      toolbar: {
        icon: 'paintbrush',
        items: ['neutral', 'herb', 'citrus', 'tomato', 'oat'],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: 'padded',
    a11y: {
      // Fail the Storybook tests on any axe violation. See
      // tests/accessibility.spec.ts.
      test: 'error',
    },
    docs: {
      story: { inline: false },
    },
    controls: { expanded: true },
    options: {
      storySort: {
        order: ['Product', 'Components', 'Patterns'],
      },
    },
  },
  decorators: [
    (Story, context) => {
      const locale = context.globals.locale ?? SOURCE_LANGUAGE;
      if (i18n.language !== locale) {
        // The catalogs are loaded, so the language changes synchronously.
        void i18n.changeLanguage(locale);
      }
      return (
        <ProductTheme
          theme={context.globals.theme}
          flavor={context.globals.flavor}
        >
          <MemoryRouter initialEntries={[context.parameters.route ?? '/']}>
            <Story args={localizeArgs(context.args, locale)} />
          </MemoryRouter>
        </ProductTheme>
      );
    },
  ],
};

export default preview;
