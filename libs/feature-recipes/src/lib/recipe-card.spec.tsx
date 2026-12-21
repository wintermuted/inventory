import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { RecipeCard, type RecipeCardProps } from './recipe-card';
import { TagLinks } from './tag-links';

const recipe: RecipeCardProps['recipe'] = {
  id: 'recipe-chickpea-salad',
  title: 'Chickpea salad',
  imageUrl: null,
  category: 'Lunch',
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 5,
};

describe('RecipeCard', () => {
  it('keeps catalog metadata, tag navigation, and action callbacks', () => {
    const onEdit = vi.fn();
    render(
      <MemoryRouter>
        <RecipeCard
          recipe={recipe}
          metadataSuffix=" · $4.00 estimated"
          actions={<button onClick={onEdit}>Edit recipe</button>}
        >
          <TagLinks tags={['Weeknight meals']} />
        </RecipeCard>
      </MemoryRouter>
    );
    const heading = screen.getByRole('heading', {
      level: 3,
      name: recipe.title,
    });
    expect(heading.parentElement?.parentElement?.tagName).toBe('ARTICLE');
    expect(
      screen.getByRole('link', { name: recipe.title }).getAttribute('href')
    ).toBe('/recipes/recipe-chickpea-salad');
    expect(
      screen.getByText(/Serves 2.*15 min total.*\$4.00 estimated/)
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Weeknight meals' }).getAttribute('href')
    ).toBe('/tags/weeknight%20meals');
    fireEvent.click(screen.getByRole('button', { name: 'Edit recipe' }));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('keeps discovery content in one link and the add action outside it', () => {
    render(
      <MemoryRouter>
        <RecipeCard
          recipe={recipe}
          variant="discovery"
          actions={<button disabled>Adding...</button>}
        />
      </MemoryRouter>
    );
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(
      links[0].contains(screen.getByRole('heading', { name: recipe.title }))
    ).toBe(true);
    const action = screen.getByRole('button', { name: 'Adding...' });
    expect(links[0].contains(action)).toBe(false);
    expect(action.hasAttribute('disabled')).toBe(true);
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'P' && element.textContent === 'Lunch · 15 min'
      )
    ).toBeTruthy();
  });

  it('preserves flat book markup, chapter headings, and book context links', () => {
    render(
      <MemoryRouter>
        <RecipeCard
          recipe={recipe}
          variant="book"
          headingLevel={2}
          to="/recipes/recipe-chickpea-salad?book=book-weeknight"
        >
          <span>Page 24</span>
        </RecipeCard>
      </MemoryRouter>
    );
    const heading = screen.getByRole('heading', {
      level: 2,
      name: recipe.title,
    });
    expect(heading.parentElement?.tagName).toBe('ARTICLE');
    expect(screen.getByText('Page 24').parentElement).toBe(
      heading.parentElement
    );
    expect(
      screen.getByRole('link', { name: recipe.title }).getAttribute('href')
    ).toBe('/recipes/recipe-chickpea-salad?book=book-weeknight');
  });
});
