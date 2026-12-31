import { pseudoLocalize } from '@inventory/i18n';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import i18next from 'i18next';
import { MemoryRouter } from 'react-router-dom';
import { DocumentTitle } from './document-title';
import { uiMessages } from './locales/en';
import {
  AppShell,
  Breadcrumbs,
  ErrorState,
  LoadingState,
  NavigationPageIcon,
  PageHeader,
  PreviewImage,
} from './ui';

describe('shared primitive adapters', () => {
  it('keeps router links and the current breadcrumb label', () => {
    render(
      <MemoryRouter>
        <Breadcrumbs
          items={[
            { label: 'My Kitchen', to: '/kitchen' },
            { label: 'Ingredients', to: '/ingredients' },
            { label: 'Butter' },
          ]}
        />
      </MemoryRouter>
    );
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(
      within(trail)
        .getByRole('link', { name: 'Ingredients' })
        .getAttribute('href')
    ).toBe('/ingredients');
    expect(within(trail).getByText('Butter').getAttribute('aria-current')).toBe(
      'page'
    );
    expect(within(trail).queryByRole('link', { name: 'Butter' })).toBeNull();
  });

  it('retains the kitchen loading announcement and storage recovery copy', () => {
    const { rerender } = render(<LoadingState />);
    const loading = screen.getByRole('status');
    expect(loading.textContent).toBe('Opening your kitchen inventory...');
    expect(loading.querySelector('.lucide-chef-hat')).toBeTruthy();

    rerender(<ErrorState message="Storage is unavailable" />);
    expect(screen.queryByRole('status')).toBeNull();
    const error = screen.getByRole('alert');
    expect(
      within(error).getByRole('heading', { name: 'Inventory unavailable' })
    ).toBeTruthy();
    expect(error.textContent).toContain('Storage is unavailable');
    expect(error.textContent).toContain(
      'Your data has not been replaced. Reload to try opening it again.'
    );
  });

  it('keeps a failed preview failed until its source changes', () => {
    const { rerender } = render(
      <PreviewImage name="Butter" imageUrl="/broken.png" variant="detail" />
    );
    const image = screen.getByRole('img', { name: 'Butter preview' });
    expect(image.getAttribute('loading')).toBe('lazy');
    fireEvent.error(image);
    expect(
      screen.getByRole('img', { name: 'Butter image placeholder' }).textContent
    ).toBe('No preview image');

    rerender(
      <PreviewImage name="Butter" imageUrl="/broken.png" variant="detail" />
    );
    expect(screen.queryByRole('img', { name: 'Butter preview' })).toBeNull();
    rerender(
      <PreviewImage name="Butter" imageUrl="/updated.png" variant="detail" />
    );
    expect(
      screen.getByRole('img', { name: 'Butter preview' }).getAttribute('src')
    ).toBe('/updated.png');
    rerender(<PreviewImage name="Butter" imageUrl={null} />);
    expect(
      screen
        .getByRole('img', { name: 'Butter image placeholder' })
        .querySelector('.lucide-chef-hat')
        ?.getAttribute('width')
    ).toBe('32');
  });
});

describe('AppShell', () => {
  it('renders primary navigation', () => {
    render(
      <MemoryRouter>
        <AppShell
          theme="light"
          flavor="neutral"
          leftoverCount={3}
          readyRecipeCount={2}
          onToggleTheme={() => undefined}
          onFlavorChange={() => undefined}
        >
          Content
        </AppShell>
      </MemoryRouter>
    );

    const navigation = screen.getByLabelText('Primary navigation');
    expect(navigation.tagName).toBe('NAV');
    expect(within(navigation).getByText('Home')).toBeTruthy();
    expect(within(navigation).getByText('Discovery')).toBeTruthy();
    expect(within(navigation).getByText('Meal plan')).toBeTruthy();
    expect(within(navigation).getByText('My Kitchen')).toBeTruthy();
    const recipesMenuToggle = within(navigation).getByRole('button', {
      name: 'Toggle Recipes menu',
    });
    const recipesGroup = recipesMenuToggle.parentElement;
    if (!recipesGroup) {
      throw new Error('Expected the Recipes menu toggle to have a group');
    }
    fireEvent.mouseEnter(recipesGroup);
    expect(recipesMenuToggle.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(navigation)
        .getByRole('link', { name: 'My Recipes' })
        .getAttribute('href')
    ).toBe('/recipes/my-recipes');
    expect(
      within(navigation)
        .getByRole('link', { name: 'Cookbooks' })
        .getAttribute('href')
    ).toBe('/recipes/cookbooks');
    fireEvent.mouseLeave(recipesGroup);
    expect(recipesMenuToggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      within(navigation).queryByRole('link', { name: 'My Recipes' })
    ).toBeNull();
    const mealPlanMenuToggle = within(navigation).getByRole('button', {
      name: 'Toggle Meal plan menu',
    });
    expect(mealPlanMenuToggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(mealPlanMenuToggle);
    expect(mealPlanMenuToggle.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(navigation)
        .getByRole('link', { name: 'Shopping list' })
        .getAttribute('href')
    ).toBe('/meal-plan/shopping-list');
    const kitchenMenuToggle = within(navigation).getByRole('button', {
      name: 'Toggle My Kitchen menu',
    });
    fireEvent.click(kitchenMenuToggle);
    expect(mealPlanMenuToggle.getAttribute('aria-expanded')).toBe('false');
    expect(kitchenMenuToggle.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(navigation)
        .getByRole('link', { name: 'Ingredients' })
        .getAttribute('href')
    ).toBe('/ingredients');
    expect(within(navigation).getByLabelText('3 leftovers').textContent).toBe(
      '3'
    );
    expect(
      within(navigation).getByLabelText('2 ready recipes').textContent
    ).toBe('2');
    expect(
      Array.from(navigation.querySelectorAll('a'), (link) =>
        link.getAttribute('href')
      )
    ).toEqual([
      '/',
      '/discovery',
      '/recipes',
      '/meal-plan',
      '/kitchen',
      '/leftovers',
      '/ingredients',
      '/tools',
      '/cooking-tools',
      '/locations',
    ]);
    const settings = screen.getByRole('link', { name: 'Settings' });
    expect(settings.getAttribute('href')).toBe('/settings');
    expect(settings.textContent).toBe('');
    expect(settings.querySelector('.lucide-settings')).toBeTruthy();
    expect(navigation.contains(settings)).toBe(false);
    expect(
      screen.getByRole('link', { name: 'Inventory home' }).getAttribute('href')
    ).toBe('/');
    expect(
      screen.getByRole('link', { name: 'Install app' }).getAttribute('href')
    ).toBe('/download');
    expect(screen.getByRole('search', { name: 'Global search' })).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Search inventory' })
        .getAttribute('href')
    ).toBe('/search');
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    const switcher = screen
      .getByRole('contentinfo')
      .querySelector('wm-app-switcher');
    expect(switcher?.getAttribute('label')).toBe('Apps');
    expect(switcher?.hasAttribute('built-in-only')).toBe(false);
    expect(
      screen.getByRole('button', { name: 'Use Dark theme' }).closest('footer')
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Theme flavor' })).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Neutral' })
        .getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('submits a global search from the desktop top bar', () => {
    render(
      <MemoryRouter>
        <AppShell
          theme="light"
          flavor="neutral"
          leftoverCount={0}
          readyRecipeCount={0}
          onToggleTheme={() => undefined}
          onFlavorChange={() => undefined}
        >
          Content
        </AppShell>
      </MemoryRouter>
    );

    const searchInput = screen.getByRole('combobox', {
      name: 'Global search',
    });
    fireEvent.change(searchInput, {
      target: { value: 'fried eggs' },
    });
    fireEvent.submit(screen.getByRole('search', { name: 'Global search' }));

    expect(searchInput.getAttribute('value')).toBe('fried eggs');
  });

  it('toggles the hamburger menu and lists every destination', () => {
    render(
      <MemoryRouter>
        <AppShell
          theme="light"
          flavor="neutral"
          leftoverCount={0}
          readyRecipeCount={0}
          onToggleTheme={() => undefined}
          onFlavorChange={() => undefined}
        >
          Content
        </AppShell>
      </MemoryRouter>
    );

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Menu')).toBeNull();

    fireEvent.click(toggle);

    const menu = screen.getByLabelText('Menu');
    expect(
      Array.from(menu.querySelectorAll('a'), (link) =>
        link.getAttribute('href')
      )
    ).toEqual([
      '/',
      '/discovery',
      '/recipes',
      '/recipes/my-recipes',
      '/recipes/cookbooks',
      '/cooking-actions',
      '/meal-plan',
      '/meal-plan/shopping-list',
      '/kitchen',
      '/leftovers',
      '/ingredients',
      '/tools',
      '/cooking-tools',
      '/locations',
      '/settings',
    ]);
    expect(toggle.getAttribute('aria-controls')).toBe(menu.getAttribute('id'));

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.queryByLabelText('Menu')).toBeNull();
    expect(document.activeElement).toBe(toggle);

    fireEvent.click(toggle);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByLabelText('Menu')).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Open menu' })
    );
  });

  describe('PageHeader', () => {
    it('reuses the matching primary navigation icon', () => {
      render(
        <MemoryRouter>
          <AppShell
            theme="light"
            flavor="neutral"
            leftoverCount={0}
            readyRecipeCount={0}
            onToggleTheme={() => undefined}
            onFlavorChange={() => undefined}
          >
            <PageHeader
              title="Ingredients"
              description="Kitchen ingredients"
              navigationPath="/ingredients"
            />
          </AppShell>
        </MemoryRouter>
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Toggle My Kitchen menu' })
      );
      const navigationIcon = screen
        .getByRole('link', { name: 'Ingredients' })
        .querySelector('svg');
      const titleIcon = screen
        .getByRole('heading', { name: 'Ingredients' })
        .parentElement?.querySelector('svg');

      expect(navigationIcon?.getAttribute('class')).toContain(
        'lucide-cooking-pot'
      );
      expect(titleIcon?.getAttribute('class')).toContain('lucide-cooking-pot');
    });

    it('renders user data in the title, eyebrow and breadcrumbs untranslated', () => {
      render(
        <MemoryRouter>
          <PageHeader
            eyebrow={<span translate="no">{'Pantry'}</span>}
            title={<span translate="no">{'Butter'}</span>}
            documentTitle="Butter"
          />
          <Breadcrumbs
            items={[
              {
                label: <span translate="no">{'Pantry'}</span>,
                to: '/locations/location-pantry',
              },
              { label: <span translate="no">{'Butter'}</span> },
            ]}
          />
        </MemoryRouter>
      );

      expect(
        screen
          .getByRole('heading', { name: 'Butter' })
          .querySelector('[translate="no"]')?.textContent
      ).toBe('Butter');
      const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
      expect(
        within(trail)
          .getByRole('link', { name: 'Pantry' })
          .querySelector('[translate="no"]')
      ).toBeTruthy();
      expect(
        within(trail).getByText('Butter').closest('[aria-current="page"]')
      ).toBeTruthy();
    });

    describe('browser tab title', () => {
      afterEach(async () => {
        await act(() => i18next.changeLanguage('en'));
      });

      it('names the page, then the app', () => {
        render(<PageHeader title="Ingredients" />);

        expect(document.title).toBe('Ingredients | Inventory');
      });

      // The browser draws the title as plain text, so an item's name and its
      // section, which can be a name too, are isolated (U+2068 and U+2069).
      // Otherwise a right-to-left title reorders a name such as `#2 Pantry`.
      it('names an item, its section and the app, from plain text', () => {
        const { rerender } = render(
          <PageHeader
            title={<span translate="no">{'#2 Pantry'}</span>}
            documentTitle="#2 Pantry"
            documentSection="Locations"
          />
        );
        expect(document.title).toBe(
          '\u2068#2 Pantry\u2069 | \u2068Locations\u2069 | Inventory'
        );

        rerender(<DocumentTitle page="Weeknights" section="Rice (brown)" />);
        expect(document.title).toBe(
          '\u2068Weeknights\u2069 | \u2068Rice (brown)\u2069 | Inventory'
        );

        rerender(<DocumentTitle page="Ingredient not found" />);
        expect(document.title).toBe('Ingredient not found | Inventory');
      });

      it.each(['en-XA', 'en-Arab'] as const)(
        'follows language changes, keeping the name isolated, in %s',
        async (language) => {
          render(
            <PageHeader
              title={<span translate="no">{'Butter'}</span>}
              documentTitle="Butter"
              documentSection="Ingredients"
            />
          );

          await act(() => i18next.changeLanguage(language));

          expect(document.title).toBe(
            pseudoLocalize(uiMessages.documentTitle.item, language)
              .replace('{{item}}', '\u2068Butter\u2069')
              .replace('{{section}}', '\u2068Ingredients\u2069')
              .replace(
                '{{app}}',
                pseudoLocalize(uiMessages.shell.brand, language)
              )
          );
        }
      );
    });
  });
});

describe('NavigationPageIcon', () => {
  it('shows the icon of a top-level page and of a menu sub-page', () => {
    const { container } = render(
      <>
        <NavigationPageIcon path="/kitchen" />
        <NavigationPageIcon path="/leftovers" size={20} />
        <NavigationPageIcon path="/meal-plan/shopping-list" />
      </>
    );

    expect(
      Array.from(container.querySelectorAll('svg'), (icon) => [
        icon.getAttribute('class'),
        icon.getAttribute('width'),
        icon.getAttribute('aria-hidden'),
      ])
    ).toEqual([
      [expect.stringContaining('lucide-house'), '28', 'true'],
      [expect.stringContaining('lucide-snowflake'), '20', 'true'],
      [expect.stringContaining('lucide-shopping-cart'), '28', 'true'],
    ]);
  });
});
