import type { Preview } from '@storybook/react-vite';
import { useEffect, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
// The theme styles load before the libraries' CSS modules, which override them.
import './preview.css';
import { setupI18n, syncDocumentLanguage } from '@inventory/i18n';
import { inventoryMessages } from '@inventory/feature-inventory';
import { recipesMessages } from '@inventory/feature-recipes';
import { uiMessages } from '@inventory/ui';

syncDocumentLanguage(
  setupI18n({
    resources: {
      en: {
        translation: {
          ui: uiMessages,
          inventory: inventoryMessages,
          recipes: recipesMessages,
        },
      },
    },
  })
);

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
  },
  globalTypes: {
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
    (Story, context) => (
      <ProductTheme
        theme={context.globals.theme}
        flavor={context.globals.flavor}
      >
        <MemoryRouter initialEntries={[context.parameters.route ?? '/']}>
          <Story />
        </MemoryRouter>
      </ProductTheme>
    ),
  ],
};

export default preview;
