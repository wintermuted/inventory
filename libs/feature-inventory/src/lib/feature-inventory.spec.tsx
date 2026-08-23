import { Ingredient } from '@inventory/domain';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IngredientInventory } from './feature-inventory';

describe('IngredientInventory', () => {
  it('renders inventory items', () => {
    render(
      <MemoryRouter>
        <IngredientInventory
          locations={[
            {
              id: 'location-pantry',
              name: 'Pantry',
              normalizedName: 'pantry',
              room: 'Kitchen',
              source: 'starter',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          ingredients={[
            {
              id: 'ingredient-1',
              name: 'Flour',
              normalizedName: 'flour',
              category: 'Baking',
              location: 'Pantry',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'g',
              quantity: 1,
              remainingQuantity: 1,
              notes: '',
              present: true,
              source: 'starter',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          tools={[]}
          recipes={[]}
          onAdd={async () => undefined}
          onSetImage={async () => undefined}
          onSetQuantity={async () => undefined}
          onToggle={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Flour')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Pantry' }).getAttribute('href')).toBe(
      '/locations/location-pantry'
    );
    expect(document.querySelector('dialog')?.hasAttribute('open')).toBe(false);
  });

  it('shows partial recipe matches with the closest recipe first', () => {
    const ingredients: Ingredient[] = [
      {
        id: 'flour',
        name: 'Flour',
        normalizedName: 'flour',
        category: 'Baking',
        location: 'Pantry',
        imageUrl: null,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: 'g',
        quantity: 1,
        remainingQuantity: 1,
        notes: '',
        present: true,
        source: 'starter' as const,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'eggs',
        name: 'Eggs',
        normalizedName: 'eggs',
        category: 'Dairy',
        location: 'Fridge',
        imageUrl: null,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: 'g',
        quantity: 1,
        remainingQuantity: 1,
        notes: '',
        present: true,
        source: 'starter' as const,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'butter',
        name: 'Butter',
        normalizedName: 'butter',
        category: 'Dairy',
        location: 'Fridge',
        imageUrl: null,
        tags: [],
        measurementSystem: 'metric',
        quantityUnit: 'g',
        quantity: 1,
        remainingQuantity: 1,
        notes: '',
        present: false,
        source: 'starter' as const,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const recipeDefaults = {
      category: 'Dinner',
      description: '',
      imageUrl: null,
      instructions: ['Cook'],
      servings: 2,
      cookTimeMinutes: 30,
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      tags: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    render(
      <MemoryRouter>
        <IngredientInventory
          locations={[]}
          ingredients={ingredients}
          tools={[]}
          recipes={[
            {
              ...recipeDefaults,
              id: 'recipe-one',
              title: 'One available',
              requiredIngredientIds: ['flour', 'butter'],
            },
            {
              ...recipeDefaults,
              id: 'recipe-two',
              title: 'Two available',
              requiredIngredientIds: ['flour', 'eggs', 'butter'],
            },
          ]}
          onAdd={async () => undefined}
          onSetImage={async () => undefined}
          onSetQuantity={async () => undefined}
          onToggle={async () => undefined}
        />
      </MemoryRouter>
    );

    const recipeHeadings = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(recipeHeadings).toEqual(['Two available', 'One available']);
    expect(screen.getAllByText('Still needed:')[0]?.parentElement?.textContent).toContain(
      'Butter'
    );
  });

  it('links ready recipes to their detail page', () => {
    render(
      <MemoryRouter>
        <IngredientInventory
          locations={[]}
          ingredients={[
            {
              id: 'flour',
              name: 'Flour',
              normalizedName: 'flour',
              category: 'Baking',
              location: 'Pantry',
              imageUrl: null,
              tags: [],
              measurementSystem: 'metric',
              quantityUnit: 'g',
              quantity: 1,
              remainingQuantity: 1,
              notes: '',
              present: true,
              source: 'starter',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          tools={[]}
          recipes={[
            {
              id: 'recipe-ready',
              title: 'Ready recipe',
              category: 'Dinner',
              description: '',
              imageUrl: null,
              instructions: ['Cook'],
              servings: 2,
              cookTimeMinutes: 30,
              requiredIngredientIds: ['flour'],
              optionalIngredientIds: [],
              ingredientQuantities: [
                { ingredientId: 'flour', quantity: 1, unit: 'cup' },
              ],
              requiredToolIds: [],
              tags: [],
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]}
          onAdd={async () => undefined}
          onSetImage={async () => undefined}
          onSetQuantity={async () => undefined}
          onToggle={async () => undefined}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('link', { name: 'Ready to cook' }).getAttribute('href')
    ).toBe('/recipes/recipe-ready');
  });
});
