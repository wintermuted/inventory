import 'fake-indexeddb/auto';

import { InventoryError } from '@inventory/domain';
import {
  addIngredient,
  addMealPlanEntry,
  resetInventory,
  saveRecipe,
  saveRecipeBook,
} from './data-access.js';

describe('refused operations', () => {
  beforeEach(async () => {
    await resetInventory();
  });

  it('throw an InventoryError with a code for each refusal', async () => {
    await expect(
      saveRecipe({
        title: ' ',
        category: 'Dinner',
        description: '',
        imageUrl: null,
        instructions: ['Cook'],
        servings: 2,
        prepTimeMinutes: 5,
        cookTimeMinutes: 5,
        estimatedCostPerServing: 1,
        bookIds: [],
        requiredIngredientIds: [],
        optionalIngredientIds: [],
        ingredientQuantities: [],
        requiredToolIds: [],
        tags: [],
      })
    ).rejects.toMatchObject({ code: 'recipeInvalid', values: {} });
    await expect(
      saveRecipeBook({
        title: '',
        description: '',
        coverImageUrl: null,
        category: '',
        tags: [],
        chapters: [],
        publication: null,
      })
    ).rejects.toMatchObject({ code: 'recipeBookInvalid' });
    await expect(
      addIngredient(' ', 'Other', 'Pantry', null, [], 'metric', 'g', 1, 1, null)
    ).rejects.toMatchObject({ code: 'ingredientNameRequired' });
    await expect(
      addMealPlanEntry('2026-02-30', 'recipe', 'recipe-missing')
    ).rejects.toMatchObject({ code: 'mealPlanDateInvalid' });
    await expect(
      addMealPlanEntry('2026-02-28', 'recipe', 'recipe-missing')
    ).rejects.toMatchObject({ code: 'recipeNotFound' });
  });

  it('keep an English message for developers', async () => {
    const refusal = addMealPlanEntry('2026-02-28', 'leftover', 'leftover-x');

    await expect(refusal).rejects.toBeInstanceOf(InventoryError);
    await expect(refusal).rejects.toThrow('Leftover not found.');
  });
});
