import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './ui';

describe('AppShell', () => {
  it('renders primary navigation', () => {
    render(
      <MemoryRouter>
        <AppShell theme="light" onToggleTheme={() => undefined}>
          Content
        </AppShell>
      </MemoryRouter>
    );

    expect(screen.getByText('Discover')).toBeTruthy();
    expect(screen.getByText('Ingredients')).toBeTruthy();
  });
});
