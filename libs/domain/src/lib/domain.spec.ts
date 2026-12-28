import {
  CookingTool,
  Ingredient,
  InventorySnapshot,
  Leftover,
  MealPlanEntry,
  Recipe,
  RecipeBook,
  buildMealPlanShoppingList,
  canonicalPresetValue,
  estimatedRecipeCost,
  evaluateRecipe,
  ingredientIsInStock,
  ingredientQuantityStatus,
  isContainerCategory,
  isFreezerLocation,
  isPresetValue,
  normalizeName,
  orderedChapterRecipeIds,
  planGuestImport,
  presetValue,
  presetValueForText,
  presetValues,
  rankPartiallyMatchedRecipes,
  scaleRecipeIngredient,
  storageLocation,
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

describe('presets', () => {
  it('stores each preset as a key that names its field', () => {
    expect(presetValue('location', 'fridge')).toBe('preset:location.fridge');
    expect(presetValue('recipeCategory', 'sideDish')).toBe(
      'preset:recipeCategory.sideDish'
    );
    expect(presetValues('room')).toContain('preset:room.diningRoom');
    expect(isPresetValue('room', 'preset:room.garage')).toBe(true);
    expect(isPresetValue('room', 'preset:location.fridge')).toBe(false);
    expect(isPresetValue('room', 'Garage')).toBe(false);
  });

  it('maps the English names old records stored to their keys', () => {
    expect(canonicalPresetValue('ingredientCategory', 'Produce')).toBe(
      'preset:ingredientCategory.produce'
    );
    expect(canonicalPresetValue('toolCategory', 'Other')).toBe(
      'preset:toolCategory.other'
    );
    expect(canonicalPresetValue('recipeCategory', 'Side dish')).toBe(
      'preset:recipeCategory.sideDish'
    );
    expect(canonicalPresetValue('room', 'Dining room')).toBe(
      'preset:room.diningRoom'
    );
    expect(canonicalPresetValue('room', 'Unclassified')).toBe(
      'preset:room.unclassified'
    );
    expect(canonicalPresetValue('location', 'Unassigned')).toBe(
      'preset:location.unassigned'
    );
  });

  it('matches location names and Containers whatever their case, as the app did', () => {
    expect(canonicalPresetValue('location', ' fridge ')).toBe(
      'preset:location.fridge'
    );
    expect(canonicalPresetValue('toolCategory', 'containers')).toBe(
      'preset:toolCategory.containers'
    );
  });

  it('keeps every other value as the user typed it', () => {
    expect(canonicalPresetValue('room', 'garage')).toBe('garage');
    expect(canonicalPresetValue('ingredientCategory', 'Protein')).toBe(
      'Protein'
    );
    expect(canonicalPresetValue('recipeCategory', 'Dinner party')).toBe(
      'Dinner party'
    );
    expect(canonicalPresetValue('location', 'Fridge door')).toBe('Fridge door');
    // A category name in another field isn't that field's preset.
    expect(canonicalPresetValue('ingredientCategory', 'Appliances')).toBe(
      'Appliances'
    );
    expect(canonicalPresetValue('location', 'preset:location.fridge')).toBe(
      'preset:location.fridge'
    );
  });

  it('chooses the preset whose label or English name the user typed', () => {
    const labels: Record<string, string> = {
      'preset:location.fridge': 'Kühlschrank',
    };
    const labelFor = (value: string) => labels[value] ?? value;

    expect(presetValueForText('location', ' kühlschrank', labelFor)).toBe(
      'preset:location.fridge'
    );
    expect(presetValueForText('location', 'FRIDGE', labelFor)).toBe(
      'preset:location.fridge'
    );
    expect(presetValueForText('room', 'utility  room', labelFor)).toBe(
      'preset:room.utilityRoom'
    );
    expect(presetValueForText('location', 'Wine rack', labelFor)).toBe(
      'Wine rack'
    );
    // Editing keeps the stored value while its text is unchanged.
    expect(presetValueForText('location', 'fridge', labelFor, 'fridge')).toBe(
      'fridge'
    );
    expect(
      presetValueForText(
        'location',
        'Kühlschrank',
        labelFor,
        'preset:location.fridge'
      )
    ).toBe('preset:location.fridge');
  });

  it('recognizes the containers and freezer presets by key', () => {
    expect(isContainerCategory('preset:toolCategory.containers')).toBe(true);
    expect(isContainerCategory('Containers')).toBe(false);
    expect(isFreezerLocation('preset:location.freezer')).toBe(true);
    expect(isFreezerLocation('Freezer')).toBe(false);
    expect(storageLocation('freezer')).toBe('preset:location.freezer');
    expect(storageLocation('fridge')).toBe('preset:location.fridge');
  });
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

  it('leaves a merged total unknown in either order when a need has no quantity', () => {
    const blankUnitRecipe: Recipe = {
      ...recipe,
      ingredientQuantities: [
        { ingredientId: 'flour', quantity: 2, unit: '', estimatedCost: 0 },
      ],
    };
    const recipeEntry: MealPlanEntry = {
      id: 'meal-recipe',
      date: '2026-08-24',
      itemType: 'recipe',
      itemId: recipe.id,
      mealTime: 'dinner',
      createdAt: '2026-08-22T00:00:00.000Z',
    };
    const handAddedEntry: MealPlanEntry = {
      id: 'meal-manual',
      date: '2026-08-24',
      itemType: 'ingredient',
      itemId: 'flour',
      createdAt: '2026-08-22T00:00:00.000Z',
    };
    for (const entries of [
      [recipeEntry, handAddedEntry],
      [handAddedEntry, recipeEntry],
    ]) {
      expect(
        buildMealPlanShoppingList(
          entries,
          [blankUnitRecipe],
          [ingredient('flour', false)],
          compare
        )
      ).toMatchObject([{ ingredientId: 'flour', quantity: null }]);
    }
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

describe('planGuestImport', () => {
  const emptySnapshot: InventorySnapshot = {
    ingredients: [],
    tools: [],
    recipes: [],
    recipeBooks: [],
    leftovers: [],
    locations: [],
    mealPlanEntries: [],
    mealPlanCandidates: [],
  };
  const book = (id: string, title: string): RecipeBook => ({
    id,
    title,
    normalizedTitle: normalizeName(title),
    description: '',
    coverImageUrl: null,
    category: 'Dinner',
    tags: [],
    chapters: [],
    publication: null,
    source: 'custom',
    inCollection: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });

  it('copies only what the account lacks and points it at the account records', () => {
    const guestPepper: Ingredient = {
      ...ingredient('pepper-guest', true),
      name: 'Pepper',
      normalizedName: 'pepper',
    };
    const accountPepper = { ...guestPepper, id: 'pepper-account' };
    const guestRecipe: Recipe = {
      ...recipe,
      id: 'recipe-guest',
      bookIds: ['book-guest'],
      requiredIngredientIds: ['flour', 'saffron'],
      optionalIngredientIds: ['pepper-guest'],
      ingredientQuantities: [
        { ingredientId: 'flour', quantity: 1, unit: 'cup', estimatedCost: 3 },
        {
          ingredientId: 'pepper-guest',
          quantity: 1,
          unit: 'tsp',
          estimatedCost: 0.5,
        },
      ],
      requiredToolIds: ['pan-guest'],
    };
    const leftover: Leftover = {
      id: 'leftover-guest',
      name: 'Stew',
      storage: 'fridge',
      imageUrl: null,
      quantity: 2,
      unit: 'portion',
      containerToolId: 'pan-guest',
      cookedOn: '2026-01-01',
      eatBy: '2026-01-04',
      defrostTimeMinutes: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const plannedPepper: MealPlanEntry = {
      id: 'entry-guest',
      date: '2026-01-02',
      createdAt: '2026-01-01T00:00:00.000Z',
      itemType: 'ingredient',
      itemId: 'pepper-guest',
    };
    const guest: InventorySnapshot = {
      ...emptySnapshot,
      ingredients: [
        ingredient('flour', true),
        guestPepper,
        ingredient('saffron', true),
      ],
      tools: [{ ...tool('pan-guest', true), normalizedName: 'pan' }],
      recipes: [{ ...recipe, title: 'Edited as a guest' }, guestRecipe],
      recipeBooks: [book('book-guest', 'Weeknights')],
      leftovers: [leftover],
      mealPlanEntries: [plannedPepper],
    };
    const account: InventorySnapshot = {
      ...emptySnapshot,
      ingredients: [ingredient('flour', false), accountPepper],
      tools: [{ ...tool('pan-account', true), normalizedName: 'pan' }],
      recipes: [recipe],
      recipeBooks: [book('book-account', ' weeknights ')],
    };

    const plan = planGuestImport(guest, account);

    expect(plan.copy).toEqual({
      ...emptySnapshot,
      ingredients: [ingredient('saffron', true)],
      recipes: [
        {
          ...guestRecipe,
          bookIds: ['book-account'],
          optionalIngredientIds: ['pepper-account'],
          ingredientQuantities: [
            guestRecipe.ingredientQuantities[0],
            {
              ...guestRecipe.ingredientQuantities[1],
              ingredientId: 'pepper-account',
            },
          ],
          requiredToolIds: ['pan-account'],
        },
      ],
      leftovers: [{ ...leftover, containerToolId: 'pan-account' }],
      mealPlanEntries: [{ ...plannedPepper, itemId: 'pepper-account' }],
    });
    expect(plan.existing).toEqual({
      ...emptySnapshot,
      ingredients: [ingredient('flour', true), guestPepper],
      tools: guest.tools,
      recipes: [guest.recipes[0]],
      recipeBooks: guest.recipeBooks,
    });
  });

  it('reports a guest record with the name of a different account record instead of merging them', () => {
    const salt: Ingredient = {
      ...ingredient('salt', true),
      name: 'Salt',
      normalizedName: 'salt',
    };
    const pepper: Ingredient = {
      ...ingredient('pepper', true),
      name: 'Pepper',
      normalizedName: 'pepper',
    };
    // An earlier import copied salt, and the account then renamed it Pepper.
    const renamedSalt: Ingredient = {
      ...salt,
      name: 'Pepper',
      normalizedName: 'pepper',
    };
    const seasoned: Recipe = {
      ...recipe,
      id: 'seasoned',
      requiredIngredientIds: ['salt', 'pepper'],
      optionalIngredientIds: [],
      ingredientQuantities: [
        { ingredientId: 'salt', quantity: 1, unit: 'tsp', estimatedCost: 0.1 },
        {
          ingredientId: 'pepper',
          quantity: 2,
          unit: 'tsp',
          estimatedCost: 0.4,
        },
      ],
    };

    const plan = planGuestImport(
      { ...emptySnapshot, ingredients: [salt, pepper], recipes: [seasoned] },
      { ...emptySnapshot, ingredients: [renamedSalt] }
    );

    expect(plan.copy.recipes).toEqual([seasoned]);
    expect(plan.conflicts).toEqual([
      {
        entityType: 'ingredient',
        guestId: 'pepper',
        accountId: 'salt',
        name: 'Pepper',
      },
    ]);
    expect(plan.existing.ingredients).toEqual([salt]);
    expect(plan.copy.ingredients).toEqual([]);
  });

  it('adds a recipe the account has to a copied book that lists it', () => {
    // An earlier import copied the recipe. The guest then made a book with a
    // chapter for it, and the account changed the recipe's title.
    const weeknights: RecipeBook = {
      ...book('book-weeknights', 'Weeknights'),
      chapters: [
        {
          id: 'chapter-fast',
          title: 'Fast',
          recipeIds: [recipe.id],
          pageNumbers: {},
        },
      ],
    };
    const guestRecipe: Recipe = {
      ...recipe,
      bookIds: ['book-old', 'book-weeknights'],
    };
    const accountRecipe: Recipe = {
      ...recipe,
      title: 'Renamed in the account',
      bookIds: ['book-old'],
    };
    const otherRecipe: Recipe = { ...recipe, id: 'recipe-other', bookIds: [] };

    const plan = planGuestImport(
      {
        ...emptySnapshot,
        recipes: [guestRecipe, otherRecipe],
        recipeBooks: [book('book-old', 'Old favorites'), weeknights],
      },
      {
        ...emptySnapshot,
        recipes: [accountRecipe, otherRecipe],
        recipeBooks: [book('book-old', 'Old favorites')],
      }
    );

    expect(plan.copy.recipeBooks).toEqual([weeknights]);
    expect(plan.update).toEqual({
      ...emptySnapshot,
      recipes: [{ ...accountRecipe, bookIds: ['book-old', 'book-weeknights'] }],
    });
    expect(plan.existing.recipes).toEqual([otherRecipe]);
  });
});
