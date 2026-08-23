import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DiscoverPage, RecipesPage } from './feature-recipes';
import { MealPlanPage } from './meal-plan';

describe('DiscoverPage', () => {
  it('shows an empty state without recipes', () => {
    render(<DiscoverPage ingredients={[]} leftovers={[]} tools={[]} recipes={[]} />);
    expect(screen.getByText('No recipes are ready yet')).toBeTruthy();
    expect(screen.getByText('No leftovers stored')).toBeTruthy();
  });

  it('links stored leftovers to their detail pages', () => {
    render(
      <MemoryRouter>
        <DiscoverPage
          ingredients={[]}
          leftovers={[
            {
              id: 'leftover-rice',
              name: 'Garlic rice',
              storage: 'fridge',
              imageUrl: null,
              quantity: 2,
              unit: 'servings',
              containerToolId: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          tools={[]}
          recipes={[]}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('link', { name: 'Garlic rice' }).getAttribute('href')
    ).toBe('/leftovers/leftover-rice');
    expect(screen.getByText('2 servings in the fridge')).toBeTruthy();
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

  describe('MealPlanPage', () => {
    it('renders seven days and derives a shopping list for the visible week', () => {
      const today = new Date();
      const monday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (today.getDay() === 0 ? 6 : today.getDay() - 1)
      );
      const date = `${monday.getFullYear()}-${String(
        monday.getMonth() + 1
      ).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;

      render(
        <MemoryRouter>
          <MealPlanPage
            entries={[
              {
                id: 'meal-1',
                date,
                itemType: 'recipe',
                itemId: 'recipe-1',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            ingredients={[
              {
                id: 'flour',
                name: 'Flour',
                normalizedName: 'flour',
                category: 'Baking',
                location: 'Pantry',
                imageUrl: null,
                tags: [],
                measurementSystem: 'imperial',
                quantityUnit: 'cup',
                quantity: 0,
                remainingQuantity: 0,
                notes: '',
                present: false,
                source: 'custom',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            leftovers={[]}
            recipes={[
              {
                id: 'recipe-1',
                title: 'Bread',
                category: 'Baking',
                description: '',
                imageUrl: null,
                instructions: ['Bake'],
                servings: 4,
                cookTimeMinutes: 30,
                requiredIngredientIds: ['flour'],
                optionalIngredientIds: [],
                ingredientQuantities: [
                  { ingredientId: 'flour', quantity: 2, unit: 'cups' },
                ],
                requiredToolIds: [],
                tags: [],
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ]}
            onAdd={async () => undefined}
            onDelete={async () => undefined}
          />
        </MemoryRouter>
      );

      expect(
        screen
          .getByRole('region', { name: 'Seven day meal calendar' })
          .querySelectorAll('article')
      ).toHaveLength(7);
      expect(screen.getByRole('link', { name: 'Bread' }).getAttribute('href')).toBe(
        '/recipes/recipe-1'
      );
      expect(screen.getByText('Flour')).toBeTruthy();
      expect(screen.getByText('2 cups')).toBeTruthy();
    });
  });
});
