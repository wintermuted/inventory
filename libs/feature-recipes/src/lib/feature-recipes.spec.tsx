import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DiscoverPage, RecipesPage } from './feature-recipes';

describe('DiscoverPage', () => {
  it('shows an empty state without recipes', () => {
    render(<DiscoverPage ingredients={[]} tools={[]} recipes={[]} />);
    expect(screen.getByText('No recipes are ready yet')).toBeTruthy();
  });
});

describe('RecipesPage', () => {
  it('shows the recipe list without the editor', () => {
    render(
      <MemoryRouter>
        <RecipesPage
          recipes={[]}
          ingredients={[]}
          tools={[]}
          onDelete={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText('Recipe title')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'New recipe' }).getAttribute('href')
    ).toBe('/recipes/new');
  });
});
