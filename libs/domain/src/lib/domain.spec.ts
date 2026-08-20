import {
  CookingTool,
  Ingredient,
  Recipe,
  evaluateRecipe,
  normalizeName,
  validateRecipeDraft,
} from './domain.js';

const ingredient = (id: string, present: boolean): Ingredient => ({
  id,
  name: id,
  normalizedName: id,
  category: 'Test',
  notes: '',
  present,
  source: 'custom',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const tool = (id: string, owned: boolean): CookingTool => ({
  id,
  name: id,
  normalizedName: id,
  category: 'Test',
  notes: '',
  owned,
  source: 'custom',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const recipe: Recipe = {
  id: 'recipe-1',
  title: 'Test recipe',
  description: '',
  instructions: ['Cook it'],
  requiredIngredientIds: ['flour'],
  optionalIngredientIds: ['pepper'],
  requiredToolIds: ['pan'],
  tags: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('inventory domain', () => {
  it('normalizes names for duplicate detection', () => {
    expect(normalizeName('  Olive   Oil ')).toBe('olive oil');
  });

  it('requires every required ingredient and tool', () => {
    expect(
      evaluateRecipe(recipe, [ingredient('flour', true)], [tool('pan', false)])
    ).toEqual({
      recipeId: 'recipe-1',
      cookable: false,
      missingIngredientIds: [],
      missingToolIds: ['pan'],
    });
  });

  it('does not require optional ingredients', () => {
    expect(
      evaluateRecipe(recipe, [ingredient('flour', true)], [tool('pan', true)])
        .cookable
    ).toBe(true);
  });

  it('validates the minimum recipe shape', () => {
    const result = validateRecipeDraft({
      title: '',
      description: '',
      instructions: [],
      requiredIngredientIds: [],
      optionalIngredientIds: [],
      requiredToolIds: [],
      tags: [],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(2);
  });
});
