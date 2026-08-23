import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './ui';

describe('AppShell', () => {
  it('renders primary navigation', () => {
    render(
      <MemoryRouter>
        <AppShell
          theme="light"
          flavor="neutral"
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
    expect(screen.getByLabelText('Primary navigation').tagName).toBe('NAV');
    expect(screen.getByRole('link', { name: 'Inventory home' })).toBeTruthy();
    expect(screen.getByRole('contentinfo')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Use dark theme' }).closest('footer')
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Theme flavor' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Neutral' }).getAttribute('aria-pressed')).toBe(
      'true'
    );
  });
});
