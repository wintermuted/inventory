import {
  CookingTool,
  Ingredient,
  Recipe,
  buildMealPlanShoppingList,
  estimatedRecipeCost,
  evaluateRecipe,
  ingredientIsInStock,
  ingredientQuantityStatus,
  normalizeName,
  orderedChapterRecipeIds,
  rankPartiallyMatchedRecipes,
  scaleRecipeIngredient,
  summarizeTags,
  validateRecipeBookDraft,
  validateRecipeDraft,
} from './domain.js';

/** Orders text in English, the language the expected orders are written in. */
const compare = new Intl.Collator('en').compare;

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
  remainingQuantity: present ? 1 : 0,
  defrostTimeMinutes: null,
  notes: '',
  inKitchen: true,
  present,
  source: 'custom',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('validateRecipeBookDraft', () => {
  it('validates publication details and unique chapter membership', () => {
    const result = validateRecipeBookDraft({
      title: 'A cookbook',
      description: 'A useful collection.',
      coverImageUrl: 'https://example.com/cover.jpg',
      category: 'Dinner',
      tags: ['weeknight'],
      chapters: [
        { title: 'First', recipeIds: ['recipe-1'], pageNumbers: {} },
        { title: 'Second', recipeIds: ['recipe-1'], pageNumbers: {} },
      ],
      publication: { author: '', publisher: '', year: 999 },
    });

    expect(result.errors).toEqual([
      'recipeInMultipleChapters',
      'authorRequired',
      'publisherRequired',
      'publicationYearInvalid',
    ]);
  });
});

describe('orderedChapterRecipeIds', () => {
  it('uses page order before manual order', () => {
    expect(
      orderedChapterRecipeIds({
        recipeIds: ['manual-1', 'page-20', 'page-10', 'manual-2'],
        pageNumbers: { 'page-20': 20, 'page-10': 10 },
      })
    ).toEqual(['page-10', 'page-20', 'manual-1', 'manual-2']);
  });
});

describe('summarizeTags', () => {
  it('normalizes, deduplicates, counts, and ranks tags', () => {
    expect(
      summarizeTags(
        [
          { tags: ['Weeknight', 'quick', 'weeknight'] },
          { tags: ['Quick', 'family'] },
        ],
        compare
      )
    ).toEqual([
      { tag: 'quick', count: 2 },
      { tag: 'family', count: 1 },
      { tag: 'weeknight', count: 1 },
    ]);
  });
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
  prepTimeMinutes: 10,
  cookTimeMinutes: 30,
  estimatedCostPerServing: 2.5,
  favorite: false,
  bookIds: [],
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

  it('derives stock from tracked quantity and falls back to availability', () => {
    expect(
      ingredientIsInStock({
        present: false,
        quantity: 12,
        remainingQuantity: 6,
      })
    ).toBe(true);
    expect(
      ingredientIsInStock({
        present: true,
        quantity: 12,
        remainingQuantity: 0,
      })
    ).toBe(false);
    expect(
      ingredientIsInStock({
        present: true,
        quantity: null,
        remainingQuantity: null,
      })
    ).toBe(true);
  });

  it('scales estimated recipe cost with servings', () => {
    expect(estimatedRecipeCost(recipe)).toBe(5);
    expect(estimatedRecipeCost(recipe, 6)).toBe(15);
    expect(scaleRecipeIngredient(recipe.ingredientQuantities[0], 2, 6)).toEqual(
      {
        ingredientId: 'flour',
        quantity: 3,
        unit: 'cup',
        estimatedCost: 9,
      }
    );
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
            mealTime: 'breakfast',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
          {
            id: 'meal-2',
            date: '2026-08-25',
            itemType: 'recipe',
            itemId: recipe.id,
            mealTime: 'dinner',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
          {
            id: 'meal-3',
            date: '2026-08-26',
            itemType: 'leftover',
            itemId: 'leftover-1',
            mealTime: 'lunch',
            portionQuantity: 1,
            createdAt: '2026-08-22T00:00:00.000Z',
          },
        ],
        [recipe],
        [ingredient('flour', false), ingredient('pepper', false)],
        compare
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

  it('uses saved purchase quantities for manually added ingredients', () => {
    expect(
      buildMealPlanShoppingList(
        [
          {
            id: 'meal-manual',
            date: '2026-08-24',
            itemType: 'ingredient',
            itemId: 'flour',
            purchaseQuantity: 2,
            purchaseUnit: 'bags',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
        ],
        [],
        [ingredient('flour', false)],
        compare
      )
    ).toEqual([
      {
        ingredientId: 'flour',
        name: 'flour',
        quantity: 2,
        unit: 'bags',
        neededBy: [
          {
            mealPlanEntryId: 'meal-manual',
            recipeId: null,
            recipeTitle: null,
            date: '2026-08-24',
          },
        ],
      },
    ]);
  });

  it('leaves a manually added ingredient quantity unspecified by default', () => {
    expect(
      buildMealPlanShoppingList(
        [
          {
            id: 'meal-manual',
            date: '2026-08-24',
            itemType: 'ingredient',
            itemId: 'flour',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
        ],
        [],
        [ingredient('flour', false)],
        compare
      )[0]
    ).toMatchObject({ quantity: null, unit: null });
  });

  it('leaves the name of a deleted planned ingredient empty for the UI to label', () => {
    expect(
      buildMealPlanShoppingList(
        [
          {
            id: 'meal-1',
            date: '2026-08-24',
            itemType: 'recipe',
            itemId: recipe.id,
            mealTime: 'dinner',
            createdAt: '2026-08-22T00:00:00.000Z',
          },
        ],
        [recipe],
        [],
        compare
      )[0]
    ).toMatchObject({ ingredientId: 'flour', name: null });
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
      rankPartiallyMatchedRecipes(
        recipes,
        [
          ingredient('flour', true),
          ingredient('eggs', true),
          ingredient('butter', false),
          ingredient('sugar', false),
          ingredient('rice', false),
        ],
        compare
      ).map(({ recipe: matchedRecipe, availableIngredientCount }) => ({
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
      prepTimeMinutes: 0,
      cookTimeMinutes: 0,
      estimatedCostPerServing: 0,
      requiredIngredientIds: [],
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      bookIds: [],
      tags: [],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'titleRequired',
      'categoryRequired',
      'servingsInvalid',
      'prepTimeInvalid',
      'cookTimeInvalid',
      'costPerServingInvalid',
      'instructionsRequired',
    ]);
  });

  it('rejects duplicate recipe book memberships', () => {
    const result = validateRecipeDraft({
      title: 'Book test',
      category: 'Dinner',
      description: '',
      imageUrl: null,
      instructions: ['Cook'],
      servings: 2,
      prepTimeMinutes: 10,
      cookTimeMinutes: 30,
      estimatedCostPerServing: 2,
      requiredIngredientIds: [],
      optionalIngredientIds: [],
      ingredientQuantities: [],
      requiredToolIds: [],
      bookIds: ['book-1', 'book-1'],
      tags: [],
    });

    expect(result.errors).toContain('duplicateBooks');
  });
});
