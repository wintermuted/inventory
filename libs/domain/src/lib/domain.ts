export type IngredientId = string;
export type ToolId = string;
export type RecipeId = string;
export type LeftoverId = string;
export type LocationId = string;
export type MealPlanEntryId = string;
export type MeasurementSystem = 'metric' | 'imperial';
export type LeftoverStorage = 'fridge' | 'freezer';

export interface Ingredient {
  id: IngredientId;
  name: string;
  normalizedName: string;
  category: string;
  location: string;
  imageUrl: string | null;
  tags: string[];
  measurementSystem: MeasurementSystem;
  quantityUnit: string;
  quantity: number | null;
  remainingQuantity: number | null;
  notes: string;
  present: boolean;
  source: 'starter' | 'custom';
  updatedAt: string;
}

export interface CookingTool {
  id: ToolId;
  name: string;
  normalizedName: string;
  category: string;
  location: string;
  imageUrl: string | null;
  capacityMeasurementSystem: MeasurementSystem | null;
  capacityUnit: string | null;
  capacity: number | null;
  notes: string;
  owned: boolean;
  source: 'starter' | 'custom';
  updatedAt: string;
}

export interface IngredientUpdateDraft {
  name: string;
  category: string;
  location: string;
  imageUrl: string | null;
  tags: string[];
  measurementSystem: MeasurementSystem;
  quantityUnit: string;
  quantity: number | null;
  remainingQuantity: number | null;
}

export interface ToolUpdateDraft {
  name: string;
  category: string;
  location: string;
  imageUrl: string | null;
  capacityMeasurementSystem: MeasurementSystem | null;
  capacityUnit: string | null;
  capacity: number | null;
}

export interface Recipe {
  id: RecipeId;
  title: string;
  category: string;
  description: string;
  imageUrl: string | null;
  instructions: string[];
  servings: number;
  cookTimeMinutes: number;
  estimatedCostPerServing: number;
  favorite: boolean;
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  ingredientQuantities: RecipeIngredientQuantity[];
  requiredToolIds: ToolId[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredientQuantity {
  ingredientId: IngredientId;
  quantity: number;
  unit: string;
  estimatedCost: number;
}

export interface Leftover {
  id: LeftoverId;
  name: string;
  storage: LeftoverStorage;
  imageUrl: string | null;
  quantity: number;
  unit: string;
  containerToolId: ToolId | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeftoverDraft {
  name: string;
  storage: LeftoverStorage;
  imageUrl: string | null;
  quantity: number;
  unit: string;
  containerToolId: ToolId | null;
}

export type MealPlanEntry = {
  id: MealPlanEntryId;
  date: string;
  createdAt: string;
} & (
  | { itemType: 'recipe'; itemId: RecipeId }
  | { itemType: 'leftover'; itemId: LeftoverId }
  | { itemType: 'ingredient'; itemId: IngredientId }
);

export interface MealPlanShoppingItem {
  ingredientId: IngredientId;
  name: string;
  quantity: number | null;
  unit: string | null;
  neededBy: MealPlanShoppingNeed[];
}

export interface MealPlanShoppingNeed {
  mealPlanEntryId: MealPlanEntryId;
  recipeId: RecipeId | null;
  recipeTitle: string;
  date: string;
}

export interface KitchenLocation {
  id: LocationId;
  name: string;
  normalizedName: string;
  room: string;
  source: 'starter' | 'custom';
  createdAt: string;
  updatedAt: string;
}

export interface KitchenLocationDraft {
  name: string;
  room: string;
}

export interface RecipeMatch {
  recipeId: RecipeId;
  cookable: boolean;
  missingIngredientIds: IngredientId[];
  missingToolIds: ToolId[];
}

export interface PartialRecipeMatch {
  recipe: Recipe;
  availableIngredientCount: number;
  requiredIngredientCount: number;
  missingIngredientIds: IngredientId[];
}

export interface InventorySnapshot {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipes: Recipe[];
  leftovers: Leftover[];
  locations: KitchenLocation[];
  mealPlanEntries: MealPlanEntry[];
}

export interface RecipeDraft {
  title: string;
  category: string;
  description: string;
  imageUrl: string | null;
  instructions: string[];
  servings: number;
  cookTimeMinutes: number;
  estimatedCostPerServing: number;
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  ingredientQuantities: RecipeIngredientQuantity[];
  requiredToolIds: ToolId[];
  tags: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function createId(
  prefix:
    | 'ingredient'
    | 'tool'
    | 'recipe'
    | 'leftover'
    | 'location'
    | 'meal-plan'
): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function buildMealPlanShoppingList(
  entries: MealPlanEntry[],
  recipes: Recipe[],
  ingredients: Ingredient[]
): MealPlanShoppingItem[] {
  const recipeLookup = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const ingredientLookup = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient])
  );
  const shoppingItems = new Map<string, MealPlanShoppingItem>();

  for (const entry of entries) {
    if (entry.itemType === 'ingredient') {
      const ingredient = ingredientLookup.get(entry.itemId);
      if (!ingredient) {
        continue;
      }
      const key = `${ingredient.id}:`;
      const existing = shoppingItems.get(key);
      const neededBy = {
        mealPlanEntryId: entry.id,
        recipeId: null,
        recipeTitle: 'Shopping list',
        date: entry.date,
      };
      shoppingItems.set(key, {
        ingredientId: ingredient.id,
        name: ingredient.name,
        quantity: null,
        unit: null,
        neededBy: existing ? [...existing.neededBy, neededBy] : [neededBy],
      });
      continue;
    }
    if (entry.itemType !== 'recipe') {
      continue;
    }
    const recipe = recipeLookup.get(entry.itemId);
    if (!recipe) {
      continue;
    }
    const quantityLookup = new Map(
      recipe.ingredientQuantities.map((amount) => [amount.ingredientId, amount])
    );
    for (const ingredientId of recipe.requiredIngredientIds) {
      const ingredient = ingredientLookup.get(ingredientId);
      if (ingredient?.present) {
        continue;
      }
      const amount = quantityLookup.get(ingredientId);
      const unit = amount?.unit ?? null;
      const key = `${ingredientId}:${unit ?? ''}`;
      const existing = shoppingItems.get(key);
      const neededBy = {
        mealPlanEntryId: entry.id,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        date: entry.date,
      };
      shoppingItems.set(key, {
        ingredientId,
        name: ingredient?.name ?? 'Deleted ingredient',
        quantity:
          existing?.quantity !== undefined &&
          existing.quantity !== null &&
          amount
            ? existing.quantity + amount.quantity
            : amount?.quantity ?? null,
        unit,
        neededBy: existing ? [...existing.neededBy, neededBy] : [neededBy],
      });
    }
  }

  return [...shoppingItems.values()].sort(
    (left, right) =>
      left.name.localeCompare(right.name) ||
      (left.unit ?? '').localeCompare(right.unit ?? '')
  );
}

export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

export type IngredientQuantityStatus = 'known' | 'low' | 'unknown';

export function ingredientQuantityStatus(
  ingredient: Pick<Ingredient, 'quantity' | 'remainingQuantity'>
): IngredientQuantityStatus {
  if (ingredient.quantity === null || ingredient.remainingQuantity === null) {
    return 'unknown';
  }
  return ingredient.remainingQuantity <= ingredient.quantity * 0.25
    ? 'low'
    : 'known';
}

export function estimatedRecipeCost(
  recipe: Pick<Recipe, 'estimatedCostPerServing' | 'servings'>,
  servings = recipe.servings
): number {
  return Math.round(recipe.estimatedCostPerServing * servings * 100) / 100;
}

export function scaleRecipeIngredient(
  amount: RecipeIngredientQuantity,
  recipeServings: number,
  requestedServings: number
): RecipeIngredientQuantity {
  const scale = requestedServings / recipeServings;
  return {
    ...amount,
    quantity: Math.round(amount.quantity * scale * 100) / 100,
    estimatedCost: Math.round(amount.estimatedCost * scale * 100) / 100,
  };
}

export function evaluateRecipe(
  recipe: Recipe,
  ingredients: Ingredient[],
  tools: CookingTool[]
): RecipeMatch {
  const presentIngredients = new Set(
    ingredients.filter((ingredient) => ingredient.present).map(({ id }) => id)
  );
  const ownedTools = new Set(tools.filter((tool) => tool.owned).map(({ id }) => id));
  const missingIngredientIds = recipe.requiredIngredientIds.filter(
    (id) => !presentIngredients.has(id)
  );
  const missingToolIds = recipe.requiredToolIds.filter((id) => !ownedTools.has(id));

  return {
    recipeId: recipe.id,
    cookable: missingIngredientIds.length === 0 && missingToolIds.length === 0,
    missingIngredientIds,
    missingToolIds,
  };
}

export function rankPartiallyMatchedRecipes(
  recipes: Recipe[],
  ingredients: Ingredient[]
): PartialRecipeMatch[] {
  const presentIngredientIds = new Set(
    ingredients.filter((ingredient) => ingredient.present).map(({ id }) => id)
  );

  return recipes
    .map((recipe) => {
      const missingIngredientIds = recipe.requiredIngredientIds.filter(
        (id) => !presentIngredientIds.has(id)
      );

      return {
        recipe,
        availableIngredientCount:
          recipe.requiredIngredientIds.length - missingIngredientIds.length,
        requiredIngredientCount: recipe.requiredIngredientIds.length,
        missingIngredientIds,
      };
    })
    .filter(
      ({ availableIngredientCount, missingIngredientIds }) =>
        availableIngredientCount > 0 && missingIngredientIds.length > 0
    )
    .sort(
      (left, right) =>
        right.availableIngredientCount - left.availableIngredientCount ||
        left.recipe.title.localeCompare(right.recipe.title)
    );
}

export function validateRecipeDraft(draft: RecipeDraft): ValidationResult {
  const errors: string[] = [];
  const instructions = draft.instructions.filter((instruction) => instruction.trim());

  if (!draft.title.trim()) {
    errors.push('Recipe title is required.');
  }
  if (!draft.category.trim()) {
    errors.push('Recipe category is required.');
  }
  if (draft.imageUrl) {
    try {
      const imageUrl = new URL(draft.imageUrl);
      if (imageUrl.protocol !== 'http:' && imageUrl.protocol !== 'https:') {
        errors.push('Preview image URL must use HTTP or HTTPS.');
      }
    } catch {
      errors.push('Preview image URL must be a valid URL.');
    }
  }
  if (!Number.isInteger(draft.servings) || draft.servings <= 0) {
    errors.push('Servings must be a whole number greater than zero.');
  }
  if (!Number.isInteger(draft.cookTimeMinutes) || draft.cookTimeMinutes <= 0) {
    errors.push('Cook time must be a whole number greater than zero.');
  }
  if (
    !Number.isFinite(draft.estimatedCostPerServing) ||
    draft.estimatedCostPerServing <= 0
  ) {
    errors.push('Estimated cost per serving must be greater than zero.');
  }
  if (instructions.length === 0) {
    errors.push('Add at least one instruction.');
  }
  if (new Set(draft.requiredIngredientIds).size !== draft.requiredIngredientIds.length) {
    errors.push('Required ingredients cannot contain duplicates.');
  }
  if (new Set(draft.optionalIngredientIds).size !== draft.optionalIngredientIds.length) {
    errors.push('Optional ingredients cannot contain duplicates.');
  }
  if (
    draft.requiredIngredientIds.some((id) =>
      draft.optionalIngredientIds.includes(id)
    )
  ) {
    errors.push('An ingredient cannot be both required and optional.');
  }
  const selectedIngredientIds = [
    ...draft.requiredIngredientIds,
    ...draft.optionalIngredientIds,
  ];
  if (
    new Set(draft.ingredientQuantities.map(({ ingredientId }) => ingredientId))
      .size !== draft.ingredientQuantities.length
  ) {
    errors.push('Ingredient quantities cannot contain duplicates.');
  }
  if (
    selectedIngredientIds.some(
      (id) =>
        !draft.ingredientQuantities.some(
          ({ ingredientId }) => ingredientId === id
        )
    ) ||
    draft.ingredientQuantities.some(
      ({ ingredientId }) => !selectedIngredientIds.includes(ingredientId)
    )
  ) {
    errors.push('Every selected ingredient must have one quantity.');
  }
  if (
    draft.ingredientQuantities.some(
      ({ quantity, unit, estimatedCost }) =>
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !unit.trim() ||
        !Number.isFinite(estimatedCost) ||
        estimatedCost < 0
    )
  ) {
    errors.push(
      'Ingredient quantities must be greater than zero and include a unit and non-negative estimated cost.'
    );
  }
  if (new Set(draft.requiredToolIds).size !== draft.requiredToolIds.length) {
    errors.push('Required tools cannot contain duplicates.');
  }

  return { valid: errors.length === 0, errors };
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => left.name.localeCompare(right.name));
}
