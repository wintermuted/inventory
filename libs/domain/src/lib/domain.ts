export type IngredientId = string;
export type ToolId = string;
export type RecipeId = string;

export interface Ingredient {
  id: IngredientId;
  name: string;
  normalizedName: string;
  category: string;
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
  notes: string;
  owned: boolean;
  source: 'starter' | 'custom';
  updatedAt: string;
}

export interface Recipe {
  id: RecipeId;
  title: string;
  description: string;
  instructions: string[];
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  requiredToolIds: ToolId[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeMatch {
  recipeId: RecipeId;
  cookable: boolean;
  missingIngredientIds: IngredientId[];
  missingToolIds: ToolId[];
}

export interface InventorySnapshot {
  ingredients: Ingredient[];
  tools: CookingTool[];
  recipes: Recipe[];
}

export interface RecipeDraft {
  title: string;
  description: string;
  instructions: string[];
  requiredIngredientIds: IngredientId[];
  optionalIngredientIds: IngredientId[];
  requiredToolIds: ToolId[];
  tags: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function createId(prefix: 'ingredient' | 'tool' | 'recipe'): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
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

export function validateRecipeDraft(draft: RecipeDraft): ValidationResult {
  const errors: string[] = [];
  const instructions = draft.instructions.filter((instruction) => instruction.trim());

  if (!draft.title.trim()) {
    errors.push('Recipe title is required.');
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
  if (new Set(draft.requiredToolIds).size !== draft.requiredToolIds.length) {
    errors.push('Required tools cannot contain duplicates.');
  }

  return { valid: errors.length === 0, errors };
}

export function sortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((left, right) => left.name.localeCompare(right.name));
}
