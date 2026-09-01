import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell, PageHeader } from './ui';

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

    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.getByText('Ingredients')).toBeTruthy();
    expect(screen.getByText('Meal plan')).toBeTruthy();
    expect(screen.getByLabelText('3 leftovers').textContent).toBe('3');
    expect(screen.getByLabelText('2 ready recipes').textContent).toBe('2');
    const navigation = screen.getByLabelText('Primary navigation');
    expect(navigation.tagName).toBe('NAV');
    expect(
      Array.from(navigation.querySelectorAll('a'), (link) =>
        link.getAttribute('href')
      )
    ).toEqual([
      '/',
      '/leftovers',
      '/recipes',
      '/meal-plan',
      '/ingredients',
      '/tools',
      '/locations',
      '/settings',
    ]);
    expect(screen.getByRole('link', { name: 'Inventory home' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Install app' }).getAttribute('href')
    ).toBe('/download');
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Use dark theme' }).closest('footer')
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Theme flavor' })).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Neutral' })
        .getAttribute('aria-pressed')
    ).toBe('true');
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
  });
});
