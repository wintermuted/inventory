import {
  CookingTool,
  Ingredient,
  Recipe,
  buildMealPlanShoppingList,
  estimatedRecipeCost,
  evaluateRecipe,
  ingredientQuantityStatus,
  normalizeName,
  rankPartiallyMatchedRecipes,
  scaleRecipeIngredient,
  validateRecipeDraft,
} from './domain.js';

const ingredient = (id: string, present: boolean): Ingredient => ({
  id,
  name: id,
  normalizedName: id,
  category: 'Test',
  location: 'Pantry',
  imageUrl: null,
  tags: [],
  measurementSystem: 'metric',
  quantityUnit: 'g',
  quantity: 1,
  remainingQuantity: 1,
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
  location: 'Cabinet',
  imageUrl: null,
  capacityMeasurementSystem: null,
  capacityUnit: null,
  capacity: null,
  notes: '',
  owned,
  source: 'custom',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const recipe: Recipe = {
  id: 'recipe-1',
  title: 'Test recipe',
  category: 'Dinner',
  description: '',
  imageUrl: null,
  instructions: ['Cook it'],
  servings: 2,
  cookTimeMinutes: 30,
  estimatedCostPerServing: 2.5,
  favorite: false,
  requiredIngredientIds: ['flour'],
  optionalIngredientIds: ['pepper'],
  ingredientQuantities: [
    { ingredientId: 'flour', quantity: 1, unit: 'cup', estimatedCost: 3 },
    { ingredientId: 'pepper', quantity: 1, unit: 'tsp', estimatedCost: 0.5 },
  ],
  requiredToolIds: ['pan'],
  tags: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('inventory domain', () => {
  it('normalizes names for duplicate detection', () => {
    expect(normalizeName('  Olive   Oil ')).toBe('olive oil');
  });

  it('identifies unknown and low ingredient quantities', () => {
    expect(
      ingredientQuantityStatus({ quantity: null, remainingQuantity: null })
    ).toBe('unknown');
    expect(
      ingredientQuantityStatus({ quantity: 8, remainingQuantity: 2 })
    ).toBe('low');
    expect(
      ingredientQuantityStatus({ quantity: 8, remainingQuantity: 3 })
    ).toBe('known');
  });

  it('scales estimated recipe cost with servings', () => {
    expect(estimatedRecipeCost(recipe)).toBe(5);
    expect(estimatedRecipeCost(recipe, 6)).toBe(15);
    expect(scaleRecipeIngredient(recipe.ingredientQuantities[0], 2, 6)).toEqual({
      ingredientId: 'flour',
      quantity: 3,
      unit: 'cup',
      estimatedCost: 9,
    });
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

  it('builds a shopping list from missing required ingredients in planned recipes', () => {
    expect(
      buildMealPlanShoppingList(
        [
          {
            id: 'meal-1',
            date: '2026-08-24',
            itemType: 'recipe',
            itemId: recipe.id,
            createdAt: '2026-08-22T00:00:00.000Z',
          },
          {
            id: 'meal-2',
            date: '2026-08-25',
            itemType: 'recipe',
            itemId: recipe.id,
            createdAt: '2026-08-22T00:00:00.000Z',
          },
          {
            id: 'meal-3',
            date: '2026-08-26',
            itemType: 'leftover',
            itemId: 'leftover-1',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
        ],
        [recipe],
        [ingredient('flour', false), ingredient('pepper', false)]
      )
    ).toEqual([
      {
        ingredientId: 'flour',
        name: 'flour',
        quantity: 2,
        unit: 'cup',
        neededBy: [
          {
            mealPlanEntryId: 'meal-1',
            recipeId: recipe.id,
            recipeTitle: recipe.title,
            date: '2026-08-24',
          },
          {
            mealPlanEntryId: 'meal-2',
            recipeId: recipe.id,
            recipeTitle: recipe.title,
            date: '2026-08-25',
          },
        ],
      },
    ]);
  });

  it('ranks partial recipe matches by available required ingredients', () => {
    const recipes: Recipe[] = [
      {
        ...recipe,
        id: 'recipe-fewer',
        title: 'Fewer ingredients',
        requiredIngredientIds: ['flour', 'butter'],
      },
      {
        ...recipe,
        id: 'recipe-more',
        title: 'More ingredients',
        requiredIngredientIds: ['flour', 'eggs', 'butter', 'sugar'],
      },
      {
        ...recipe,
        id: 'recipe-complete',
        title: 'Complete recipe',
        requiredIngredientIds: ['flour'],
      },
      {
        ...recipe,
        id: 'recipe-none',
        title: 'No matching ingredients',
        requiredIngredientIds: ['rice'],
      },
    ];

    expect(
      rankPartiallyMatchedRecipes(recipes, [
        ingredient('flour', true),
        ingredient('eggs', true),
        ingredient('butter', false),
        ingredient('sugar', false),
        ingredient('rice', false),
      ]).map(({ recipe: matchedRecipe, availableIngredientCount }) => ({
        id: matchedRecipe.id,
        availableIngredientCount,
      }))
    ).toEqual([
      { id: 'recipe-more', availableIngredientCount: 2 },
      { id: 'recipe-fewer', availableIngredientCount: 1 },
    ]);
  });

  it('validates the minimum recipe shape', () => {
    const result = validateRecipeDraft({
      title: '',
      category: '',
      description: '',
      imageUrl: null,
      instructions: [],
      servings: 0,
      cookTimeMinutes: 0,
      estimatedCostPerServing: 0,
      requiredIngredientIds: [],
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      tags: [],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'Recipe title is required.',
      'Recipe category is required.',
      'Servings must be a whole number greater than zero.',
      'Cook time must be a whole number greater than zero.',
      'Estimated cost per serving must be greater than zero.',
      'Add at least one instruction.',
    ]);
  });
});
