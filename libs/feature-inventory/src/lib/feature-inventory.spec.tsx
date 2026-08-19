import { render, screen } from '@testing-library/react';
import { IngredientInventory } from './feature-inventory';

describe('IngredientInventory', () => {
  it('renders inventory items', () => {
    render(
      <IngredientInventory
        ingredients={[
          {
            id: 'ingredient-1',
            name: 'Flour',
            normalizedName: 'flour',
            category: 'Baking',
            notes: '',
            present: true,
            source: 'starter',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ]}
        onAdd={async () => undefined}
        onToggle={async () => undefined}
      />
    );

    expect(screen.getByText('Flour')).toBeTruthy();
  });
});
