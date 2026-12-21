import { mealPlanMessages } from './meal-plan.en';
import { recipePageMessages } from './recipes.en';

/**
 * The English messages of @inventory/feature-recipes, under the `recipes`
 * key of the `translation` namespace. The app adds them to its catalog.
 */
export const recipesMessages = {
  ...recipePageMessages,
  mealPlan: mealPlanMessages,
};
